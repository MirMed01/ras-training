import Link from 'next/link';
import { requireTrainer } from '@/lib/auth';
import { COURSE_LIST } from '@/lib/courses';
import { APP_STATUS, appsDb, catalog, FUTURE, MODULE_CHOICE, needsDoctor, STATUS_LABEL, targetTitle, type Application } from '@/lib/catalog';
import { deleteApplication, saveCatalog, updateApplication } from '@/lib/apply';
import { ConfirmButton } from '@/components/ConfirmButton';

const fmt = (d: Date) => new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Dushanbe', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

// Заявки на участие с главной страницы и статус курсов в каталоге главной.
export default async function Applications({ searchParams }: { searchParams: Promise<{ course?: string; status?: string }> }) {
  await requireTrainer();
  const sp = await searchParams;
  const sql = await appsDb();
  const { status } = await catalog();
  const targets = [...COURSE_LIST.map((c) => c.id as string), FUTURE];
  const course = sp.course && targets.includes(sp.course) ? sp.course : '';
  const st = sp.status && sp.status in APP_STATUS ? sp.status : '';
  const counts = await sql<{ course: string; n: number; fresh: number }[]>`select course, count(*)::int as n,
    count(*) filter (where status = 'new')::int as fresh from applications group by course`;
  const rows = await sql<Application[]>`select * from applications
    where (${course} = '' or course = ${course}) and (${st} = '' or status = ${st})
    order by (status = 'new') desc, created_at desc limit 500`;
  const total = counts.reduce((a, c) => a + c.n, 0);
  const q = (c: string, s: string) => {
    const p = new URLSearchParams();
    if (c) p.set('course', c);
    if (s) p.set('status', s);
    const t = p.toString();
    return `/admin/applications${t ? `?${t}` : ''}`;
  };

  return (
    <main className="wrap">
      <p className="small"><Link href="/admin">← Кабинет тренера</Link></p>
      <div className="row between"><h1>Заявки на тренинги</h1>
        <a className="btn ghost sm" href={`/api/applications${course ? `?course=${course}` : ''}`}>Скачать CSV</a></div>

      <div className="chips">
        <Link className={`chip${!course ? ' on' : ''}`} href={q('', st)}>Все · {total}</Link>
        {targets.map((t) => {
          const c = counts.find((x) => x.course === t);
          return (
            <Link key={t} className={`chip${course === t ? ' on' : ''}`} href={q(t, st)}>
              {targetTitle(t)} · {c?.n ?? 0}{c?.fresh ? <b> (+{c.fresh} новых)</b> : null}
            </Link>
          );
        })}
      </div>
      <div className="chips">
        <Link className={`chip sm${!st ? ' on' : ''}`} href={q(course, '')}>Любой статус</Link>
        {Object.entries(APP_STATUS).map(([k, v]) => <Link key={k} className={`chip sm${st === k ? ' on' : ''}`} href={q(course, k)}>{v}</Link>)}
      </div>

      {rows.length === 0 ? (
        <div className="card"><p className="muted">Заявок пока нет. Форма записи находится внизу главной страницы, у предстоящих тренингов.</p></div>
      ) : (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Когда</th><th>Участник</th><th>Тренинг</th><th>Комментарий</th><th>Статус и заметка</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="small">{fmt(r.created_at)}{+new Date(r.updated_at) - +new Date(r.created_at) > 60000 && <div className="muted">обновл. {fmt(r.updated_at)}</div>}</td>
                  <td>
                    <b>{r.full_name}</b>
                    <div className="small"><a href={`tel:+${r.phone}`}>+{r.phone}</a> · <a href={`https://wa.me/${r.phone}`} target="_blank" rel="noreferrer">WhatsApp</a></div>
                    <div className="small muted">{[r.profession, r.workplace, r.city].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="small">{targetTitle(r.course)}{r.course !== FUTURE && <div className="muted">{MODULE_CHOICE[r.modules] ?? r.modules}</div>}
                    {needsDoctor(r.course, r.modules) && r.profession !== 'врач' && <div><span className="badge bad">не врач, а модуль для врачей</span></div>}</td>
                  <td className="small" style={{ maxWidth: 260, whiteSpace: 'pre-wrap' }}>{r.comment}</td>
                  <td>
                    <form action={updateApplication} className="app-st">
                      <input type="hidden" name="id" value={r.id} />
                      <select name="status" defaultValue={r.status} aria-label="Статус">
                        {Object.entries(APP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <input type="text" name="note" defaultValue={r.note ?? ''} placeholder="Заметка" maxLength={300} aria-label="Заметка" />
                      <button className="btn sm">Сохранить</button>
                    </form>
                  </td>
                  <td>
                    <form action={deleteApplication}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton className="btn ghost sm" text={`Удалить заявку ${r.full_name}?`}>Удалить</ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="card" open={false}>
        <summary><b>Каталог на главной</b> <span className="muted small">· что показывать как «Скоро» и как прошедшее</span></summary>
        <form action={saveCatalog}>
          <p className="small muted">«Скоро» открывает запись на курс. «Прошёл» оставляет курс на главной как информацию, его страница и кабинеты участников работают как прежде. Дата модулей задаётся в кабинете тренера, раздел «Курсы и даты».</p>
          {COURSE_LIST.map((c) => (
            <div key={c.id}>
              <label htmlFor={`status_${c.id}`}>{c.title}</label>
              <select id={`status_${c.id}`} name={`status_${c.id}`} defaultValue={status[c.id]}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))}
          <button className="btn sm" style={{ marginTop: 12 }}>Сохранить</button>
        </form>
      </details>
    </main>
  );
}
