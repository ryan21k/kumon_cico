import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const UpdateAttendanceSchema = z.object({
  check_in_time: z.string().datetime().optional(),
  check_out_time: z.string().datetime().nullable().optional(),
});

// Manual attendance correction (FR-046)
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = UpdateAttendanceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('student_attendance')
      .update(parsed.data)
      .eq('attendance_id', id)
      .select()
      .single();

    if (error) throw error;

    await logAuditEvent(user.user_id, 'attendance_manually_modified', 'student_attendance', id, parsed.data);

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
