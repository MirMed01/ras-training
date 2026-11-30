import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { groupCaseStats } from '@/lib/cases';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || u.role !== 'trainer') return NextResponse.json({ error: 'auth' }, { status: 401 });
  const gid = Number(new URL(req.url).searchParams.get('g'));
  return NextResponse.json(await groupCaseStats(gid), { headers: { 'Cache-Control': 'no-store' } });
}
