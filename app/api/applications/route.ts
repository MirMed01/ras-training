import { currentUser } from '@/lib/auth';
import { APP_STATUS, appsDb, FUTURE, MODULE_CHOICE, targetTitle, type Application } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

function cell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // защита от формул в Excel
  return '"' + s.replace(/"/g, '""') + '"';
}

// Заявки в CSV для Excel (разделитель «;», UTF-8 с BOM).
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || u.role !== 'trainer') return new Response('Нет доступа', { status: 401 });
  const course = new URL(req.url).searchParams.get('course') ?? '';
  const sql = await appsDb();
  const rows = await sql<Application[]>`select * from applications where (${course} = '' or course = ${course}) order by created_at`;
  const head = ['№', 'Дата заявки', 'Тренинг', 'Модули', 'ФИО', 'Телефон', 'Профессия', 'Место работы', 'Город', 'Комментарий', 'Статус', 'Заметка'];
  const lines = [head.map(cell).join(';')];
  rows.forEach((r, i) => {
    lines.push([
      i + 1, new Date(r.created_at).toLocaleString('ru-RU', { timeZone: 'Asia/Dushanbe' }), targetTitle(r.course),
      r.course === FUTURE ? '' : (MODULE_CHOICE[r.modules] ?? r.modules), r.full_name, r.phone, r.profession, r.workplace, r.city, r.comment,
      APP_STATUS[r.status] ?? r.status, r.note,
    ].map(cell).join(';'));
  });
  return new Response('\ufeff' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="applications${course ? '-' + course : ''}.csv"`,
    },
  });
}
