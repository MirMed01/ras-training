import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MODULES, SEED_MATERIALS } from '@/lib/content';
import { moduleDates } from '@/lib/data';
import { COURSES, isCourseId } from '@/lib/courses';
import { courseStatuses } from '@/lib/catalog';
import { CenterMark, ProtocolArt } from '@/components/Brand';

// Программа дня берётся из того же текста, что и материал «Программа дня».
function program(module: number) {
  const body = SEED_MATERIALS.find((m) => m.module === module && m.title.startsWith('Программа'))?.body ?? '';
  return body.split('\n').map((l) => {
    const m = l.match(/^(\d{1,2}:\d{2})–(\d{1,2}:\d{2})\s+(.*)$/);
    if (!m) return null;
    const who = m[3].match(/\(([^)]+)\)\s*$/);
    const title = who ? m[3].slice(0, who.index).trim() : m[3];
    const pause = /брейк|Обед/i.test(title);
    return { from: m[1], to: m[2], title, who: who?.[1] ?? '', pause };
  }).filter((x): x is NonNullable<typeof x> => !!x);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const id = (await params).id;
  return { title: isCourseId(id) ? `${COURSES[id].title} · Академия INSIGHT` : 'Тренинги Академии INSIGHT' };
}

// Страница одного курса: программа, модули, спикеры. Прошедший курс остаётся как информация
// и вход в кабинет для участников; на предстоящий ведёт запись с главной.
export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!isCourseId(id)) notFound();
  const status = (await courseStatuses())[id];
  if (status === 'hidden') notFound();
  const past = status === 'past';
  const course = COURSES[id];
  const EVENT = course;
  const dates = await moduleDates();
  const first = course.modules[0];
  const day = program(first);
  const m1 = { ...MODULES[first], date: dates[first] };
  const when = past ? course.modules.map((k) => dates[k]).join(' и ') : m1.date;

  return (
    <main className="lp">
      <section className="lp-hero">
        <div className="lp-hero-in">
          <div className="lp-hero-text">
            <CenterMark light />
            <p className="lp-crumb"><Link href="/">Все тренинги</Link> · <span className={`lp-tag${past ? ' past' : ''}`}>{past ? 'Тренинг прошёл' : 'Скоро'}</span></p>
            <h1>{EVENT.title}</h1>
            <p className="lp-lead">
              {course.lead}
            </p>
            <p className="lp-when">
              <strong>{when}</strong>, {EVENT.city}, 10:00–15:00
            </p>
            <div className="lp-cta">
              {past ? (<>
                <Link className="btn lp-btn-main" href="/login">Войти в кабинет участника</Link>
                <Link className="btn lp-btn-alt" href="/#apply">Записаться на новые тренинги</Link>
              </>) : (<>
                <Link className="btn lp-btn-main" href={`/?apply=${course.id}#apply`}>Записаться</Link>
                <Link className="btn lp-btn-alt" href="/login">Войти в кабинет</Link>
              </>)}
            </div>
            <p className="lp-hint">{past
              ? 'Материалы, результаты тестов и сертификаты остаются в кабинете участника.'
              : <>В день тренинга отсканируйте QR-код на экране в зале или <Link href="/join" style={{ color: 'inherit' }}>зарегистрируйтесь по коду группы</Link>.</>}</p>
          </div>
          <div className="lp-hero-art" aria-hidden="false"><ProtocolArt /></div>
        </div>
      </section>

      <section className="lp-sec">
        <div className="lp-in">
          <h2>{past ? 'Что участники делали на платформе' : 'Что вы будете делать на платформе'}</h2>
          <div className="lp-feats">
            <div><b>Входной и итоговый тест</b><span>Утром фиксируете исходный уровень, вечером видите свой прирост по каждому вопросу.</span></div>
            <div><b>«Миф или факт» и кейсы</b><span>Голосуете с телефона, результаты группы сразу появляются на экране в зале.</span></div>
            <div><b>Рабочая тетрадь</b><span>Сдаёте задания по ходу дня, тренер проверяет их и ставит баллы.</span></div>
            <div><b>Вопросы спикеру</b><span>Задаёте вопрос в любой момент и поддерживаете вопросы коллег.</span></div>
            <div><b>Материалы</b><span>Шпаргалки по критериям и инструментам остаются в кабинете после тренинга.</span></div>
            <div><b>Сертификат</b><span>Именной сертификат открывается после итогового теста и анкеты.</span></div>
          </div>
        </div>
      </section>

      <section className="lp-sec lp-alt">
        <div className="lp-in lp-two">
          <div>
            <h2>Программа: {MODULES[first].name.replace(/^Модуль \d+\.\s*/, '')}</h2>
            <p className="muted">{m1.date}. {m1.hours} академических часов.</p>
            <ol className="lp-day">
              {day.map((d) => (
                <li key={d.from} className={d.pause ? 'pause' : ''}>
                  <time>{d.from}</time>
                  <div><span>{d.title}</span>{d.who && <small>{d.who}</small>}</div>
                </li>
              ))}
            </ol>
          </div>
          <div className="lp-mods">
            {course.modules.map((k) => { const m = MODULES[k]; return (
              <article key={k} className={`lp-mod${k === first ? ' now' : ''}`}>
                <div className="lp-mod-date">{dates[k]}</div>
                <h3>{m.name}</h3>
                <ul>{m.topics.map((t) => <li key={t}>{t}</li>)}</ul>
                {m.medOnly && <p className="small muted">Только для медицинских работников.</p>}
              </article>
            ); })}
          </div>
        </div>
      </section>

      <section className="lp-sec">
        <div className="lp-in">
          <h2>{past ? 'Кто вёл тренинг' : 'Кто ведёт тренинг'}</h2>
          <div className="lp-speakers">
            {course.speakers.map((s) => (
              <figure key={s.name} className="lp-speaker">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.photo} alt={s.name} width={186} height={293} loading="lazy" />
                <figcaption><b>{s.name}</b><span>{s.role}</span><small>{s.part}</small></figcaption>
              </figure>
            ))}
          </div>
          {EVENT.coordinator && <p className="muted small lp-org">Организатор тренинга: {EVENT.coordinator}.</p>}
        </div>
      </section>

      <section className="lp-sec lp-alt">
        <div className="lp-in lp-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lp-team" src="/team.jpg" alt={`Команда центра ${EVENT.organizer}`} width={640} height={640} loading="lazy" />
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mhc.jpg" alt={`${EVENT.organizer} Mental Health Center`} width={96} height={96} className="lp-mhc" />
            <h2>Центр ментального здоровья {EVENT.organizer}</h2>
            <p>Тренинг проводит Академия {EVENT.organizer}, образовательное направление центра.
              {' '}{course.speakers.length > 1 ? 'Спикеры тренинга — врачи-психиатры.' : 'Спикер тренинга — врач-психиатр.'}</p>
            <p className="muted">После тренинга материалы, результаты тестов и сертификат остаются в вашем кабинете.</p>
          </div>
        </div>
      </section>

      <section className="lp-end">
        <div className="lp-in">
          {past ? (<>
            <h2>Хотите на следующий тренинг?</h2>
            <p>Оставьте заявку, и мы сообщим о новых датах и темах Академии.</p>
            <Link className="btn lp-btn-main" href="/#apply">Оставить заявку</Link>
          </>) : (<>
            <h2>Запись занимает минуту</h2>
            <p>Оставьте имя и телефон. Когда дата будет утверждена, мы свяжемся с вами и пришлём код группы.</p>
            <Link className="btn lp-btn-main" href={`/?apply=${course.id}#apply`}>Записаться</Link>
          </>)}
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-in">
          <CenterMark />
          <span>Тренинги Академии {EVENT.organizer}, {EVENT.city}</span>
          <Link href="/privacy">Обработка персональных данных</Link>
        </div>
      </footer>
    </main>
  );
}
