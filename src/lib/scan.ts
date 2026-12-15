import { createServiceClient } from '@/lib/supabase/server';
import { sendSMS, buildCheckInMessage, buildCheckOutMessage, formatPhoneE164 } from '@/lib/sms';
import type { ScanResult } from '@/types';
import { format } from 'date-fns';
import { SupabaseClient } from '@supabase/supabase-js';

/**
 * Process a barcode scan.
 * Uses the service-role client — MUST only be called from server-side API routes.
 */
export async function processScan(barcodeId: string): Promise<ScanResult> {
  const supabase = createServiceClient();

  // 1. Look up student
  const { data: student } = await supabase
    .from('students')
    .select('*, parent:parent_id(*)')
    .eq('barcode_id', barcodeId)
    .single();

  if (student) {
    return processStudentScan(supabase, student);
  }

  // 2. Look up staff
  const { data: staffMember } = await supabase
    .from('staff')
    .select('*')
    .eq('barcode_id', barcodeId)
    .single();

  if (staffMember) {
    return processStaffScan(supabase, staffMember);
  }

  // 3. Unknown barcode (FR-006)
  return {
    success: false,
    error: 'Barcode not recognized. Please contact an instructor.',
    code: 'unknown_barcode',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function processStudentScan(supabase: SupabaseClient, student: any): Promise<ScanResult> {
  const studentId = student.student_id as string;
  const studentName = `${student.first_name} ${student.last_name}`;

  // Check if active (FR-002 step 2)
  if (!student.active) {
    return { success: false, error: `${studentName} is not an active student.`, code: 'inactive' };
  }

  // Check for existing open session (FR-004 duplicate prevention)
  const { data: openSession } = await supabase
    .from('student_attendance')
    .select('*')
    .eq('student_id', studentId)
    .is('check_out_time', null)
    .single();

  const centerName = await getCenterName(supabase);

  if (!openSession) {
    // CHECK IN (FR-002)
    const { data: newSession, error } = await supabase
      .from('student_attendance')
      .insert({
        student_id: studentId,
        allocated_minutes: student.allocated_minutes,
      })
      .select()
      .single();

    if (error || !newSession) {
      console.error('Check-in error:', error);
      return { success: false, error: 'System error recording check-in.', code: 'system_error' };
    }

    const timeStr = format(new Date(newSession.check_in_time), 'h:mm a');
    await sendParentNotification(supabase, student, newSession.attendance_id, 'check_in', centerName, timeStr);

    return {
      success: true,
      action: 'check_in',
      person_type: 'student',
      name: studentName,
      time: timeStr,
    };
  } else {
    // CHECK OUT (FR-003)
    const now = new Date().toISOString();

    const { data: closedSession, error } = await supabase
      .from('student_attendance')
      .update({ check_out_time: now })
      .eq('attendance_id', openSession.attendance_id)
      .is('check_out_time', null)
      .select()
      .single();

    if (error || !closedSession) {
      return { success: false, error: 'System error recording check-out.', code: 'system_error' };
    }

    const timeStr = format(new Date(now), 'h:mm a');
    await sendParentNotification(supabase, student, closedSession.attendance_id, 'check_out', centerName, timeStr);

    return {
      success: true,
      action: 'check_out',
      person_type: 'student',
      name: studentName,
      time: timeStr,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function processStaffScan(supabase: SupabaseClient, staffMember: any): Promise<ScanResult> {
  const staffId = staffMember.staff_id as string;
  const staffName = `${staffMember.first_name} ${staffMember.last_name}`;

  if (!staffMember.active) {
    return { success: false, error: `${staffName} is not an active staff member.`, code: 'inactive' };
  }

  const { data: openSession } = await supabase
    .from('staff_attendance')
    .select('*')
    .eq('staff_id', staffId)
    .is('check_out_time', null)
    .single();

  if (!openSession) {
    // CHECK IN (FR-008)
    const { data: newSession, error } = await supabase
      .from('staff_attendance')
      .insert({ staff_id: staffId })
      .select()
      .single();

    if (error || !newSession) {
      return { success: false, error: 'System error recording check-in.', code: 'system_error' };
    }

    const timeStr = format(new Date(newSession.check_in_time), 'h:mm a');
    return { success: true, action: 'check_in', person_type: 'staff', name: staffName, time: timeStr };
  } else {
    // CHECK OUT (FR-009)
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('staff_attendance')
      .update({ check_out_time: now })
      .eq('attendance_id', openSession.attendance_id);

    if (error) {
      return { success: false, error: 'System error recording check-out.', code: 'system_error' };
    }

    const timeStr = format(new Date(now), 'h:mm a');
    return { success: true, action: 'check_out', person_type: 'staff', name: staffName, time: timeStr };
  }
}

async function sendParentNotification(
  supabase: SupabaseClient,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  student: any,
  attendanceId: string,
  type: 'check_in' | 'check_out',
  centerName: string,
  timeStr: string
) {
  const parent = student.parent;
  if (!parent || !parent.notification_enabled || !parent.phone_number) return;

  const phone = formatPhoneE164(parent.phone_number as string);
  const body = type === 'check_in'
    ? buildCheckInMessage(student.first_name, centerName, timeStr)
    : buildCheckOutMessage(student.first_name, centerName, timeStr);

  // Insert notification log first (FR-028)
  const { data: notifRecord } = await supabase
    .from('notifications')
    .insert({
      attendance_id: attendanceId,
      attendance_type: 'student',
      notification_type: type,
      recipient: phone,
      status: 'pending',
    })
    .select()
    .single();

  // Send — failure must not affect attendance record (FR-029)
  const result = await sendSMS(phone, body);

  if (notifRecord) {
    await supabase
      .from('notifications')
      .update({
        status: result.success ? 'sent' : 'failed',
        sent_at: result.success ? new Date().toISOString() : null,
        error_message: result.error ?? null,
      })
      .eq('notification_id', notifRecord.notification_id);
  }
}

async function getCenterName(supabase: SupabaseClient): Promise<string> {
  const { data } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'center_name')
    .single();
  return data?.value ?? 'Kumon';
}

// Only close the selected visits. A repeated request cannot start a new visit.
export async function checkOutStudents(ids: string[]) {
  const supabase = createServiceClient();
  const now = new Date();
  const { data, error } = await supabase
    .from('student_attendance')
    .update({ check_out_time: now.toISOString() })
    .in('attendance_id', ids)
    .is('check_out_time', null)
    .select('attendance_id, student:student_id(first_name, parent:parent_id(notification_enabled, phone_number))');

  if (error) throw error;
  if (!data.length) return 0;

  const center = await getCenterName(supabase);
  const time = format(now, 'h:mm a');
  await Promise.all(data.map(async row => {
    try {
      await sendParentNotification(supabase, row.student, row.attendance_id, 'check_out', center, time);
    } catch {
      console.error('Parent notification failed for checkout', row.attendance_id);
    }
  }));
  return data.length;
}
