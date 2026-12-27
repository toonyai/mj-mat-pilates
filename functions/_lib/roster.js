/**
 * Shared admin authentication and participant eligibility aggregation
 * for Minet's Instructor Dashboard and combined CSV exports.
 */

import { ensureSchema, jsonResponse, logEvent, timingSafeEqualStr } from './db.js';

/**
 * Extracts bearer or query token from a request.
 */
export function extractAdminToken(request, url) {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const parsed = url || new URL(request.url);
  return (parsed.searchParams.get('token') || '').trim();
}

/**
 * Verifies ADMIN_TOKEN using constant-time comparison.
 * Returns null if authorized, or an error Response (503/401).
 */
export async function requireAdmin(request, env, scope = 'admin') {
  if (!env || !env.ADMIN_TOKEN) {
    logEvent(`${scope}.token_unset`);
    return jsonResponse({ ok: false, error: 'ADMIN_TOKEN is not configured.' }, 503);
  }

  const token = extractAdminToken(request);
  const authorized = await timingSafeEqualStr(token, String(env.ADMIN_TOKEN));
  if (!authorized) {
    logEvent(`${scope}.unauthorized`);
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  if (!env.DB) {
    logEvent(`${scope}.db_missing`);
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  return null;
}

/**
 * Aggregates waivers, reservations, payments, and attendance into Minet's
 * participant roster with color-coded eligibility statuses:
 *  - ready (green): Payment current (or Free Intro) AND waiver signed
 *  - action_needed (yellow): Waiver signed, but payment unpaid or 0 classes left
 *  - not_eligible (red): Required waiver missing, payment failed, or package expired
 */
export async function buildRosterData(db, nowIso = new Date().toISOString()) {
  await ensureSchema(db);

  const [classesRes, waiversRes, reservationsRes, paymentsRes, attendanceRes] = await Promise.all([
    db.prepare('SELECT id, title, session_date, time_label, kind, capacity FROM classes ORDER BY session_date ASC, id ASC').all(),
    db.prepare(
      `SELECT id, full_name, email, phone, session_id, session_label, is_member, member_number,
              emergency_name, emergency_phone, photo_release, typed_signature, waiver_version,
              waiver_sha256, signed_at_utc
       FROM waivers ORDER BY signed_at_utc DESC`
    ).all(),
    db.prepare(
      `SELECT id, class_id, full_name, email, phone, is_member, member_number, waiver_id, status, created_at_utc
       FROM reservations WHERE status = 'confirmed' ORDER BY created_at_utc DESC`
    ).all(),
    db.prepare(
      `SELECT id, stripe_event_id, stripe_session_id, email, full_name, phone, is_member, member_number,
              package_name, package_kind, credits_total, amount_cents, payment_status, payment_method,
              expires_at_utc, notes, paid_at_utc
       FROM payments ORDER BY paid_at_utc DESC`
    ).all(),
    db.prepare(
      `SELECT id, email, full_name, class_id, class_label, credits_used, checked_in_at_utc, notes
       FROM attendance ORDER BY checked_in_at_utc DESC`
    ).all()
  ]);

  const classes = classesRes.results || [];
  const waivers = waiversRes.results || [];
  const reservations = reservationsRes.results || [];
  const payments = paymentsRes.results || [];
  const attendance = attendanceRes.results || [];

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const participantsMap = new Map();

  function getOrCreate(rawEmail) {
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!email) return null;
    if (!participantsMap.has(email)) {
      participantsMap.set(email, {
        email,
        fullName: '',
        phone: '',
        isMember: false,
        memberNumber: '',
        waiverSigned: false,
        waiverId: null,
        waiverSignedAt: null,
        waiverSha256: null,
        emergencyName: '',
        emergencyPhone: '',
        photoRelease: false,
        reservations: [],
        payments: [],
        attendance: []
      });
    }
    return participantsMap.get(email);
  }

  for (const w of waivers) {
    const p = getOrCreate(w.email);
    if (!p) continue;
    if (!p.fullName && w.full_name) p.fullName = w.full_name;
    if (!p.phone && w.phone) p.phone = w.phone;
    if (w.is_member) p.isMember = true;
    if (!p.memberNumber && w.member_number) p.memberNumber = w.member_number;
    if (!p.waiverSigned) {
      p.waiverSigned = true;
      p.waiverId = w.id;
      p.waiverSignedAt = w.signed_at_utc;
      p.waiverSha256 = w.waiver_sha256;
      p.emergencyName = w.emergency_name || '';
      p.emergencyPhone = w.emergency_phone || '';
      p.photoRelease = Boolean(w.photo_release);
    }
  }

  for (const r of reservations) {
    const p = getOrCreate(r.email);
    if (!p) continue;
    if (!p.fullName && r.full_name) p.fullName = r.full_name;
    if (!p.phone && r.phone) p.phone = r.phone;
    if (r.is_member) p.isMember = true;
    if (!p.memberNumber && r.member_number) p.memberNumber = r.member_number;
    const cls = classMap.get(r.class_id);
    p.reservations.push({
      id: r.id,
      classId: r.class_id,
      classTitle: cls ? cls.title : r.class_id,
      sessionDate: cls ? cls.session_date : '',
      timeLabel: cls ? cls.time_label : '',
      kind: cls ? cls.kind : 'group',
      createdAtUtc: r.created_at_utc
    });
  }

  let totalRevenueCents = 0;
  for (const pay of payments) {
    const p = getOrCreate(pay.email);
    if (!p) continue;
    if (!p.fullName && pay.full_name) p.fullName = pay.full_name;
    if (!p.phone && pay.phone) p.phone = pay.phone;
    if (pay.is_member) p.isMember = true;
    if (!p.memberNumber && pay.member_number) p.memberNumber = pay.member_number;
    if (pay.payment_status === 'paid') {
      totalRevenueCents += Number(pay.amount_cents) || 0;
    }
    p.payments.push({
      id: pay.id,
      packageName: pay.package_name,
      packageKind: pay.package_kind,
      creditsTotal: Number(pay.credits_total),
      amountCents: Number(pay.amount_cents) || 0,
      paymentStatus: pay.payment_status,
      paymentMethod: pay.payment_method,
      expiresAtUtc: pay.expires_at_utc || null,
      notes: pay.notes || '',
      paidAtUtc: pay.paid_at_utc
    });
  }

  for (const att of attendance) {
    const p = getOrCreate(att.email);
    if (!p) continue;
    if (!p.fullName && att.full_name) p.fullName = att.full_name;
    p.attendance.push({
      id: att.id,
      classId: att.class_id || null,
      classLabel: att.class_label || '',
      creditsUsed: Number(att.credits_used) || 1,
      checkedInAtUtc: att.checked_in_at_utc,
      notes: att.notes || ''
    });
  }

  const nowMs = Date.parse(nowIso);
  const participants = [];

  for (const p of participantsMap.values()) {
    const latestPayment = p.payments[0] || null;
    const paidPayments = p.payments.filter((x) => x.paymentStatus === 'paid');
    const activePaidPayments = paidPayments.filter((x) => {
      if (!x.expiresAtUtc) return true;
      const expMs = Date.parse(x.expiresAtUtc);
      return Number.isNaN(expMs) || expMs >= nowMs;
    });
    const hasExpiredPaidOnly = paidPayments.length > 0 && activePaidPayments.length === 0;
    const isUnlimited = activePaidPayments.some((x) => x.creditsTotal === -1);

    const creditsTotal = isUnlimited
      ? -1
      : activePaidPayments.reduce((acc, x) => acc + Math.max(0, Number(x.creditsTotal) || 0), 0);
    const creditsUsed = p.attendance.reduce((acc, a) => acc + Math.max(0, Number(a.creditsUsed) || 1), 0);
    const classesLeft = isUnlimited ? 'Unlimited' : Math.max(0, creditsTotal - creditsUsed);

    const hasIntroReservation = p.reservations.some((r) => r.kind === 'intro');

    let paymentStatus = 'unpaid';
    let paymentLabel = 'Unpaid';
    let packageName = 'None yet';

    if (latestPayment && latestPayment.paymentStatus === 'failed' && activePaidPayments.length === 0) {
      paymentStatus = 'failed';
      paymentLabel = 'Failed';
      packageName = latestPayment.packageName;
    } else if (latestPayment && latestPayment.paymentStatus === 'expired' && activePaidPayments.length === 0) {
      paymentStatus = 'expired';
      paymentLabel = 'Expired';
      packageName = latestPayment.packageName;
    } else if (hasExpiredPaidOnly) {
      paymentStatus = 'expired';
      paymentLabel = 'Expired';
      packageName = paidPayments[0].packageName;
    } else if (activePaidPayments.length > 0) {
      paymentStatus = 'paid';
      paymentLabel = 'Paid';
      packageName = activePaidPayments[0].packageName;
    } else if (latestPayment && latestPayment.paymentStatus === 'unpaid') {
      paymentStatus = 'unpaid';
      paymentLabel = 'Unpaid';
      packageName = latestPayment.packageName;
    } else if (hasIntroReservation) {
      paymentStatus = 'free_intro';
      paymentLabel = 'Free Intro';
      packageName = 'Free Introductory Session';
    } else if (latestPayment && latestPayment.paymentStatus === 'refunded') {
      paymentStatus = 'unpaid';
      paymentLabel = 'Refunded';
      packageName = latestPayment.packageName;
    }

    const effectiveClassesLeft =
      paymentStatus === 'free_intro' && creditsTotal === 0 ? Math.max(0, 1 - creditsUsed) : classesLeft;

    const hasRemainingClass =
      (paymentStatus === 'free_intro' && Number(effectiveClassesLeft) > 0) ||
      (paymentStatus === 'paid' && (effectiveClassesLeft === 'Unlimited' || Number(effectiveClassesLeft) > 0));

    let eligibilityStatus;
    let eligibilityLabel;
    let eligibilityReason;

    if (!p.waiverSigned) {
      eligibilityStatus = 'not_eligible';
      eligibilityLabel = 'Not Eligible';
      eligibilityReason =
        paymentStatus === 'failed'
          ? 'Payment failed & liability waiver missing'
          : 'Required liability waiver missing';
    } else if (paymentStatus === 'failed') {
      eligibilityStatus = 'not_eligible';
      eligibilityLabel = 'Not Eligible';
      eligibilityReason = 'Payment failed';
    } else if (paymentStatus === 'expired') {
      eligibilityStatus = 'not_eligible';
      eligibilityLabel = 'Not Eligible';
      eligibilityReason = 'Membership or package expired';
    } else if (hasRemainingClass) {
      eligibilityStatus = 'ready';
      eligibilityLabel = 'Ready to Attend';
      eligibilityReason =
        paymentStatus === 'free_intro'
          ? 'Free intro confirmed & waiver signed'
          : 'Payment current & waiver signed';
    } else if (paymentStatus === 'free_intro' && Number(effectiveClassesLeft) === 0) {
      eligibilityStatus = 'action_needed';
      eligibilityLabel = 'Action Needed';
      eligibilityReason = 'Free intro used — needs drop-in or 8-class pack';
    } else if (paymentStatus === 'paid' && effectiveClassesLeft === 0) {
      eligibilityStatus = 'action_needed';
      eligibilityLabel = 'Action Needed';
      eligibilityReason = '0 classes left — needs drop-in or pack renewal';
    } else {
      eligibilityStatus = 'action_needed';
      eligibilityLabel = 'Action Needed';
      eligibilityReason = 'Waiver signed — payment incomplete';
    }

    participants.push({
      email: p.email,
      fullName: p.fullName || p.email,
      phone: p.phone,
      isMember: p.isMember,
      memberNumber: p.memberNumber,
      waiverSigned: p.waiverSigned,
      waiverId: p.waiverId,
      waiverSignedAt: p.waiverSignedAt,
      waiverSha256: p.waiverSha256,
      emergencyName: p.emergencyName,
      emergencyPhone: p.emergencyPhone,
      photoRelease: p.photoRelease,
      paymentStatus,
      paymentLabel,
      packageName,
      creditsTotal: isUnlimited ? 'Unlimited' : (paymentStatus === 'free_intro' && creditsTotal === 0 ? 1 : creditsTotal),
      creditsUsed,
      classesLeft: effectiveClassesLeft,
      eligibilityStatus,
      eligibilityLabel,
      eligibilityReason,
      lastPaidAtUtc: latestPayment ? latestPayment.paidAtUtc : null,
      reservations: p.reservations,
      payments: p.payments,
      attendance: p.attendance
    });
  }

  // Sort: Not Eligible / Action Needed / Ready or alphabetical? Put Ready first, then Action Needed, then Not Eligible, alphabetical within each.
  const rank = { ready: 0, action_needed: 1, not_eligible: 2 };
  participants.sort((a, b) => {
    const r = (rank[a.eligibilityStatus] ?? 3) - (rank[b.eligibilityStatus] ?? 3);
    if (r !== 0) return r;
    return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' });
  });

  const summary = {
    total: participants.length,
    ready: participants.filter((p) => p.eligibilityStatus === 'ready').length,
    actionNeeded: participants.filter((p) => p.eligibilityStatus === 'action_needed').length,
    notEligible: participants.filter((p) => p.eligibilityStatus === 'not_eligible').length,
    waiversSigned: participants.filter((p) => p.waiverSigned).length,
    totalRevenueCents
  };

  const classRoster = classes.map((cls) => {
    const attendees = reservations
      .filter((r) => r.class_id === cls.id)
      .map((r) => {
        const match = participants.find((p) => p.email === String(r.email || '').trim().toLowerCase());
        return {
          reservationId: r.id,
          fullName: r.full_name,
          email: r.email,
          isMember: Boolean(r.is_member),
          memberNumber: r.member_number || '',
          eligibilityStatus: match ? match.eligibilityStatus : 'not_eligible',
          waiverSigned: match ? match.waiverSigned : Boolean(r.waiver_id)
        };
      });
    const capacity = Number(cls.capacity) || 8;
    return {
      id: cls.id,
      title: cls.title,
      sessionDate: cls.session_date,
      timeLabel: cls.time_label,
      kind: cls.kind,
      capacity,
      booked: attendees.length,
      remaining: Math.max(0, capacity - attendees.length),
      attendees
    };
  });

  return {
    generatedAtUtc: nowIso,
    summary,
    participants,
    classes: classRoster,
    recentAttendance: attendance.slice(0, 25)
  };
}
