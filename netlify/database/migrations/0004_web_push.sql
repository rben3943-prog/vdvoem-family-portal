CREATE TABLE push_subscriptions (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL,
 session_hash TEXT NOT NULL,
 endpoint TEXT NOT NULL,
 p256dh TEXT NOT NULL,
 auth TEXT NOT NULL,
 created_at BIGINT NOT NULL
);
CREATE INDEX push_member_idx ON push_subscriptions(member_id);
CREATE TABLE push_events (id TEXT PRIMARY KEY, created_at BIGINT NOT NULL);
