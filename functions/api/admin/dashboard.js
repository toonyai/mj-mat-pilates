/**
 * GET /api/admin/dashboard
 * Returns aggregated participant roster, color-coded eligibility summary,
 * upcoming class rosters, and recent check-ins for Minet's Instructor Dashboard.
 */

import { jsonResponse, logEvent } from '../../_lib/db.js';
import { buildRosterData, requireAdmin } from '../../_lib/roster.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const authError = await requireAdmin(request, env, 'admin_dashboard');
  if (authError) return authError;

  try {
    const data = await buildRosterData(env.DB);
    logEvent('admin_dashboard.loaded', {
      total: data.summary.total,
      ready: data.summary.ready,
      actionNeeded: data.summary.actionNeeded,
      notEligible: data.summary.notEligible
    });
    return jsonResponse({
      ok: true,
      stripeWebhookConfigured: Boolean(env.STRIPE_WEBHOOK_SECRET),
      ...data
    });
  } catch (err) {
    logEvent('admin_dashboard.error', {
      message: err instanceof Error ? err.message : 'unknown'
    });
    return jsonResponse({ ok: false, error: 'Unable to load dashboard right now.' }, 500);
  }
}
