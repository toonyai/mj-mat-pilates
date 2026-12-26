/**
 * GET /api/availability
 * Returns live spot counts for all 10 scheduled classes.
 */

import { ensureSchema, jsonResponse, logEvent } from '../_lib/db.js';

export async function onRequestGet(context) {
  const { env } = context;

  if (!env || !env.DB) {
    logEvent('availability.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  try {
    await ensureSchema(env.DB);

    const { results } = await env.DB.prepare(
      `SELECT
         c.id,
         c.title,
         c.session_date,
         c.time_label,
         c.kind,
         c.capacity,
         COUNT(r.id) AS booked
       FROM classes c
       LEFT JOIN reservations r
         ON r.class_id = c.id AND r.status = 'confirmed'
       GROUP BY c.id
       ORDER BY c.session_date ASC, c.time_label ASC`
    ).all();

    const classes = (results || []).map((row) => {
      const capacity = Number(row.capacity) || 8;
      const booked = Number(row.booked) || 0;
      const remaining = Math.max(0, capacity - booked);
      return {
        id: row.id,
        title: row.title,
        session_date: row.session_date,
        time_label: row.time_label,
        kind: row.kind,
        capacity,
        booked,
        remaining,
        isFull: remaining <= 0
      };
    });

    return jsonResponse({ ok: true, classes }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    logEvent('availability.error', {
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to load class availability right now.' }, 500);
  }
}
