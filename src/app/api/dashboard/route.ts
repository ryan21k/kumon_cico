import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAuth } from '@/lib/auth';
import { getOvertimeStatus } from '@/lib/overtime';

type PersonRecord = { first_name: string; last_name: string } | null;

function personName(p: unknown): string {
  if (!p || typeof p !== 'object') return 'Unknown';
  // Supabase returns joined rows as single object or array depending on relation cardinality
  const obj = Array.isArray(p) ? (p[0] as Record<string, unknown>) : (p as Record<string, unknown>);
  return `${obj.first_name ?? ''} ${obj.last_name ?? ''}`.trim();
}

export async function GET() {
  try {
    await requireAuth();
    const supabase = createServiceClient();

    const today = new Date().toISOString().split('T')[0];

    const { data: openStudentSessions } = await supabase
      .from('student_attendance')
      .select('*, student:student_id(first_name, last_name, allocated_minutes)')
      .is('check_out_time', null)
      .order('check_in_time', { ascending: true });

    const { data: openStaffSessions } = await supabase
      .from('staff_attendance')
      .select('*, staff:staff_id(first_name, last_name)')
      .is('check_out_time', null);

    const { count: checkedInToday } = await supabase
      .from('student_attendance')
      .select('*', { count: 'exact', head: true })
      .gte('check_in_time', `${today}T00:00:00`);

    const { count: checkedOutToday } = await supabase
      .from('student_attendance')
      .select('*', { count: 'exact', head: true })
      .gte('check_out_time', `${today}T00:00:00`)
      .not('check_out_time', 'is', null);

    const { count: overtimeCount } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('notification_type', 'overtime_alert')
      .gte('created_at', `${today}T00:00:00`);

    const { data: recentStudentAtt } = await supabase
      .from('student_attendance')
      .select('attendance_id, check_in_time, check_out_time, student:student_id(first_name, last_name)')
      .gte('check_in_time', `${today}T00:00:00`)
      .order('check_in_time', { ascending: false })
      .limit(10);

    const currentStudents = (openStudentSessions ?? []).map((s) => {
      const overtime = getOvertimeStatus(s.check_in_time as string, s.allocated_minutes as number);
      return {
        attendance_id: s.attendance_id as string,
        student_id: s.student_id as string,
        name: personName(s.student),
        check_in_time: s.check_in_time as string,
        allocated_minutes: s.allocated_minutes as number,
        is_overtime: overtime.isOvertime,
        elapsed_minutes: overtime.elapsedMinutes,
      };
    });

    const currentStaff = (openStaffSessions ?? []).map((s) => ({
      attendance_id: s.attendance_id as string,
      staff_id: s.staff_id as string,
      name: personName(s.staff),
      check_in_time: s.check_in_time as string,
    }));

    type ActivityItem = {
      id: string;
      name: string;
      action: 'check_in' | 'check_out';
      person_type: 'student' | 'staff';
      time: string;
    };

    const recentActivity: ActivityItem[] = (recentStudentAtt ?? []).flatMap((r) => {
      const name = personName(r.student);
      const items: ActivityItem[] = [{
        id: `${r.attendance_id}_in`,
        name,
        action: 'check_in',
        person_type: 'student',
        time: r.check_in_time as string,
      }];
      if (r.check_out_time) {
        items.push({
          id: `${r.attendance_id}_out`,
          name,
          action: 'check_out',
          person_type: 'student',
          time: r.check_out_time as string,
        });
      }
      return items;
    }).sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 15);

    return NextResponse.json({
      students_currently_in: currentStudents.length,
      students_checked_in_today: checkedInToday ?? 0,
      students_checked_out_today: checkedOutToday ?? 0,
      staff_currently_in: currentStaff.length,
      overtime_alerts: overtimeCount ?? 0,
      current_students: currentStudents,
      current_staff: currentStaff,
      recent_activity: recentActivity,
    });
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
