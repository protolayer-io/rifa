import { redirect } from 'next/navigation';
import { SetupWizard } from '@/components/setup/SetupWizard';
import { getAdminSession } from '@/lib/admin-session';
import { getDb } from '@/lib/db';
import { getRaffleSettings } from '@/lib/settings';
import { getCurrentSetupProgress } from '@/lib/setup-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Configurá tu rifa',
  robots: { index: false, follow: false },
};

export default async function SetupPage() {
  const progress = getCurrentSetupProgress();
  if (progress.isComplete) redirect('/admin');
  // Creada la cuenta, el asistente es solo del organizador: el código ya no sirve.
  if (progress.hasAccount && !(await getAdminSession())) redirect('/admin/login');
  return <SetupWizard progress={progress} settings={getRaffleSettings(getDb())} />;
}
