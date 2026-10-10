import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireStaffOrAdmin } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const user = await requireStaffOrAdmin();

    // Staff without history permission only see today
    if (user.role === 'staff' && !user.staff?.perm_view_student_history) {
      if (!user.staff?.perm_view_students) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
      }
    }

    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('student_id');
    const startDate = searchParams.get('start');
    const endDate = searchParams.get('end');
    const activeOnly = searchParams.get('active_only') === 'true';

    const supabase = createServiceClient();
    let query = supabase
      .from('student_attendance')
      .select('*, student:student_id(first_name, last_name, subjects, allocated_minutes)')
      .order('check_in_time', { ascending: false });

    if (studentId) query = query.eq('student_id', studentId);
    if (activeOnly) query = query.is('check_out_time', null);
    if (startDate) query = query.gte('check_in_time', `${startDate}T00:00:00`);
    if (endDate) query = query.lte('check_in_time', `${endDate}T23:59:59`);

    // Limit for staff without full history
    if (user.role === 'staff' && !user.staff?.perm_view_student_history) {
      const today = new Date().toISOString().split('T')[0];
      query = query.gte('check_in_time', `${today}T00:00:00`);
    }

    const { data, error } = await query.limit(500);
    if (error) throw error;
    return NextResponse.json(data ?? []);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: 401 });
  }
}
