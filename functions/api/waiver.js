/**
 * POST /api/waiver
 * Stores signed 11-section Pilates liability waivers in D1 with a SHA-256 verification digest.
 */

import { ensureSchema, jsonResponse, logEvent, sha256Hex } from '../_lib/db.js';
import { sendWaiverEmails } from '../_lib/email.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WAIVER_VERSION = '2027-v1';

const WAIVER_SECTIONS_SUMMARY = [
  '1. Acknowledgment of Pilates activity: Mat Pilates sessions with m.j. Mat Pilates at The Loft at Camano Country Club involve physical exercise, core conditioning, stretching, and movement on a floor mat; voluntary participation.',
  '2. Health and medical clearance: Affirm good physical condition and physician consultation as needed for medical conditions, recent surgeries, injuries, or pregnancy; agree to inform Minet of limitations and work at own pace.',
  '3. Health and physical limitations: Responsible for determining appropriateness for physical condition; agree to inform instructor of limitations, follow modifications, and stop if experiencing pain, dizziness, or unusual discomfort.',
  '4. Assumption of risk: Acknowledge inherent risks of muscle soreness, strain, or injury; voluntarily assume full responsibility for risks, injuries, or damages incurred.',
  '5. Release of liability: To the fullest extent permitted by Washington law, release and hold harmless m.j. Mat Pilates, Minet, and The Loft at Camano Country Club from claims arising out of participation.',
  '6. Participant responsibilities: Follow reasonable safety instructions, use equipment appropriately, and refrain from movements exceeding abilities or comfort level.',
  '7. Equipment use: Use mats and Pilates props safely as instructed, inspect prior to use, and notify instructor immediately if damaged or unsafe.',
  '8. Personal property: Responsible for personal belongings brought to The Loft at Camano Country Club; venue and studio are not responsible for lost, stolen, or damaged items.',
  '9. Emergency care: Authorize m.j. Mat Pilates and venue staff to contact emergency medical services and listed emergency contact in a medical emergency, at participant expense.',
  '10. Photo/video release (optional): Optional permission to use occasional class photographs or short video clips for website or community updates.',
  '11. Digital signature: Typing full legal name serves as a legally binding electronic signature for this Pilates class liability waiver.'
];

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.DB) {
    logEvent('waiver.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const sessionLabel = typeof body.sessionLabel === 'string' ? body.sessionLabel.trim() : '';
  const isMember = body.isMember === true || body.isMember === 1 || body.isMember === 'true';
  const memberNumber =
    isMember && typeof body.memberNumber === 'string' && body.memberNumber.trim()
      ? body.memberNumber.trim()
      : null;
  const emergencyName = typeof body.emergencyName === 'string' ? body.emergencyName.trim() : '';
  const emergencyPhone = typeof body.emergencyPhone === 'string' ? body.emergencyPhone.trim() : '';
  const photoRelease = body.photoRelease === true || body.photoRelease === 1 || body.photoRelease === 'true';
  const sections1to9 = body.sections1to9 === true;
  const typedSignature = typeof body.typedSignature === 'string' ? body.typedSignature.trim() : '';
  const signatureAgreed = body.signatureAgreed === true;

  if (
    fullName.length < 2 ||
    !EMAIL_RE.test(email) ||
    phone.length < 7 ||
    !sessionId ||
    !sessionLabel ||
    emergencyName.length < 2 ||
    emergencyPhone.length < 7 ||
    !sections1to9 ||
    typedSignature.length < 2 ||
    !signatureAgreed
  ) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Please complete all required participant fields, emergency contact details, sections 1–9, and your typed electronic signature in section 11.'
      },
      400
    );
  }

  const waiverId = crypto.randomUUID();
  const signedAtUtc = new Date().toISOString();
  const signerIp = request.headers.get('CF-Connecting-IP') || '';
  const signerUa = request.headers.get('User-Agent') || '';

  const canonicalPayload = JSON.stringify({
    waiverVersion: WAIVER_VERSION,
    sections: WAIVER_SECTIONS_SUMMARY,
    participant: {
      fullName,
      email,
      phone,
      sessionId,
      sessionLabel,
      isMember,
      memberNumber,
      emergencyName,
      emergencyPhone,
      photoRelease,
      sections1to9: true
    },
    typedSignature,
    signatureAgreed: true,
    signedAtUtc
  });

  const waiverSha256 = await sha256Hex(canonicalPayload);

  try {
    await ensureSchema(env.DB);

    await env.DB
      .prepare(
        `INSERT INTO waivers (
           id, full_name, email, phone, session_id, session_label,
           is_member, member_number, emergency_name, emergency_phone,
           photo_release, typed_signature, waiver_version, waiver_sha256,
           signed_at_utc, signer_ip, signer_user_agent
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        waiverId,
        fullName,
        email,
        phone,
        sessionId,
        sessionLabel,
        isMember ? 1 : 0,
        memberNumber,
        emergencyName,
        emergencyPhone,
        photoRelease ? 1 : 0,
        typedSignature,
        WAIVER_VERSION,
        waiverSha256,
        signedAtUtc,
        signerIp,
        signerUa
      )
      .run();

    // If sessionId matches a real class, link waiver_id to an existing reservation or atomically create one.
    let reservationLinked = false;
    const matchedClass = await env.DB
      .prepare('SELECT id FROM classes WHERE id = ? LIMIT 1')
      .bind(sessionId)
      .first();

    if (matchedClass) {
      const existingRes = await env.DB
        .prepare('SELECT id FROM reservations WHERE class_id = ? AND email = ? LIMIT 1')
        .bind(sessionId, email)
        .first();

      if (existingRes) {
        await env.DB
          .prepare(
            `UPDATE reservations
             SET waiver_id = ?, full_name = ?, phone = ?, is_member = ?, member_number = ?
             WHERE id = ?`
          )
          .bind(waiverId, fullName, phone, isMember ? 1 : 0, memberNumber, existingRes.id)
          .run();
        reservationLinked = true;
      } else {
        try {
          const insertRes = await env.DB
            .prepare(
              `INSERT INTO reservations (
                 id, class_id, full_name, email, phone, is_member, member_number, waiver_id, status, created_at_utc
               )
               SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?
               WHERE (
                 SELECT COUNT(*) FROM reservations WHERE class_id = ? AND status = 'confirmed'
               ) < (
                 SELECT capacity FROM classes WHERE id = ?
               )`
            )
            .bind(
              crypto.randomUUID(),
              sessionId,
              fullName,
              email,
              phone,
              isMember ? 1 : 0,
              memberNumber,
              waiverId,
              signedAtUtc,
              sessionId,
              sessionId
            )
            .run();
          reservationLinked = (Number(insertRes && insertRes.meta && insertRes.meta.changes) || 0) > 0;
        } catch (linkErr) {
          const msg = linkErr instanceof Error ? linkErr.message : '';
          if (msg.toLowerCase().includes('unique')) {
            await env.DB
              .prepare('UPDATE reservations SET waiver_id = ? WHERE class_id = ? AND email = ?')
              .bind(waiverId, sessionId, email)
              .run();
            reservationLinked = true;
          } else {
            logEvent('waiver.link_error', { waiverId, sessionId, message: msg });
          }
        }
      }
    }

    let emailSent = false;
    try {
      const emailResult = await sendWaiverEmails(env, {
        waiverId,
        waiverVersion: WAIVER_VERSION,
        waiverSha256,
        signedAtUtc,
        fullName,
        email,
        phone,
        sessionLabel,
        isMember,
        memberNumber,
        emergencyName,
        emergencyPhone,
        photoRelease,
        typedSignature
      });
      emailSent = Boolean(emailResult && emailResult.sent);
    } catch (_) {
      emailSent = false;
    }

    logEvent('waiver.signed', {
      waiverId,
      sessionId,
      isMember,
      photoRelease,
      reservationLinked,
      emailSent
    });

    return jsonResponse({
      ok: true,
      waiverId,
      signedAtUtc,
      waiverSha256,
      emailSent
    });
  } catch (err) {
    logEvent('waiver.error', {
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to save your signed waiver right now.' }, 500);
  }
}
