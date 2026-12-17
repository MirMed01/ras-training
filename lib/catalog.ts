// Каталог тренингов для главной страницы платформы: какой курс уже прошёл, какой скоро,
// какой скрыт. Статус по умолчанию задан здесь, а тренер меняет его в кабинете
// («Заявки и каталог»), без правки кода. Сами курсы описаны в lib/courses.ts.

import { db } from './db';
import { MODULES } from './content';
import { COURSE_LIST, COURSES, isCourseId, type Course, type CourseId } from './courses';

export type CourseStatus = 'upcoming' | 'past' | 'hidden';

export const STATUS_LABEL: Record<CourseStatus, string> = {
  upcoming: 'Скоро, идёт запись',
  past: 'Прошёл',
  hidden: 'Не показывать',
};

export const DEFAULT_STATUS: Record<CourseId, CourseStatus> = {
  ras: 'past',
  adhd: 'upcoming',
};

// Итоги прошедших тренингов, которые нельзя вычислить из базы.
export const PAST_NOTES: Partial<Record<CourseId, string>> = {
  ras: 'Два очных дня в Душанбе: диагностика по DSM-5-TR и МКБ-11, инструменты оценки и дифференциальная диагностика, затем коморбидность, маршрутизация и фармакотерапия для врачей.',
};

// Владелец платформы и автор программ.
export const AUTHOR = {
  name: 'Мирсафо Миршарофов',
  nameGen: 'Мирсафо Миршарофова', // «тренинги кого»
  role: 'Врач-психиатр',
  photo: '/speaker-mirsharofov.jpg',
  facts: [
    'Более 8 лет проводит тренинги для специалистов',
    'Член INSAR, Международного общества исследований аутизма',
    'Научный рецензент журнала Behavioural Neurology (издательство Wiley)',
  ],
  // Ссылки показываются, только если заданы.
  links: [
    { label: 'Научные работы на ResearchGate', href: 'https://www.researchgate.net/profile/Mirsafo-Mirsharofov-2' },
    { label: 'Instagram @doc.mirsafo', href: 'https://www.instagram.com/doc.mirsafo/' },
  ],
};

// Отдельный пункт записи: «сообщить о новых тренингах», без привязки к курсу.
export const FUTURE = 'future';
export type ApplyTarget = CourseId | typeof FUTURE;

export function isApplyTarget(v: unknown): v is ApplyTarget {
  return v === FUTURE || isCourseId(v);
}

export function targetTitle(v: string): string {
  return isCourseId(v) ? COURSES[v].title : 'Новые тренинги Академии';
}

export async function courseStatuses(): Promise<Record<CourseId, CourseStatus>> {
  const sql = await db();
  const rows = await sql<{ key: string; value: string }[]>`select key, value from settings where key like 'status_%'`;
  const out = { ...DEFAULT_STATUS };
  for (const c of COURSE_LIST) {
    const v = rows.find((r) => r.key === `status_${c.id}`)?.value;
    if (v === 'upcoming' || v === 'past' || v === 'hidden') out[c.id] = v;
  }
  return out;
}

export async function catalog(): Promise<{ upcoming: Course[]; past: Course[]; status: Record<CourseId, CourseStatus> }> {
  const status = await courseStatuses();
  return {
    upcoming: COURSE_LIST.filter((c) => status[c.id] === 'upcoming'),
    past: COURSE_LIST.filter((c) => status[c.id] === 'past'),
    status,
  };
}

// Заявки на участие. Таблица создаётся здесь, а не в общей схеме lib/db.ts,
// чтобы не задевать миграции курсов.
declare global {
  // eslint-disable-next-line no-var
  var __appsReady: Promise<void> | undefined;
}

const APPS_SCHEMA = `
  create table if not exists applications(
    id serial primary key, course text not null, modules text not null default 'all',
    full_name text not null, phone text not null, profession text, workplace text, city text,
    comment text, status text not null default 'new', note text,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
    unique(phone, course));
  create index if not exists applications_course on applications(course, created_at);
`;

// Несколько серверных функций Vercel могут стартовать одновременно, а параллельный
// create table if not exists в Postgres падает с duplicate key (pg_type). Поэтому таблицу
// создаём под той же advisory-блокировкой, что и общая схема, и один раз повторяем при сбое.
async function createApplications(sql: Awaited<ReturnType<typeof db>>) {
  const run = () => sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(424242)`;
    await tx.unsafe(APPS_SCHEMA);
  });
  try {
    await run();
  } catch {
    await run();
  }
}

export async function appsDb() {
  const sql = await db();
  if (!globalThis.__appsReady) {
    globalThis.__appsReady = createApplications(sql).catch((e) => { globalThis.__appsReady = undefined; throw e; });
  }
  await globalThis.__appsReady;
  return sql;
}

export const APP_STATUS: Record<string, string> = {
  new: 'Новая',
  contacted: 'Связались',
  confirmed: 'Подтвердил участие',
  waitlist: 'Лист ожидания',
  declined: 'Отказ',
};

export const MODULE_CHOICE: Record<string, string> = {
  all: 'Оба модуля',
  m1: 'Только модуль 1',
  m2: 'Только модуль 2',
};

export type Application = {
  id: number; course: string; modules: string; full_name: string; phone: string; profession: string | null;
  workplace: string | null; city: string | null; comment: string | null; status: string; note: string | null;
  created_at: Date; updated_at: Date;
};

// Заявка включает модуль только для врачей (для пометки в кабинете тренера).
export function needsDoctor(course: string, modules: string): boolean {
  if (!isCourseId(course)) return false;
  const mods = COURSES[course].modules;
  const picked = modules === 'all' ? mods : mods.filter((_, i) => modules === `m${i + 1}`);
  return picked.some((m) => MODULES[m]?.medOnly);
}
