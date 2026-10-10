import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';

export default async function RootPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const service = createServiceClient();
  const { data: appUser } = await service
    .from('users')
    .select('role')
    .eq('auth_id', user.id)
    .single();

  if (appUser?.role === 'admin') redirect('/admin');
  if (appUser?.role === 'staff') redirect('/staff');
  if (appUser?.role === 'guest') redirect('/guest');
  redirect('/login');
}
