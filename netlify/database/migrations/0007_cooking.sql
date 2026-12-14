CREATE TABLE cooking_settings (
 id TEXT PRIMARY KEY CHECK (id='home'),
 payload TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
