import { MODULES } from '@/lib/content';
import { homeCourse, moduleDates } from '@/lib/data';
import { courseOf } from '@/lib/courses';
import { CenterMark, ProtocolArt } from '@/components/Brand';

// Оформление страниц входа и регистрации: слева фирменная панель, справа форма.
// module: модуль группы из ссылки регистрации; без него показывается курс главной страницы.
export async function AuthShell({ children, module }: { children: React.ReactNode; module?: number | null }) {
  let title = '';
  let when = '';
  try {
    const course = module ? courseOf(module) : await homeCourse();
    const first = module && MODULES[module] ? module : course.modules[0];
    const dates = await moduleDates();
    title = course.title;
    when = `${dates[first]}, ${course.city}`;
  } catch {
    title = 'Тренинги Академии INSIGHT';
  }
  return (
    <main className="auth">
      <aside className="auth-side">
        <CenterMark light />
        <div className="auth-title">{title}</div>
        {when && <p>{when}</p>}
        <div className="auth-art" aria-hidden="true"><ProtocolArt /></div>
      </aside>
      <div className="auth-main">{children}</div>
    </main>
  );
}
