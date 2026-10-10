import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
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
  if (appUser.role === 'guest') redirect('/guest');
  if (appUser.role !== 'admin') redirect('/unauthorized');

  return (
    <AppShell role="admin" userName={appUser.email}>
      {children}
    </AppShell>
  );
}
