import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireStaffOrAdmin } from '@/lib/auth';
import { differenceInMinutes } from 'date-fns';

export async function GET(request: NextRequest) {
  try {
    const user = await requireStaffOrAdmin();
    if (user.role === 'staff' && !user.staff?.perm_view_reports) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') ?? 'all'; // 'students' | 'staff' | 'all'
    const startDate = searchParams.get('start');
    const endDate = searchParams.get('end');
    const month = searchParams.get('month'); // YYYY-MM
    const year = searchParams.get('year');   // YYYY
    const date = searchParams.get('date');   // YYYY-MM-DD
    const studentId = searchParams.get('student_id');
    const staffId = searchParams.get('staff_id');
    const format = searchParams.get('format'); // 'csv'

    const supabase = createServiceClient();
    const rows: Record<string, unknown>[] = [];

    // Build date filters
    let startFilter: string | undefined;
    let endFilter: string | undefined;

    if (date) {
      startFilter = `${date}T00:00:00`;
      endFilter = `${date}T23:59:59`;
    } else if (month) {
      const [y, m] = month.split('-');
      startFilter = `${y}-${m}-01T00:00:00`;
      const lastDay = new Date(parseInt(y), parseInt(m), 0).getDate();
      endFilter = `${y}-${m}-${String(lastDay).padStart(2, '0')}T23:59:59`;
    } else if (year) {
      startFilter = `${year}-01-01T00:00:00`;
      endFilter = `${year}-12-31T23:59:59`;
    } else if (startDate && endDate) {
      startFilter = `${startDate}T00:00:00`;
      endFilter = `${endDate}T23:59:59`;
    }

    if (type !== 'staff') {
      let q = supabase
        .from('student_attendance')
        .select('*, student:student_id(first_name, last_name)')
        .order('check_in_time', { ascending: false });
      if (studentId) q = q.eq('student_id', studentId);
      if (startFilter) q = q.gte('check_in_time', startFilter);
      if (endFilter) q = q.lte('check_in_time', endFilter);

      const { data: studentRows } = await q.limit(1000);
      for (const r of studentRows ?? []) {
        const s = r.student as Record<string, unknown> | null;
        rows.push({
          attendance_id: r.attendance_id,
          type: 'student',
          name: s ? `${s.last_name}, ${s.first_name}` : 'Unknown',
          date: new Date(r.check_in_time).toLocaleDateString('en-US'),
          check_in_time: r.check_in_time,
          check_out_time: r.check_out_time,
          duration_minutes: r.check_out_time
            ? differenceInMinutes(new Date(r.check_out_time), new Date(r.check_in_time))
            : null,
          allocated_minutes: r.allocated_minutes,
        });
      }
    }

    if (type !== 'students') {
      let q = supabase
        .from('staff_attendance')
        .select('*, staff:staff_id(first_name, last_name)')
        .order('check_in_time', { ascending: false });
      if (staffId) q = q.eq('staff_id', staffId);
      if (startFilter) q = q.gte('check_in_time', startFilter);
      if (endFilter) q = q.lte('check_in_time', endFilter);

      const { data: staffRows } = await q.limit(1000);
      for (const r of staffRows ?? []) {
        const s = r.staff as Record<string, unknown> | null;
        rows.push({
          attendance_id: r.attendance_id,
          type: 'staff',
          name: s ? `${s.last_name}, ${s.first_name}` : 'Unknown',
          date: new Date(r.check_in_time).toLocaleDateString('en-US'),
          check_in_time: r.check_in_time,
          check_out_time: r.check_out_time,
          duration_minutes: r.check_out_time
            ? differenceInMinutes(new Date(r.check_out_time), new Date(r.check_in_time))
            : null,
        });
      }
    }

    // Sort combined rows by check-in descending
    rows.sort((a, b) => new Date(b.check_in_time as string).getTime() - new Date(a.check_in_time as string).getTime());

    if (format === 'csv') {
      const headers = ['Type', 'Name', 'Date', 'Check-In', 'Check-Out', 'Duration (min)'];
      const csvRows = rows.map((r) => [
        r.type,
        r.name,
        r.date,
        r.check_in_time ? new Date(r.check_in_time as string).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '',
        r.check_out_time ? new Date(r.check_out_time as string).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '',
        r.duration_minutes ?? '',
      ].join(','));
      const csv = [headers.join(','), ...csvRows].join('\n');
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="attendance-report.csv"`,
        },
      });
    }

    return NextResponse.json(rows);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: 401 });
  }
}
