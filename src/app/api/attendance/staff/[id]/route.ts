import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const UpdateAttendanceSchema = z.object({
  check_in_time: z.string().datetime().optional(),
  check_out_time: z.string().datetime().nullable().optional(),
});

/** Admin-only: edit a staff attendance record. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = UpdateAttendanceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('staff_attendance')
      .update(parsed.data)
      .eq('attendance_id', id)
      .select('*, staff:staff_id(first_name, last_name)')
      .single();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await logAuditEvent(user.user_id, 'staff_attendance_edited', 'staff_attendance', id, parsed.data);

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

/** Admin-only: delete a manually-added staff attendance record. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const supabase = createServiceClient();

    const { error } = await supabase
      .from('staff_attendance')
      .delete()
      .eq('attendance_id', id);

    if (error) throw error;

    await logAuditEvent(user.user_id, 'staff_attendance_deleted', 'staff_attendance', id);
    return NextResponse.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
