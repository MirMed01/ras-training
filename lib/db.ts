import postgres from 'postgres';
import crypto from 'crypto';
import { SEED_ACTIVITIES, SEED_MATERIALS, SEED_TASKS } from './content';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

declare global {
  // eslint-disable-next-line no-var
  var __sql: ReturnType<typeof postgres> | undefined;
  // eslint-disable-next-line no-var
  var __schemaReady: Promise<void> | undefined;
}

function makeSql() {
  const local = /localhost|127\.0\.0\.1/.test(url);
  return postgres(url, {
    max: local ? 10 : 3,
    ssl: local ? false : 'require',
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {},
  });
}

export const sql = globalThis.__sql ?? (globalThis.__sql = makeSql());

const SCHEMA = `
create table if not exists settings(key text primary key, value text not null);
create table if not exists groups(
  id serial primary key, name text not null, code text unique not null, module int not null default 1,
  pre_open boolean not null default false, post_open boolean not null default false,
  feedback_open boolean not null default false, cert_open boolean not null default false,
  created_at timestamptz not null default now());
create table if not exists users(
  id serial primary key, full_name text not null, phone text unique not null, profession text,
  workplace text, password_hash text not null, role text not null default 'participant',
  group_id int references groups(id) on delete set null, created_at timestamptz not null default now());
create table if not exists attempts(
  id serial primary key, user_id int not null references users(id) on delete cascade, module int not null,
  kind text not null, answers jsonb not null, score int not null, total int not null,
  created_at timestamptz not null default now(), unique(user_id, module, kind));
create table if not exists feedback(
  user_id int not null references users(id) on delete cascade, module int not null, ratings jsonb not null,
  apply_text text, next_text text, created_at timestamptz not null default now(), primary key(user_id, module));
create table if not exists activities(
  id serial primary key, module int not null, type text not null, title text not null, prompt text not null,
  options jsonb not null default '[]', correct int, explanation text, sort int not null default 0,
  created_at timestamptz not null default now());
create table if not exists live(
  group_id int primary key references groups(id) on delete cascade,
  activity_id int references activities(id) on delete set null, run_id text, revealed boolean not null default false,
  updated_at timestamptz not null default now());
create table if not exists responses(
  id serial primary key, run_id text not null, activity_id int, group_id int,
  user_id int not null references users(id) on delete cascade, choice int, text text,
  created_at timestamptz not null default now(), unique(run_id, user_id));
create index if not exists responses_run on responses(run_id);
create index if not exists responses_activity on responses(activity_id, group_id);
create table if not exists materials(
  id serial primary key, module int not null, title text not null, body text, url text, sort int not null default 0);
create table if not exists runs(
  run_id text primary key, group_id int not null, activity_id int not null, started_at timestamptz not null default now());
alter table attempts add column if not exists confidence jsonb;
alter table groups add column if not exists board_open boolean not null default true;
alter table users add column if not exists hide_board boolean not null default false;
alter table users add column if not exists token_ver int not null default 0;
alter table activities add column if not exists meta jsonb;
create table if not exists branch_open(
  group_id int not null references groups(id) on delete cascade, case_id text not null, primary key(group_id, case_id));
create table if not exists branch_answers(
  user_id int not null references users(id) on delete cascade, group_id int, case_id text not null, step int not null,
  choice int not null, created_at timestamptz not null default now(), primary key(user_id, case_id, step));
create index if not exists branch_answers_group on branch_answers(group_id, case_id);
create table if not exists tasks(
  id serial primary key, module int not null, title text not null, instructions text not null,
  max_points int not null default 10, open boolean not null default true, sort int not null default 0,
  created_at timestamptz not null default now());
create table if not exists submissions(
  id serial primary key, task_id int not null references tasks(id) on delete cascade,
  user_id int not null references users(id) on delete cascade, answer text not null,
  points int, comment text, reviewed_by int, reviewed_at timestamptz,
  updated_at timestamptz not null default now(), unique(task_id, user_id));
create table if not exists awards(
  id serial primary key, user_id int not null references users(id) on delete cascade,
  points int not null, reason text not null, by_user int, created_at timestamptz not null default now());
create table if not exists questions(
  id serial primary key, group_id int not null references groups(id) on delete cascade,
  user_id int not null references users(id) on delete cascade, text text not null,
  anonymous boolean not null default true, answered boolean not null default false,
  hidden boolean not null default false, starred boolean not null default false,
  created_at timestamptz not null default now());
create table if not exists question_votes(
  question_id int not null references questions(id) on delete cascade,
  user_id int not null references users(id) on delete cascade, primary key(question_id, user_id));
create table if not exists login_fail(phone text not null, at timestamptz not null default now());
create index if not exists login_fail_phone on login_fail(phone, at);
`;

async function setup() {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(424242)`;
    await tx.unsafe(SCHEMA);
    const [{ n }] = await tx`select count(*)::int as n from groups`;
    if (n === 0) {
      await tx`insert into groups(name, code, module, pre_open) values
        ('Модуль 1 · 28 ноября', 'RAS1', 1, true),
        ('Модуль 2 · 5 декабря (медработники)', 'RAS2', 2, false)`;
    }
    const [{ a }] = await tx`select count(*)::int as a from activities`;
    if (a === 0) {
      let i = 0;
      for (const s of SEED_ACTIVITIES) {
        await tx`insert into activities(module, type, title, prompt, options, correct, explanation, sort)
          values (${s.module}, ${s.type}, ${s.title}, ${s.prompt}, ${tx.json(s.options ?? [])},
                  ${s.correct ?? null}, ${s.explanation ?? null}, ${i++})`;
      }
    }
    const [{ m }] = await tx`select count(*)::int as m from materials`;
    if (m === 0) {
      let i = 0;
      for (const s of SEED_MATERIALS) {
        await tx`insert into materials(module, title, body, url, sort)
          values (${s.module}, ${s.title}, ${s.body}, ${s.url ?? null}, ${i++})`;
      }
    }
    // Миграция v2: программа дня по утверждённому расписанию (меняем только нетронутый стартовый текст).
    const mig = await tx`select 1 from settings where key = 'mig_program_v2'`;
    if (!mig[0]) {
      for (const sm of SEED_MATERIALS.filter((x) => x.title.startsWith('Программа'))) {
        await tx`update materials set body = ${sm.body} where module = ${sm.module} and title = ${sm.title}
          and (body like '10:00 Открытие, входной тест%' or body like '10:00 Входной тест%')`;
      }
      await tx`insert into settings(key, value) values ('mig_program_v2', '1') on conflict do nothing`;
    }
    // Конспект модуля 1 (27.11.2026): добавить в уже засеянную базу, если его ещё нет.
    for (const sm of SEED_MATERIALS.filter((x) => x.title.startsWith('Конспект модуля 1'))) {
      const has = await tx`select 1 from materials where title = ${sm.title}`;
      if (!has[0]) {
        const [{ s }] = await tx`select coalesce(max(sort), 0) + 1 as s from materials where module = ${sm.module}`;
        await tx`insert into materials(module, title, body, url, sort) values (${sm.module}, ${sm.title}, ${sm.body}, ${sm.url ?? null}, ${s})`;
      }
    }
    // Исправление даты модуля 1: 28 ноября (суббота). Меняем только стартовое название группы.
    await tx`update groups set name = 'Модуль 1 · 28 ноября' where name = 'Модуль 1 · 27 ноября'`;
    const [{ t }] = await tx`select count(*)::int as t from tasks`;
    if (t === 0) {
      let i = 0;
      for (const s of SEED_TASKS) {
        await tx`insert into tasks(module, title, instructions, max_points, sort)
          values (${s.module}, ${s.title}, ${s.instructions}, ${s.max}, ${i++})`;
      }
    }
    // Модуль 2 (30.11.2026): полный контент вместо черновика. Заменяем интерактив и задания модуля 2,
    // только пока по ним нет ни одного ответа; материалы модуля 2 обновляем по названию.
    const mig2 = await tx`select 1 from settings where key = 'mig_module2_v1'`;
    if (!mig2[0]) {
      const [{ used }] = await tx`select
        (select count(*) from responses r join activities a on a.id = r.activity_id where a.module = 2)
        + (select count(*) from submissions s join tasks t on t.id = s.task_id where t.module = 2) as used`;
      if (Number(used) === 0) {
        await tx`delete from activities where module = 2`;
        let i = 1000;
        for (const s of SEED_ACTIVITIES.filter((x) => x.module === 2)) {
          await tx`insert into activities(module, type, title, prompt, options, correct, explanation, sort)
            values (2, ${s.type}, ${s.title}, ${s.prompt}, ${tx.json(s.options ?? [])},
                    ${s.correct ?? null}, ${s.explanation ?? null}, ${i++})`;
        }
        await tx`delete from tasks where module = 2`;
        i = 1000;
        for (const s of SEED_TASKS.filter((x) => x.module === 2)) {
          await tx`insert into tasks(module, title, instructions, max_points, sort)
            values (2, ${s.title}, ${s.instructions}, ${s.max}, ${i++})`;
        }
      }
      let k = 1000;
      for (const sm of SEED_MATERIALS.filter((x) => x.module === 2)) {
        const upd = await tx`update materials set body = ${sm.body} where module = 2 and title = ${sm.title} returning id`;
        if (!upd[0]) {
          await tx`insert into materials(module, title, body, url, sort) values (2, ${sm.title}, ${sm.body}, ${sm.url ?? null}, ${k++})`;
        }
      }
      await tx`insert into settings(key, value) values ('mig_module2_v1', '1') on conflict do nothing`;
    }
    // Кейсы с развилками v2 (30.11.2026): каждый участник проходит кейс сам на странице «Кейсы»,
    // ответы — в branch_answers. Пошаговые задания 'branch' в пульте убираем, если по ним нет ответов.
    const migB2 = await tx`select 1 from settings where key = 'mig_branch_v2'`;
    if (!migB2[0]) {
      await tx`delete from activities a where a.type = 'branch' and not exists (select 1 from responses r where r.activity_id = a.id)`;
      await tx`insert into settings(key, value) values ('mig_branch_v2', '1') on conflict do nothing`;
    }
    // Курс СДВГ (17.12.2026): модули 3 и 4 на той же платформе. Засеваем группы и контент,
    // только если для этих модулей ещё ничего нет (на свежей базе их уже засеял общий сидинг).
    const migA = await tx`select 1 from settings where key = 'mig_adhd_v1'`;
    if (!migA[0]) {
      const adhd = [3, 4];
      const groupsAdhd: [string, string, number][] = [
        ['СДВГ · Модуль 1 (диагностика)', 'ADHD1', 3],
        ['СДВГ · Модуль 2 (врачи)', 'ADHD2', 4],
      ];
      for (const [name, code, mod] of groupsAdhd) {
        await tx`insert into groups(name, code, module) values (${name}, ${code}, ${mod}) on conflict (code) do nothing`;
      }
      const [{ ha }] = await tx`select count(*)::int as ha from activities where module in ${tx(adhd)}`;
      if (ha === 0) {
        let i = 3000;
        for (const s of SEED_ACTIVITIES.filter((x) => adhd.includes(x.module))) {
          await tx`insert into activities(module, type, title, prompt, options, correct, explanation, sort)
            values (${s.module}, ${s.type}, ${s.title}, ${s.prompt}, ${tx.json(s.options ?? [])},
                    ${s.correct ?? null}, ${s.explanation ?? null}, ${i++})`;
        }
      }
      const [{ hm }] = await tx`select count(*)::int as hm from materials where module in ${tx(adhd)}`;
      if (hm === 0) {
        let i = 3000;
        for (const s of SEED_MATERIALS.filter((x) => adhd.includes(x.module))) {
          await tx`insert into materials(module, title, body, url, sort) values (${s.module}, ${s.title}, ${s.body}, ${s.url ?? null}, ${i++})`;
        }
      }
      const [{ ht }] = await tx`select count(*)::int as ht from tasks where module in ${tx(adhd)}`;
      if (ht === 0) {
        let i = 3000;
        for (const s of SEED_TASKS.filter((x) => adhd.includes(x.module))) {
          await tx`insert into tasks(module, title, instructions, max_points, sort) values (${s.module}, ${s.title}, ${s.instructions}, ${s.max}, ${i++})`;
        }
      }
      await tx`insert into settings(key, value) values ('mig_adhd_v1', '1') on conflict do nothing`;
    }
    await tx`insert into settings(key, value) values ('trainer_code', ${'T-' + crypto.randomBytes(3).toString('hex').toUpperCase()})
      on conflict (key) do nothing`;
    await tx`insert into settings(key, value) values ('auth_secret', ${crypto.randomBytes(32).toString('hex')})
      on conflict (key) do nothing`;
  });
}

export function ensureSchema(): Promise<void> {
  if (!url) return Promise.reject(new Error('DATABASE_URL не задан'));
  if (!globalThis.__schemaReady) {
    globalThis.__schemaReady = setup().catch((e) => {
      globalThis.__schemaReady = undefined;
      throw e;
    });
  }
  return globalThis.__schemaReady;
}

export async function db() {
  await ensureSchema();
  return sql;
}

export async function getSetting(key: string): Promise<string | null> {
  const s = await db();
  const rows = await s`select value from settings where key = ${key}`;
  return rows[0]?.value ?? null;
}

export type Group = {
  id: number; name: string; code: string; module: number;
  pre_open: boolean; post_open: boolean; feedback_open: boolean; cert_open: boolean; board_open: boolean;
};
export type User = {
  id: number; full_name: string; phone: string; profession: string | null; workplace: string | null;
  role: 'participant' | 'trainer'; group_id: number | null; hide_board?: boolean;
};
export type Task = { id: number; module: number; title: string; instructions: string; max_points: number; open: boolean; sort: number };
export type Activity = {
  id: number; module: number; type: 'myth' | 'quiz' | 'poll' | 'open' | 'branch'; title: string; prompt: string;
  options: string[]; correct: number | null; explanation: string | null; sort: number;
  meta?: { caseId: string; step: number } | null;
};
