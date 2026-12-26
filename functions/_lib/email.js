/**
 * Optional transactional email helper using Resend.
 * Gracefully no-ops when RESEND_API_KEY is not configured so D1 writes always succeed.
 */

import { logEvent } from './db.js';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_STUDIO_EMAIL = 'info@mjmatpilates.com';
const DEFAULT_FROM = 'm.j. Mat Pilates <info@mjmatpilates.com>';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function postResendEmail(env, { to, subject, text, html, replyTo }) {
  const from = (env && env.EMAIL_FROM) || DEFAULT_FROM;
  const body = {
    from,
    to: Array.isArray(to) ? to : [to],
    subject,
    text,
    html
  };
  if (replyTo) {
    body.reply_to = replyTo;
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    let errBody = '';
    try {
      errBody = await res.text();
    } catch (_) {}
    logEvent('email.send_failed', { status: res.status, detail: errBody.slice(0, 240) });
    return { ok: false, status: res.status };
  }

  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return { ok: true, id: data && data.id ? data.id : null };
}

function buildHtmlCard(heading, intro, rows, footerNote) {
  const rowHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 12px 8px 0;color:#56655D;font-size:13px;font-weight:600;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td>
          <td style="padding:8px 0;color:#1C2A24;font-size:14px;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F8F6F1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#36443D;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #C7D4CB;border-radius:16px;padding:28px;">
    <p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#456254;">m.j. Mat Pilates · The Loft</p>
    <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;font-weight:500;color:#1C2A24;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#36443D;">${escapeHtml(intro)}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #E6E2D8;border-bottom:1px solid #E6E2D8;margin-bottom:18px;">
      ${rowHtml}
    </table>
    <p style="margin:0;font-size:13px;line-height:1.55;color:#56655D;">${escapeHtml(footerNote)}</p>
  </div>
</body>
</html>`;
}

export async function sendReservationEmails(env, data) {
  if (!env || !env.RESEND_API_KEY) {
    return { sent: false, reason: 'not_configured' };
  }

  const studioEmail = env.STUDIO_EMAIL || DEFAULT_STUDIO_EMAIL;
  const memberLine = data.isMember
    ? `Camano Country Club Member${data.memberNumber ? ` (#${data.memberNumber})` : ''}`
    : 'Non-member community guest';
  const sessionSummary = `${data.classTitle} — ${data.sessionDate} (${data.timeLabel})`;

  const rows = [
    ['Reservation ID', data.reservationId],
    ['Session', sessionSummary],
    ['Participant', data.fullName],
    ['Email', data.email],
    ['Phone', data.phone],
    ['Membership', memberLine],
    ['Location', 'The Loft at Camano Country Club, 1243 Beach Drive, Camano Island, WA 98282'],
    ['Spots remaining', `${data.remaining} of ${data.capacity}`]
  ];

  const studioText =
    `New Mat Pilates reservation received.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n\nNext step: Ensure the participant completes the online liability waiver by January 15, 2027.\n`;

  const studentText =
    `Hi ${data.fullName},\n\n` +
    `Your spot is held for ${sessionSummary} at The Loft at Camano Country Club.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n\nFinal step: Complete your one-time 11-section liability waiver at https://mjmatpilates.com/classes.html#waiver by January 15, 2027 to confirm your place in class.\n` +
    `Please bring your own mat (at least 71" x 24" and 1/2" thick) and water.\n`;

  try {
    const [studioRes, studentRes] = await Promise.all([
      postResendEmail(env, {
        to: studioEmail,
        replyTo: data.email,
        subject: `New Reservation: ${data.fullName} — ${data.sessionDate}`,
        text: studioText,
        html: buildHtmlCard(
          'New spot reserved',
          'A participant held a spot on mjmatpilates.com.',
          rows,
          'Their spot is saved in the studio database. They were prompted to complete the 11-section liability waiver next.'
        )
      }),
      postResendEmail(env, {
        to: data.email,
        replyTo: studioEmail,
        subject: `Spot Held: ${data.classTitle} (${data.sessionDate})`,
        text: studentText,
        html: buildHtmlCard(
          'Your spot is held',
          `Hi ${data.fullName}, we saved your spot for your upcoming Mat Pilates session at The Loft at Camano Country Club.`,
          rows,
          'Final step: Please complete your one-time 11-section liability waiver at mjmatpilates.com/classes.html#waiver by January 15, 2027. Bring your own mat (at least 71" × 24", ½" thick) and water.'
        )
      })
    ]);

    const sent = studioRes.ok || studentRes.ok;
    logEvent('email.reservation_result', {
      reservationId: data.reservationId,
      studioSent: studioRes.ok,
      studentSent: studentRes.ok
    });
    return { sent, studioSent: studioRes.ok, studentSent: studentRes.ok };
  } catch (err) {
    logEvent('email.reservation_error', {
      reservationId: data.reservationId,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return { sent: false, reason: 'send_error' };
  }
}

export async function sendWaiverEmails(env, data) {
  if (!env || !env.RESEND_API_KEY) {
    return { sent: false, reason: 'not_configured' };
  }

  const studioEmail = env.STUDIO_EMAIL || DEFAULT_STUDIO_EMAIL;
  const memberLine = data.isMember
    ? `Camano Country Club Member${data.memberNumber ? ` (#${data.memberNumber})` : ''}`
    : 'Non-member community guest';

  const rows = [
    ['Waiver ID', data.waiverId],
    ['Waiver Version', data.waiverVersion],
    ['Signed (UTC)', data.signedAtUtc],
    ['SHA-256 Hash', data.waiverSha256],
    ['Participant', data.fullName],
    ['Email', data.email],
    ['Phone', data.phone],
    ['Session', data.sessionLabel],
    ['Membership', memberLine],
    ['Emergency Contact', `${data.emergencyName} (${data.emergencyPhone})`],
    ['Sections 1–9', 'All acknowledged'],
    ['Section 10 Photo/Video', data.photoRelease ? 'Opted in (granted)' : 'Declined (optional)'],
    ['Electronic Signature', data.typedSignature]
  ];

  const studioText =
    `New signed Pilates liability waiver stored securely.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n`;

  const studentText =
    `Hi ${data.fullName},\n\n` +
    `Thank you for signing your one-time m.j. Mat Pilates liability waiver. Keep this email for your records.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n\nWe look forward to seeing you at The Loft at Camano Country Club (1243 Beach Drive, Camano Island, WA 98282).\n`;

  try {
    const [studioRes, studentRes] = await Promise.all([
      postResendEmail(env, {
        to: studioEmail,
        replyTo: data.email,
        subject: `Signed Waiver: ${data.fullName} (${data.waiverId.slice(0, 8)})`,
        text: studioText,
        html: buildHtmlCard(
          'Signed liability waiver received',
          'A participant electronically signed the 11-section Pilates liability waiver. It is stored securely in D1.',
          rows,
          'You can export all waivers as CSV or JSON anytime from the protected admin export endpoint.'
        )
      }),
      postResendEmail(env, {
        to: data.email,
        replyTo: studioEmail,
        subject: 'Your Signed m.j. Mat Pilates Liability Waiver',
        text: studentText,
        html: buildHtmlCard(
          'Waiver signed & on file',
          `Hi ${data.fullName}, thank you for completing your one-time m.j. Mat Pilates liability waiver. Here is your verification receipt for your records.`,
          rows,
          'See you at The Loft at Camano Country Club (1243 Beach Drive, Camano Island, WA 98282). Questions? Reply to this email anytime.'
        )
      })
    ]);

    const sent = studioRes.ok || studentRes.ok;
    logEvent('email.waiver_result', {
      waiverId: data.waiverId,
      studioSent: studioRes.ok,
      studentSent: studentRes.ok
    });
    return { sent, studioSent: studioRes.ok, studentSent: studentRes.ok };
  } catch (err) {
    logEvent('email.waiver_error', {
      waiverId: data.waiverId,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return { sent: false, reason: 'send_error' };
  }
}
