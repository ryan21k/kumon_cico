import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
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
  // Admins can access staff routes too (they are also instructors)
  if (appUser.role !== 'staff' && appUser.role !== 'admin') redirect('/login');
  // But if admin, redirect to admin area
  if (appUser.role === 'admin') redirect('/admin');

  return (
    <AppShell role="staff" userName={appUser.email}>
      {children}
    </AppShell>
  );
}
