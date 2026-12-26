/**
 * GET /api/admin/export?type=waivers|reservations&format=json|csv
 * Protected by env.ADMIN_TOKEN (via Authorization: Bearer <token> or ?token=<token>).
 */

import { ensureSchema, jsonResponse, logEvent, timingSafeEqualStr } from '../../_lib/db.js';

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

function extractToken(request, url) {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return (url.searchParams.get('token') || '').trim();
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env || !env.ADMIN_TOKEN) {
    logEvent('admin_export.token_unset');
    return jsonResponse({ ok: false, error: 'ADMIN_TOKEN is not configured.' }, 503);
  }

  const url = new URL(request.url);
  const token = extractToken(request, url);
  const authorized = await timingSafeEqualStr(token, String(env.ADMIN_TOKEN));

  if (!authorized) {
    logEvent('admin_export.unauthorized');
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  if (!env.DB) {
    logEvent('admin_export.db_missing');
    return jsonResponse({ ok: false, error: 'Database binding is not configured.' }, 503);
  }

  const type = (url.searchParams.get('type') || 'waivers').toLowerCase();
  const format = (url.searchParams.get('format') || 'json').toLowerCase();

  if (type !== 'waivers' && type !== 'reservations') {
    return jsonResponse({ ok: false, error: 'Query parameter "type" must be "waivers" or "reservations".' }, 400);
  }
  if (format !== 'json' && format !== 'csv') {
    return jsonResponse({ ok: false, error: 'Query parameter "format" must be "json" or "csv".' }, 400);
  }

  try {
    await ensureSchema(env.DB);

    let columns;
    let query;
    if (type === 'waivers') {
      columns = WAIVER_COLUMNS;
      query = `SELECT ${WAIVER_COLUMNS.join(', ')} FROM waivers ORDER BY signed_at_utc DESC`;
    } else {
      columns = RESERVATION_COLUMNS;
      query = `SELECT ${RESERVATION_COLUMNS.join(', ')} FROM reservations ORDER BY class_id ASC, created_at_utc ASC`;
    }

    const { results } = await env.DB.prepare(query).all();
    const rows = results || [];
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
