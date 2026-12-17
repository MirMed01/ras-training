import './globals.css';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { currentUser, userGroup } from '@/lib/auth';
import { logout } from '@/lib/actions';
import { courseOf, hasBranch, type Course } from '@/lib/courses';
import { homeCourse } from '@/lib/data';

export const dynamic = 'force-dynamic';

// Курс для шапки и заголовка вкладки: у участника — курс его группы, иначе курс главной страницы.
async function currentCourse(): Promise<{ course: Course | null; module: number | null; participant: boolean }> {
  try {
    const user = await currentUser();
    if (user?.role === 'participant') {
      const g = await userGroup(user);
      if (g) return { course: courseOf(g.module), module: g.module, participant: true };
    }
    return { course: await homeCourse(), module: null, participant: false };
  } catch {
    return { course: null, module: null, participant: false };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { course } = await currentCourse();
  return {
    title: course?.title ?? 'Тренинги Академии INSIGHT',
    description: 'Учебная платформа тренинга: тесты, интерактив, материалы, сертификаты.',
    robots: { index: false, follow: false },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0c7053' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let user = null;
  try { user = await currentUser(); } catch { user = null; }
  const cc = await currentCourse();
  const showCases = cc.participant && cc.module !== null && hasBranch(cc.module);
  const short = cc.course?.short ?? 'Академия';
  return (
    <html lang="ru">
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/logo-academy.png" alt="" width={28} height={28} className="top-logo" />{short}<span className="logo-full">·Эксперт</span><small>тренинг</small></Link>
            <nav>
              {user?.role === 'participant' && (<>
                <Link href="/me">Кабинет</Link>
                <Link href="/live">Интерактив</Link>
                {showCases && <Link href="/cases">Кейсы</Link>}
                <Link href="/tasks">Задания</Link>
                <Link href="/questions">Вопросы</Link>
                <Link href="/materials" className="nav-extra">Материалы</Link>
              </>)}
              {user?.role === 'trainer' && (<>
                <Link href="/admin">Группы</Link>
                <Link href="/admin/content">Контент</Link>
              </>)}
              {user ? (
                <form action={logout}><button className="linkbtn">Выйти</button></form>
              ) : (<>
                <Link href="/login">Войти</Link>
              </>)}
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
