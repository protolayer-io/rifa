import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { getAdminSession } from '@/lib/admin-session';
import { currentRaffleName } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return {
    title: `${currentRaffleName()} — Ingresar`,
    robots: { index: false, follow: false },
  };
}

export default async function LoginPage() {
  if (await getAdminSession()) redirect('/admin');
  return <LoginForm raffleName={currentRaffleName()} />;
}
