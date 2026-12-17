import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser, userGroup } from '@/lib/auth';
import { BRANCH_CASES, verdict, type BranchKind } from '@/lib/branch';
import { openCases } from '@/lib/cases';
import { db } from '@/lib/db';
import { hasBranch } from '@/lib/courses';
import { AutoRefresh } from '@/components/AutoRefresh';

const V = { good: 'Хороший исход', mid: 'Средний исход', bad: 'Тяжёлый исход' } as const;

export default async function Cases() {
  const u = await requireUser();
  const trainer = u.role === 'trainer';
  const g = trainer ? null : await userGroup(u);
  if (!trainer && (!g || !hasBranch(g.module))) redirect('/me');
  const open = g ? await openCases(g.id) : new Set(BRANCH_CASES.map((c) => c.id));
  const sql = await db();
  const ans = trainer ? [] : await sql`select case_id, step, choice from branch_answers where user_id = ${u.id}`;
  return (
    <main className="wrap">
      <AutoRefresh seconds={10} />
      <h1>Кейсы с развилками</h1>
      <p className="muted">Каждый проходит кейс сам. На каждом шаге выберите решение: оно ускорит развитие ребёнка, замедлит его или навредит. Ответ засчитывается с первого нажатия. Баллы: ускорили +7, замедлили +3, навредили 0. Итог кейса сохраняется в личном кабинете.
        {trainer && ' Вы тренер: кейсы открываются в режиме тренировки, без сохранения.'}</p>
      <div className="grid">
        {BRANCH_CASES.map((c) => {
          const mine = ans.filter((a) => a.case_id === c.id).sort((a, b) => a.step - b.step);
          const kinds = mine.map((a) => c.steps[a.step - 1]?.o[a.choice]?.k).filter(Boolean) as BranchKind[];
          const done = kinds.length === c.steps.length;
          const isOpen = open.has(c.id);
          const status = done ? V[verdict(kinds, c.steps.length)] : mine.length ? `пройдено ${mine.length} из ${c.steps.length}` : isOpen ? `${c.steps.length} шагов · открыт` : 'тренер откроет кейс';
          const body = (<><div className="t">{c.name}, {c.age}</div><div className="small muted">{c.blk}</div><div className="s">{done || mine.length ? <span className="badge ok">{status}</span> : isOpen ? status : <span className="badge warn">{status}</span>}</div></>);
          return isOpen || mine.length ? <Link key={c.id} href={`/cases/${c.id}`} className="tile">{body}</Link> : <div key={c.id} className="tile dim">{body}</div>;
        })}
      </div>
    </main>
  );
}
