CREATE TABLE home_photo (
 id TEXT PRIMARY KEY CHECK (id='home'),
 image_base64 TEXT NOT NULL CHECK (length(image_base64)<=800000),
 width INTEGER NOT NULL,
 height INTEGER NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
