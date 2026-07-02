import { AdminPanel } from '@/components/AdminPanel';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Rifa Vero — Administración',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminPanel />;
}
