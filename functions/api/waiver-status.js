/**
 * POST /api/waiver-status
 * Privacy-safe check so returning participants can verify whether their
 * one-time liability waiver is already on file before buying classes.
 */

import { ensureSchema, jsonResponse, logEvent } from '../_lib/db.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.DB) {
    logEvent('waiver_status.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) {
    return jsonResponse({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  try {
    await ensureSchema(env.DB);

    const row = await env.DB
      .prepare(
        `SELECT is_member, signed_at_utc
         FROM waivers
         WHERE lower(email) = ?
         ORDER BY signed_at_utc DESC
         LIMIT 1`
      )
      .bind(email)
      .first();

    const signed = Boolean(row);
    logEvent('waiver_status.checked', { signed });

    return jsonResponse({
      ok: true,
      signed,
      isMember: signed ? Boolean(row.is_member) : false,
      signedAtUtc: signed ? row.signed_at_utc : null
    });
  } catch (err) {
    logEvent('waiver_status.error', {
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to check waiver status right now.' }, 500);
  }
}
