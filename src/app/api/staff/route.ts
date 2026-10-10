import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { createAuthUser, deleteAuthUser } from '@/lib/supabaseAdmin';
import { z } from 'zod';

const CreateStaffSchema = z.object({
  first_name: z.string().min(1).max(100).trim(),
  last_name: z.string().min(1).max(100).trim(),
  barcode_id: z.string().min(1).max(200).trim().optional(),
  email: z.string().email(),
  password: z.string().min(8),
  active: z.boolean().default(true),
  perm_view_students: z.boolean().default(true),
  perm_view_student_history: z.boolean().default(false),
  perm_manage_students: z.boolean().default(false),
  perm_view_reports: z.boolean().default(false),
  perm_view_overtime: z.boolean().default(false),
  perm_view_parent_info: z.boolean().default(false),
});

export async function GET() {
  try {
    await requireAdmin();
    const supabase = createServiceClient();

    const { data, error } = await supabase
      .from('staff')
      .select('*')
      .order('last_name', { ascending: true });

    if (error) throw error;
    return NextResponse.json(data ?? []);
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin();
    const body = await request.json();
    const parsed = CreateStaffSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    const supabase = createServiceClient();

    // Check barcode uniqueness
    if (data.barcode_id) {
      const { data: existing } = await supabase.from('staff').select('staff_id').eq('barcode_id', data.barcode_id).single();
      if (existing) return NextResponse.json({ error: 'Barcode already in use.' }, { status: 409 });
      const { data: studentExisting } = await supabase.from('students').select('student_id').eq('barcode_id', data.barcode_id).single();
      if (studentExisting) return NextResponse.json({ error: 'Barcode already assigned to a student.' }, { status: 409 });
    }

    // Create staff record
    const { data: staffMember, error: staffError } = await supabase
      .from('staff')
      .insert({
        first_name: data.first_name,
        last_name: data.last_name,
        barcode_id: data.barcode_id ?? null,
        active: data.active,
        perm_view_students: data.perm_view_students,
        perm_view_student_history: data.perm_view_student_history,
        perm_manage_students: data.perm_manage_students,
        perm_view_reports: data.perm_view_reports,
        perm_view_overtime: data.perm_view_overtime,
        perm_view_parent_info: data.perm_view_parent_info,
      })
      .select()
      .single();

    if (staffError) throw staffError;

    // Create Supabase auth user via direct REST API
    const authUserData = await createAuthUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });

    // Create users record linking auth to staff
    const { error: usersError } = await supabase.from('users').insert({
      auth_id: authUserData.id,
      email: data.email,
      role: 'staff',
      staff_id: staffMember.staff_id,
    });

    if (usersError) {
      // Rollback staff record and auth user
      await supabase.from('staff').delete().eq('staff_id', staffMember.staff_id);
      await deleteAuthUser(authUserData.id).catch(() => {});
      throw usersError;
    }

    await logAuditEvent(user.user_id, 'staff_created', 'staff', staffMember.staff_id, { name: `${data.first_name} ${data.last_name}`, email: data.email });

    return NextResponse.json(staffMember, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
