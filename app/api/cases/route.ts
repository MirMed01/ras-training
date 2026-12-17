import { NextResponse } from 'next/server';
import { currentUser, userGroup } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasBranch } from '@/lib/courses';
import { buildState, findCase, myAnswers, openCases } from '@/lib/cases';

export const dynamic = 'force-dynamic';
const H = { 'Cache-Control': 'no-store' };

async function ctx(caseId: string) {
  const u = await currentUser();
  if (!u) return { error: NextResponse.json({ error: 'auth' }, { status: 401 }) };
  const c = findCase(caseId);
  if (!c) return { error: NextResponse.json({ error: 'Кейс не найден' }, { status: 404 }) };
  if (u.role === 'trainer') return { u, c, g: null, open: true };
  const g = await userGroup(u);
  if (!g || !hasBranch(g.module)) return { error: NextResponse.json({ error: 'Кейсы с развилками недоступны вашей группе' }, { status: 403 }) };
  return { u, c, g, open: (await openCases(g.id)).has(c.id) };
}

export async function GET(req: Request) {
  const r = await ctx(String(new URL(req.url).searchParams.get('case') ?? ''));
  if ('error' in r) return r.error;
  const { u, c, open } = r;
  if (u.role === 'trainer') return NextResponse.json(buildState(c, true, [], true), { headers: H });
  return NextResponse.json(buildState(c, open, await myAnswers(u.id, c.id)), { headers: H });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const r = await ctx(String(body.case ?? ''));
  if ('error' in r) return r.error;
  const { u, c, g, open } = r;
  if (!g) return NextResponse.json({ error: 'Тренер проходит кейс в режиме просмотра' }, { status: 400 });
  if (!open) return NextResponse.json({ error: 'Тренер пока не открыл этот кейс' }, { status: 409 });
  const ans = await myAnswers(u.id, c.id);
  const step = Number(body.step);
  if (step !== ans.length + 1) return NextResponse.json(buildState(c, open, ans), { headers: H }); // уже ответили: просто вернуть состояние
  const choice = Number(body.choice);
  const st = c.steps[step - 1];
  if (!st || !Number.isInteger(choice) || choice < 0 || choice >= st.o.length) return NextResponse.json({ error: 'Неверный вариант' }, { status: 400 });
  const sql = await db();
  await sql`insert into branch_answers(user_id, group_id, case_id, step, choice) values (${u.id}, ${g.id}, ${c.id}, ${step}, ${choice})
    on conflict (user_id, case_id, step) do nothing`;
  return NextResponse.json(buildState(c, open, await myAnswers(u.id, c.id)), { headers: H });
}
