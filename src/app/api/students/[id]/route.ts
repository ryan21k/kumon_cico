import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const ParentUpdateSchema = z.object({
  parent_id: z.string().uuid().optional(),
  first_name: z.string().min(1).max(100).trim().optional(),
  last_name: z.string().min(1).max(100).trim().optional(),
  phone_number: z.string().min(7).max(20).trim().optional(),
  notification_enabled: z.boolean().optional(),
});

const UpdateStudentSchema = z.object({
  first_name: z.string().min(1).max(100).trim().optional(),
  last_name: z.string().min(1).max(100).trim().optional(),
  barcode_id: z.string().min(1).max(200).trim().nullable().optional(),
  subjects: z.number().int().min(1).max(2).optional(),
  allocated_minutes: z.number().int().min(1).max(480).optional(),
  active: z.boolean().optional(),
  parent: ParentUpdateSchema.optional(),
  parent2: ParentUpdateSchema.optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const supabase = createServiceClient();

    const { data, error } = await supabase
      .from('students')
      .select('*, parent:parent_id(*), parent2:parent2_id(*)')
      .eq('student_id', id)
      .single();

    if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

/** Upsert a parent: update if parent_id provided, create otherwise. Returns the parent_id. */
async function upsertParent(
  supabase: ReturnType<typeof createServiceClient>,
  parentData: z.infer<typeof ParentUpdateSchema>,
  studentId: string,
  field: 'parent_id' | 'parent2_id'
): Promise<string | null> {
  if (parentData.parent_id) {
    // Update existing parent row
    await supabase.from('parents').update({
      first_name: parentData.first_name,
      last_name: parentData.last_name,
      phone_number: parentData.phone_number,
      notification_enabled: parentData.notification_enabled,
    }).eq('parent_id', parentData.parent_id);
    return parentData.parent_id;
  } else {
    // Create new parent and link to student
    const { data: newParent } = await supabase
      .from('parents')
      .insert({
        first_name: parentData.first_name!,
        last_name: parentData.last_name!,
        phone_number: parentData.phone_number ?? '',
        notification_enabled: parentData.notification_enabled ?? true,
      })
      .select()
      .single();
    if (newParent) {
      await supabase.from('students').update({ [field]: newParent.parent_id }).eq('student_id', studentId);
      return newParent.parent_id;
    }
    return null;
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = UpdateStudentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    const supabase = createServiceClient();

    // Barcode uniqueness check
    if (data.barcode_id !== undefined && data.barcode_id !== null) {
      const { data: existing } = await supabase
        .from('students')
        .select('student_id')
        .eq('barcode_id', data.barcode_id)
        .neq('student_id', id)
        .single();
      if (existing) {
        return NextResponse.json({ error: 'Barcode already in use.' }, { status: 409 });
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

    // Handle parent 1 upsert
    if (data.parent) {
      await upsertParent(supabase, data.parent, id, 'parent_id');
    }

    // Handle parent 2 upsert
    if (data.parent2) {
      await upsertParent(supabase, data.parent2, id, 'parent2_id');
    }

    const updatePayload: Record<string, unknown> = {};
    if (data.first_name !== undefined) updatePayload.first_name = data.first_name;
    if (data.last_name !== undefined) updatePayload.last_name = data.last_name;
    if (data.barcode_id !== undefined) updatePayload.barcode_id = data.barcode_id;
    if (data.subjects !== undefined) updatePayload.subjects = data.subjects;
    if (data.allocated_minutes !== undefined) updatePayload.allocated_minutes = data.allocated_minutes;
    if (data.active !== undefined) updatePayload.active = data.active;

    const { data: updated, error } = await supabase
      .from('students')
      .update(updatePayload)
      .eq('student_id', id)
      .select('*, parent:parent_id(*), parent2:parent2_id(*)')
      .single();

    if (error) throw error;

    const action = data.active === false ? 'student_deactivated' : 'student_updated';
    await logAuditEvent(user.user_id, action, 'student', id, updatePayload);

    return NextResponse.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
