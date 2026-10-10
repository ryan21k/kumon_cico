import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const CreateGuestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.literal('guest'),
});

/** List all non-admin users (for admin management). */
export async function GET() {
  try {
    await requireAdmin();
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id, email, role, created_at, last_login')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json(data ?? []);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

/** Create a guest user account (admin only). */
export async function POST(request: NextRequest) {
  try {
    const adminUser = await requireAdmin();
    const body = await request.json();
    const parsed = CreateGuestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const supabase = createServiceClient();

    // Create Supabase Auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError) throw authError;

    // Create users row with guest role (no staff_id)
    const { data: newUser, error: userError } = await supabase
      .from('users')
      .insert({ auth_id: authData.user.id, email, role: 'guest' })
      .select()
      .single();
    if (userError) {
      // Rollback auth user
      await supabase.auth.admin.deleteUser(authData.user.id);
      throw userError;
    }

    await logAuditEvent(adminUser.user_id, 'guest_user_created', 'users', newUser.user_id, { email });
    return NextResponse.json(newUser, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
