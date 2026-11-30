// Кейсы с развилками, индивидуальный режим: каждый участник проходит кейс сам на странице «Кейсы».
// Тренер открывает и закрывает кейс для группы в пульте; ответ на шаг даётся один раз и сразу
// показывает последствия; баллы и итог — в личном кабинете, сводка группы — на экране проектора.
import { db } from './db';
import { BRANCH_CASES, BRANCH_POINTS, verdict, type BranchCase, type BranchKind, type Verdict } from './branch';

export type AnsweredStep = { step: number; choice: number; k: BranchKind; m: number; f: string; then: string; s: string; pts: number };
export type CaseState = {
  id: string; name: string; age: string; blk: string; intro: string; steps: number; open: boolean;
  /** Подписи шагов для оси графика. */
  labels: string[];
  answered: AnsweredStep[];
  current: { step: number; at: string; sit: string; q: string; options: string[] } | null;
  ending: { verdict: Verdict; text: string; up: number; harm: number; lost: number; pts: number } | null;
  /** Полный кейс со всеми ключами: только после завершения или для тренера (тренировочный повтор). */
  full: BranchCase | null;
};

export function findCase(id: string) {
  return BRANCH_CASES.find((c) => c.id === id) ?? null;
}

export async function openCases(groupId: number): Promise<Set<string>> {
  const sql = await db();
  const rows = await sql`select case_id from branch_open where group_id = ${groupId}`;
  return new Set(rows.map((r) => r.case_id as string));
}

export async function myAnswers(userId: number, caseId: string) {
  const sql = await db();
  const rows = await sql`select step, choice from branch_answers where user_id = ${userId} and case_id = ${caseId} order by step`;
  return rows.map((r) => ({ step: r.step as number, choice: r.choice as number }));
}

export function buildState(c: BranchCase, open: boolean, ans: { step: number; choice: number }[], trainer = false): CaseState {
  const answered: AnsweredStep[] = [];
  for (const a of ans) {
    const o = c.steps[a.step - 1]?.o[a.choice];
    if (o) answered.push({ step: a.step, choice: a.choice, k: o.k, m: o.m, f: o.f, then: o.then, s: o.s, pts: BRANCH_POINTS[o.k] });
  }
  const n = c.steps.length;
  const next = answered.length < n ? c.steps[answered.length] : null;
  let ending: CaseState['ending'] = null;
  if (answered.length === n) {
    const kinds = answered.map((a) => a.k);
    const v = verdict(kinds, n);
    ending = {
      verdict: v, text: c.end[v], up: kinds.filter((k) => k === 'up').length, harm: kinds.filter((k) => k === 'harm').length,
      lost: answered.reduce((x, a) => x + a.m, 0), pts: answered.reduce((x, a) => x + a.pts, 0),
    };
  }
  return {
    id: c.id, name: c.name, age: c.age, blk: c.blk, intro: c.intro, steps: n, open,
    labels: c.steps.map((s) => s.at), answered,
    current: next ? { step: answered.length + 1, at: next.at, sit: next.sit, q: next.q, options: next.o.map((o) => o.t) } : null,
    ending, full: ending || trainer ? c : null,
  };
}

/** Сводка группы для экрана и пульта. */
export async function groupCaseStats(groupId: number) {
  const sql = await db();
  const [rows, [{ n }], open] = await Promise.all([
    sql`select user_id, case_id, step, choice from branch_answers where group_id = ${groupId}`,
    sql`select count(*)::int as n from users where group_id = ${groupId} and role = 'participant'`,
    openCases(groupId),
  ]);
  return {
    members: n as number,
    cases: BRANCH_CASES.map((c) => {
      const mine = rows.filter((r) => r.case_id === c.id);
      const users = new Map<number, { step: number; choice: number }[]>();
      for (const r of mine) users.set(r.user_id, [...(users.get(r.user_id) ?? []), { step: r.step, choice: r.choice }]);
      const outcomes = { good: 0, mid: 0, bad: 0 };
      for (const list of users.values()) {
        if (list.length === c.steps.length) {
          const kinds = list.sort((a, b) => a.step - b.step).map((a) => c.steps[a.step - 1].o[a.choice]?.k).filter(Boolean) as BranchKind[];
          if (kinds.length === c.steps.length) outcomes[verdict(kinds, c.steps.length)]++;
        }
      }
      const steps = c.steps.map((s, i) => {
        const counts = s.o.map(() => 0);
        for (const r of mine) if (r.step === i + 1 && counts[r.choice] !== undefined) counts[r.choice]++;
        return { at: s.at, q: s.q, options: s.o.map((o) => o.t), kinds: s.o.map((o) => o.k), counts, total: counts.reduce((a, b) => a + b, 0) };
      });
      return {
        id: c.id, name: c.name, age: c.age, open: open.has(c.id), started: users.size,
        finished: outcomes.good + outcomes.mid + outcomes.bad, outcomes, steps,
      };
    }),
  };
}
