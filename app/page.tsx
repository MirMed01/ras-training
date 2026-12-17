import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { MODULES } from '@/lib/content';
import { moduleDates } from '@/lib/data';
import { isCourseId, type Course } from '@/lib/courses';
import { AUTHOR, catalog, FUTURE, PAST_NOTES } from '@/lib/catalog';
import { CenterMark } from '@/components/Brand';
import { ApplyForm, type ApplyOption } from '@/components/ApplyForm';

const stripNo = (name: string) => name.replace(/^Модуль \d+\.\s*/, '');

function applyOption(c: Course): ApplyOption {
  const mods = c.modules.map((m, i) => ({
    key: `m${i + 1}`,
    label: `Только модуль ${i + 1}: ${stripNo(MODULES[m].name)}${MODULES[m].medOnly ? ' (для врачей)' : ''}`,
    medOnly: !!MODULES[m].medOnly,
  }));
  return {
    value: c.id,
    title: c.title,
    modules: c.modules.length > 1 ? [{ key: 'all', label: 'Оба модуля', medOnly: mods.some((m) => m.medOnly) }, ...mods] : [],
  };
}

// Главная платформы: тренинги Академии INSIGHT и авторские тренинги М. М. Миршарофова.
// Предстоящие курсы с записью, прошедшие как история. Страница курса: /course/<id>.
export default async function Home({ searchParams }: { searchParams: Promise<{ course?: string; apply?: string }> }) {
  const sp = await searchParams;
  if (isCourseId(sp.course)) redirect(`/course/${sp.course}`); // старые ссылки вида /?course=adhd
  let user = null;
  try { user = await currentUser(); } catch { user = null; }
  const { upcoming, past } = await catalog();
  const dates = await moduleDates();
  const sql = await db();
  const counts = new Map<string, number>();
  for (const c of past) {
    const [{ n }] = await sql`select count(*)::int as n from users u join groups g on g.id = u.group_id
      where u.role = 'participant' and g.module in ${sql(c.modules)}`;
    counts.set(c.id, n);
  }
  const options: ApplyOption[] = [...upcoming.map(applyOption), { value: FUTURE, title: 'Сообщить о новых тренингах Академии', modules: [] }];
  const initial = sp.apply && options.some((o) => o.value === sp.apply) ? sp.apply : options[0].value;
  const next = upcoming[0];

  return (
    <main className="lp">
      {user && (
        <div className="hub-me">
          <div className="lp-in">
            Вы вошли как <b>{user.full_name}</b>.{' '}
            <Link href={user.role === 'trainer' ? '/admin' : '/me'}>{user.role === 'trainer' ? 'Кабинет тренера' : 'Перейти в кабинет'} →</Link>
          </div>
        </div>
      )}

      <section className="lp-hero">
        <div className="lp-hero-in">
          <div className="lp-hero-text">
            <CenterMark light />
            <h1 className="hub-h1">Тренинги для специалистов ментального здоровья</h1>
            <p className="lp-lead">
              Платформа Академии INSIGHT и авторских тренингов врача-психиатра {AUTHOR.nameGen}.
              Очные практические дни для врачей, психологов и педагогов: разбор критериев, инструменты оценки,
              сложные клинические случаи, интерактив с телефона и именной сертификат.
            </p>
            <div className="lp-cta">
              <Link className="btn lp-btn-main" href="#apply">Записаться на тренинг</Link>
              <Link className="btn lp-btn-alt" href="/login">Войти в кабинет</Link>
            </div>
            <p className="lp-hint">Уже в зале? <Link href="/join" style={{ color: 'inherit' }}>Зарегистрируйтесь по коду группы</Link> или отсканируйте QR-код на экране.</p>
          </div>
          {next && (
            <div className="hub-next">
              <span className="lp-tag">Скоро · идёт запись</span>
              <h2>{next.title}</h2>
              <ul>
                {next.modules.map((m, i) => (
                  <li key={m}>
                    <b>Модуль {i + 1}.</b> {stripNo(MODULES[m].name)}
                    <small>{dates[m]}{MODULES[m].medOnly ? ' · только для врачей' : ''}</small>
                  </li>
                ))}
              </ul>
              <p className="small">{next.city}, очно, 10:00–15:00 · ведёт {next.speakers.map((s) => s.name).join(', ')}</p>
              <div className="hub-next-cta">
                <Link className="btn lp-btn-main" href={`/?apply=${next.id}#apply`}>Записаться</Link>
                <Link href={`/course/${next.id}`}>Программа →</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {upcoming.length > 0 && (
        <section className="lp-sec">
          <div className="lp-in">
            <h2>Скоро</h2>
            <div className="hub-cards">
              {upcoming.map((c) => (
                <article key={c.id} className="hub-card">
                  <span className="lp-tag">Запись открыта</span>
                  <h3>{c.title}</h3>
                  <p className="muted">{c.lead}</p>
                  <ol className="hub-mods">
                    {c.modules.map((m, i) => (
                      <li key={m}>
                        <div><b>Модуль {i + 1}. {stripNo(MODULES[m].name)}</b>{MODULES[m].medOnly && <span className="hub-med">для врачей</span>}</div>
                        <time>{dates[m]}</time>
                        <ul>{MODULES[m].topics.map((t) => <li key={t}>{t}</li>)}</ul>
                      </li>
                    ))}
                  </ol>
                  <p className="small muted">{c.city}, очно, 10:00–15:00. {c.speakers.length > 1 ? 'Спикеры' : 'Спикер'}: {c.speakers.map((s) => `${s.name}, ${s.role.toLowerCase()}`).join('; ')}.</p>
                  <div className="hub-card-cta">
                    <Link className="btn" href={`/?apply=${c.id}#apply`}>Записаться</Link>
                    <Link className="btn ghost" href={`/course/${c.id}`}>Программа и спикеры</Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="lp-sec lp-alt">
        <div className="lp-in">
          <h2>Как проходят тренинги</h2>
          <div className="lp-feats">
            <div><b>Очно и практично</b><span>Один день с 10:00 до 15:00: короткие блоки теории, разбор случаев, работа в малых группах.</span></div>
            <div><b>Тест до и после</b><span>Утром фиксируете исходный уровень, вечером видите прирост по каждому вопросу.</span></div>
            <div><b>Интерактив с телефона</b><span>«Миф или факт», голосования и вопросы спикеру, результаты зала сразу на экране.</span></div>
            <div><b>Кейсы с развилками</b><span>Ведёте пациента шаг за шагом и видите последствия каждого решения.</span></div>
            <div><b>Рабочая тетрадь</b><span>Задания по ходу дня, тренер проверяет их и даёт обратную связь.</span></div>
            <div><b>Материалы и сертификат</b><span>Шпаргалки остаются в кабинете, именной сертификат открывается после итогового теста.</span></div>
          </div>
        </div>
      </section>

      {past.length > 0 && (
        <section className="lp-sec">
          <div className="lp-in">
            <h2>Прошедшие тренинги</h2>
            <div className="hub-past">
              {past.map((c) => (
                <article key={c.id} className="hub-past-item">
                  <div className="hub-past-when">
                    {c.modules.map((m) => <time key={m}>{dates[m]}</time>)}
                    <span>{c.city}</span>
                  </div>
                  <div>
                    <span className="lp-tag past">Прошёл</span>
                    <h3>{c.title}</h3>
                    {PAST_NOTES[c.id] && <p>{PAST_NOTES[c.id]}</p>}
                    <ul className="hub-past-facts">
                      {c.modules.map((m, i) => <li key={m}>Модуль {i + 1}: {stripNo(MODULES[m].name)}{MODULES[m].medOnly ? ' (для врачей)' : ''}</li>)}
                      <li>{c.speakers.length > 1 ? 'Спикеры' : 'Спикер'}: {c.speakers.map((s) => s.name).join(', ')}{c.coordinator ? `; организатор ${c.coordinator}` : ''}</li>
                      {(counts.get(c.id) ?? 0) > 0 && <li>Участников на платформе: {counts.get(c.id)}</li>}
                    </ul>
                    <p className="small"><Link href={`/course/${c.id}`}>Программа тренинга →</Link> · <Link href="/login">Кабинет участника</Link></p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="lp-sec lp-alt">
        <div className="lp-in hub-author">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={AUTHOR.photo} alt={AUTHOR.name} width={186} height={293} loading="lazy" />
          <div>
            <p className="hub-kicker">Автор и ведущий</p>
            <h2>{AUTHOR.name}</h2>
            <p className="hub-role">{AUTHOR.role}</p>
            <ul className="hub-facts">{AUTHOR.facts.map((f) => <li key={f}>{f}</li>)}</ul>
            <p>Ведёт тренинги Академии INSIGHT по диагностике и ведению расстройств нейроразвития. Программы построены
              на критериях DSM-5-TR и МКБ-11 и на разборе реальных клинических ситуаций, с которыми специалисты сталкиваются на приёме.</p>
            <p className="muted">Эта платформа служит и площадкой Академии, и личной площадкой авторских тренингов: здесь проходят
              тесты, интерактив и хранятся материалы всех курсов.</p>
            <p className="hub-links">{AUTHOR.links.filter((l) => l.href).map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>
            ))}</p>
          </div>
        </div>
      </section>

      <section className="lp-sec">
        <div className="lp-in lp-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lp-team" src="/team.jpg" alt="Команда центра INSIGHT" width={640} height={640} loading="lazy" />
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mhc.jpg" alt="INSIGHT Mental Health Center" width={96} height={96} className="lp-mhc" />
            <h2>Академия INSIGHT</h2>
            <p>Образовательное направление центра ментального здоровья INSIGHT в Душанбе. Академия проводит очные
              тренинги для врачей, психологов, педагогов и других специалистов, которые работают с детьми и взрослыми.</p>
          </div>
        </div>
      </section>

      <section className="lp-sec lp-alt" id="apply">
        <div className="lp-in hub-apply">
          <div>
            <h2>Запись на тренинг</h2>
            <ol className="hub-steps">
              <li><b>Оставьте заявку.</b> Это не оплата и ни к чему не обязывает.</li>
              <li><b>Мы свяжемся с вами</b>, когда будут утверждены дата и место, и подтвердим участие.</li>
              <li><b>В день тренинга</b> получите код группы и зарегистрируетесь на платформе за минуту.</li>
            </ol>
            <p className="small muted">Число мест в зале ограничено. При совпадении номера телефона заявка обновится, дубликата не будет.</p>
          </div>
          <div className="card hub-apply-card">
            <ApplyForm options={options} initial={initial} />
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-in">
          <CenterMark />
          <span>Тренинги Академии INSIGHT и {AUTHOR.nameGen}, Душанбе</span>
          <Link href="/privacy">Обработка персональных данных</Link>
        </div>
      </footer>
    </main>
  );
}
