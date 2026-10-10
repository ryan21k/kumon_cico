-- ============================================================
-- Migration 002: Add second parent + guest role support
-- ============================================================

-- Add second parent column to students table
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS parent2_id UUID REFERENCES parents(parent_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_students_parent2 ON students(parent2_id) WHERE parent2_id IS NOT NULL;

-- Update the users role constraint to allow 'guest'
-- (no-op if the constraint already allows it from 001)
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'staff', 'guest'));
