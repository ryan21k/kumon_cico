import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const CreateStudentSchema = z.object({
  first_name: z.string().min(1).max(100).trim(),
  last_name: z.string().min(1).max(100).trim(),
  barcode_id: z.string().min(1).max(200).trim().optional(),
  subjects: z.number().int().min(1).max(10).default(1),
  allocated_minutes: z.number().int().min(1).max(480).optional(),
  active: z.boolean().default(true),
  parent: z.object({
    first_name: z.string().min(1).max(100).trim(),
    last_name: z.string().min(1).max(100).trim(),
    phone_number: z.string().min(7).max(20).trim(),
    notification_enabled: z.boolean().default(true),
  }).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');
    const activeOnly = searchParams.get('active') !== 'false';

    let query = supabase
      .from('students')
      .select('*, parent:parent_id(*)')
      .order('last_name', { ascending: true })
      .order('first_name', { ascending: true });

    if (activeOnly) query = query.eq('active', true);
    if (search) {
      query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,barcode_id.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Staff without parent info permission: strip parent phone
    if (user.role === 'staff' && !user.staff?.perm_view_parent_info) {
      const sanitized = (data ?? []).map((s) => ({
        ...s,
        parent: s.parent ? { ...s.parent, phone_number: undefined } : null,
      }));
      return NextResponse.json(sanitized);
    }

    return NextResponse.json(data ?? []);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unauthorized';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin();
    const body = await request.json();
    const parsed = CreateStudentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    const supabase = createServiceClient();

    // Determine allocated minutes based on subjects if not provided
    const allocatedMinutes = data.allocated_minutes ?? (data.subjects >= 2 ? 60 : 30);

    // Create parent if provided
    let parentId: string | null = null;
    if (data.parent) {
      const { data: parent, error: parentError } = await supabase
        .from('parents')
        .insert(data.parent)
        .select()
        .single();
      if (parentError) throw parentError;
      parentId = parent.parent_id;
    }

    // Check barcode uniqueness
    if (data.barcode_id) {
      const { data: existing } = await supabase
        .from('students')
        .select('student_id')
        .eq('barcode_id', data.barcode_id)
        .single();
      if (existing) {
        return NextResponse.json({ error: 'Barcode already assigned to another student.' }, { status: 409 });
      }
      // Also check staff barcodes
      const { data: staffExisting } = await supabase
        .from('staff')
        .select('staff_id')
        .eq('barcode_id', data.barcode_id)
        .single();
      if (staffExisting) {
        return NextResponse.json({ error: 'Barcode already assigned to a staff member.' }, { status: 409 });
      }
    }

    const { data: student, error: studentError } = await supabase
      .from('students')
      .insert({
        first_name: data.first_name,
        last_name: data.last_name,
        barcode_id: data.barcode_id ?? null,
        parent_id: parentId,
        subjects: data.subjects,
        allocated_minutes: allocatedMinutes,
        active: data.active,
      })
      .select('*, parent:parent_id(*)')
      .single();

    if (studentError) throw studentError;

    await logAuditEvent(user.user_id, 'student_created', 'student', student.student_id, {
      name: `${data.first_name} ${data.last_name}`,
    });

    return NextResponse.json(student, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
