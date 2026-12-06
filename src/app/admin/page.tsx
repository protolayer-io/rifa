import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/AdminPanel';
import { getAdminSession } from '@/lib/admin-session';
import { currentRaffleName } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return {
    title: `${currentRaffleName()} — Administración`,
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage() {
  if (!(await getAdminSession())) redirect('/admin/login');
  return <AdminPanel raffleName={currentRaffleName()} />;
}
