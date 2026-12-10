-- V4: Index users.phone for fast mobile OTP login lookups
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);
