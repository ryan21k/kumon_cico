import { createClient } from '@/lib/supabase/server';
import { AppUser } from '@/types';

export async function getCurrentUser(): Promise<AppUser | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('users')
    .select('*, staff:staff_id(*)')
    .eq('auth_id', user.id)
    .single();

  return data as AppUser | null;
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') {
    throw new Error('Unauthorized');
  }
  return user;
}

/** Any authenticated user with a known role (admin, staff, or guest). */
export async function requireAuth(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  return user;
}

/** Admin or staff only — guests are rejected. */
export async function requireStaffOrAdmin(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user || user.role === 'guest') {
    throw new Error('Unauthorized');
  }
  return user;
}
