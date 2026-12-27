/**
 * Shared D1 schema bootstrap and cryptographic helpers for Pages Functions.
 */

export const CLASS_SEEDS = [
  {
    id: 'thu-jan-21',
    title: 'Free Introductory Session',
    session_date: '2027-01-21',
    time_label: '8:00 am – 9:00 am',
    kind: 'intro',
    capacity: 8
  },
  {
    id: 'sat-jan-23',
    title: 'Free Introductory Session',
    session_date: '2027-01-23',
    time_label: '10:00 am – 11:00 am',
    kind: 'intro',
    capacity: 8
  },
  {
    id: 'feb-02',
    title: 'Tue, Feb 2 — Morning Group',
    session_date: '2027-02-02',
    time_label: '8:00 am – 9:00 am',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-04',
    title: 'Thu, Feb 4 — Evening Group',
    session_date: '2027-02-04',
    time_label: '5:30 pm – 6:30 pm',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-09',
    title: 'Tue, Feb 9 — Morning Group',
    session_date: '2027-02-09',
    time_label: '8:00 am – 9:00 am',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-11',
    title: 'Thu, Feb 11 — Evening Group',
    session_date: '2027-02-11',
    time_label: '5:30 pm – 6:30 pm',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-16',
    title: 'Tue, Feb 16 — Morning Group',
    session_date: '2027-02-16',
    time_label: '8:00 am – 9:00 am',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-18',
    title: 'Thu, Feb 18 — Evening Group',
    session_date: '2027-02-18',
    time_label: '5:30 pm – 6:30 pm',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-23',
    title: 'Tue, Feb 23 — Morning Group',
    session_date: '2027-02-23',
    time_label: '8:00 am – 9:00 am',
    kind: 'group',
    capacity: 8
  },
  {
    id: 'feb-25',
    title: 'Thu, Feb 25 — Evening Group',
    session_date: '2027-02-25',
    time_label: '5:30 pm – 6:30 pm',
    kind: 'group',
    capacity: 8
  }
];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    session_date TEXT NOT NULL,
    time_label TEXT NOT NULL,
    kind TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 8
  )`,
  `CREATE TABLE IF NOT EXISTS waivers (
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
  )`,
  `CREATE TABLE IF NOT EXISTS reservations (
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
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    stripe_event_id TEXT UNIQUE,
    stripe_session_id TEXT UNIQUE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT,
    is_member INTEGER NOT NULL DEFAULT 0,
    member_number TEXT,
    package_name TEXT NOT NULL,
    package_kind TEXT NOT NULL DEFAULT 'single',
    credits_total INTEGER NOT NULL DEFAULT 1,
    amount_cents INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'paid',
    payment_method TEXT NOT NULL DEFAULT 'stripe',
    expires_at_utc TEXT,
    notes TEXT,
    paid_at_utc TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    class_id TEXT,
    class_label TEXT,
    credits_used INTEGER NOT NULL DEFAULT 1,
    checked_in_at_utc TEXT NOT NULL,
    notes TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reservations_class_status ON reservations (class_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_reservations_email ON reservations (email)`,
  `CREATE INDEX IF NOT EXISTS idx_waivers_signed_at ON waivers (signed_at_utc)`,
  `CREATE INDEX IF NOT EXISTS idx_waivers_email ON waivers (email)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_email ON payments (email)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON payments (paid_at_utc)`,
  `CREATE INDEX IF NOT EXISTS idx_attendance_email ON attendance (email)`,
  `CREATE INDEX IF NOT EXISTS idx_attendance_checked_in ON attendance (checked_in_at_utc)`
];

/**
 * Ensures tables, indexes, and the 10 seeded classes exist in D1.
 */
export async function ensureSchema(db) {
  const seedSql =
    `INSERT OR IGNORE INTO classes (id, title, session_date, time_label, kind, capacity)
     VALUES (?, ?, ?, ?, ?, ?)`;

  const statements = [
    ...SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)),
    ...CLASS_SEEDS.map((cls) =>
      db.prepare(seedSql).bind(cls.id, cls.title, cls.session_date, cls.time_label, cls.kind, cls.capacity)
    )
  ];

  await db.batch(statements);
}

/**
 * Computes lowercase SHA-256 hex digest using Web Crypto.
 */
export async function sha256Hex(str) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(str));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Constant-time string comparison via SHA-256 digests and XOR accumulation.
 */
export async function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || b.length === 0) {
    return false;
  }
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b))
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Standard JSON response helper with no-store caching by default.
 */
export function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

/**
 * Structured JSON logger that avoids logging secrets.
 */
export function logEvent(event, fields = {}) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      event,
      ...fields
    })
  );
}
