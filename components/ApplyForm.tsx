'use client';

import { useActionState, useState } from 'react';
import { submitApplication } from '@/lib/apply';
import { PROFESSIONS } from '@/lib/content';

export type ApplyOption = {
  value: string;
  title: string;
  modules: { key: string; label: string; medOnly?: boolean }[]; // пусто, если выбирать модуль не нужно
};

export function ApplyForm({ options, initial }: { options: ApplyOption[]; initial: string }) {
  const [state, action, pending] = useActionState(submitApplication, undefined);
  const [course, setCourse] = useState(options.some((o) => o.value === initial) ? initial : options[0]?.value ?? '');
  const [modules, setModules] = useState('all');
  const [profession, setProfession] = useState('');
  const opt = options.find((o) => o.value === course);
  const medOnlyPicked = !!opt?.modules.find((m) => m.key === modules)?.medOnly;
  const medNote = medOnlyPicked && profession !== '' && profession !== 'врач';

  if (state?.ok) {
    return (
      <div className="apply-done" role="status">
        <b>Заявка отправлена</b>
        <p>{state.ok}</p>
      </div>
    );
  }

  return (
    <form action={action} className="apply-form">
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      <label htmlFor="ap-course">Тренинг</label>
      <select id="ap-course" name="course" value={course} onChange={(e) => { setCourse(e.target.value); setModules('all'); }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.title}</option>)}
      </select>
      {opt && opt.modules.length > 1 && (<>
        <label htmlFor="ap-modules">Модули</label>
        <select id="ap-modules" name="modules" value={modules} onChange={(e) => setModules(e.target.value)}>
          {opt.modules.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      </>)}
      <div className="apply-two">
        <div>
          <label htmlFor="ap-name">Фамилия и имя</label>
          <input id="ap-name" name="full_name" type="text" autoComplete="name" required placeholder="Каримова Нигора" />
        </div>
        <div>
          <label htmlFor="ap-phone">Телефон (WhatsApp, Telegram)</label>
          <input id="ap-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="+992 90 123 45 67" />
        </div>
        <div>
          <label htmlFor="ap-prof">Профессия</label>
          <select id="ap-prof" name="profession" required value={profession} onChange={(e) => setProfession(e.target.value)}>
            <option value="" disabled>Выберите</option>
            {PROFESSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ap-city">Город <span className="muted">(необязательно)</span></label>
          <input id="ap-city" name="city" type="text" placeholder="Душанбе" />
        </div>
      </div>
      {medNote && <p className="small apply-warn">Этот модуль только для врачей. Если вы не врач, выберите другой модуль или напишите о себе в комментарии.</p>}
      <label htmlFor="ap-work">Место работы <span className="muted">(необязательно)</span></label>
      <input id="ap-work" name="workplace" type="text" placeholder="Например, городская детская поликлиника" />
      <label htmlFor="ap-comment">Комментарий <span className="muted">(необязательно)</span></label>
      <textarea id="ap-comment" name="comment" rows={3} maxLength={600} placeholder="Какие вопросы хотите разобрать, удобные дни" />
      <div className="apply-hp" aria-hidden="true">
        <label htmlFor="ap-site">Сайт</label>
        <input id="ap-site" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="check" style={{ marginTop: 14 }}>
        <input type="checkbox" name="consent" required />
        <span className="small">Согласен(на), чтобы Академия INSIGHT хранила эти данные и связалась со мной по поводу тренинга. <a href="/privacy" target="_blank">Подробнее</a></span>
      </label>
      <button className="btn lp-btn-main" style={{ marginTop: 16 }} disabled={pending}>{pending ? 'Отправляем…' : 'Записаться'}</button>
    </form>
  );
}
