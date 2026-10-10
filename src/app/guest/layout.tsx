import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';

export default async function GuestLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const service = createServiceClient();
  const { data: appUser } = await service
    .from('users')
    .select('role, email')
    .eq('auth_id', user.id)
    .single();

  if (!appUser) redirect('/login');
  // Admins and staff get their own areas
  if (appUser.role === 'admin') redirect('/admin');
  if (appUser.role === 'staff') redirect('/staff');
  if (appUser.role !== 'guest') redirect('/unauthorized');

  return (
    <AppShell role="guest" userName={appUser.email}>
      {children}
    </AppShell>
  );
}
