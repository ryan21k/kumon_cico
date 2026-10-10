import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAuth } from '@/lib/auth';
import { getOvertimeStatus } from '@/lib/overtime';

function personName(p: unknown): string {
  if (!p || typeof p !== 'object') return 'Unknown';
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

    const { data: recentStudentAtt } = await supabase
      .from('student_attendance')
      .select('attendance_id, check_in_time, check_out_time, student:student_id(first_name, last_name)')
      .gte('check_in_time', `${today}T00:00:00`)
      .order('check_in_time', { ascending: false })
      .limit(10);

    // Build current students with live overtime status
    const currentStudents = (openStudentSessions ?? []).map((s) => {
      const checkInTime = s.check_in_time as string;
      const allocatedMinutes = s.allocated_minutes as number;

      // Guard against bad data
      if (!checkInTime || !Number.isFinite(allocatedMinutes) || allocatedMinutes <= 0) {
        return {
          attendance_id: s.attendance_id as string,
          student_id: s.student_id as string,
          name: personName(s.student),
          check_in_time: checkInTime ?? '',
          allocated_minutes: allocatedMinutes ?? 0,
          is_overtime: false,
          elapsed_minutes: 0,
        };
      }

      const overtime = getOvertimeStatus(checkInTime, allocatedMinutes);
      return {
        attendance_id: s.attendance_id as string,
        student_id: s.student_id as string,
        name: personName(s.student),
        check_in_time: checkInTime,
        allocated_minutes: allocatedMinutes,
        is_overtime: overtime.isOvertime,
        elapsed_minutes: overtime.elapsedMinutes,
      };
    });

    // Overtime count = students CURRENTLY checked in AND past their threshold.
    // This is live and accurate: no stale notification rows, no already-checked-out students.
    // Deduplication is inherent — one open session per student (enforced by scan logic).
    const overtimeCount = currentStudents.filter((s) => s.is_overtime).length;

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
      overtime_alerts: overtimeCount,
      current_students: currentStudents,
      current_staff: currentStaff,
      recent_activity: recentActivity,
    });
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
