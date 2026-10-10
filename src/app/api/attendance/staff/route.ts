import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin, requireStaffOrAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  try {
    const user = await requireStaffOrAdmin();
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id');
    const startDate = searchParams.get('start');
    const endDate = searchParams.get('end');
    const activeOnly = searchParams.get('active_only') === 'true';

    const supabase = createServiceClient();
    let query = supabase
      .from('staff_attendance')
      .select('*, staff:staff_id(first_name, last_name)')
      .order('check_in_time', { ascending: false });

    if (staffId) query = query.eq('staff_id', staffId);
    if (activeOnly) query = query.is('check_out_time', null);
    if (startDate) query = query.gte('check_in_time', `${startDate}T00:00:00`);
    if (endDate) query = query.lte('check_in_time', `${endDate}T23:59:59`);

    // Staff can only see their own records
    if (user.role === 'staff') {
      query = query.eq('staff_id', user.staff_id!);
    }

    const { data, error } = await query.limit(500);
    if (error) throw error;
    return NextResponse.json(data ?? []);
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

const CreateAttendanceSchema = z.object({
  staff_id: z.string().uuid(),
  check_in_time: z.string().datetime(),
  check_out_time: z.string().datetime().nullable().optional(),
});

/** Admin-only: manually add a staff attendance record. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin();
    const body = await request.json();
    const parsed = CreateAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('staff_attendance')
      .insert({
        staff_id: parsed.data.staff_id,
        check_in_time: parsed.data.check_in_time,
        check_out_time: parsed.data.check_out_time ?? null,
      })
      .select('*, staff:staff_id(first_name, last_name)')
      .single();

    if (error) throw error;

    await logAuditEvent(user.user_id, 'staff_attendance_added', 'staff_attendance', data.attendance_id, {
      staff_id: parsed.data.staff_id,
      check_in_time: parsed.data.check_in_time,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
