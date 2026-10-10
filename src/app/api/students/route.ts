import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin, requireStaffOrAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const ParentSchema = z.object({
  first_name: z.string().min(1).max(100).trim(),
  last_name: z.string().min(1).max(100).trim(),
  phone_number: z.string().min(7).max(20).trim(),
  notification_enabled: z.boolean().default(true),
});

const CreateStudentSchema = z.object({
  first_name: z.string().min(1).max(100).trim(),
  last_name: z.string().min(1).max(100).trim(),
  barcode_id: z.string().min(1).max(200).trim().optional(),
  subjects: z.number().int().min(1).max(2).default(1),
  allocated_minutes: z.number().int().min(1).max(480).optional(),
  active: z.boolean().default(true),
  parent: ParentSchema.optional(),
  parent2: ParentSchema.optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireStaffOrAdmin();
    const supabase = await createClient();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');
    const activeOnly = searchParams.get('active') !== 'false';

    let query = supabase
      .from('students')
      .select('*, parent:parent_id(*), parent2:parent2_id(*)')
      .order('last_name', { ascending: true })
      .order('first_name', { ascending: true });

    if (activeOnly) query = query.eq('active', true);
    if (search) {
      query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,barcode_id.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Staff without parent info permission: strip phone numbers from both parents
    if (user.role === 'staff' && !user.staff?.perm_view_parent_info) {
      const sanitized = (data ?? []).map((s) => ({
        ...s,
        parent: s.parent ? { ...s.parent, phone_number: undefined } : null,
        parent2: s.parent2 ? { ...s.parent2, phone_number: undefined } : null,
      }));
      return NextResponse.json(sanitized);
    }

    return NextResponse.json(data ?? []);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unauthorized';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

/** Helper: create a parent row and return its ID, or null if no data provided. */
async function createParentIfProvided(
  supabase: ReturnType<typeof createServiceClient>,
  parent: z.infer<typeof ParentSchema> | undefined
): Promise<string | null> {
  if (!parent) return null;
  const { data, error } = await supabase.from('parents').insert(parent).select().single();
  if (error) throw error;
  return data.parent_id;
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

    const allocatedMinutes = data.allocated_minutes ?? (data.subjects >= 2 ? 60 : 30);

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
      const { data: staffExisting } = await supabase
        .from('staff')
        .select('staff_id')
        .eq('barcode_id', data.barcode_id)
        .single();
      if (staffExisting) {
        return NextResponse.json({ error: 'Barcode already assigned to a staff member.' }, { status: 409 });
      }
    }

    const parentId = await createParentIfProvided(supabase, data.parent);
    const parent2Id = await createParentIfProvided(supabase, data.parent2);

    const { data: student, error: studentError } = await supabase
      .from('students')
      .insert({
        first_name: data.first_name,
        last_name: data.last_name,
        barcode_id: data.barcode_id ?? null,
        parent_id: parentId,
        parent2_id: parent2Id,
        subjects: data.subjects,
        allocated_minutes: allocatedMinutes,
        active: data.active,
      })
      .select('*, parent:parent_id(*), parent2:parent2_id(*)')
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
