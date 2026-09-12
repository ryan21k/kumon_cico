import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const UpdateStaffSchema = z.object({
  first_name: z.string().min(1).max(100).trim().optional(),
  last_name: z.string().min(1).max(100).trim().optional(),
  barcode_id: z.string().min(1).max(200).trim().nullable().optional(),
  active: z.boolean().optional(),
  perm_view_students: z.boolean().optional(),
  perm_view_student_history: z.boolean().optional(),
  perm_manage_students: z.boolean().optional(),
  perm_view_reports: z.boolean().optional(),
  perm_view_overtime: z.boolean().optional(),
  perm_view_parent_info: z.boolean().optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const supabase = createServiceClient();
    const { data, error } = await supabase.from('staff').select('*').eq('staff_id', id).single();
    if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = UpdateStaffSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    const supabase = createServiceClient();

    if (data.barcode_id) {
      const { data: existing } = await supabase.from('staff').select('staff_id').eq('barcode_id', data.barcode_id).neq('staff_id', id).single();
      if (existing) return NextResponse.json({ error: 'Barcode already in use.' }, { status: 409 });
    }

    const { data: updated, error } = await supabase
      .from('staff')
      .update(data)
      .eq('staff_id', id)
      .select()
      .single();

    if (error) throw error;

    const action = data.active === false ? 'staff_deactivated' : 'staff_updated';
    const permChanged = Object.keys(data).some((k) => k.startsWith('perm_'));
    if (permChanged) {
      await logAuditEvent(user.user_id, 'staff_permissions_changed', 'staff', id, data);
    } else {
      await logAuditEvent(user.user_id, action, 'staff', id, data);
    }

    return NextResponse.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
