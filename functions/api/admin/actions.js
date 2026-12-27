/**
 * POST /api/admin/actions
 * Authenticated instructor actions for Minet's Dashboard:
 *  - record_payment: log a Cash, Zelle, Check, Venmo, Stripe, or Comp package/payment
 *  - check_in: deduct 1 (or N) class credits for a participant
 *  - undo_check_in: remove an attendance record by ID
 *  - delete_participant: remove test records across tables for an exact email
 */

import { ensureSchema, jsonResponse, logEvent } from '../../_lib/db.js';
import { requireAdmin } from '../../_lib/roster.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_METHODS = new Set(['stripe', 'cash', 'zelle', 'check', 'venmo', 'comp']);
const VALID_STATUSES = new Set(['paid', 'unpaid', 'failed', 'refunded', 'expired']);
const VALID_KINDS = new Set([
  'intro',
  'single',
  'pack_8',
  'unlimited',
  'private_solo',
  'private_duo',
  'private_group',
  'other'
]);

export async function onRequestPost(context) {
  const { request, env } = context;
  const authError = await requireAdmin(request, env, 'admin_actions');
  if (authError) return authError;

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  try {
    await ensureSchema(env.DB);

    if (action === 'record_payment') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const isMember = body.isMember === true || body.isMember === 1 || body.isMember === 'true';
      const memberNumber =
        isMember && typeof body.memberNumber === 'string' && body.memberNumber.trim()
          ? body.memberNumber.trim()
          : null;
      const packageName = typeof body.packageName === 'string' ? body.packageName.trim() : '';
      const packageKind = VALID_KINDS.has(body.packageKind) ? body.packageKind : 'single';
      const creditsRaw = Number(body.creditsTotal);
      const creditsTotal =
        creditsRaw === -1
          ? -1
          : Number.isFinite(creditsRaw) && creditsRaw >= 0
            ? Math.floor(creditsRaw)
            : 1;
      const amountDollars = Number(body.amountDollars);
      const amountCents =
        Number.isFinite(amountDollars) && amountDollars >= 0 ? Math.round(amountDollars * 100) : 0;
      const paymentStatus = VALID_STATUSES.has(body.paymentStatus) ? body.paymentStatus : 'paid';
      const paymentMethod = VALID_METHODS.has(body.paymentMethod) ? body.paymentMethod : 'cash';
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';

      let expiresAtUtc = null;
      const expiresInDays = Number(body.expiresInDays);
      if (Number.isFinite(expiresInDays) && expiresInDays > 0) {
        expiresAtUtc = new Date(Date.now() + expiresInDays * 86400 * 1000).toISOString();
      }

      if (fullName.length < 2 || !EMAIL_RE.test(email) || !packageName) {
        return jsonResponse(
          { ok: false, error: 'Full name, valid email, and package name are required.' },
          400
        );
      }

      const id = crypto.randomUUID();
      const paidAtUtc = new Date().toISOString();

      await env.DB
        .prepare(
          `INSERT INTO payments (
             id, email, full_name, phone, is_member, member_number,
             package_name, package_kind, credits_total, amount_cents,
             payment_status, payment_method, expires_at_utc, notes, paid_at_utc
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          email,
          fullName,
          phone || null,
          isMember ? 1 : 0,
          memberNumber,
          packageName,
          packageKind,
          creditsTotal,
          amountCents,
          paymentStatus,
          paymentMethod,
          expiresAtUtc,
          notes || null,
          paidAtUtc
        )
        .run();

      logEvent('admin_actions.record_payment', {
        id,
        packageKind,
        creditsTotal,
        amountCents,
        paymentStatus,
        paymentMethod
      });
      return jsonResponse({ ok: true, id, paidAtUtc });
    }

    if (action === 'check_in') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const classId = typeof body.classId === 'string' && body.classId.trim() ? body.classId.trim() : null;
      const classLabel =
        typeof body.classLabel === 'string' && body.classLabel.trim()
          ? body.classLabel.trim()
          : classId || 'Mat Pilates Session';
      const creditsUsedRaw = Number(body.creditsUsed);
      const creditsUsed =
        Number.isFinite(creditsUsedRaw) && creditsUsedRaw >= 1 ? Math.floor(creditsUsedRaw) : 1;
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

      if (!EMAIL_RE.test(email)) {
        return jsonResponse({ ok: false, error: 'Valid participant email is required.' }, 400);
      }

      const id = crypto.randomUUID();
      const checkedInAtUtc = new Date().toISOString();

      await env.DB
        .prepare(
          `INSERT INTO attendance (id, email, full_name, class_id, class_label, credits_used, checked_in_at_utc, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(id, email, fullName || email, classId, classLabel, creditsUsed, checkedInAtUtc, notes || null)
        .run();

      logEvent('admin_actions.check_in', { id, classId, creditsUsed });
      return jsonResponse({ ok: true, id, checkedInAtUtc });
    }

    if (action === 'undo_check_in') {
      const attendanceId = typeof body.attendanceId === 'string' ? body.attendanceId.trim() : '';
      if (!attendanceId) {
        return jsonResponse({ ok: false, error: 'attendanceId is required.' }, 400);
      }
      const res = await env.DB.prepare('DELETE FROM attendance WHERE id = ?').bind(attendanceId).run();
      const deleted = Number(res && res.meta && res.meta.changes) || 0;
      logEvent('admin_actions.undo_check_in', { attendanceId, deleted });
      return jsonResponse({ ok: true, deleted });
    }

    if (action === 'delete_participant') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!EMAIL_RE.test(email)) {
        return jsonResponse({ ok: false, error: 'Valid participant email is required.' }, 400);
      }
      await env.DB.batch([
        env.DB.prepare('DELETE FROM reservations WHERE lower(email) = ?').bind(email),
        env.DB.prepare('DELETE FROM waivers WHERE lower(email) = ?').bind(email),
        env.DB.prepare('DELETE FROM payments WHERE lower(email) = ?').bind(email),
        env.DB.prepare('DELETE FROM attendance WHERE lower(email) = ?').bind(email)
      ]);
      logEvent('admin_actions.delete_participant', { deletedEmailDomain: email.split('@')[1] || '' });
      return jsonResponse({ ok: true, email });
    }

    return jsonResponse({ ok: false, error: `Unknown action: ${action || '(empty)'}` }, 400);
  } catch (err) {
    logEvent('admin_actions.error', {
      action,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to complete action right now.' }, 500);
  }
}
