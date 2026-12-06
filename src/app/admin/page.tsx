import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/AdminPanel';
import { getAdminSession } from '@/lib/admin-session';
import { getConfig } from '@/lib/config';
import { currentRaffleName } from '@/lib/raffle';
import { getCurrentSetupProgress } from '@/lib/setup-server';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return {
    title: `${currentRaffleName()} — Administración`,
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!(await getAdminSession())) redirect('/admin/login');
  // Hasta terminar el asistente, el panel no tiene nada que mostrar.
  if (!getCurrentSetupProgress().isComplete) redirect('/configurar');
  const { bienvenida } = await searchParams;
  return (
    <AdminPanel
      raffleName={currentRaffleName()}
      isWelcome={bienvenida === '1'}
      shareUrl={getConfig().appBaseUrl ?? null}
    />
  );
}
