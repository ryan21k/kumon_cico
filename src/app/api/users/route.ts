import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { createAuthUser, deleteAuthUser } from '@/lib/supabaseAdmin';
import { z } from 'zod';

const CreateGuestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.literal('guest'),
});

/** List all users (for admin management). */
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
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const supabase = createServiceClient();

    // Check if a users row already exists for this email to avoid duplicates
    const { data: existing } = await supabase
      .from('users')
      .select('user_id')
      .eq('email', email)
      .single();
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    // Create the Supabase Auth user via direct REST API (works with all key formats)
    const authUser = await createAuthUser({ email, password, email_confirm: true });

    // Create users row with guest role
    const { data: newUser, error: userError } = await supabase
      .from('users')
      .insert({ auth_id: authUser.id, email, role: 'guest' })
      .select()
      .single();

    if (userError) {
      // Rollback the auth user to avoid orphaned accounts
      await deleteAuthUser(authUser.id).catch(() => {});
      throw userError;
    }

    await logAuditEvent(
      adminUser.user_id,
      'guest_user_created',
      'users',
      newUser.user_id,
      { email }
    );

    return NextResponse.json(newUser, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error creating account';
    const status = msg === 'Unauthorized' ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
