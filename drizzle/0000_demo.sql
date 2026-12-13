CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  state BLOB NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS rooms_expiry ON rooms(expires);
