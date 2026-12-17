'use server';

import { revalidatePath } from 'next/cache';
import { normPhone, requireTrainer } from './auth';
import { db } from './db';
import { PROFESSIONS } from './content';
import { COURSE_LIST, COURSES, isCourseId } from './courses';
import { APP_STATUS, appsDb, courseStatuses, isApplyTarget, MODULE_CHOICE, targetTitle } from './catalog';

export type ApplyState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max);

// Запись на тренинг с главной страницы. Без входа в аккаунт: заявку видит тренер в кабинете.
export async function submitApplication(_: ApplyState, fd: FormData): Promise<ApplyState> {
  if (str(fd, 'website')) return { ok: 'Спасибо! Заявка принята.' }; // ловушка для ботов
  const course = str(fd, 'course', 20);
  const full_name = str(fd, 'full_name', 120);
  const phone = normPhone(str(fd, 'phone', 40));
  const profession = str(fd, 'profession', 60);
  const workplace = str(fd, 'workplace', 160);
  const city = str(fd, 'city', 80);
  const comment = str(fd, 'comment', 600);
  let modules = str(fd, 'modules', 4);

  if (!isApplyTarget(course)) return { error: 'Выберите тренинг.' };
  if (isCourseId(course)) {
    const st = (await courseStatuses())[course];
    if (st !== 'upcoming') return { error: 'Запись на этот тренинг закрыта. Выберите «Новые тренинги Академии», и мы сообщим о следующем.' };
    if (COURSES[course].modules.length < 2) modules = 'all';
  } else {
    modules = 'all';
  }
  if (!(modules in MODULE_CHOICE)) modules = 'all';
  if (full_name.split(/\s+/).length < 2) return { error: 'Укажите фамилию и имя.' };
  if (phone.length < 9) return { error: 'Укажите номер телефона полностью, например +992 90 123 45 67.' };
  if (!PROFESSIONS.includes(profession)) return { error: 'Выберите профессию.' };
  if (!fd.get('consent')) return { error: 'Нужно согласие на обработку данных, чтобы мы могли связаться с вами.' };

  const sql = await appsDb();
  // Защита от потока ботов: не больше 60 новых заявок за 10 минут на всю платформу.
  const [{ n }] = await sql`select count(*)::int as n from applications where created_at > now() - interval '10 minutes'`;
  if (n >= 60) return { error: 'Сейчас слишком много заявок. Попробуйте через несколько минут.' };

  const [row] = await sql`insert into applications(course, modules, full_name, phone, profession, workplace, city, comment)
    values (${course}, ${modules}, ${full_name}, ${phone}, ${profession}, ${workplace || null}, ${city || null}, ${comment || null})
    on conflict (phone, course) do update set modules = excluded.modules, full_name = excluded.full_name,
      profession = excluded.profession, workplace = excluded.workplace, city = excluded.city,
      comment = excluded.comment, updated_at = now()
    returning (xmax = 0) as inserted`;
  revalidatePath('/admin/applications');
  const title = targetTitle(course);
  return row.inserted
    ? { ok: `Спасибо, ${full_name.split(/\s+/)[1] ?? full_name}! Заявка на «${title}» принята. Мы позвоним или напишем, когда будет известна дата.` }
    : { ok: `Заявка на «${title}» с этим номером уже была, мы обновили данные. Ждите звонка или сообщения.` };
}

export async function updateApplication(fd: FormData) {
  await requireTrainer();
  const id = Number(fd.get('id'));
  const status = str(fd, 'status', 20);
  const note = str(fd, 'note', 300);
  const sql = await appsDb();
  if (status in APP_STATUS) {
    await sql`update applications set status = ${status}, note = ${note || null}, updated_at = now() where id = ${id}`;
  }
  revalidatePath('/admin/applications');
}

export async function deleteApplication(fd: FormData) {
  await requireTrainer();
  const sql = await appsDb();
  await sql`delete from applications where id = ${Number(fd.get('id'))}`;
  revalidatePath('/admin/applications');
}

// Каталог на главной: статус каждого курса (скоро / прошёл / скрыт).
export async function saveCatalog(fd: FormData) {
  await requireTrainer();
  const sql = await db();
  for (const c of COURSE_LIST) {
    const v = str(fd, `status_${c.id}`, 20);
    if (v === 'upcoming' || v === 'past' || v === 'hidden') {
      await sql`insert into settings(key, value) values (${`status_${c.id}`}, ${v}) on conflict (key) do update set value = excluded.value`;
    }
  }
  revalidatePath('/', 'layout');
}
