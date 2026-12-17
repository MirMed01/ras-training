import Link from 'next/link';
import { requireTrainer } from '@/lib/auth';
import { db, getSetting } from '@/lib/db';
import { regenerateTrainerCode, saveGroup, saveSchedule } from '@/lib/actions';
import { ModuleSelect } from '@/components/ModuleSelect';
import { COURSE_LIST, moduleLabel, TBA } from '@/lib/courses';
import { MODULES } from '@/lib/content';
import { homeCourse } from '@/lib/data';
import { baseUrl } from '@/lib/url';
import { ProfileForm } from '@/components/AuthForms';
import { appsDb } from '@/lib/catalog';

export default async function Admin() {
  const me = await requireTrainer();
  const sql = await db();
  const groups = await sql`select g.*,
      (select count(*)::int from users u where u.group_id = g.id and u.role = 'participant') as n,
      (select count(*)::int from attempts a join users u on u.id = a.user_id where u.group_id = g.id and a.kind = 'pre' and a.module = g.module) as npre,
      (select count(*)::int from attempts a join users u on u.id = a.user_id where u.group_id = g.id and a.kind = 'post' and a.module = g.module) as npost
    from groups g order by g.id`;
  const trainers = await sql`select full_name, phone from users where role = 'trainer' order by id`;
  const code = await getSetting('trainer_code');
  const base = await baseUrl();
  const dateRows = await sql<{ key: string; value: string }[]>`select key, value from settings where key like 'date_m%'`;
  const home = await homeCourse();
  // Счётчик заявок не должен ронять кабинет тренера, даже если таблица заявок недоступна.
  const apps = await appsDb()
    .then(async (q) => (await q<{ n: number; fresh: number }[]>`select count(*)::int as n, count(*) filter (where status = 'new')::int as fresh from applications`)[0])
    .catch((e) => { console.error('applications count', e); return { n: 0, fresh: 0 }; });
  return (
    <main className="wrap">
      <div className="row between"><h1>Кабинет тренера</h1><span className="muted small">{me.full_name}</span></div>
      <div className="grid" style={{ marginBottom: 16 }}>
        {groups.map((g) => (
          <Link className="tile" key={g.id} href={`/admin/group/${g.id}`}>
            <div className="t">{g.name}</div>
            <div className="s">{moduleLabel(g.module)} · код <b>{g.code}</b></div>
            <div className="s" style={{ marginTop: 6 }}>Участников: <b>{g.n}</b> · претест: {g.npre} · посттест: {g.npost}</div>
          </Link>
        ))}
      </div>
      <Link className="tile" href="/admin/applications" style={{ marginBottom: 16 }}>
        <div className="t">Заявки на тренинги {apps.fresh > 0 && <span className="badge">+{apps.fresh} новых</span>}</div>
        <div className="s">Всего заявок с главной страницы: <b>{apps.n}</b>. Здесь же каталог: какой курс «скоро», какой прошёл.</div>
      </Link>
      <details className="card">
        <summary><b>Создать группу</b></summary>
        <form action={saveGroup}>
          <label>Название</label><input type="text" name="name" required placeholder="Например, Модуль 1 · поток 2" />
          <label>Код для входа (латиница/цифры)</label><input type="text" name="code" required placeholder="ADHD1B" />
          <label>Модуль (определяет тест и интерактив)</label>
          <ModuleSelect />
          <button className="btn sm" style={{ marginTop: 12 }}>Создать</button>
        </form>
      </details>
      <details className="card">
        <summary><b>Курсы и даты</b> <span className="muted small">· вход по умолчанию: {home.title}</span></summary>
        <form action={saveSchedule}>
          <p className="small muted">Дата модуля попадает на главную, на страницы входа и в сертификат. Пустое поле: «{TBA}» (или дата из кода, если она там задана).</p>
          {COURSE_LIST.map((c) => (
            <fieldset key={c.id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '6px 12px 12px', margin: '10px 0' }}>
              <legend><b>{c.title}</b></legend>
              {c.modules.map((m) => (
                <div key={m}>
                  <label htmlFor={`date_m${m}`}>{moduleLabel(m)}: {MODULES[m]?.name}{MODULES[m]?.date ? ` (в коде: ${MODULES[m].date})` : ''}</label>
                  <input id={`date_m${m}`} type="text" name={`date_m${m}`} placeholder={MODULES[m]?.date || TBA}
                    defaultValue={dateRows.find((r) => r.key === `date_m${m}`)?.value ?? ''} />
                </div>
              ))}
            </fieldset>
          ))}
          <label htmlFor="home_course">Курс по умолчанию на страницах входа и регистрации без кода группы</label>
          <select id="home_course" name="home_course" defaultValue={home.id}>
            {COURSE_LIST.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <p className="small muted">Главная показывает все курсы (каталог настраивается в разделе <Link href="/admin/applications">Заявки</Link>). Страница курса: {COURSE_LIST.map((c) => `${base}/course/${c.id}`).join(' · ')}</p>
          <button className="btn sm" style={{ marginTop: 12 }}>Сохранить</button>
        </form>
      </details>
      <div className="card">
        <h3>Тренеры и доступ</h3>
        <p className="small">Код тренера: <b style={{ fontSize: '1.1rem' }}>{code}</b>. Другой тренер регистрируется на <span className="muted">{base}/join</span> и вводит этот код вместо кода группы.</p>
        <form action={regenerateTrainerCode}><button className="btn ghost sm">Сменить код тренера</button></form>
        <ul className="small" style={{ marginTop: 12 }}>{trainers.map((t) => <li key={t.phone}>{t.full_name} · {t.phone}</li>)}</ul>
      </div>
      <details className="card">
        <summary><b>Мой профиль и пароль</b> <span className="muted small">· {me.phone}</span></summary>
        <ProfileForm name={me.full_name} workplace={me.workplace ?? ''} hideBoard={!!me.hide_board} />
      </details>
      <p><Link href="/admin/content">Интерактив и материалы →</Link></p>
    </main>
  );
}
