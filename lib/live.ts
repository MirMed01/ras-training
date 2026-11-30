import { db, type Activity } from './db';
import { BRANCH_POINTS, branchStep, verdict, type BranchKind } from './branch';

export type LiveResults = { counts: number[]; texts: string[]; total: number };

export async function liveFor(groupId: number) {
  const sql = await db();
  const rows = await sql`select l.run_id, l.revealed, a.id, a.module, a.type, a.title, a.prompt, a.options, a.correct, a.explanation, a.meta
    from live l join activities a on a.id = l.activity_id where l.group_id = ${groupId} and l.run_id is not null`;
  if (!rows[0]) return null;
  const r = rows[0];
  const activity: Activity = {
    id: r.id, module: r.module, type: r.type, title: r.title, prompt: r.prompt,
    options: r.options ?? [], correct: r.correct, explanation: r.explanation, sort: 0, meta: r.meta ?? null,
  };
  return { runId: r.run_id as string, revealed: r.revealed as boolean, activity };
}

export async function resultsFor(runId: string, nOptions: number): Promise<LiveResults> {
  const sql = await db();
  const rows = await sql`select choice, text from responses where run_id = ${runId} order by created_at`;
  const counts = Array.from({ length: nOptions }, () => 0);
  const texts: string[] = [];
  for (const r of rows) {
    if (r.choice !== null && r.choice >= 0 && r.choice < nOptions) counts[r.choice]++;
    if (r.text) texts.push(r.text);
  }
  return { counts, texts, total: rows.length };
}

// ——— Кейсы с развилками ———

/** Последние ответы участника по шагам одного кейса: step → choice. */
export async function myBranchChoices(userId: number, groupId: number, caseId: string) {
  const sql = await db();
  const rows = await sql`select distinct on (r.activity_id) (a.meta->>'step')::int as step, r.choice
    from responses r join activities a on a.id = r.activity_id
    where r.user_id = ${userId} and r.group_id = ${groupId} and a.type = 'branch' and a.meta->>'caseId' = ${caseId}
    order by r.activity_id, r.created_at desc`;
  const m = new Map<number, number>();
  for (const r of rows) if (r.choice !== null) m.set(r.step, r.choice);
  return m;
}

/** Данные шага для участника: ситуация до ответа; после «Показать ответ» — последствия, баллы и итог кейса. */
export async function branchPayload(a: Activity, revealed: boolean, userId: number | null, groupId: number) {
  if (a.type !== 'branch' || !a.meta) return null;
  const hit = branchStep(a.meta.caseId, a.meta.step);
  if (!hit) return null;
  const { c, s } = hit;
  const n = c.steps.length;
  const base = {
    caseName: c.name, age: c.age, step: a.meta.step, steps: n, at: s.at, sit: s.sit,
    intro: a.meta.step === 1 ? c.intro : null,
    prevThen: null as string | null,
  };
  let choices = new Map<number, number>();
  if (userId) {
    choices = await myBranchChoices(userId, groupId, c.id);
    const prev = choices.get(a.meta.step - 1);
    if (a.meta.step > 1 && prev !== undefined) base.prevThen = c.steps[a.meta.step - 2].o[prev]?.then || null;
  }
  if (!revealed) return base;
  const opts = s.o.map((o) => ({ k: o.k, m: o.m, f: o.f, then: o.then, s: o.s, pts: BRANCH_POINTS[o.k] + 2 }));
  let ending = null;
  if (userId && a.meta.step === n && choices.size === n) {
    const kinds: BranchKind[] = [];
    let lost = 0;
    c.steps.forEach((st, i) => { const o = st.o[choices.get(i + 1)!]; if (o) { kinds.push(o.k); lost += o.m; } });
    if (kinds.length === n) {
      const v = verdict(kinds, n);
      ending = { verdict: v, text: c.end[v], up: kinds.filter((k) => k === 'up').length, harm: kinds.filter((k) => k === 'harm').length, lost };
    }
  }
  return { ...base, opts, ending };
}
