import { AdminPanel } from '@/components/AdminPanel';
import { getConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return {
    title: `${getConfig().raffleName} — Administración`,
    robots: { index: false, follow: false },
  };
}

export default function AdminPage() {
  return <AdminPanel raffleName={getConfig().raffleName} />;
}
