CREATE INDEX IF NOT EXISTS users_username_trgm_idx
  ON users USING gin (lower(username) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS users_display_name_trgm_idx
  ON users USING gin (lower(coalesce(display_name, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS users_location_trgm_idx
  ON users USING gin (lower(coalesce(location, '')) gin_trgm_ops);
