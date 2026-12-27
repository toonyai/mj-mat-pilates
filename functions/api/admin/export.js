/**
 * GET /api/admin/export?type=roster|waivers|reservations&format=json|csv
 * Protected by env.ADMIN_TOKEN (via Authorization: Bearer <token> or ?token=<token>).
 */

import { ensureSchema, jsonResponse, logEvent } from '../../_lib/db.js';
import { buildRosterData, requireAdmin } from '../../_lib/roster.js';

const ROSTER_COLUMNS = [
  'eligibility_status',
  'eligibility_reason',
  'participant',
  'email',
  'phone',
  'club_member',
  'member_number',
  'payment_status',
  'waiver_status',
  'membership_package',
  'classes_left',
  'credits_total',
  'classes_attended',
  'waiver_signed_at_utc',
  'emergency_contact',
  'last_paid_at_utc'
];

const WAIVER_COLUMNS = [
  'id',
  'full_name',
  'email',
  'phone',
  'session_id',
  'session_label',
  'is_member',
  'member_number',
  'emergency_name',
  'emergency_phone',
  'photo_release',
  'typed_signature',
  'waiver_version',
  'waiver_sha256',
  'signed_at_utc',
  'signer_ip',
  'signer_user_agent'
];

const RESERVATION_COLUMNS = [
  'id',
  'class_id',
  'full_name',
  'email',
  'phone',
  'is_member',
  'member_number',
  'waiver_id',
  'status',
  'created_at_utc'
];

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(columns, rows) {
  const header = columns.map(csvEscape).join(',');
  const lines = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(','));
  return [header, ...lines].join('\r\n') + '\r\n';
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const authError = await requireAdmin(request, env, 'admin_export');
  if (authError) return authError;

  const url = new URL(request.url);
  const type = (url.searchParams.get('type') || 'roster').toLowerCase();
  const format = (url.searchParams.get('format') || 'json').toLowerCase();

  if (type !== 'roster' && type !== 'waivers' && type !== 'reservations') {
    return jsonResponse(
      { ok: false, error: 'Query parameter "type" must be "roster", "waivers", or "reservations".' },
      400
    );
  }
  if (format !== 'json' && format !== 'csv') {
    return jsonResponse({ ok: false, error: 'Query parameter "format" must be "json" or "csv".' }, 400);
  }

  try {
    await ensureSchema(env.DB);

    let columns;
    let rows;

    if (type === 'roster') {
      const roster = await buildRosterData(env.DB);
      columns = ROSTER_COLUMNS;
      rows = roster.participants.map((p) => ({
        eligibility_status: p.eligibilityLabel,
        eligibility_reason: p.eligibilityReason,
        participant: p.fullName,
        email: p.email,
        phone: p.phone,
        club_member: p.isMember ? 'Yes' : 'No',
        member_number: p.memberNumber || '',
        payment_status: p.paymentLabel,
        waiver_status: p.waiverSigned ? 'Signed' : 'Missing',
        membership_package: p.packageName,
        classes_left: p.classesLeft,
        credits_total: p.creditsTotal,
        classes_attended: p.creditsUsed,
        waiver_signed_at_utc: p.waiverSignedAt || '',
        emergency_contact: p.emergencyName
          ? `${p.emergencyName}${p.emergencyPhone ? ` (${p.emergencyPhone})` : ''}`
          : '',
        last_paid_at_utc: p.lastPaidAtUtc || ''
      }));
    } else if (type === 'waivers') {
      columns = WAIVER_COLUMNS;
      const { results } = await env.DB
        .prepare(`SELECT ${WAIVER_COLUMNS.join(', ')} FROM waivers ORDER BY signed_at_utc DESC`)
        .all();
      rows = results || [];
    } else {
      columns = RESERVATION_COLUMNS;
      const { results } = await env.DB
        .prepare(
          `SELECT ${RESERVATION_COLUMNS.join(', ')} FROM reservations ORDER BY class_id ASC, created_at_utc ASC`
        )
        .all();
      rows = results || [];
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `mjmp-${type}-${dateStamp}.${format}`;

    logEvent('admin_export.success', { type, format, count: rows.length });

    if (format === 'csv') {
      return new Response(toCsv(columns, rows), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store'
        }
      });
    }

    return new Response(JSON.stringify({ ok: true, type, count: rows.length, rows }, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store'
      }
    });
  } catch (err) {
    logEvent('admin_export.error', {
      type,
      format,
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to export records right now.' }, 500);
  }
}
