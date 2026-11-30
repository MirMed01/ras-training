'use client';

// Кейсы с развилками: индивидуальное прохождение (участник), тренировочный просмотр (тренер),
// сводка группы для проектора и пульта.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toggleCase } from '@/lib/actions';

type Kind = 'up' | 'slow' | 'harm';
type Opt = { t: string; k: Kind; m: number; f: string; then: string; s: string };
type FullCase = { id: string; name: string; age: string; intro: string; end: { good: string; mid: string; bad: string }; steps: { at: string; sit: string; q: string; o: Opt[] }[] };
type Answered = { step: number; choice: number; k: Kind; m: number; f: string; then: string; s: string; pts: number };
type State = {
  id: string; name: string; age: string; blk: string; intro: string; steps: number; open: boolean; labels: string[];
  answered: Answered[];
  current: { step: number; at: string; sit: string; q: string; options: string[] } | null;
  ending: { verdict: 'good' | 'mid' | 'bad'; text: string; up: number; harm: number; lost: number; pts: number } | null;
  full: FullCase | null;
};

const LET = ['А', 'Б', 'В', 'Г'];
const KIND: Record<Kind, { t: string; c: string; d: number }> = {
  up: { t: 'Ускорили развитие', c: 'var(--k-up)', d: 2 },
  slow: { t: 'Замедлили', c: 'var(--k-slow)', d: 0 },
  harm: { t: 'Навредили', c: 'var(--k-harm)', d: -2 },
};
const VERDICT = { good: 'Хороший исход', mid: 'Средний исход', bad: 'Тяжёлый исход' } as const;
const VCOL = { good: 'var(--k-up)', mid: 'var(--k-slow)', bad: 'var(--k-harm)' } as const;
const PTS: Record<Kind, number> = { up: 5, slow: 1, harm: -2 };

function verdict(kinds: Kind[], n: number): 'good' | 'mid' | 'bad' {
  const up = kinds.filter((k) => k === 'up').length, harm = kinds.filter((k) => k === 'harm').length;
  if (harm >= 2 || up <= n / 2 - 1) return 'bad';
  if (up >= n - 1 && harm === 0) return 'good';
  return 'mid';
}

function Chart({ labels, kinds }: { labels: string[]; kinds: Kind[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(400);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 400)); ro.observe(el); setW(el.clientWidth || 400);
    return () => ro.disconnect();
  }, []);
  const H = 260, n = labels.length, ml = 44, mr = 16, mt = 14, mb = 30;
  const x = (i: number) => ml + ((w - ml - mr) * i) / n;
  const y = (v: number) => mt + ((H - mt - mb) * (2 * n - v)) / (4 * n);
  let v = 0;
  const pts: [number, number, Kind | null][] = [[x(0), y(0), null]];
  kinds.forEach((k, i) => { v += KIND[k].d; pts.push([x(i + 1), y(v), k]); });
  return (
    <div ref={ref} className="bc-fig">
      <svg width={w} height={H} aria-label="Траектория развития">
        <line x1={ml} x2={w - mr} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeWidth={1.5} />
        <text x={ml - 6} y={y(2 * n) + 4} textAnchor="end">выше</text>
        <text x={ml - 6} y={y(-2 * n) + 4} textAnchor="end">ниже</text>
        {Array.from({ length: n + 1 }, (_, i) => (w < 520 && i % 2 && i !== n) ? null : (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle">{i === 0 ? 'старт' : labels[i - 1]}</text>
        ))}
        <polyline points={Array.from({ length: n + 1 }, (_, i) => `${x(i)},${y(2 * i)}`).join(' ')} fill="none" stroke="var(--brand)" strokeWidth={2} strokeDasharray="6 6" opacity={0.7} />
        {pts.length > 1 && <polyline points={pts.map((p) => `${p[0]},${p[1]}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />}
        <circle cx={x(0)} cy={y(0)} r={6} fill="var(--ink)" />
        {pts.slice(1).map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={8} fill={KIND[p[2]!].c} stroke="var(--card)" strokeWidth={3} />)}
      </svg>
    </div>
  );
}

function Side({ name, labels, kinds, steps, lost, pts }: { name: string; labels: string[]; kinds: Kind[]; steps: number; lost: number; pts?: number }) {
  return (
    <aside className="bc-side card">
      <h3 style={{ margin: 0 }}>Траектория: {name}</h3>
      <p className="small muted" style={{ margin: '2px 0 0' }}>Пунктир: помощь вовремя на каждом шаге. Линия: ваши решения.</p>
      <Chart labels={labels} kinds={kinds} />
      <div className="bc-legend"><span><i style={{ background: 'var(--k-up)' }} />ускорили</span><span><i style={{ background: 'var(--k-slow)' }} />замедлили</span><span><i style={{ background: 'var(--k-harm)' }} />навредили</span></div>
      <div className="bc-nums">
        <div><b>{kinds.filter((k) => k === 'up').length} / {steps}</b><span>верных шагов</span></div>
        <div><b>{lost}</b><span>мес. потеряно</span></div>
        {pts !== undefined ? <div><b>{pts > 0 ? '+' : ''}{pts}</b><span>баллов за кейс</span></div>
          : <div><b>{kinds.filter((k) => k === 'harm').length}</b><span>шагов во вред</span></div>}
      </div>
    </aside>
  );
}

function Feedback({ a, label }: { a: { k: Kind; m: number; f: string; s: string; choice: number; pts?: number }; label?: string }) {
  const k = KIND[a.k];
  return (
    <div className="bc-fb" style={{ ['--k' as string]: k.c }}>
      <span className="bc-tag">{label ?? `Вариант ${LET[a.choice]}`}: {k.t}{a.m ? ` · −${a.m} мес.` : ''}{a.pts !== undefined ? ` · ${a.pts + 2 > 0 ? '+' : ''}${a.pts + 2} баллов` : ''}</span>
      <p>{a.f}</p>
      {a.s && <p className="small muted">{a.s}</p>}
    </div>
  );
}

function Ending({ name, v, text, path, onReplay, extra }: { name: string; v: 'good' | 'mid' | 'bad'; text: string; path: { at: string; t: string; k: Kind; m: number; choice: number }[]; onReplay?: () => void; extra?: React.ReactNode }) {
  return (
    <div>
      <div className="bc-who"><b>{name}</b><span>итог</span></div>
      <h2 style={{ margin: '8px 0 10px' }}><span className="bc-verdict" style={{ background: VCOL[v] }}>{VERDICT[v]}</span></h2>
      <div className="bc-sit">{text}</div>
      {extra}
      <ol className="bc-path">{path.map((p, i) => (
        <li key={i}><span className="bc-dot" style={{ background: KIND[p.k].c }} /><span><b>{p.at}, {LET[p.choice]}:</b> {p.t} <i className="muted">{KIND[p.k].t.toLowerCase()}{p.m ? `, −${p.m} мес.` : ''}</i></span></li>
      ))}</ol>
      <div className="row" style={{ marginTop: 14 }}>
        <Link className="btn ghost" href="/cases">Все кейсы</Link>
        {onReplay && <button className="btn ghost" onClick={onReplay}>Пройти ещё раз (тренировка, без баллов)</button>}
      </div>
      <p className="small muted">Обсудите с залом: какой один шаг сильнее всего изменил судьбу ребёнка?</p>
    </div>
  );
}

/** Тренировочный проход по полному кейсу без сохранения (тренер или повтор после завершения). */
function Practice({ c, onExit }: { c: FullCase; onExit?: () => void }) {
  const [picks, setPicks] = useState<number[]>([]);
  const [pending, setPending] = useState<number | null>(null);
  const n = c.steps.length;
  const kinds = picks.map((p, i) => c.steps[i].o[p].k);
  const shownKinds = pending !== null ? [...kinds, c.steps[picks.length].o[pending].k] : kinds;
  const lost = picks.reduce((a, p, i) => a + c.steps[i].o[p].m, 0) + (pending !== null ? c.steps[picks.length].o[pending].m : 0);
  const i = picks.length;
  let left: React.ReactNode;
  if (i >= n) {
    const v = verdict(kinds, n);
    left = <Ending name={c.name} v={v} text={c.end[v]} path={picks.map((p, j) => ({ at: c.steps[j].at, t: c.steps[j].o[p].t, k: c.steps[j].o[p].k, m: c.steps[j].o[p].m, choice: p }))}
      onReplay={() => { setPicks([]); setPending(null); }} extra={onExit ? <button className="btn ghost" style={{ marginTop: 10 }} onClick={onExit}>Вернуться к своему результату</button> : null} />;
  } else {
    const st = c.steps[i], prev = i ? c.steps[i - 1].o[picks[i - 1]] : null;
    left = (
      <div>
        <div className="bc-who"><b>{c.name}, {c.age}</b><span className="bc-step">Шаг {i + 1} из {n}</span><span>{st.at}</span><span className="badge">тренировка</span></div>
        <div className="bc-sit">{i === 0 && <span className="bc-then">{c.intro}</span>}{prev?.then && <span className="bc-then">{prev.then}</span>}{st.sit}</div>
        <p className="bc-q">{st.q}</p>
        <div className="bc-opts">{st.o.map((o, j) => (
          <button key={j} className={'bc-opt' + (pending === j ? ' pick' : '')} style={pending === j ? { ['--k' as string]: KIND[o.k].c } : undefined} disabled={pending !== null} onClick={() => setPending(j)}>
            <span className="l">{LET[j]}</span><span>{o.t}</span></button>
        ))}</div>
        {pending !== null && <>
          <Feedback a={{ ...st.o[pending], choice: pending }} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => { setPicks([...picks, pending]); setPending(null); }}>Дальше</button>
            <button className="btn ghost" onClick={() => setPending(null)}>Выбрать иначе</button>
          </div>
        </>}
      </div>
    );
  }
  return <div className="bc-main"><div>{left}</div><Side name={c.name} labels={c.steps.map((s) => s.at)} kinds={shownKinds} steps={n} lost={lost} /></div>;
}

export function CaseGame({ id }: { id: string }) {
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<number | null>(null); // шаг, разбор которого сейчас на экране
  const [practice, setPractice] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/cases?case=${id}`, { cache: 'no-store' });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json();
      if (!r.ok) setErr(j.error || 'Ошибка'); else { setS(j); setErr(''); }
    } catch { setErr('Нет связи, страница переподключится'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  // Пока кейс закрыт, проверяем каждые 5 секунд: откроется сам.
  useEffect(() => {
    if (!s || s.open || s.full) return;
    const t = setInterval(load, 5000); return () => clearInterval(t);
  }, [s, load]);

  async function answer(choice: number) {
    if (!s?.current || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/cases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ case: id, step: s.current.step, choice }) });
      const j = await r.json();
      if (!r.ok) setErr(j.error || 'Не получилось отправить'); else { setShown(s.current.step); setS(j); }
    } catch { setErr('Нет связи, попробуйте ещё раз'); }
    setBusy(false);
  }

  if (!s) return <div className="card muted">{err || 'Загружаем кейс…'}</div>;
  const trainerView = !!s.full && !s.ending; // тренер: полный кейс без сохранения
  if (trainerView || practice) return <Practice c={s.full!} onExit={practice ? () => setPractice(false) : undefined} />;
  if (!s.open && s.answered.length === 0) {
    return <div className="card" style={{ textAlign: 'center', padding: 40 }}><div style={{ fontSize: 40 }}>⏳</div><h2>{s.name}, {s.age}</h2><p className="muted">Тренер ещё не открыл этот кейс. Страница обновится сама.</p><Link href="/cases">Все кейсы</Link></div>;
  }

  const kinds = s.answered.map((a) => a.k);
  const lost = s.answered.reduce((x, a) => x + a.m, 0);
  const pts = s.answered.reduce((x, a) => x + a.pts + 2, 0);
  const last = shown !== null ? s.answered.find((a) => a.step === shown) : null;
  let left: React.ReactNode;

  if (last) {
    // Разбор только что сделанного выбора
    const stepLabel = s.labels[last.step - 1];
    left = (
      <div>
        <div className="bc-who"><b>{s.name}, {s.age}</b><span className="bc-step">Шаг {last.step} из {s.steps}</span><span>{stepLabel}</span></div>
        <Feedback a={last} label={`Ваш выбор ${LET[last.choice]}`} />
        {last.then && <div className="bc-sit" style={{ marginTop: 12 }}><span className="bc-then">Что произошло дальше</span>{last.then}</div>}
        <div className="row" style={{ marginTop: 12 }}><button className="btn" onClick={() => setShown(null)}>{s.ending ? 'Итог кейса' : 'Дальше'}</button></div>
        <p className="small muted">Ответ сохранён, изменить его нельзя.</p>
      </div>
    );
  } else if (s.ending && s.full) {
    const full = s.full;
    left = <Ending name={s.name} v={s.ending.verdict} text={s.ending.text}
      path={s.answered.map((a) => ({ at: s.labels[a.step - 1], t: full.steps[a.step - 1].o[a.choice].t, k: a.k, m: a.m, choice: a.choice }))}
      onReplay={() => setPractice(true)}
      extra={<p className="small">Баллы за кейс: <b>{pts > 0 ? '+' : ''}{pts}</b> · верных шагов {s.ending.up} из {s.steps} · потеряно месяцев развития: {s.ending.lost}. Итог сохранён в личном кабинете.</p>} />;
  } else if (s.current) {
    const cur = s.current, prev = s.answered[s.answered.length - 1];
    left = (
      <div>
        <div className="bc-who"><b>{s.name}, {s.age}</b><span className="bc-step">Шаг {cur.step} из {s.steps}</span><span>{cur.at}</span></div>
        <div className="bc-sit">{cur.step === 1 && <span className="bc-then">{s.intro}</span>}{prev?.then && <span className="bc-then">После вашего прошлого решения: {prev.then}</span>}{cur.sit}</div>
        <p className="bc-q">{cur.q}</p>
        {!s.open && <div className="err">Тренер закрыл кейс: продолжить можно, когда он откроет его снова.</div>}
        <div className="bc-opts">{cur.options.map((o, j) => (
          <button key={j} className="bc-opt" disabled={busy || !s.open} onClick={() => answer(j)}><span className="l">{LET[j]}</span><span>{o}</span></button>
        ))}</div>
        <p className="small muted">Ответ засчитывается с первого нажатия: подумайте и обсудите за столом до выбора.</p>
      </div>
    );
  }
  return (
    <>
      {err && <div className="err">{err}</div>}
      <div className="bc-main"><div>{left}</div><Side name={s.name} labels={s.labels} kinds={kinds} steps={s.steps} lost={lost} pts={pts} /></div>
    </>
  );
}

// ——— Сводка группы: проектор и пульт ———

type Stat = {
  members: number;
  cases: { id: string; name: string; age: string; open: boolean; started: number; finished: number; outcomes: { good: number; mid: number; bad: number };
    steps: { at: string; q: string; options: string[]; kinds: Kind[]; counts: number[]; total: number }[] }[];
};

function useStats(groupId: number, ms: number) {
  const [d, setD] = useState<Stat | null>(null);
  const load = useCallback(async () => {
    try { const r = await fetch(`/api/cases/screen?g=${groupId}`, { cache: 'no-store' }); if (r.ok) setD(await r.json()); } catch { /* повторим */ }
  }, [groupId]);
  useEffect(() => {
    load(); const t = setInterval(() => { if (!document.hidden) load(); }, ms);
    return () => clearInterval(t);
  }, [load, ms]);
  return { d, load };
}

function StepBars({ st, big }: { st: Stat['cases'][number]['steps'][number]; big?: boolean }) {
  const tot = Math.max(1, st.total);
  return (
    <div className="bc-stack" style={{ height: big ? 34 : 14 }} title={st.q}>
      {st.counts.map((c, i) => c ? <span key={i} style={{ width: (c / tot) * 100 + '%', background: KIND[st.kinds[i]].c }}>{big && c / tot >= 0.12 ? `${LET[i]} ${Math.round((c / tot) * 100)}%` : ''}</span> : null)}
    </div>
  );
}

export function CasesScreen({ groupId }: { groupId: number }) {
  const { d } = useStats(groupId, 3000);
  const list = d?.cases.filter((c) => c.open || c.started) ?? [];
  return (
    <div className="screen">
      <div className="kicker">Кейсы с развилками · каждый проходит сам на телефоне: «Кейсы» в меню</div>
      <h1 style={{ marginBottom: 18 }}>Как идёт группа</h1>
      {list.length === 0 && <p style={{ fontSize: '1.5rem', opacity: .8 }}>Кейсы пока не открыты. Откройте кейс в пульте.</p>}
      <div className="bc-screen">
        {list.map((c) => (
          <div key={c.id} className="bc-scard">
            <div className="row between"><h2 style={{ margin: 0 }}>{c.name}, {c.age}</h2><span style={{ opacity: .75 }}>{c.open ? 'открыт' : 'закрыт'}</span></div>
            <p style={{ fontSize: '1.3rem', margin: '6px 0 12px' }}>Начали <b>{c.started}</b> из {d?.members ?? 0} · закончили <b>{c.finished}</b></p>
            {c.steps.map((st, i) => (
              <div key={i} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: '1.05rem', opacity: .85, marginBottom: 4 }}>Шаг {i + 1}, {st.at} · ответили {st.total}</div>
                <StepBars st={st} big />
              </div>
            ))}
            {c.finished > 0 && (
              <div className="bc-outs">
                <span style={{ background: 'var(--k-up)' }}>Хороший {c.outcomes.good}</span>
                <span style={{ background: 'var(--k-slow)' }}>Средний {c.outcomes.mid}</span>
                <span style={{ background: 'var(--k-harm)' }}>Тяжёлый {c.outcomes.bad}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="bc-legend" style={{ fontSize: '1.1rem', marginTop: 16 }}><span><i style={{ background: 'var(--k-up)' }} />ускорили</span><span><i style={{ background: 'var(--k-slow)' }} />замедлили</span><span><i style={{ background: 'var(--k-harm)' }} />навредили</span></div>
    </div>
  );
}

export function CasesMonitor({ groupId }: { groupId: number }) {
  const { d, load } = useStats(groupId, 4000);
  if (!d) return <p className="muted small">Загружаем…</p>;
  return (
    <>{d.cases.map((c) => (
      <div key={c.id} className="card" style={{ padding: 14, borderColor: c.open ? 'var(--brand)' : undefined, borderWidth: c.open ? 2 : 1 }}>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <b>{c.name}, {c.age}</b> {c.open ? <span className="badge ok">открыт</span> : <span className="badge">закрыт</span>}
            <div className="small muted">Начали {c.started} из {d.members} · закончили {c.finished}{c.finished ? ` · исходы: хороший ${c.outcomes.good}, средний ${c.outcomes.mid}, тяжёлый ${c.outcomes.bad}` : ''}</div>
          </div>
          <form action={async (fd) => { await toggleCase(fd); await load(); }}>
            <input type="hidden" name="group_id" value={groupId} /><input type="hidden" name="case_id" value={c.id} />
            <input type="hidden" name="op" value={c.open ? 'close' : 'open'} />
            <button className={'btn sm' + (c.open ? ' ghost' : '')}>{c.open ? 'Закрыть' : '▶ Открыть для группы'}</button>
          </form>
        </div>
        {c.started > 0 && <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>{c.steps.map((st, i) => <StepBars key={i} st={st} />)}</div>}
      </div>
    ))}</>
  );
}
