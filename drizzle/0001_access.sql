CREATE TABLE IF NOT EXISTS access_log (
  workspace_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  status INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS access_log_retention ON access_log(recorded_at);
