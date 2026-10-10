export type UserRole = 'admin' | 'staff' | 'guest';

export interface Parent {
  parent_id: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  notification_enabled: boolean;
  created_at: string;
}

export interface Student {
  student_id: string;
  first_name: string;
  last_name: string;
  barcode_id: string | null;
  parent_id: string | null;
  parent2_id: string | null;
  subjects: number;
  allocated_minutes: number;
  active: boolean;
  created_at: string;
  parent?: Parent;
  parent2?: Parent;
}

export interface StaffMember {
  staff_id: string;
  first_name: string;
  last_name: string;
  barcode_id: string | null;
  active: boolean;
  perm_view_students: boolean;
  perm_view_student_history: boolean;
  perm_manage_students: boolean;
  perm_view_reports: boolean;
  perm_view_overtime: boolean;
  perm_view_parent_info: boolean;
  created_at: string;
}

export interface AppUser {
  user_id: string;
  auth_id: string;
  email: string;
  role: UserRole;
  staff_id: string | null;
  created_at: string;
  last_login: string | null;
  staff?: StaffMember;
}

export interface StudentAttendance {
  attendance_id: string;
  student_id: string;
  check_in_time: string;
  check_out_time: string | null;
  allocated_minutes: number;
  overtime_alert_sent: boolean;
  created_at: string;
  student?: Student;
}

export interface StaffAttendance {
  attendance_id: string;
  staff_id: string;
  check_in_time: string;
  check_out_time: string | null;
  created_at: string;
  staff?: StaffMember;
}

export interface Notification {
  notification_id: string;
  attendance_id: string | null;
  attendance_type: 'student' | 'staff' | 'overtime';
  notification_type: 'check_in' | 'check_out' | 'overtime_alert';
  recipient: string;
  status: 'pending' | 'sent' | 'failed';
  sent_at: string | null;
  error_message: string | null;
  created_at: string;
}

export interface AuditLog {
  log_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  user?: AppUser;
}

export interface SystemSetting {
  key: string;
  value: string;
  updated_at: string;
}

export type ScanResult =
  | { success: true; action: 'check_in' | 'check_out'; person_type: 'student' | 'staff'; name: string; time: string; message?: string }
  | { success: false; error: string; code: 'unknown_barcode' | 'already_checked_in' | 'not_checked_in' | 'inactive' | 'system_error' };

export interface DashboardStats {
  students_currently_in: number;
  students_checked_in_today: number;
  students_checked_out_today: number;
  staff_currently_in: number;
  overtime_alerts: number;
  recent_activity: RecentActivity[];
  current_students: CurrentStudent[];
  current_staff: CurrentStaffMember[];
}

export interface RecentActivity {
  id: string;
  name: string;
  action: 'check_in' | 'check_out';
  person_type: 'student' | 'staff';
  time: string;
}

export interface CurrentStudent {
  attendance_id: string;
  student_id: string;
  name: string;
  check_in_time: string;
  allocated_minutes: number;
  is_overtime: boolean;
  elapsed_minutes: number;
}

export interface CurrentStaffMember {
  attendance_id: string;
  staff_id: string;
  name: string;
  check_in_time: string;
}

export interface AttendanceReportRow {
  attendance_id: string;
  name: string;
  type: 'student' | 'staff';
  date: string;
  check_in_time: string;
  check_out_time: string | null;
  duration_minutes: number | null;
}

export interface StaffPermissions {
  perm_view_students: boolean;
  perm_view_student_history: boolean;
  perm_manage_students: boolean;
  perm_view_reports: boolean;
  perm_view_overtime: boolean;
  perm_view_parent_info: boolean;
}
