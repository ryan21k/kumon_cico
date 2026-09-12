import { createServiceClient } from '@/lib/supabase/server';

/**
 * Checks all open student attendance sessions and fires overtime alerts.
 * FR-021 to FR-024
 */
export async function checkOvertimeSessions() {
  const supabase = createServiceClient();

  const { data: thresholdSetting } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'overtime_threshold_minutes')
    .single();
  const thresholdMinutes = parseInt(thresholdSetting?.value ?? '15', 10);

  // Only sessions where alert has NOT been sent yet (FR-023 single alert)
  const { data: openSessions } = await supabase
    .from('student_attendance')
    .select('*, student:student_id(first_name, last_name)')
    .is('check_out_time', null)
    .eq('overtime_alert_sent', false);

  if (!openSessions || openSessions.length === 0) return { processed: 0, alerts: 0 };

  const now = new Date();
  let alertCount = 0;

  for (const session of openSessions) {
    const elapsed = Math.floor((now.getTime() - new Date(session.check_in_time).getTime()) / 60000);
    const threshold = (session.allocated_minutes as number) + thresholdMinutes;

    if (elapsed >= threshold) {
      // Optimistic lock: only update if still false (prevents duplicate alerts)
      const { error } = await supabase
        .from('student_attendance')
        .update({ overtime_alert_sent: true })
        .eq('attendance_id', session.attendance_id)
        .eq('overtime_alert_sent', false);

      if (error) continue;

      // Log the alert
      const st = session.student as { first_name: string; last_name: string } | null;
      const studentName = st ? `${st.first_name} ${st.last_name}` : 'Unknown';

      await supabase.from('notifications').insert({
        attendance_id: session.attendance_id,
        attendance_type: 'overtime',
        notification_type: 'overtime_alert',
        recipient: 'admin',
        status: 'sent',
        sent_at: now.toISOString(),
      });

      console.log(`[Overtime] ${studentName}: ${elapsed}m elapsed, ${session.allocated_minutes}m allocated`);
      alertCount++;
    }
  }

  return { processed: openSessions.length, alerts: alertCount };
}

export function getOvertimeStatus(checkInTime: string, allocatedMinutes: number, overtimeThreshold = 15) {
  const now = new Date();
  const elapsed = Math.floor((now.getTime() - new Date(checkInTime).getTime()) / 60000);
  return {
    elapsedMinutes: elapsed,
    isOvertime: elapsed >= allocatedMinutes + overtimeThreshold,
    overtimeMinutes: Math.max(0, elapsed - allocatedMinutes),
  };
}
