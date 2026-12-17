import { db, type Group, type User } from './db';
import { MODULES } from './content';
import { ALL_MODULES, COURSES, courseOf, isCourseId, localModule, TBA, type Course } from './courses';

export type Attempt = { kind: 'pre' | 'post'; score: number; total: number; answers: number[]; created_at: Date };

export async function myAttempts(u: User, module: number) {
  const sql = await db();
  const rows = await sql<Attempt[]>`select kind, score, total, answers, created_at from attempts where user_id = ${u.id} and module = ${module}`;
  return { pre: rows.find((r) => r.kind === 'pre'), post: rows.find((r) => r.kind === 'post') };
}

export async function myFeedback(u: User, module: number) {
  const sql = await db();
  const rows = await sql`select 1 from feedback where user_id = ${u.id} and module = ${module}`;
  return rows.length > 0;
}

// Номер сертификата. У РАС формат прежний (RAS-M1-2026-0001); у других курсов год берётся
// из даты итогового теста, чтобы номер не менялся со временем.
export function certNo(u: User, g: Group, at?: Date | string | null) {
  const c = courseOf(g.module);
  const year = c.id === 'ras' ? 2026 : new Date(at ?? Date.now()).getFullYear();
  return `${c.certPrefix}-M${localModule(g.module)}-${year}-${String(u.id).padStart(4, '0')}`;
}

// Даты модулей: настройка из кабинета тренера (settings.date_m<N>), иначе дата из кода,
// иначе «Дата будет объявлена». Одно место, откуда дата попадает на все страницы.
export async function moduleDates(): Promise<Record<number, string>> {
  const sql = await db();
  const rows = await sql<{ key: string; value: string }[]>`select key, value from settings where key like 'date_m%'`;
  const out: Record<number, string> = {};
  for (const m of ALL_MODULES) {
    out[m] = rows.find((r) => r.key === `date_m${m}`)?.value.trim() || MODULES[m]?.date || TBA;
  }
  return out;
}

// Курс, который показывает главная страница (настройка «Главная страница» в кабинете тренера).
export async function homeCourse(override?: string | null): Promise<Course> {
  if (isCourseId(override)) return COURSES[override];
  const sql = await db();
  const v = (await sql`select value from settings where key = 'home_course'`)[0]?.value;
  return isCourseId(v) ? COURSES[v] : COURSES.ras;
}

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
