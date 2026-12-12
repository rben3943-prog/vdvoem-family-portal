CREATE TABLE calendar_reminders (
 id TEXT PRIMARY KEY,
 state TEXT NOT NULL,
 lease_until BIGINT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 1,
 created_at BIGINT NOT NULL
);
