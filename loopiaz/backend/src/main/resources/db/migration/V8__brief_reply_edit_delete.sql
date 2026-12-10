-- V8: Soft-delete and edit tracking for Crew Brief replies
ALTER TABLE crew_brief_replies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE crew_brief_replies ADD COLUMN IF NOT EXISTS deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE crew_brief_replies ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
