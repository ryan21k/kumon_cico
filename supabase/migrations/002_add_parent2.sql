-- Add second parent support to students table
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS parent2_id UUID REFERENCES parents(parent_id) ON DELETE SET NULL;

-- Index for join performance
CREATE INDEX IF NOT EXISTS idx_students_parent2 ON students(parent2_id) WHERE parent2_id IS NOT NULL;

-- Existing records naturally have parent2_id = NULL (backward compatible)
