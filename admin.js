/* ==========================================================================
   m.j. Mat Pilates — Private Instructor Dashboard (admin.html)
   Authenticated against Cloudflare Pages Functions (/api/admin/*)
   ========================================================================== */

(function () {
  'use strict';

  const SESSION_KEY = 'mjmp_admin_token';

  const PRESETS = {
    memberSingle: { packageName: 'Member — Single Class', packageKind: 'single', creditsTotal: 1, amountDollars: 10, expiresInDays: '', isMember: true },
    memberPack: { packageName: 'Member — Monthly 8-Class Pack', packageKind: 'pack_8', creditsTotal: 8, amountDollars: 72, expiresInDays: 31, isMember: true },
    nonmemberSingle: { packageName: 'Non-Member — Single Class', packageKind: 'single', creditsTotal: 1, amountDollars: 15, expiresInDays: '', isMember: false },
    nonmemberPack: { packageName: 'Non-Member — Monthly 8-Class Pack', packageKind: 'pack_8', creditsTotal: 8, amountDollars: 108, expiresInDays: 31, isMember: false },
    privateSolo: { packageName: 'Private Solo Session', packageKind: 'private_solo', creditsTotal: 1, amountDollars: 65, expiresInDays: '', isMember: true },
    privateDuo: { packageName: 'Private Duo Session', packageKind: 'private_duo', creditsTotal: 1, amountDollars: 33, expiresInDays: '', isMember: true }
  };

  let adminToken = '';
  let dashboardData = null;
  let activeFilter = 'all';
  let searchTerm = '';
  let expandedEmails = new Set();
  let currentPackageKind = 'single';

  const loginView = document.querySelector('[data-login-view]');
  const dashboardView = document.querySelector('[data-dashboard-view]');
  const authedControls = document.querySelector('[data-admin-authed-controls]');
  const loginForm = document.querySelector('[data-login-form]');
  const loginError = document.querySelector('[data-login-error]');
  const loginSubmit = document.querySelector('[data-login-submit]');
  const passcodeInput = document.getElementById('admin-passcode');
  const rosterTbody = document.querySelector('[data-roster-tbody]');
  const classRosterGrid = document.querySelector('[data-class-roster-grid]');
  const visibleCountEl = document.querySelector('[data-visible-count]');
  const searchInput = document.querySelector('[data-search-input]');
  const webhookText = document.querySelector('[data-webhook-text]');
  const lastUpdatedEl = document.querySelector('[data-last-updated]');
  const toastEl = document.querySelector('[data-toast]');

  const paymentModal = document.querySelector('[data-payment-modal]');
  const paymentForm = document.querySelector('[data-payment-form]');
  const paymentError = document.querySelector('[data-payment-error]');
  const paymentSubmit = document.querySelector('[data-payment-submit]');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 3200);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatShortDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(d);
  }

  function formatMoney(cents) {
    const dollars = (Number(cents) || 0) / 100;
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(dollars);
  }

  function setLoggedIn(isAuthed) {
    if (loginView) loginView.hidden = isAuthed;
    if (dashboardView) dashboardView.hidden = !isAuthed;
    if (authedControls) authedControls.hidden = !isAuthed;
  }

  async function apiFetch(path, options = {}) {
    const headers = Object.assign({}, options.headers || {}, {
      Authorization: `Bearer ${adminToken}`
    });
    const res = await fetch(path, Object.assign({}, options, { headers, cache: 'no-store' }));
    if (res.status === 401) {
      signOut('Passcode rejected — please sign in again.');
      throw new Error('Unauthorized');
    }
    return res;
  }

  async function loadDashboard() {
    if (!adminToken) return;
    const res = await apiFetch('/api/admin/dashboard');
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Failed to load dashboard.');
    }
    dashboardData = data;
    renderDashboard();
  }

  function renderDashboard() {
    if (!dashboardData) return;
    const { summary, participants, classes, stripeWebhookConfigured, generatedAtUtc } = dashboardData;

    const setText = (sel, text) => {
      const el = document.querySelector(sel);
      if (el) el.textContent = text;
    };

    setText('[data-stat-ready]', String(summary.ready));
    setText('[data-stat-action]', String(summary.actionNeeded));
    setText('[data-stat-ineligible]', String(summary.notEligible));
    setText('[data-stat-total]', String(summary.total));
    setText('[data-stat-waivers]', `${summary.waiversSigned} waivers`);
    setText('[data-stat-revenue]', `${formatMoney(summary.totalRevenueCents)} recorded revenue`);

    if (webhookText) {
      webhookText.innerHTML = stripeWebhookConfigured
        ? '<strong>Stripe auto-sync active:</strong> Online payments appear here automatically alongside Cash/Zelle entries.'
        : '<strong>Manual + CSV mode ready:</strong> Log Cash/Zelle payments anytime, and add <code>STRIPE_WEBHOOK_SECRET</code> in Cloudflare Pages once Live Stripe is activated to auto-sync card payments.';
    }

    if (lastUpdatedEl && generatedAtUtc) {
      const t = new Date(generatedAtUtc);
      lastUpdatedEl.textContent = `Updated ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    }

    document.querySelectorAll('[data-filter-status]').forEach((card) => {
      card.classList.toggle('is-active', card.getAttribute('data-filter-status') === activeFilter);
    });

    renderRosterTable(participants || []);
    renderClassRosters(classes || []);
  }

  function paymentCellHtml(p) {
    if (p.paymentStatus === 'paid') return '<span class="flag-ok">✅ Paid</span>';
    if (p.paymentStatus === 'free_intro') return '<span class="flag-ok">🎟️ Free Intro</span>';
    if (p.paymentStatus === 'failed') return '<span class="flag-bad">❌ Failed</span>';
    if (p.paymentStatus === 'expired') return '<span class="flag-bad">⌛ Expired</span>';
    return '<span class="flag-bad">❌ Unpaid</span>';
  }

  function statusChipHtml(p) {
    if (p.eligibilityStatus === 'ready') {
      return `<span class="status-chip status-chip--ready">🟢 Ready to Attend</span><span class="status-reason">${escapeHtml(p.eligibilityReason)}</span>`;
    }
    if (p.eligibilityStatus === 'action_needed') {
      return `<span class="status-chip status-chip--action">🟡 Action Needed</span><span class="status-reason">${escapeHtml(p.eligibilityReason)}</span>`;
    }
    return `<span class="status-chip status-chip--ineligible">🔴 Not Eligible</span><span class="status-reason">${escapeHtml(p.eligibilityReason)}</span>`;
  }

  function renderRosterTable(participants) {
    if (!rosterTbody) return;
    const term = searchTerm.trim().toLowerCase();

    const filtered = participants.filter((p) => {
      if (activeFilter !== 'all' && p.eligibilityStatus !== activeFilter) return false;
      if (!term) return true;
      const hay = `${p.fullName} ${p.email} ${p.phone} ${p.memberNumber} ${p.packageName}`.toLowerCase();
      return hay.includes(term);
    });

    if (visibleCountEl) {
      visibleCountEl.textContent = `${filtered.length} of ${participants.length} shown`;
    }

    if (!filtered.length) {
      rosterTbody.innerHTML = `<tr><td colspan="7" class="empty-state">No participants match this filter yet.</td></tr>`;
      return;
    }

    const rowsHtml = [];
    for (const p of filtered) {
      const isExpanded = expandedEmails.has(p.email);
      const memberBadge = p.isMember
        ? `<span class="member-tag">Club${p.memberNumber ? ` #${escapeHtml(p.memberNumber)}` : ''}</span>`
        : '';
      const waiverHtml = p.waiverSigned
        ? `<span class="flag-ok">✅ Signed</span><div class="participant-meta">${escapeHtml(formatShortDate(p.waiverSignedAt))}</div>`
        : `<span class="flag-bad">❌ Missing</span>`;

      const classesLeftDisplay =
        p.classesLeft === 'Unlimited'
          ? '<span class="classes-left-num">Unlimited</span>'
          : `<span class="classes-left-num">${escapeHtml(String(p.classesLeft))}</span><div class="participant-meta">${escapeHtml(String(p.creditsUsed))} attended${p.creditsTotal ? ` / ${escapeHtml(String(p.creditsTotal))}` : ''}</div>`;

      rowsHtml.push(`
        <tr>
          <td>${statusChipHtml(p)}</td>
          <td>
            <div class="participant-name">${escapeHtml(p.fullName)}${memberBadge}</div>
            <div class="participant-meta">${escapeHtml(p.email)}${p.phone ? ` · ${escapeHtml(p.phone)}` : ''}</div>
          </td>
          <td>${paymentCellHtml(p)}</td>
          <td>${waiverHtml}</td>
          <td>${escapeHtml(p.packageName)}</td>
          <td>${classesLeftDisplay}</td>
          <td>
            <div class="row-actions">
              <button class="btn-xs btn-xs--primary" type="button" data-checkin-email="${escapeHtml(p.email)}" data-checkin-name="${escapeHtml(p.fullName)}">Check in (-1)</button>
              <button class="btn-xs" type="button" data-prefill-pay-email="${escapeHtml(p.email)}" data-prefill-pay-name="${escapeHtml(p.fullName)}" data-prefill-pay-member="${escapeHtml(p.memberNumber || '')}">+ Pay</button>
              <button class="btn-xs" type="button" data-toggle-detail="${escapeHtml(p.email)}">${isExpanded ? 'Hide' : 'Details'}</button>
            </div>
          </td>
        </tr>
      `);

      if (isExpanded) {
        const attList = p.attendance.length
          ? p.attendance
              .map(
                (a) =>
                  `<li><span>${escapeHtml(a.classLabel || 'Class')} · ${escapeHtml(formatShortDate(a.checkedInAtUtc))} (-${escapeHtml(String(a.creditsUsed))})</span><button class="btn-xs" type="button" data-undo-att="${escapeHtml(a.id)}">Undo</button></li>`
              )
              .join('')
          : '<li><span class="text-muted">No check-ins recorded yet.</span></li>';

        const payList = p.payments.length
          ? p.payments
              .map(
                (pay) =>
                  `<li><span><strong>${escapeHtml(pay.packageName)}</strong> (${escapeHtml(pay.paymentMethod)} · ${escapeHtml(pay.paymentStatus)})</span><span>${escapeHtml(formatMoney(pay.amountCents))} · ${escapeHtml(formatShortDate(pay.paidAtUtc))}</span></li>`
              )
              .join('')
          : '<li><span class="text-muted">No paid packages recorded yet.</span></li>';

        const resList = p.reservations.length
          ? p.reservations
              .map((r) => `<li><span>${escapeHtml(r.classTitle)}</span><span>${escapeHtml(r.sessionDate)}</span></li>`)
              .join('')
          : '<li><span class="text-muted">No scheduled class reservations.</span></li>';

        rowsHtml.push(`
          <tr class="detail-row">
            <td colspan="7">
              <div class="detail-grid">
                <div class="detail-block">
                  <h4>Waiver &amp; Emergency Contact</h4>
                  <p>${p.waiverSigned ? `Signed ${escapeHtml(formatShortDate(p.waiverSignedAt))} · Photo release: ${p.photoRelease ? 'Yes' : 'No'}` : 'Waiver not yet on file.'}</p>
                  <p style="margin-top:0.25rem;"><strong>Emergency:</strong> ${p.emergencyName ? `${escapeHtml(p.emergencyName)} (${escapeHtml(p.emergencyPhone)})` : '—'}</p>
                  ${p.waiverSha256 ? `<p class="participant-meta" style="margin-top:0.25rem; word-break:break-all;">SHA-256: ${escapeHtml(p.waiverSha256.slice(0, 20))}…</p>` : ''}
                </div>
                <div class="detail-block">
                  <h4>Reservations</h4>
                  <ul class="detail-list">${resList}</ul>
                </div>
                <div class="detail-block">
                  <h4>Payments</h4>
                  <ul class="detail-list">${payList}</ul>
                </div>
                <div class="detail-block">
                  <h4>Attendance Check-Ins</h4>
                  <ul class="detail-list">${attList}</ul>
                </div>
              </div>
              <div style="margin-top:0.9rem; display:flex; justify-content:flex-end;">
                <button class="btn-xs btn-xs--danger" type="button" data-delete-participant="${escapeHtml(p.email)}">Delete all records for ${escapeHtml(p.email)}</button>
              </div>
            </td>
          </tr>
        `);
      }
    }

    rosterTbody.innerHTML = rowsHtml.join('');
  }

  function renderClassRosters(classes) {
    if (!classRosterGrid) return;
    classRosterGrid.innerHTML = classes
      .map((c) => {
        const pillClass = c.remaining === 0 ? 'flag-bad' : c.remaining <= 2 ? 'flag-warn' : 'flag-ok';
        const names = c.attendees.length
          ? c.attendees
              .map((a) => {
                const dot = a.eligibilityStatus === 'ready' ? '🟢' : a.eligibilityStatus === 'action_needed' ? '🟡' : '🔴';
                return `<li>${dot} ${escapeHtml(a.fullName)}</li>`;
              })
              .join('')
          : '<li class="text-muted">No reservations yet</li>';
        return `
          <article class="class-slot-card">
            <div class="class-slot-top">
              <span class="class-slot-title">${escapeHtml(c.title)}</span>
              <span class="${pillClass}">${escapeHtml(String(c.booked))} / ${escapeHtml(String(c.capacity))}</span>
            </div>
            <div class="class-slot-time">${escapeHtml(c.sessionDate)} · ${escapeHtml(c.timeLabel)}</div>
            <ul class="class-slot-names">${names}</ul>
          </article>
        `;
      })
      .join('');
  }

  async function postAction(payload) {
    const res = await apiFetch('/api/admin/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Action failed.');
    }
    return data;
  }

  async function downloadCsv(type) {
    try {
      const res = await apiFetch(`/api/admin/export?type=${encodeURIComponent(type)}&format=csv`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mjmp-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${type} CSV`);
    } catch (err) {
      showToast(err.message || 'Could not download CSV.');
    }
  }

  function openPaymentModal(prefill) {
    if (!paymentModal || !paymentForm) return;
    paymentError.textContent = '';
    paymentError.classList.remove('is-visible');
    if (prefill) {
      paymentForm.querySelector('#pay-name').value = prefill.fullName || '';
      paymentForm.querySelector('#pay-email').value = prefill.email || '';
      paymentForm.querySelector('#pay-member-num').value = prefill.memberNumber || '';
    }
    paymentModal.classList.add('is-open');
    paymentModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function closePaymentModal() {
    if (!paymentModal) return;
    paymentModal.classList.remove('is-open');
    paymentModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function signOut(errorMsg) {
    adminToken = '';
    dashboardData = null;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    setLoggedIn(false);
    if (errorMsg && loginError) {
      loginError.textContent = errorMsg;
      loginError.classList.add('is-visible');
    }
  }

  async function tryLogin(token) {
    adminToken = token.trim();
    if (!adminToken) return;
    if (loginError) {
      loginError.textContent = '';
      loginError.classList.remove('is-visible');
    }
    if (loginSubmit) {
      loginSubmit.disabled = true;
      loginSubmit.textContent = 'Checking passcode…';
    }
    try {
      await loadDashboard();
      try {
        sessionStorage.setItem(SESSION_KEY, adminToken);
      } catch (_) {}
      setLoggedIn(true);
    } catch (err) {
      adminToken = '';
      if (loginError) {
        loginError.textContent = err.message === 'Unauthorized' ? 'Incorrect passcode. Please try again.' : err.message;
        loginError.classList.add('is-visible');
      }
      setLoggedIn(false);
    } finally {
      if (loginSubmit) {
        loginSubmit.disabled = false;
        loginSubmit.textContent = 'Open dashboard';
      }
    }
  }

  /* ---------- Event Wiring ---------- */
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      tryLogin(passcodeInput ? passcodeInput.value : '');
    });
  }

  document.querySelector('[data-signout-btn]')?.addEventListener('click', () => signOut(''));
  document.querySelector('[data-refresh-btn]')?.addEventListener('click', async () => {
    try {
      await loadDashboard();
      showToast('Dashboard refreshed');
    } catch (err) {
      showToast(err.message || 'Refresh failed');
    }
  });

  document.querySelectorAll('[data-filter-status]').forEach((card) => {
    card.addEventListener('click', () => {
      activeFilter = card.getAttribute('data-filter-status') || 'all';
      renderDashboard();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchTerm = searchInput.value;
      if (dashboardData) renderRosterTable(dashboardData.participants || []);
    });
  }

  document.querySelectorAll('[data-export-csv]').forEach((btn) => {
    btn.addEventListener('click', () => downloadCsv(btn.getAttribute('data-export-csv')));
  });

  document.querySelector('[data-open-payment-modal]')?.addEventListener('click', () => openPaymentModal());
  document.querySelectorAll('[data-close-payment-modal]').forEach((btn) => btn.addEventListener('click', closePaymentModal));
  paymentModal?.addEventListener('click', (e) => {
    if (e.target === paymentModal) closePaymentModal();
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = PRESETS[btn.getAttribute('data-preset')];
      if (!preset || !paymentForm) return;
      currentPackageKind = preset.packageKind;
      paymentForm.querySelector('#pay-package').value = preset.packageName;
      paymentForm.querySelector('#pay-credits').value = String(preset.creditsTotal);
      paymentForm.querySelector('#pay-amount').value = String(preset.amountDollars);
      paymentForm.querySelector('#pay-expires').value = preset.expiresInDays ? String(preset.expiresInDays) : '';
    });
  });

  if (paymentForm) {
    paymentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      paymentError.textContent = '';
      paymentError.classList.remove('is-visible');
      const fd = new FormData(paymentForm);
      const memberNumber = String(fd.get('memberNumber') || '').trim();
      const payload = {
        action: 'record_payment',
        fullName: String(fd.get('fullName') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        packageName: String(fd.get('packageName') || '').trim(),
        packageKind: currentPackageKind,
        creditsTotal: Number(fd.get('creditsTotal')),
        amountDollars: Number(fd.get('amountDollars')),
        paymentMethod: String(fd.get('paymentMethod') || 'cash'),
        paymentStatus: String(fd.get('paymentStatus') || 'paid'),
        expiresInDays: fd.get('expiresInDays') ? Number(fd.get('expiresInDays')) : null,
        isMember: Boolean(memberNumber) || String(fd.get('packageName') || '').toLowerCase().includes('member —'),
        memberNumber,
        notes: String(fd.get('notes') || '').trim()
      };

      paymentSubmit.disabled = true;
      paymentSubmit.textContent = 'Saving…';
      try {
        await postAction(payload);
        closePaymentModal();
        paymentForm.reset();
        await loadDashboard();
        showToast(`Saved payment for ${payload.fullName}`);
      } catch (err) {
        paymentError.textContent = err.message || 'Could not save payment.';
        paymentError.classList.add('is-visible');
      } finally {
        paymentSubmit.disabled = false;
        paymentSubmit.textContent = 'Save payment';
      }
    });
  }

  if (rosterTbody) {
    rosterTbody.addEventListener('click', async (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;

      const toggleEmail = target.getAttribute('data-toggle-detail');
      if (toggleEmail) {
        if (expandedEmails.has(toggleEmail)) expandedEmails.delete(toggleEmail);
        else expandedEmails.add(toggleEmail);
        if (dashboardData) renderRosterTable(dashboardData.participants || []);
        return;
      }

      const prefillEmail = target.getAttribute('data-prefill-pay-email');
      if (prefillEmail) {
        openPaymentModal({
          email: prefillEmail,
          fullName: target.getAttribute('data-prefill-pay-name') || '',
          memberNumber: target.getAttribute('data-prefill-pay-member') || ''
        });
        return;
      }

      const checkinEmail = target.getAttribute('data-checkin-email');
      if (checkinEmail) {
        const name = target.getAttribute('data-checkin-name') || checkinEmail;
        target.disabled = true;
        try {
          await postAction({
            action: 'check_in',
            email: checkinEmail,
            fullName: name,
            classLabel: `Mat Pilates (${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`,
            creditsUsed: 1
          });
          await loadDashboard();
          showToast(`Checked in ${name} (-1 class)`);
        } catch (err) {
          showToast(err.message || 'Check-in failed');
        } finally {
          target.disabled = false;
        }
        return;
      }

      const undoId = target.getAttribute('data-undo-att');
      if (undoId) {
        target.disabled = true;
        try {
          await postAction({ action: 'undo_check_in', attendanceId: undoId });
          await loadDashboard();
          showToast('Check-in undone (+1 class restored)');
        } catch (err) {
          showToast(err.message || 'Undo failed');
        }
        return;
      }

      const delEmail = target.getAttribute('data-delete-participant');
      if (delEmail) {
        if (!window.confirm(`Permanently delete all reservations, waivers, payments, and check-ins for ${delEmail}?`)) {
          return;
        }
        target.disabled = true;
        try {
          await postAction({ action: 'delete_participant', email: delEmail });
          expandedEmails.delete(delEmail);
          await loadDashboard();
          showToast(`Deleted records for ${delEmail}`);
        } catch (err) {
          showToast(err.message || 'Delete failed');
        }
      }
    });
  }

  /* ---------- Auto-login via URL #token=... or sessionStorage ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const hash = window.location.hash || '';
    const match = hash.match(/token=([^&]+)/);
    if (match && match[1]) {
      const extracted = decodeURIComponent(match[1]);
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (_) {}
      tryLogin(extracted);
      return;
    }

    let saved = '';
    try {
      saved = sessionStorage.getItem(SESSION_KEY) || '';
    } catch (_) {}
    if (saved) {
      tryLogin(saved);
    }
  });
})();
