import { AdminPanel } from '@/components/AdminPanel';
import { currentRaffleName } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return {
    title: `${currentRaffleName()} — Administración`,
    robots: { index: false, follow: false },
  };
}

export default function AdminPage() {
  return <AdminPanel raffleName={currentRaffleName()} />;
}
