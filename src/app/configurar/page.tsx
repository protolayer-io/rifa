import { redirect } from 'next/navigation';
import { SetupWizard } from '@/components/setup/SetupWizard';
import { getAdminSession } from '@/lib/admin-session';
import { getDb } from '@/lib/db';
import { listImages } from '@/lib/images';
import { getStory } from '@/lib/story';
import { getDraw } from '@/lib/draw';
import { getGoal } from '@/lib/goal';
import { getMpStatus } from '@/lib/mp-connection';
import { parseMpOutcome } from '@/lib/mp-status';
import { getRaffleSettings } from '@/lib/settings';
import { getCurrentSetupProgress } from '@/lib/setup-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Configurá tu rifa',
  robots: { index: false, follow: false },
};

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const progress = getCurrentSetupProgress();
  if (progress.isComplete) redirect('/admin');
  // Creada la cuenta, el asistente es solo del organizador: el código ya no sirve.
  if (progress.hasAccount && !(await getAdminSession())) redirect('/admin/login');
  const { mp } = await searchParams;
  return (
    <SetupWizard
      progress={progress}
      settings={getRaffleSettings(getDb())}
      mpStatus={getMpStatus()}
      mpOutcome={parseMpOutcome(mp)}
      images={listImages(getDb())}
      story={getStory(getDb())}
      draw={getDraw(getDb())}
      goal={getGoal(getDb())}
    />
  );
}
