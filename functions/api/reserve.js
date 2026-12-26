/**
 * POST /api/reserve
 * Atomically reserves a spot in a class, enforcing the 8-spot capacity cap in D1.
 */

import { ensureSchema, jsonResponse, logEvent } from '../_lib/db.js';
import { sendReservationEmails } from '../_lib/email.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function getRemaining(db, classId, fallbackCapacity = 8) {
  const row = await db
    .prepare(
      `SELECT
         c.capacity,
         (SELECT COUNT(*) FROM reservations r WHERE r.class_id = c.id AND r.status = 'confirmed') AS booked
       FROM classes c
       WHERE c.id = ?`
    )
    .bind(classId)
    .first();

  if (!row) return 0;
  const capacity = Number(row.capacity) || fallbackCapacity;
  const booked = Number(row.booked) || 0;
  return Math.max(0, capacity - booked);
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.DB) {
    logEvent('reserve.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const classId = typeof body.classId === 'string' ? body.classId.trim() : '';
  const fullName = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const isMember = body.isMember === true || body.isMember === 1 || body.isMember === 'true';
  const memberNumber =
    isMember && typeof body.memberNumber === 'string' && body.memberNumber.trim()
      ? body.memberNumber.trim()
      : null;

  if (!classId || fullName.length < 2 || !EMAIL_RE.test(email) || phone.length < 7) {
    return jsonResponse(
      {
        ok: false,
        error: 'Please enter a valid session, full name, email address, and phone number.'
      },
      400
    );
  }

  try {
    await ensureSchema(env.DB);

    const cls = await env.DB
      .prepare('SELECT id, title, session_date, time_label, kind, capacity FROM classes WHERE id = ?')
      .bind(classId)
      .first();

    if (!cls) {
      return jsonResponse({ ok: false, error: 'Selected session was not found.' }, 404);
    }

    const existing = await env.DB
      .prepare(
        `SELECT id, status FROM reservations
         WHERE class_id = ? AND email = ? AND status = 'confirmed'
         LIMIT 1`
      )
      .bind(classId, email)
      .first();

    if (existing) {
      const remaining = await getRemaining(env.DB, classId, Number(cls.capacity) || 8);
      logEvent('reserve.already_reserved', { classId, reservationId: existing.id, remaining });
      return jsonResponse({
        ok: true,
        alreadyReserved: true,
        reservationId: existing.id,
        remaining
      });
    }

    const reservationId = crypto.randomUUID();
    const createdAtUtc = new Date().toISOString();

    let insertResult;
    try {
      insertResult = await env.DB
        .prepare(
          `INSERT INTO reservations (
             id, class_id, full_name, email, phone, is_member, member_number, waiver_id, status, created_at_utc
           )
           SELECT ?, ?, ?, ?, ?, ?, ?, NULL, 'confirmed', ?
           WHERE (
             SELECT COUNT(*) FROM reservations WHERE class_id = ? AND status = 'confirmed'
           ) < (
             SELECT capacity FROM classes WHERE id = ?
           )`
        )
        .bind(
          reservationId,
          classId,
          fullName,
          email,
          phone,
          isMember ? 1 : 0,
          memberNumber,
          createdAtUtc,
          classId,
          classId
        )
        .run();
    } catch (insertErr) {
      const msg = insertErr instanceof Error ? insertErr.message : '';
      if (msg.toLowerCase().includes('unique')) {
        const dupe = await env.DB
          .prepare(
            `SELECT id FROM reservations
             WHERE class_id = ? AND email = ? AND status = 'confirmed'
             LIMIT 1`
          )
          .bind(classId, email)
          .first();
        if (dupe) {
          const remaining = await getRemaining(env.DB, classId, Number(cls.capacity) || 8);
          return jsonResponse({
            ok: true,
            alreadyReserved: true,
            reservationId: dupe.id,
            remaining
          });
        }
      }
      throw insertErr;
    }

    const changes = Number(insertResult && insertResult.meta && insertResult.meta.changes) || 0;
    if (changes === 0) {
      logEvent('reserve.full', { classId });
      return jsonResponse(
        { ok: false, error: 'This session is currently full (8 of 8 spots taken).' },
        409
      );
    }

    const capacity = Number(cls.capacity) || 8;
    const remaining = await getRemaining(env.DB, classId, capacity);

    let emailSent = false;
    try {
      const emailResult = await sendReservationEmails(env, {
        reservationId,
        classId,
        classTitle: cls.title,
        sessionDate: cls.session_date,
        timeLabel: cls.time_label,
        fullName,
        email,
        phone,
        isMember,
        memberNumber,
        remaining,
        capacity
      });
      emailSent = Boolean(emailResult && emailResult.sent);
    } catch (_) {
      emailSent = false;
    }

    logEvent('reserve.created', {
      classId,
      reservationId,
      isMember,
      remaining,
      emailSent
    });

    return jsonResponse({
      ok: true,
      reservationId,
      remaining,
      emailSent
    });
  } catch (err) {
    logEvent('reserve.error', {
      classId,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to complete your reservation right now.' }, 500);
  }
}
