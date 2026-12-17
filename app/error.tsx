'use client';
// Код ошибки (digest) совпадает с записью в логах Vercel: по нему находим причину.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap narrow"><div className="card">
      <h1>Что-то пошло не так</h1>
      <p>Проверьте интернет и попробуйте ещё раз. Если ошибка повторяется, подойдите к тренеру.</p>
      <button className="btn" onClick={() => reset()}>Попробовать снова</button>
      {error.digest && <p className="small muted" style={{ marginTop: 14 }}>Код ошибки: {error.digest}</p>}
    </div></main>
  );
}
