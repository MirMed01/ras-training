import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { findCase } from '@/lib/cases';
import { CaseGame } from '@/components/Cases';

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = (await params).id;
  if (!findCase(id)) notFound();
  return <main className="wrap" style={{ maxWidth: 1240 }}><CaseGame id={id} /></main>;
}
