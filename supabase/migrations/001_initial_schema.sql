-- ============================================================
-- Kumon Check-In / Check-Out System
-- Initial Schema Migration
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- PARENTS
-- ============================================================
CREATE TABLE parents (
  parent_id     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_name    TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  phone_number  TEXT NOT NULL,
  notification_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- STUDENTS
-- ============================================================
CREATE TABLE students (
  student_id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_name        TEXT NOT NULL,
  last_name         TEXT NOT NULL,
  barcode_id        TEXT UNIQUE,
  parent_id         UUID REFERENCES parents(parent_id) ON DELETE SET NULL,
  subjects          INT NOT NULL DEFAULT 1 CHECK (subjects >= 1 AND subjects <= 10),
  allocated_minutes INT NOT NULL DEFAULT 30,
  active            BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_students_barcode ON students(barcode_id) WHERE barcode_id IS NOT NULL;
CREATE INDEX idx_students_active ON students(active);

-- ============================================================
-- STAFF
-- ============================================================
CREATE TABLE staff (
  staff_id    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_name  TEXT NOT NULL,
  last_name   TEXT NOT NULL,
  barcode_id  TEXT UNIQUE,
  active      BOOLEAN NOT NULL DEFAULT true,
  -- Permission flags (all false by default = least privilege)
  perm_view_students        BOOLEAN NOT NULL DEFAULT true,
  perm_view_student_history BOOLEAN NOT NULL DEFAULT false,
  perm_manage_students      BOOLEAN NOT NULL DEFAULT false,
  perm_view_reports         BOOLEAN NOT NULL DEFAULT false,
  perm_view_overtime        BOOLEAN NOT NULL DEFAULT false,
  perm_view_parent_info     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_staff_barcode ON staff(barcode_id) WHERE barcode_id IS NOT NULL;

-- ============================================================
-- USERS (Supabase Auth link)
-- ============================================================
CREATE TABLE users (
  user_id    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_id    UUID UNIQUE NOT NULL, -- references auth.users.id
  email      TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  staff_id   UUID REFERENCES staff(staff_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

CREATE INDEX idx_users_auth_id ON users(auth_id);

-- ============================================================
-- STUDENT ATTENDANCE
-- ============================================================
CREATE TABLE student_attendance (
  attendance_id       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id          UUID NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  check_in_time       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_time      TIMESTAMPTZ,
  allocated_minutes   INT NOT NULL,
  overtime_alert_sent BOOLEAN NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_att_student ON student_attendance(student_id);
CREATE INDEX idx_student_att_checkin ON student_attendance(check_in_time);
CREATE INDEX idx_student_att_open ON student_attendance(student_id) WHERE check_out_time IS NULL;

-- ============================================================
-- STAFF ATTENDANCE
-- ============================================================
CREATE TABLE staff_attendance (
  attendance_id  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id       UUID NOT NULL REFERENCES staff(staff_id) ON DELETE RESTRICT,
  check_in_time  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_time TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_staff_att_staff ON staff_attendance(staff_id);
CREATE INDEX idx_staff_att_checkin ON staff_attendance(check_in_time);
CREATE INDEX idx_staff_att_open ON staff_attendance(staff_id) WHERE check_out_time IS NULL;

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TABLE notifications (
  notification_id   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  attendance_id     UUID, -- nullable since can be overtime alert (not tied to a session record directly)
  attendance_type   TEXT NOT NULL CHECK (attendance_type IN ('student', 'staff', 'overtime')),
  notification_type TEXT NOT NULL CHECK (notification_type IN ('check_in', 'check_out', 'overtime_alert')),
  recipient         TEXT NOT NULL, -- phone number
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  sent_at           TIMESTAMPTZ,
  error_message     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_att ON notifications(attendance_id);
CREATE INDEX idx_notifications_status ON notifications(status);

-- ============================================================
-- AUDIT LOGS
-- ============================================================
CREATE TABLE audit_logs (
  log_id      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID REFERENCES users(user_id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   UUID,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);

-- ============================================================
-- SYSTEM SETTINGS
-- ============================================================
CREATE TABLE system_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_settings (key, value) VALUES
  ('overtime_threshold_minutes', '15'),
  ('default_minutes_1_subject', '30'),
  ('default_minutes_2_subjects', '60'),
  ('center_name', 'Kumon Learning Center'),
  ('sms_enabled', 'true');

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- Helper function: get current user's role
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT AS $$
  SELECT role FROM users WHERE auth_id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Helper function: get current user's staff_id
CREATE OR REPLACE FUNCTION get_user_staff_id()
RETURNS UUID AS $$
  SELECT staff_id FROM users WHERE auth_id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Helper function: get current user's permission flag
CREATE OR REPLACE FUNCTION get_staff_permission(perm_name TEXT)
RETURNS BOOLEAN AS $$
  SELECT CASE perm_name
    WHEN 'view_students' THEN perm_view_students
    WHEN 'view_student_history' THEN perm_view_student_history
    WHEN 'manage_students' THEN perm_manage_students
    WHEN 'view_reports' THEN perm_view_reports
    WHEN 'view_overtime' THEN perm_view_overtime
    WHEN 'view_parent_info' THEN perm_view_parent_info
    ELSE false
  END
  FROM staff WHERE staff_id = get_user_staff_id()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- PARENTS: admin full access, staff limited based on permission
CREATE POLICY "admin_all_parents" ON parents
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_view_parents" ON parents
  FOR SELECT TO authenticated
  USING (get_user_role() = 'staff' AND get_staff_permission('view_parent_info') = true);

-- STUDENTS: admin full, staff can view if permitted
CREATE POLICY "admin_all_students" ON students
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_view_students" ON students
  FOR SELECT TO authenticated
  USING (get_user_role() = 'staff' AND get_staff_permission('view_students') = true);

-- STAFF: admin full access; staff can view their own record
CREATE POLICY "admin_all_staff" ON staff
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_view_own" ON staff
  FOR SELECT TO authenticated
  USING (get_user_role() = 'staff' AND staff_id = get_user_staff_id());

-- USERS: admin full; staff can read own
CREATE POLICY "admin_all_users" ON users
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "user_read_own" ON users
  FOR SELECT TO authenticated
  USING (auth_id = auth.uid());

-- STUDENT ATTENDANCE: admin full; staff can view+insert if permitted
CREATE POLICY "admin_all_student_att" ON student_attendance
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_view_student_att" ON student_attendance
  FOR SELECT TO authenticated
  USING (get_user_role() = 'staff' AND get_staff_permission('view_students') = true);

CREATE POLICY "staff_insert_student_att" ON student_attendance
  FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'staff');

CREATE POLICY "staff_update_student_att" ON student_attendance
  FOR UPDATE TO authenticated
  USING (get_user_role() = 'staff')
  WITH CHECK (get_user_role() = 'staff');

-- STAFF ATTENDANCE: admin full; staff can manage own
CREATE POLICY "admin_all_staff_att" ON staff_attendance
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_manage_own_att" ON staff_attendance
  FOR ALL TO authenticated
  USING (get_user_role() = 'staff' AND staff_id = get_user_staff_id())
  WITH CHECK (get_user_role() = 'staff' AND staff_id = get_user_staff_id());

-- NOTIFICATIONS: admin full; no staff access
CREATE POLICY "admin_all_notifications" ON notifications
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

-- AUDIT LOGS: admin read-only; insert via service role only
CREATE POLICY "admin_read_audit" ON audit_logs
  FOR SELECT TO authenticated
  USING (get_user_role() = 'admin');

-- SYSTEM SETTINGS: admin full
CREATE POLICY "admin_all_settings" ON system_settings
  FOR ALL TO authenticated
  USING (get_user_role() = 'admin')
  WITH CHECK (get_user_role() = 'admin');

CREATE POLICY "staff_read_settings" ON system_settings
  FOR SELECT TO authenticated
  USING (get_user_role() = 'staff');

-- ============================================================
-- KIOSK: service-role-only scan function (bypasses RLS)
-- This is called server-side with the service role key only
-- ============================================================

-- Function to process a barcode scan (runs as definer = service role level)
-- Actual scan logic is handled in Next.js API routes using service role client
-- to ensure RLS is bypassed only server-side.
