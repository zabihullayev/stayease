-- Adds uploaded room pictures. Safe to run more than once and keeps all data.
CREATE TABLE IF NOT EXISTS room_images (
  room_id INTEGER PRIMARY KEY REFERENCES rooms (id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data BYTEA NOT NULL CHECK (octet_length(data) <= 2097152),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
