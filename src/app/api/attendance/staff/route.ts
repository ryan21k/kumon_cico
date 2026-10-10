import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireStaffOrAdmin } from '@/lib/auth';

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
