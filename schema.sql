-- m.j. Mat Pilates — Cloudflare D1 Schema & Initial Class Seeds
-- Matches runtime bootstrap in functions/_lib/db.js (idempotent).

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  session_date TEXT NOT NULL,
  time_label TEXT NOT NULL,
  kind TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 8
);

CREATE TABLE IF NOT EXISTS waivers (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  session_id TEXT NOT NULL,
  session_label TEXT NOT NULL,
  is_member INTEGER NOT NULL DEFAULT 0,
  member_number TEXT,
  emergency_name TEXT NOT NULL,
  emergency_phone TEXT NOT NULL,
  photo_release INTEGER NOT NULL DEFAULT 0,
  typed_signature TEXT NOT NULL,
  waiver_version TEXT NOT NULL DEFAULT '2027-v1',
  waiver_sha256 TEXT NOT NULL,
  signed_at_utc TEXT NOT NULL,
  signer_ip TEXT,
  signer_user_agent TEXT
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  is_member INTEGER NOT NULL DEFAULT 0,
  member_number TEXT,
  waiver_id TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed',
  created_at_utc TEXT NOT NULL,
  UNIQUE(class_id, email)
);

CREATE INDEX IF NOT EXISTS idx_reservations_class_status
  ON reservations (class_id, status);

CREATE INDEX IF NOT EXISTS idx_reservations_email
  ON reservations (email);

CREATE INDEX IF NOT EXISTS idx_waivers_signed_at
  ON waivers (signed_at_utc);

INSERT OR IGNORE INTO classes (id, title, session_date, time_label, kind, capacity) VALUES
  ('thu-jan-21', 'Free Introductory Session', '2027-01-21', '8:00 am – 9:00 am', 'intro', 8),
  ('sat-jan-23', 'Free Introductory Session', '2027-01-23', '10:00 am – 11:00 am', 'intro', 8),
  ('feb-02', 'Tue, Feb 2 — Morning Group', '2027-02-02', '8:00 am – 9:00 am', 'group', 8),
  ('feb-04', 'Thu, Feb 4 — Evening Group', '2027-02-04', '5:30 pm – 6:30 pm', 'group', 8),
  ('feb-09', 'Tue, Feb 9 — Morning Group', '2027-02-09', '8:00 am – 9:00 am', 'group', 8),
  ('feb-11', 'Thu, Feb 11 — Evening Group', '2027-02-11', '5:30 pm – 6:30 pm', 'group', 8),
  ('feb-16', 'Tue, Feb 16 — Morning Group', '2027-02-16', '8:00 am – 9:00 am', 'group', 8),
  ('feb-18', 'Thu, Feb 18 — Evening Group', '2027-02-18', '5:30 pm – 6:30 pm', 'group', 8),
  ('feb-23', 'Tue, Feb 23 — Morning Group', '2027-02-23', '8:00 am – 9:00 am', 'group', 8),
  ('feb-25', 'Thu, Feb 25 — Evening Group', '2027-02-25', '5:30 pm – 6:30 pm', 'group', 8);
