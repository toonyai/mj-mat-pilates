/**
 * POST /api/stripe-webhook
 * Verifies Stripe webhook signatures (HMAC-SHA256 via Web Crypto) and records
 * completed/failed/refunded Checkout payments into D1 idempotently so Minet's
 * Instructor Dashboard updates automatically when students pay via Stripe.
 */

import { ensureSchema, jsonResponse, logEvent, timingSafeEqualStr } from '../_lib/db.js';

const MAX_TOLERANCE_SECONDS = 300;

const SLOT_CATALOG = {
  memberSingle: { name: 'Member — Single Class', kind: 'single', unitCents: 1000, defaultCredits: 1, isMember: true, expiresDays: null },
  memberPack: { name: 'Member — Monthly 8-Class Pack', kind: 'pack_8', unitCents: 7200, defaultCredits: 8, isMember: true, expiresDays: 31 },
  nonmemberSingle: { name: 'Non-Member — Single Class', kind: 'single', unitCents: 1500, defaultCredits: 1, isMember: false, expiresDays: null },
  nonmemberPack: { name: 'Non-Member — Monthly 8-Class Pack', kind: 'pack_8', unitCents: 10800, defaultCredits: 8, isMember: false, expiresDays: 31 },
  memberSoloSingle: { name: 'Member — Private Solo', kind: 'private_solo', unitCents: 6500, defaultCredits: 1, isMember: true, expiresDays: null },
  memberSoloPack: { name: 'Member — Private Solo (3+ Pack)', kind: 'private_solo', unitCents: 5800, defaultCredits: 3, isMember: true, expiresDays: null },
  nonmemberSoloSingle: { name: 'Non-Member — Private Solo', kind: 'private_solo', unitCents: 7500, defaultCredits: 1, isMember: false, expiresDays: null },
  nonmemberSoloPack: { name: 'Non-Member — Private Solo (3+ Pack)', kind: 'private_solo', unitCents: 6000, defaultCredits: 3, isMember: false, expiresDays: null },
  memberDuoSingle: { name: 'Member — Private Duo', kind: 'private_duo', unitCents: 3300, defaultCredits: 1, isMember: true, expiresDays: null },
  memberDuoPack: { name: 'Member — Private Duo (3+ Pack)', kind: 'private_duo', unitCents: 2900, defaultCredits: 3, isMember: true, expiresDays: null },
  nonmemberDuoSingle: { name: 'Non-Member — Private Duo', kind: 'private_duo', unitCents: 3700, defaultCredits: 1, isMember: false, expiresDays: null },
  nonmemberDuoPack: { name: 'Non-Member — Private Duo (3+ Pack)', kind: 'private_duo', unitCents: 3000, defaultCredits: 3, isMember: false, expiresDays: null },
  memberPrivateGroup: { name: 'Member — Private Group (3–8)', kind: 'private_group', unitCents: 2400, defaultCredits: 1, isMember: true, expiresDays: null },
  nonmemberPrivateGroup: { name: 'Non-Member — Private Group (3–8)', kind: 'private_group', unitCents: 2800, defaultCredits: 1, isMember: false, expiresDays: null }
};

function parseStripeSignature(header) {
  if (!header || typeof header !== 'string') return null;
  let timestamp = null;
  const signatures = [];
  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 't') timestamp = val;
    if (key === 'v1' && val) signatures.push(val);
  }
  if (!timestamp || signatures.length === 0) return null;
  return { timestamp, signatures };
}

async function computeHmacSha256Hex(secret, payload) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const bytes = new Uint8Array(sig);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function verifyStripeSignature(rawBody, sigHeader, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const parsed = parseStripeSignature(sigHeader);
  if (!parsed) return { ok: false, reason: 'missing_signature' };

  const tsNum = Number(parsed.timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > MAX_TOLERANCE_SECONDS) {
    return { ok: false, reason: 'timestamp_out_of_range' };
  }

  const expected = await computeHmacSha256Hex(secret, `${parsed.timestamp}.${rawBody}`);
  for (const candidate of parsed.signatures) {
    if (await timingSafeEqualStr(candidate, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: 'signature_mismatch' };
}

function inferPackageFromSession(session) {
  const meta = (session && session.metadata) || {};
  const amountCents = Number(session && session.amount_total) || 0;
  const slotInfo = meta.slot && SLOT_CATALOG[meta.slot] ? SLOT_CATALOG[meta.slot] : null;

  if (slotInfo) {
    let creditsTotal = slotInfo.defaultCredits;
    if (
      slotInfo.kind !== 'pack_8' &&
      slotInfo.kind !== 'private_group' &&
      slotInfo.unitCents > 0 &&
      amountCents >= slotInfo.unitCents
    ) {
      const inferredQty = Math.round(amountCents / slotInfo.unitCents);
      if (inferredQty >= 1 && inferredQty <= 30) {
        creditsTotal = inferredQty;
      }
    }
    const expiresAtUtc = slotInfo.expiresDays
      ? new Date(Date.now() + slotInfo.expiresDays * 86400 * 1000).toISOString()
      : null;

    return {
      packageName:
        creditsTotal > 1 && slotInfo.kind === 'single'
          ? `${slotInfo.name} (×${creditsTotal})`
          : slotInfo.name,
      packageKind: slotInfo.kind,
      creditsTotal,
      isMember: slotInfo.isMember,
      expiresAtUtc
    };
  }

  // Fallback inference by standard m.j. Mat Pilates pricing
  if (amountCents === 7200) {
    return {
      packageName: 'Member — Monthly 8-Class Pack',
      packageKind: 'pack_8',
      creditsTotal: 8,
      isMember: true,
      expiresAtUtc: new Date(Date.now() + 31 * 86400 * 1000).toISOString()
    };
  }
  if (amountCents === 10800) {
    return {
      packageName: 'Non-Member — Monthly 8-Class Pack',
      packageKind: 'pack_8',
      creditsTotal: 8,
      isMember: false,
      expiresAtUtc: new Date(Date.now() + 31 * 86400 * 1000).toISOString()
    };
  }
  return {
    packageName: meta.packageName || 'Mat Pilates Class Payment',
    packageKind: meta.kind || 'single',
    creditsTotal: Number(meta.credits) > 0 ? Math.floor(Number(meta.credits)) : 1,
    isMember: meta.tier === 'member',
    expiresAtUtc: null
  };
}

function extractMemberNumber(session) {
  const fields = Array.isArray(session && session.custom_fields) ? session.custom_fields : [];
  for (const field of fields) {
    if (field && field.key === 'clubhouse_member_number' && field.text && field.text.value) {
      return String(field.text.value).trim();
    }
  }
  return null;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.STRIPE_WEBHOOK_SECRET) {
    logEvent('stripe_webhook.secret_unset');
    return jsonResponse({ ok: false, error: 'STRIPE_WEBHOOK_SECRET is not configured.' }, 503);
  }

  if (!env.DB) {
    logEvent('stripe_webhook.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  const rawBody = await request.text();
  const sigHeader = request.headers.get('Stripe-Signature') || '';
  const verification = await verifyStripeSignature(rawBody, sigHeader, String(env.STRIPE_WEBHOOK_SECRET));

  if (!verification.ok) {
    logEvent('stripe_webhook.invalid_signature', { reason: verification.reason });
    return jsonResponse({ ok: false, error: 'Invalid Stripe signature.' }, 400);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400);
  }

  const eventId = typeof event.id === 'string' ? event.id : '';
  const eventType = typeof event.type === 'string' ? event.type : '';
  const obj = (event && event.data && event.data.object) || {};

  try {
    await ensureSchema(env.DB);

    if (
      eventType === 'checkout.session.completed' ||
      eventType === 'checkout.session.async_payment_succeeded' ||
      eventType === 'checkout.session.async_payment_failed'
    ) {
      const details = obj.customer_details || {};
      const email = String(details.email || obj.customer_email || '').trim().toLowerCase();
      if (!email) {
        logEvent('stripe_webhook.missing_email', { eventId, eventType });
        return jsonResponse({ ok: true, received: true, skipped: 'missing_email' });
      }

      const fullName = String(details.name || email).trim();
      const phone = details.phone ? String(details.phone).trim() : null;
      const memberNumber = extractMemberNumber(obj);
      const pkg = inferPackageFromSession(obj);
      const amountCents = Number(obj.amount_total) || 0;
      const sessionId = typeof obj.id === 'string' ? obj.id : null;
      const paidAtUtc = new Date().toISOString();

      let paymentStatus = 'paid';
      if (eventType === 'checkout.session.async_payment_failed') {
        paymentStatus = 'failed';
      } else if (obj.payment_status && obj.payment_status !== 'paid' && obj.payment_status !== 'no_payment_required') {
        paymentStatus = 'unpaid';
      }

      // Idempotent upsert keyed by stripe_session_id / stripe_event_id
      const existing = sessionId
        ? await env.DB
            .prepare('SELECT id, payment_status FROM payments WHERE stripe_session_id = ? LIMIT 1')
            .bind(sessionId)
            .first()
        : null;

      if (existing) {
        if (existing.payment_status !== 'paid' || paymentStatus === 'failed') {
          await env.DB
            .prepare('UPDATE payments SET payment_status = ?, paid_at_utc = ? WHERE id = ?')
            .bind(paymentStatus, paidAtUtc, existing.id)
            .run();
        }
        logEvent('stripe_webhook.duplicate_or_updated', { eventId, eventType, sessionId, paymentStatus });
        return jsonResponse({ ok: true, received: true, deduplicated: true });
      }

      await env.DB
        .prepare(
          `INSERT OR IGNORE INTO payments (
             id, stripe_event_id, stripe_session_id, email, full_name, phone,
             is_member, member_number, package_name, package_kind, credits_total,
             amount_cents, payment_status, payment_method, expires_at_utc, notes, paid_at_utc
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'stripe', ?, ?, ?)`
        )
        .bind(
          crypto.randomUUID(),
          eventId || null,
          sessionId,
          email,
          fullName,
          phone,
          pkg.isMember || Boolean(memberNumber) ? 1 : 0,
          memberNumber,
          pkg.packageName,
          pkg.packageKind,
          pkg.creditsTotal,
          amountCents,
          paymentStatus,
          pkg.expiresAtUtc,
          `Stripe Checkout (${eventType})`,
          paidAtUtc
        )
        .run();

      logEvent('stripe_webhook.recorded', {
        eventId,
        eventType,
        packageKind: pkg.packageKind,
        creditsTotal: pkg.creditsTotal,
        paymentStatus
      });
      return jsonResponse({ ok: true, received: true });
    }

    if (eventType === 'charge.refunded') {
      const email = String(
        (obj.billing_details && obj.billing_details.email) || obj.receipt_email || ''
      )
        .trim()
        .toLowerCase();
      if (email) {
        await env.DB
          .prepare(
            `UPDATE payments
             SET payment_status = 'refunded'
             WHERE id = (
               SELECT id FROM payments WHERE lower(email) = ? AND payment_method = 'stripe'
               ORDER BY paid_at_utc DESC LIMIT 1
             )`
          )
          .bind(email)
          .run();
        logEvent('stripe_webhook.refunded', { eventId });
      }
      return jsonResponse({ ok: true, received: true });
    }

    logEvent('stripe_webhook.ignored', { eventId, eventType });
    return jsonResponse({ ok: true, received: true, ignored: true });
  } catch (err) {
    logEvent('stripe_webhook.error', {
      eventId,
      eventType,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Webhook processing failed.' }, 500);
  }
}
