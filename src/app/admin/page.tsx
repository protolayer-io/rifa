import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/AdminPanel';
import { getAdminSession } from '@/lib/admin-session';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { listImages } from '@/lib/images';
import { getStory } from '@/lib/story';
import { getDraw, getWinner } from '@/lib/draw';
import { listPaymentMethods } from '@/lib/payment-methods';
import { getTransferSettings } from '@/lib/transfers';
import { listUpdates } from '@/lib/updates';
import { getDonationSettings } from '@/lib/donations';
import { getGoal } from '@/lib/goal';
import { getMpStatus } from '@/lib/mp-connection';
import { parseMpOutcome } from '@/lib/mp-status';
import { getRaffleSettings } from '@/lib/settings';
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
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');
  // Hasta terminar el asistente, el panel no tiene nada que mostrar.
  if (!getCurrentSetupProgress().isComplete) redirect('/configurar');
  const { bienvenida, mp } = await searchParams;
  return (
    <AdminPanel
      raffleName={currentRaffleName()}
      isWelcome={bienvenida === '1'}
      shareUrl={getConfig().appBaseUrl ?? null}
      settings={getRaffleSettings(getDb())}
      mpStatus={getMpStatus()}
      mpOutcome={parseMpOutcome(mp)}
      canChangePassword={session.userId !== null}
      images={listImages(getDb())}
      story={getStory(getDb())}
      draw={getDraw(getDb())}
      winner={getWinner(getDb())}
      paymentMethods={listPaymentMethods(getDb())}
      transfer={getTransferSettings(getDb())}
      updates={listUpdates(getDb())}
      isDonationEnabled={getDonationSettings(getDb()).enabled}
      goal={getGoal(getDb())}
    />
  );
}
