-- V2: Core B-Tree indexes for 300,000-user scale (zero full-table scans on hot paths)
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_token ON users (token);

CREATE INDEX IF NOT EXISTS idx_crew_user_id ON crew_members (user_id);
CREATE INDEX IF NOT EXISTS idx_crew_registered_id ON crew_members (registered, id);
CREATE INDEX IF NOT EXISTS idx_crew_department ON crew_members (department);
CREATE INDEX IF NOT EXISTS idx_crew_featured ON crew_members (featured) WHERE featured = true;

CREATE INDEX IF NOT EXISTS idx_casting_active_posted ON casting_calls (active, posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_casting_department ON casting_calls (department);
CREATE INDEX IF NOT EXISTS idx_casting_user_id ON casting_calls (user_id);

CREATE INDEX IF NOT EXISTS idx_studio_user_id ON studio_profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_studio_page_link ON studio_profiles (page_link);
CREATE INDEX IF NOT EXISTS idx_gallery_user_order ON gallery_photos (user_id, order_index, created_at);
CREATE INDEX IF NOT EXISTS idx_projects_user_created ON production_projects (user_id, created_at DESC);
