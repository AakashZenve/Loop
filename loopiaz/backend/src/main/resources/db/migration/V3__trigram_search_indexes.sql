-- V3: Trigram GIN indexes for fast substring/ILIKE crew search at 300k+ rows
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_crew_name_trgm ON crew_members USING gin (LOWER(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_crew_location_trgm ON crew_members USING gin (LOWER(location) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_crew_languages_trgm ON crew_members USING gin (LOWER(languages) gin_trgm_ops);
