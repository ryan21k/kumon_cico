import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { z } from 'zod';

const UpdateStudentSchema = z.object({
  first_name: z.string().min(1).max(100).trim().optional(),
  last_name: z.string().min(1).max(100).trim().optional(),
  barcode_id: z.string().min(1).max(200).trim().nullable().optional(),
  subjects: z.number().int().min(1).max(10).optional(),
  allocated_minutes: z.number().int().min(1).max(480).optional(),
  active: z.boolean().optional(),
  parent: z.object({
    parent_id: z.string().uuid().optional(),
    first_name: z.string().min(1).max(100).trim().optional(),
    last_name: z.string().min(1).max(100).trim().optional(),
    phone_number: z.string().min(7).max(20).trim().optional(),
    notification_enabled: z.boolean().optional(),
  }).optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const supabase = createServiceClient();

    const { data, error } = await supabase
      .from('students')
      .select('*, parent:parent_id(*)')
      .eq('student_id', id)
      .single();

    if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

    // Update parent if provided
    if (data.parent) {
      const { parent } = data;
      if (parent.parent_id) {
        await supabase.from('parents').update({
          first_name: parent.first_name,
          last_name: parent.last_name,
          phone_number: parent.phone_number,
          notification_enabled: parent.notification_enabled,
        }).eq('parent_id', parent.parent_id);
      } else {
        // Create new parent
        const { data: newParent } = await supabase
          .from('parents')
          .insert({
            first_name: parent.first_name!,
            last_name: parent.last_name!,
            phone_number: parent.phone_number!,
            notification_enabled: parent.notification_enabled ?? true,
          })
          .select()
          .single();
        if (newParent) {
          await supabase.from('students').update({ parent_id: newParent.parent_id }).eq('student_id', id);
        }
      }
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
      .select('*, parent:parent_id(*)')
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
