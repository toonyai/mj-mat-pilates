/* ==========================================================================
   m.j. Mat Pilates — Interactive Behaviors
   Vanilla ES6, zero external dependencies, accessible & reduced-motion aware
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_TIER_KEY = 'mjmp_member_tier';
  const STORAGE_RESERVATION_KEY = 'mjmp_intro_reservation';
  const STORAGE_WAIVER_SIGNED_KEY = 'mjmp_waiver_signed';
  const STORAGE_LAST_PURCHASE_KEY = 'mjmp_last_purchase';

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Sticky Header Scroll State ---------- */
  function initHeaderScroll() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const onScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Mobile Slide-Over Navigation Drawer ---------- */
  function initMobileNav() {
    const toggle = document.querySelector('[data-nav-toggle]');
    const drawer = document.querySelector('[data-mobile-drawer]');
    const backdrop = document.querySelector('[data-drawer-backdrop]');
    const closeBtn = document.querySelector('[data-nav-close]');
    if (!toggle || !drawer || !backdrop) return;

    function openDrawer() {
      drawer.classList.add('is-open');
      backdrop.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      toggle.setAttribute('aria-expanded', 'true');
      document.body.classList.add('nav-open');
      if (closeBtn) closeBtn.focus();
    }

    function closeDrawer(returnFocus) {
      drawer.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('nav-open');
      if (returnFocus) toggle.focus();
    }

    toggle.addEventListener('click', () => {
      const isOpen = drawer.classList.contains('is-open');
      if (isOpen) closeDrawer(false);
      else openDrawer();
    });

    if (closeBtn) closeBtn.addEventListener('click', () => closeDrawer(true));
    backdrop.addEventListener('click', () => closeDrawer(true));

    drawer.querySelectorAll('a, button[data-open-intro]').forEach((el) => {
      el.addEventListener('click', () => closeDrawer(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
        closeDrawer(true);
      }
    });
  }

  /* ---------- Synchronized Member / Non-Member Pricing Toggle ---------- */
  const PRICING_DATA = {
    member: {
      tierLabel: 'Camano Country Club member',
      groupSingle: '$10',
      groupSingleSub: 'per single class (quantity up to 7)',
      groupPack: '$72',
      groupPackPer: '$9 / class',
      groupPackSave: 'Save $8 / mo',
      ruleHint: 'Clubhouse members enter their member number at sign-up.',
      soloSingle: '$65',
      soloPack: '$58',
      soloSave: 'Save $7 / session',
      duoSingle: '$33',
      duoPack: '$29',
      duoSave: 'Save $4 / session',
      privateGroup: '$24'
    },
    nonmember: {
      tierLabel: 'Non-member community guest',
      groupSingle: '$15',
      groupSingleSub: 'per single class (quantity up to 7)',
      groupPack: '$108',
      groupPackPer: '$13.50 / class',
      groupPackSave: 'Save $12 / mo',
      ruleHint: 'Community guests are warmly welcome — no club membership required.',
      soloSingle: '$75',
      soloPack: '$60',
      soloSave: 'Save $15 / session',
      duoSingle: '$37',
      duoPack: '$30',
      duoSave: 'Save $7 / session',
      privateGroup: '$28'
    }
  };

  const PAYMENT_LINK_KEYS = {
    member: {
      single: 'memberSingle',
      pack: 'memberPack',
      'solo-single': 'memberSoloSingle',
      'solo-pack': 'memberSoloPack',
      'duo-single': 'memberDuoSingle',
      'duo-pack': 'memberDuoPack',
      'private-group': 'memberPrivateGroup'
    },
    nonmember: {
      single: 'nonmemberSingle',
      pack: 'nonmemberPack',
      'solo-single': 'nonmemberSoloSingle',
      'solo-pack': 'nonmemberSoloPack',
      'duo-single': 'nonmemberDuoSingle',
      'duo-pack': 'nonmemberDuoPack',
      'private-group': 'nonmemberPrivateGroup'
    }
  };

  const PAYMENT_BUTTON_SLOTS = [
    { slot: 'single', label: (p) => `Pay ${p.groupSingle} online` },
    { slot: 'pack', label: (p) => `Pay ${p.groupPack} online` },
    { slot: 'solo-single', label: (p) => `Pay ${p.soloSingle} online` },
    { slot: 'solo-pack', label: (p) => `Pay ${p.soloPack}/session online` },
    { slot: 'duo-single', label: (p) => `Pay ${p.duoSingle}/person online` },
    { slot: 'duo-pack', label: (p) => `Pay ${p.duoPack}/person online` },
    { slot: 'private-group', label: (p) => `Pay ${p.privateGroup}/person online` }
  ];

  function isSafeHttpUrl(raw) {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_) {
      return false;
    }
  }

  let activeTier = 'member';

  function getSavedWaiverRecord() {
    try {
      const raw = localStorage.getItem(STORAGE_WAIVER_SIGNED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.email) return parsed;
      }
    } catch (_) {}
    return null;
  }

  function getKnownParticipantEmail() {
    const checkInput = document.querySelector('#pay-check-email');
    const typed = (checkInput && checkInput.value ? checkInput.value : '').trim().toLowerCase();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (emailRe.test(typed)) return typed;

    const savedWaiver = getSavedWaiverRecord();
    if (savedWaiver && emailRe.test(savedWaiver.email)) return savedWaiver.email;

    try {
      const rawRes = sessionStorage.getItem(STORAGE_RESERVATION_KEY);
      if (rawRes) {
        const parsed = JSON.parse(rawRes);
        if (parsed && parsed.email && emailRe.test(String(parsed.email).trim())) {
          return String(parsed.email).trim().toLowerCase();
        }
      }
    } catch (_) {}
    return '';
  }

  function appendPrefilledEmail(rawUrl) {
    const url = rawUrl.trim();
    const email = getKnownParticipantEmail();
    if (!email) return url;
    try {
      const parsed = new URL(url);
      if (!parsed.searchParams.has('prefilled_email')) {
        parsed.searchParams.set('prefilled_email', email);
      }
      return parsed.toString();
    } catch (_) {
      return url;
    }
  }

  function updatePaymentButtons(tier) {
    activeTier = tier || activeTier || 'member';
    const links = window.MJMP_PAYMENT_LINKS || {};
    const keys = PAYMENT_LINK_KEYS[activeTier] || PAYMENT_LINK_KEYS.member;
    const pricing = PRICING_DATA[activeTier] || PRICING_DATA.member;

    PAYMENT_BUTTON_SLOTS.forEach(({ slot, label }) => {
      const key = keys[slot];
      const url = links[key];
      const hasLiveUrl = isSafeHttpUrl(url);
      document.querySelectorAll(`[data-pay-link="${slot}"]`).forEach((anchor) => {
        if (hasLiveUrl) {
          anchor.setAttribute('href', appendPrefilledEmail(url));
          anchor.textContent = label(pricing);
          anchor.hidden = false;
        } else {
          anchor.removeAttribute('href');
          anchor.hidden = true;
        }
      });
      document.querySelectorAll(`[data-pay-fallback="${slot}"]`).forEach((btn) => {
        btn.hidden = hasLiveUrl;
      });
    });

    if (typeof window.__mjmpSyncPayFallback === 'function') {
      window.__mjmpSyncPayFallback(activeTier);
    }
  }

  function setPricingTier(tier) {
    const buttons = document.querySelectorAll('[data-tier-btn]');
    const normalized = tier === 'nonmember' ? 'nonmember' : 'member';
    const data = PRICING_DATA[normalized] || PRICING_DATA.member;
    try {
      sessionStorage.setItem(STORAGE_TIER_KEY, normalized);
    } catch (_) {}

    buttons.forEach((btn) => {
      const isActive = btn.getAttribute('data-tier-btn') === normalized;
      btn.setAttribute('aria-pressed', String(isActive));
    });

    document.querySelectorAll('[data-price-field]').forEach((el) => {
      const key = el.getAttribute('data-price-field');
      if (key && Object.prototype.hasOwnProperty.call(data, key)) {
        el.textContent = data[key];
      }
    });

    updatePaymentButtons(normalized);
  }

  function initPricingToggle() {
    const buttons = document.querySelectorAll('[data-tier-btn]');
    if (!buttons.length) return;

    let initialTier = 'member';
    try {
      const saved = sessionStorage.getItem(STORAGE_TIER_KEY);
      if (saved === 'member' || saved === 'nonmember') initialTier = saved;
    } catch (_) {}

    setPricingTier(initialTier);

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.getAttribute('data-tier-btn');
        if (tier) setPricingTier(tier);
      });
    });
  }

  /* ---------- Live Class Availability (/api/availability) ---------- */
  const isHttpOrigin = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  let availabilityById = Object.create(null);

  function formatSpotPill(cls) {
    const capacity = Number(cls.capacity) || 8;
    const remaining = Math.max(0, Number(cls.remaining) || 0);
    if (cls.isFull || remaining <= 0) {
      return { text: 'Full — join waitlist via email', variant: 'spot-pill--full', isFull: true };
    }
    if (remaining === 1) {
      return { text: '1 spot left', variant: 'spot-pill--low', isFull: false };
    }
    if (remaining <= 3) {
      return { text: `${remaining} spots left`, variant: 'spot-pill--low', isFull: false };
    }
    return { text: `${remaining} of ${capacity} spots open`, variant: 'spot-pill--open', isFull: false };
  }

  function applyPillElement(el, info) {
    if (!el || !info) return;
    el.textContent = info.text;
    el.classList.remove('spot-pill--open', 'spot-pill--low', 'spot-pill--full');
    el.classList.add('spot-pill', info.variant);
    el.hidden = false;
  }

  function applyAvailability(classes) {
    availabilityById = Object.create(null);
    (classes || []).forEach((cls) => {
      if (cls && cls.id) availabilityById[cls.id] = cls;
    });

    // Home intro cards
    document.querySelectorAll('[data-availability-slot]').forEach((slot) => {
      const classId = slot.getAttribute('data-availability-slot');
      const cls = availabilityById[classId];
      if (!cls) return;
      const info = formatSpotPill(cls);
      let pill = slot.querySelector('.spot-pill');
      if (!pill) {
        pill = document.createElement('span');
        slot.appendChild(pill);
      }
      applyPillElement(pill, info);
      slot.hidden = false;

      const card = slot.closest('[data-intro-card]');
      if (card) {
        const reserveBtn = card.querySelector('button[data-open-intro]');
        if (reserveBtn) {
          if (!reserveBtn.dataset.originalLabel) {
            reserveBtn.dataset.originalLabel = reserveBtn.textContent.trim();
          }
          if (info.isFull) {
            reserveBtn.disabled = true;
            reserveBtn.textContent = 'Session full';
          } else {
            reserveBtn.disabled = false;
            reserveBtn.textContent = reserveBtn.dataset.originalLabel;
          }
        }
      }
    });

    // Classes page February schedule rows
    document.querySelectorAll('[data-availability-row]').forEach((row) => {
      const classId = row.getAttribute('data-availability-row');
      const cls = availabilityById[classId];
      if (!cls) return;
      const info = formatSpotPill(cls);
      const pill = row.querySelector('[data-row-availability]');
      applyPillElement(pill, info);
    });

    // Intro modal radio cards (disable full sessions cleanly)
    const modal = document.querySelector('[data-intro-modal]');
    if (modal) {
      const cards = Array.from(modal.querySelectorAll('[data-session-card]'));
      let anyAvailable = false;
      let firstAvailableInput = null;

      cards.forEach((card) => {
        const input = card.querySelector('input[type="radio"]');
        const classId = card.getAttribute('data-class-id') || (input ? input.value : '');
        const cls = availabilityById[classId];
        if (!cls) {
          if (input && !input.disabled) {
            anyAvailable = true;
            if (!firstAvailableInput) firstAvailableInput = input;
          }
          return;
        }
        const info = formatSpotPill(cls);
        const pill = card.querySelector('[data-modal-availability]');
        applyPillElement(pill, info);
        card.classList.toggle('is-full', info.isFull);
        if (input) {
          input.disabled = info.isFull;
          if (!info.isFull) {
            anyAvailable = true;
            if (!firstAvailableInput) firstAvailableInput = input;
          }
        }
      });

      const checkedInput = modal.querySelector('input[name="introSession"]:checked');
      if (checkedInput && checkedInput.disabled && firstAvailableInput) {
        firstAvailableInput.checked = true;
      }

      cards.forEach((card) => {
        const input = card.querySelector('input[type="radio"]');
        card.classList.toggle('is-selected', Boolean(input && input.checked && !input.disabled));
      });

      const submitBtn = modal.querySelector('[data-intro-form] button[type="submit"]');
      const errorBox = modal.querySelector('[data-intro-error]');
      if (submitBtn && !submitBtn.dataset.loading) {
        if (!anyAvailable && Object.keys(availabilityById).length > 0) {
          submitBtn.disabled = true;
          if (errorBox) {
            errorBox.textContent = 'Both free introductory sessions are currently full (8 of 8 spots taken). Please email info@mjmatpilates.com to join the waitlist.';
            errorBox.classList.add('is-visible');
          }
        } else if (anyAvailable) {
          submitBtn.disabled = false;
        }
      }
    }
  }

  async function refreshAvailability() {
    if (!isHttpOrigin || typeof fetch !== 'function') return null;
    try {
      const res = await fetch('/api/availability', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.classes)) {
        applyAvailability(data.classes);
        return data.classes;
      }
    } catch (_) {}
    return null;
  }

  function initAvailability() {
    if (!isHttpOrigin) return;
    const hasSlots =
      document.querySelector('[data-availability-slot]') ||
      document.querySelector('[data-availability-row]') ||
      document.querySelector('[data-modal-availability]');
    if (!hasSlots) return;
    refreshAvailability();
  }

  /* ---------- Interactive 7-Movement Showcase (Home) ----------
     Turnkey Video Loop Hook: Set `videoSrc` (e.g. 'assets/loops/hundreds.mp4')
     and optional `posterSrc` (e.g. 'assets/loops/hundreds.jpg') on any movement
     to automatically swap the kinematic motion study for Minet's filmed loop.
     Recommended crop: 4:5 vertical, 6-8s muted H.264 <= 1.5MB. */
  const MOVEMENTS = [
    {
      id: 'hundreds',
      title: 'Hundreds',
      videoSrc: '',
      posterSrc: '',
      principles: ['Breathing', 'Centering'],
      focus: 'Deep core endurance & warm circulation',
      description: 'Warms circulation and builds steady deep-core endurance through rhythmic breath (inhale 5, exhale 5) while gently pumping the arms from the shoulders.',
      modification: 'Rest your head on the mat or keep feet planted / knees in tabletop while you build neck and core stamina.'
    },
    {
      id: 'rollup',
      title: 'Roll up and roll down',
      videoSrc: '',
      posterSrc: '',
      principles: ['Control', 'Precision'],
      focus: 'Spinal articulation & abdominal strength',
      description: 'Articulates the spine vertebra by vertebra while strengthening the abdominals and lengthening the hamstrings with unhurried precision.',
      modification: 'Soften your knees, hold behind your thighs for gentle support, or practice a controlled half roll-back.'
    },
    {
      id: 'rolling-ball',
      title: 'Rolling like a ball',
      videoSrc: '',
      posterSrc: '',
      principles: ['Centering', 'Flow'],
      focus: 'Spinal massage & playful balance',
      description: 'Massages the spine and trains deep abdominal control and playful balance without relying on momentum.',
      modification: 'Pause in seated balance with toes lightly hovering or touching the mat before adding the gentle rock.'
    },
    {
      id: 'open-leg-rock',
      title: 'Open leg rock',
      videoSrc: '',
      posterSrc: '',
      principles: ['Balance', 'Control'],
      focus: 'Seated stability & hip mobility',
      description: 'Challenges seated core stability, hip mobility, and hamstring length in a smooth, poised V-shape balance.',
      modification: 'Keep knees gently bent and hold behind your calves or thighs to find steady balance first.'
    },
    {
      id: 'mermaid',
      title: 'Mermaid',
      videoSrc: '',
      posterSrc: '',
      principles: ['Breathing', 'Flexibility'],
      focus: 'Rib expansion & graceful side stretch',
      description: 'Opens the ribs, waist, and shoulders with an expansive side bend that restores easy posture and spacious breathing.',
      modification: 'Sit with legs comfortably folded, stacked, or propped on a folded mat or cushion if your hips feel tight.'
    },
    {
      id: 'front-leg-pull',
      title: 'Front leg pull',
      videoSrc: '',
      posterSrc: '',
      principles: ['Strength', 'Alignment'],
      focus: 'Full-body plank stability & strength',
      description: 'Builds full-body stability across the core, shoulders, glutes, and legs from head to heel in one calm, connected line.',
      modification: 'Practice in a supported knee-down plank or forearm plank with small, steady heel lifts.'
    },
    {
      id: 'full-side-bend',
      title: 'Full side bend',
      videoSrc: '',
      posterSrc: '',
      principles: ['Mobility', 'Posture'],
      focus: 'Oblique strength & rainbow side-body arc',
      description: 'Strengthens the obliques and shoulder stabilizers while lengthening the entire side body in one graceful lifted arc.',
      modification: 'Keep your bottom knee grounded on the mat for a supportive side-arch variation with the same side-body stretch.'
    }
  ];

  /* ==========================================================================
     Kinematic Mat Pilates Motion Engine (v2)
     - Articulated 2D rig: pelvis -> 6-segment spine -> neck -> head, plus two
       arms (upper arm / forearm / hand) and two legs (thigh / shin / foot).
     - The spine carries separate lower (cl) and upper (cu) curvature, so it can
       peel off the mat one region at a time instead of bending as one bar.
     - Movements are keyframed joint angles on monotone cubic (Fritsch-Carlson)
       splines. Distal joints read their tracks slightly late (per-channel lag),
       which gives overlap and follow-through without any simulation, and keeps
       every frame a pure function of the loop phase t.
     - Two-bone IK pins hands to shins / the mat and feet to the mat; a ground
       constraint keeps rolling bodies in contact with the mat.
     - The figure is drawn as one anatomical silhouette (contoured limbs and a
       torso ribbon), auto-framed per movement by a fitted camera.
     - Rendering mutates a fixed set of SVG nodes inside requestAnimationFrame
       (no canvas, no per-frame node allocation).
     ========================================================================== */
  const MotionRig = (function () {
    const TAU = Math.PI * 2;
    const D2R = Math.PI / 180;
    const MAT_Y = 332;
    const NSEG = 6;
    const SEG = 68 / NSEG;
    const NECK = 12;
    const HEAD_OFF = 11.5;
    const HEAD_R = 11;
    const UA = 32;
    const FA = 28;
    const HAND = 7;
    const TH = 50;
    const SH = 47;
    const FT = 13;
    const TRAIL_N = 14;
    const COLOR = { ink: '#1F2F28', near: '#2B4037', far: '#8FA599' };

    /* Silhouette profiles: [u along the bone, half-width front, half-width back] */
    const PROF = {
      thigh: [[0, 9, 9.3], [0.28, 9.3, 8.9], [0.66, 7.4, 7], [1, 5.8, 5.8]],
      shin: [[0, 5.7, 5.7], [0.3, 4.9, 6.5], [0.66, 3.9, 4.6], [1, 3.3, 3.3]],
      foot: [[0, 3.3, 3.3], [0.32, 3.5, 3.6], [0.74, 2.7, 2.8], [1, 1.8, 1.8]],
      upper: [[0, 5, 5], [0.3, 5.1, 4.9], [1, 3.9, 3.9]],
      fore: [[0, 3.85, 3.85], [0.3, 4, 3.9], [1, 2.7, 2.7]],
      hand: [[0, 2.7, 2.7], [0.45, 3.1, 3.1], [1, 1.7, 1.7]],
      neck: [[0, 5.4, 5.6], [1, 4.5, 4.7]]
    };
    /* Torso half-widths at each spine joint (pelvis -> C7): [front, back] */
    const TORSO_SIDE = [[8.5, 10.8], [9.2, 10], [8.7, 8.5], [8.7, 8.2], [10.1, 9.1], [9.7, 9.3], [6, 6.6]];
    const TORSO_FRONT = [[14.2, 14.2], [13.5, 13.5], [11.2, 11.2], [10.6, 10.6], [12, 12], [13.2, 13.2], [8, 8]];
    const RIB = [0, 0, 0.4, 1, 1, 0.6, 0];

    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const smooth = (u) => {
      const x = clamp(u, 0, 1);
      return x * x * (3 - 2 * x);
    };
    const wrap = (t) => ((t % 1) + 1) % 1;
    const dir = (a) => [Math.cos(a * D2R), -Math.sin(a * D2R)];
    const add = (p, a, len) => {
      const d = dir(a);
      return [p[0] + d[0] * len, p[1] + d[1] * len];
    };
    const mix = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    const angLerp = (a, b, w) => a + ((((b - a + 540) % 360) + 360) % 360 - 180) * w;
    const f2 = (n) => Math.round(n * 100) / 100;
    const xy = (p) => f2(p[0]) + ' ' + f2(p[1]);

    /* ---- Monotone cubic keyframe tracks (looping) ---- */
    function monotone(ts, ys) {
      const n = ts.length;
      const h = [];
      const d = [];
      for (let i = 0; i < n - 1; i++) {
        h[i] = ts[i + 1] - ts[i];
        d[i] = h[i] > 0 ? (ys[i + 1] - ys[i]) / h[i] : 0;
      }
      const tan = (d0, d1, h0, h1) => (d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1));
      const m = new Array(n).fill(0);
      for (let i = 1; i < n - 1; i++) m[i] = tan(d[i - 1], d[i], h[i - 1], h[i]);
      if (n > 2) m[0] = m[n - 1] = tan(d[n - 2], d[0], h[n - 2], h[0]);
      return { ts, ys, m };
    }

    function evalTrack(tr, t) {
      const ts = tr.ts;
      const ys = tr.ys;
      const m = tr.m;
      let i = 0;
      while (i < ts.length - 2 && t > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i];
      if (h <= 0) return ys[i + 1];
      const s = clamp((t - ts[i]) / h, 0, 1);
      const s2 = s * s;
      const s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h * m[i + 1];
    }

    const BASE = { px: 180, py: 300, sa: 180, cl: 0, cu: 0, nk: 0, hd: 0, a1: 0, e1: 0, a2: 0, e2: 0, l1: 0, k1: 0, f1: 0, l2: 0, k2: 0, f2: 0 };

    function buildTracks(frames) {
      const first = Object.assign({}, BASE, frames[0], { t: 0 });
      const list = [first].concat(frames.slice(1));
      list.push(Object.assign({}, first, { t: 1 }));
      const tracks = {};
      Object.keys(first).forEach((key) => {
        if (key === 't') return;
        const ts = [];
        const ys = [];
        let last = first[key];
        list.forEach((f) => {
          if (typeof f[key] === 'number') last = f[key];
          ts.push(f.t);
          ys.push(last);
        });
        tracks[key] = monotone(ts, ys);
      });
      return tracks;
    }

    function buildBreath(keys) {
      return monotone(keys.map((k) => k[0]), keys.map((k) => k[1]));
    }

    /* ---- Rig construction ---- */
    function makeArm(S, a, e, ha) {
      const E = add(S, a, UA);
      const W = add(E, e, FA);
      const h = typeof ha === 'number' ? ha : e;
      const T = add(W, h, HAND);
      return { S, E, W, T, a, e, h };
    }

    function makeLeg(H, l, k, f) {
      const K = add(H, l, TH);
      const A = add(K, k, SH);
      const T = add(A, f, FT);
      return { H, K, A, T, l, k, f };
    }

    function skeleton(mv, p) {
      const P = [p.px, p.py];
      const J = [P];
      const A = [];
      let a = p.sa;
      for (let i = 0; i < NSEG; i++) {
        if (i > 0) a += p.cl + (p.cu - p.cl) * ((i - 1) / (NSEG - 2));
        A.push(a);
        J.push(add(J[i], a, SEG));
      }
      const aTop = A[NSEG - 1];
      const aN = aTop + p.cu * 0.8 + p.nk;
      const N = add(J[NSEG], aN, NECK);
      const aH = aN + p.hd;
      const Hd = add(N, aH, HEAD_OFF);
      const Sb = mix(J[NSEG - 1], J[NSEG], 0.62);
      let S1;
      let S2;
      let H1;
      let H2;
      if (mv.front) {
        S1 = add(Sb, aTop - 90, 12.5);
        S2 = add(Sb, aTop + 90, 12.5);
        H1 = add(P, A[0] - 90, 7.5);
        H2 = add(P, A[0] + 90, 7.5);
      } else {
        S1 = Sb;
        S2 = add(Sb, aTop + 90, 2.2);
        H1 = P;
        H2 = add(P, A[0] + 90, 1.5);
      }
      return {
        P, J, A, N, Hd, aN, aH, aTop, S1, S2, H1, H2,
        arm1: makeArm(S1, p.a1, p.e1, p.ha1),
        arm2: makeArm(S2, p.a2, p.e2, p.ha2),
        leg1: makeLeg(H1, p.l1, p.k1, p.f1),
        leg2: makeLeg(H2, p.l2, p.k2, p.f2)
      };
    }

    /* Two-bone IK: returns absolute angles for root->mid and mid->end. */
    function ik2(R, L1, L2, T, bend) {
      const dx = T[0] - R[0];
      const dy = T[1] - R[1];
      const d = clamp(Math.hypot(dx, dy), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
      const base = Math.atan2(-dy, dx) / D2R;
      const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
      const a1 = base + bend * (Math.acos(cosA) / D2R);
      const M = add(R, a1, L1);
      const Tc = add(R, base, d);
      const a2 = Math.atan2(-(Tc[1] - M[1]), Tc[0] - M[0]) / D2R;
      return { a1, a2 };
    }

    function ikArm(sk, key, target, bend, weight, handAngle) {
      const arm = sk[key];
      const w = typeof weight === 'number' ? weight : 1;
      const sol = ik2(arm.S, UA, FA, target, bend);
      const ua = angLerp(arm.a, sol.a1, w);
      const fa = angLerp(arm.e, sol.a2, w);
      const ha = typeof handAngle === 'number' ? angLerp(arm.h, handAngle, w) : fa;
      sk[key] = makeArm(arm.S, ua, fa, ha);
    }

    function ikLeg(sk, key, target, bend, footAngle) {
      const leg = sk[key];
      const sol = ik2(leg.H, TH, SH, target, bend);
      sk[key] = makeLeg(leg.H, sol.a1, sol.a2, typeof footAngle === 'number' ? footAngle : leg.f);
    }

    function straightArmToLeg(sk, armKey, legKey) {
      const S = sk[armKey].S;
      const leg = sk[legKey];
      const K = leg.K;
      const A = leg.A;
      const R = UA + FA + 3;
      const dx = A[0] - K[0];
      const dy = A[1] - K[1];
      const fx = K[0] - S[0];
      const fy = K[1] - S[1];
      const a = dx * dx + dy * dy;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - R * R;
      const disc = b * b - 4 * a * c;
      const proj = -(fx * dx + fy * dy) / (a || 1);
      const rawU = (a > 1e-6 && disc >= 0) ? (-b + Math.sqrt(disc)) / (2 * a) : proj;
      const u = clamp(rawU, 0.25, 1.0);
      const target = [K[0] + dx * u, K[1] + dy * u];
      const ang = Math.atan2(-(target[1] - S[1]), target[0] - S[0]) / D2R;
      sk[armKey] = makeArm(S, ang, ang, ang);
    }

    function radiiList(sk, mv, skip) {
      const T = mv.front ? TORSO_FRONT : TORSO_SIDE;
      const list = [];
      for (let i = 0; i <= NSEG; i++) list.push([sk.J[i], mv.front ? Math.min(T[i][0], 10.5) : T[i][1]]);
      list.push([sk.N, 4.7], [sk.Hd, HEAD_R]);
      if (mv.front) list.push([sk.H1, 9.3], [sk.H2, 9.3], [sk.S1, 6.4], [sk.S2, 6.4]);
      ['leg1', 'leg2'].forEach((k) => {
        const g = sk[k];
        list.push([g.K, 5.8], [g.A, 3.4], [g.T, 2.6]);
      });
      ['arm1', 'arm2'].forEach((k) => {
        if (skip && skip.indexOf(k) !== -1) return;
        const a = sk[k];
        list.push([a.E, 3.9], [a.W, 2.8], [a.T, 2.6]);
      });
      return list;
    }

    function uniquePoints(sk) {
      const set = new Set([sk.P, sk.N, sk.Hd, sk.S1, sk.S2, sk.H1, sk.H2]);
      sk.J.forEach((pt) => set.add(pt));
      ['arm1', 'arm2'].forEach((k) => {
        const a = sk[k];
        [a.S, a.E, a.W, a.T].forEach((pt) => set.add(pt));
      });
      ['leg1', 'leg2'].forEach((k) => {
        const g = sk[k];
        [g.H, g.K, g.A, g.T].forEach((pt) => set.add(pt));
      });
      return set;
    }

    function ground(sk, mv) {
      let lowest = -Infinity;
      radiiList(sk, mv, mv.groundSkip).forEach((entry) => {
        lowest = Math.max(lowest, entry[0][1] + entry[1]);
      });
      const dy = MAT_Y - 0.5 - lowest;
      uniquePoints(sk).forEach((pt) => {
        pt[1] += dy;
      });
    }

    const rockAll = (p, r) => {
      ['sa', 'a1', 'e1', 'a2', 'e2', 'l1', 'k1', 'f1', 'l2', 'k2', 'f2'].forEach((k) => {
        p[k] += r;
      });
    };

    /* ---- Movement choreography library ----
       lag:   per-channel delay in ms (distal joints trail proximal ones)
       alias: channel -> [source channel, offset]; reads the source track with
              its own lag, so a limb can follow another without extra keys
       face:  +1 when the figure faces "up / toward the legs", -1 for prone   */
    const DEFS = [
      {
        id: 'hundreds',
        period: 6000,
        ground: true,
        still: 0.25,
        spine: true,
        spineWave: true,
        frames: [
          { t: 0, px: 184, sa: 180, cl: -2, cu: -12, nk: -13, hd: -4, a1: 3, e1: 1, a2: 5, e2: 3, l1: 40, k1: 40, f1: 33, l2: 43, k2: 43, f2: 36 }
        ],
        breath: [[0, 0.05], [0.46, 1], [0.54, 1], [1, 0.05]],
        cue: (t) => (t < 0.5 ? 'Inhale · ' + (Math.floor(t * 10) + 1) : 'Exhale · ' + (Math.floor((t - 0.5) * 10) + 1)),
        mod(p, t, b) {
          // Percussive pump: quick press down, softer rebound; forearm and hand trail.
          const w = TAU * 10 * t;
          const beat = (ph) => Math.sin(w - ph - 0.45 * Math.sin(w - ph));
          p.a1 += 6.5 * beat(0);
          p.e1 = p.a1 - 2 + 3.2 * beat(0.7);
          p.ha1 = p.e1 + 5 * beat(1.3);
          p.a2 += 6.5 * beat(0.25);
          p.e2 = p.a2 - 2 + 3.2 * beat(0.95);
          p.ha2 = p.e2 + 5 * beat(1.55);
          // The curl deepens on the exhale; the pumps echo faintly through the trunk.
          p.cu += 1.6 * (b - 0.5) - 0.22 * beat(0.5);
          p.nk += 1.2 * (b - 0.5);
          const drift = Math.sin(TAU * t);
          p.l1 += 1.1 * drift;
          p.k1 = p.l1 - 0.6;
          p.f1 = p.l1 - 6;
          p.l2 += 1.1 * Math.sin(TAU * t - 0.5);
          p.k2 = p.l2 - 0.6;
          p.f2 = p.l2 - 6;
        }
      },
      {
        id: 'rollup',
        period: 8400,
        ground: true,
        still: 0.6,
        spine: true,
        trail: ['hand1'],
        trailLen: 0.11,
        lag: { e1: 70, e2: 95, ha1: 150, ha2: 170, a2: 25, hd: 90, f1: 60, f2: 60 },
        alias: { a2: ['a1', 2.5], e1: ['a1', -3], e2: ['a1', -0.5], ha1: ['a1', -6], ha2: ['a1', -3.5], f2: ['f1', 2] },
        frames: [
          { t: 0, px: 214, sa: 180, cl: 0, cu: 0, nk: -4, hd: 0, a1: 184, l1: 0, k1: 0, f1: 70, l2: 1.2, k2: 1.2 },
          { t: 0.04, a1: 184 },
          { t: 0.13, a1: 96, nk: -6 },
          { t: 0.21, a1: 78, cu: -7, nk: -17, hd: -5 },
          { t: 0.31, sa: 180, cl: -3, cu: -17, nk: -15, a1: 52 },
          { t: 0.42, sa: 152, cl: -12, cu: -17, nk: -11, a1: 22, f1: 74 },
          { t: 0.53, sa: 106, cl: -11, cu: -15, nk: -7, hd: -6, a1: -5, f1: 82 },
          { t: 0.61, sa: 108, cl: -10, cu: -13.5, nk: -6, a1: -3, f1: 84 },
          { t: 0.72, sa: 150, cl: -13, cu: -16, nk: -11, hd: -5, a1: 24, f1: 76 },
          { t: 0.82, sa: 177, cl: -5, cu: -15, nk: -15, a1: 62, f1: 72 },
          { t: 0.9, sa: 180, cl: 0, cu: -4, nk: -8, hd: -2, a1: 118, f1: 70 },
          { t: 0.97, cu: 0, nk: -4, hd: 0, a1: 182 }
        ],
        breath: [[0, 0.3], [0.13, 1], [0.53, 0.1], [0.61, 0.85], [0.9, 0.12], [1, 0.3]],
        cues: [[0, 'Inhale · Arms reach up'], [0.15, 'Exhale · Peel up'], [0.53, 'Inhale · Reach long'], [0.62, 'Exhale · Roll down']]
      },
      {
        id: 'rolling-ball',
        period: 5200,
        ground: true,
        still: 0.05,
        spine: true,
        trail: ['head'],
        trailLen: 0.1,
        frames: [
          { t: 0, px: 204, sa: 118, cl: -15, cu: -15, nk: -19, hd: -4, l1: 64, k1: -62, f1: -30, l2: 67, k2: -59, f2: -27, a1: -10, e1: -50, a2: -8, e2: -48, rho: 0 },
          { t: 0.14, rho: 0, cl: -15 },
          { t: 0.42, rho: 82, cl: -16.5 },
          { t: 0.7, rho: -4.5, cl: -15 },
          { t: 0.79, rho: 1.7 },
          { t: 0.88, rho: -0.6 },
          { t: 0.95, rho: 0 }
        ],
        breath: [[0, 0.3], [0.14, 0.35], [0.42, 1], [0.7, 0.15], [1, 0.3]],
        cues: [[0, 'Hover · Balance'], [0.14, 'Inhale · Roll back'], [0.42, 'Exhale · Roll up'], [0.7, 'Hover · Balance']],
        mod(p, t, b, ev) {
          // Head and shins carry a little inertia through the roll.
          const drag = ev('rho', -0.022) - p.rho;
          rockAll(p, p.rho);
          p.px -= 30 * p.rho * D2R;
          p.nk -= 0.16 * drag;
          p.k1 -= 0.1 * drag;
          p.k2 -= 0.1 * drag;
          p.f1 -= 0.22 * drag;
          p.f2 -= 0.22 * drag;
        },
        ikBody(sk) {
          ikArm(sk, 'arm1', mix(sk.leg1.K, sk.leg1.A, 0.55), 1);
          ikArm(sk, 'arm2', mix(sk.leg2.K, sk.leg2.A, 0.5), 1);
        }
      },
      {
        id: 'open-leg-rock',
        period: 5600,
        ground: true,
        still: 0.05,
        spine: true,
        trail: ['toe1'],
        trailLen: 0.1,
        frames: [
          { t: 0, px: 172, sa: 112, cl: -4, cu: -2, nk: -2, hd: -2, l1: 48, k1: 48, f1: 40, l2: 53, k2: 53, f2: 45, a1: 10, e1: 10, a2: 12, e2: 12, rho: 0 },
          { t: 0.12, rho: 0, cl: -4, cu: -2, l1: 48, l2: 53, nk: -2 },
          { t: 0.42, rho: 72, cl: -9, cu: -6, l1: 53, l2: 58, nk: -10 },
          { t: 0.7, rho: -3.6, cl: -4, cu: -2, l1: 48, l2: 53, nk: -2 },
          { t: 0.79, rho: 1.4 },
          { t: 0.88, rho: -0.5 },
          { t: 0.95, rho: 0 }
        ],
        breath: [[0, 0.3], [0.12, 0.35], [0.42, 1], [0.7, 0.15], [1, 0.3]],
        cues: [[0, 'Balance · Lift the chest'], [0.12, 'Inhale · Roll back'], [0.42, 'Exhale · Roll up'], [0.7, 'Balance · Lift the chest']],
        mod(p, t, b, ev) {
          const drag = ev('rho', -0.02) - p.rho;
          p.k1 = p.l1;
          p.k2 = p.l2;
          p.f1 = p.l1 - 8;
          p.f2 = p.l2 - 8;
          rockAll(p, p.rho);
          p.px -= 30 * p.rho * D2R;
          p.nk -= 0.12 * drag;
          p.f1 -= 0.2 * drag;
          p.f2 -= 0.2 * drag;
        },
        ikBody(sk) {
          straightArmToLeg(sk, 'arm1', 'leg1');
          straightArmToLeg(sk, 'arm2', 'leg2');
        }
      },
      {
        id: 'mermaid',
        period: 8400,
        ground: true,
        front: true,
        rib: true,
        still: 0.36,
        spine: true,
        trail: ['hand2'],
        trailLen: 0.1,
        groundSkip: ['arm1', 'arm2'],
        lag: { cu: 40, nk: 90, hd: 150, e2: 80, ha2: 150, e1: 80, ha1: 150 },
        alias: { ha2: ['e2', 0], ha1: ['e1', 0] },
        frames: [
          { t: 0, px: 188, sa: 90, cl: 0, cu: 0, nk: 0, hd: 0, a1: -60, e1: -70, w1: 1, tx: 40, a2: 212, e2: 224, l1: 190, k1: -4, f1: 2, l2: 196, k2: -2, f2: 4 },
          { t: 0.03, a2: 212, e2: 224 },
          { t: 0.14, sa: 91, cl: 0.5, cu: 1, a2: 97, e2: 95, tx: 42 },
          { t: 0.32, sa: 81, cl: -5, cu: -9, nk: 3, a2: 44, e2: 24, tx: 92 },
          { t: 0.4, sa: 80.5, cl: -5.5, cu: -9.8, nk: 4, a2: 41, e2: 20, tx: 95 },
          { t: 0.52, sa: 90, cl: 0, cu: 0, nk: 0, a1: -60, e1: -70, w1: 1, a2: 97, e2: 95, tx: 42 },
          { t: 0.56, sa: 90.6, cl: 0.4, cu: 0.5, a1: -46, e1: -58, w1: 0, a2: 108, e2: 104 },
          { t: 0.71, sa: 95, cl: 3, cu: 4.5, nk: -2, a1: 118, e1: 128, a2: 200, e2: 214 },
          { t: 0.79, sa: 96, cl: 3.5, cu: 5.5, nk: -3, a1: 128, e1: 142, a2: 214, e2: 228 },
          { t: 0.95, sa: 90.6, cl: 0.4, cu: 0.6, nk: -0.3, a1: -48, e1: -58, w1: 0, a2: 212.4, e2: 224.6 }
        ],
        breath: [[0, 0.3], [0.14, 1], [0.32, 0.2], [0.4, 0.75], [0.52, 0.25], [0.79, 0.85], [1, 0.3]],
        cues: [[0, 'Inhale · Sweep arm up'], [0.14, 'Exhale · Side bend'], [0.32, 'Inhale · Expand ribs'], [0.4, 'Exhale · Return tall'], [0.52, 'Inhale · Counter-stretch'], [0.79, 'Exhale · Release']],
        ikWorld(sk, p) {
          // Blend the wrist in position space (no angle wrap) between the free
          // arm and its support point on the mat.
          const w = smooth(p.w1);
          const arm = sk.arm1;
          if (w > 0.001) ikArm(sk, 'arm1', mix(arm.W, [p.px + p.tx, MAT_Y - 3.8], w), 1, 1, angLerp(arm.h, 0, w));
        }
      },
      {
        id: 'front-leg-pull',
        period: 6400,
        ground: false,
        face: -1,
        still: 0.27,
        spine: true,
        spineWave: true,
        trail: ['toe1', 'toe2'],
        trailLen: 0.09,
        frames: [
          { t: 0, px: 198, sa: 162, cl: 0, cu: 0, nk: 0, hd: 2, a1: -90, e1: -90, a2: -88, e2: -88, lift1: 0, lift2: 0 },
          { t: 0.07, lift1: 0 },
          { t: 0.22, lift1: 1 },
          { t: 0.31, lift1: 1 },
          { t: 0.45, lift1: 0, lift2: 0 },
          { t: 0.55, lift2: 0 },
          { t: 0.7, lift2: 1 },
          { t: 0.79, lift2: 1 },
          { t: 0.93, lift2: 0 }
        ],
        breath: [[0, 0.35], [0.07, 0.35], [0.22, 1], [0.31, 1], [0.45, 0.25], [0.55, 0.35], [0.7, 1], [0.79, 1], [0.93, 0.25], [1, 0.35]],
        cues: [[0, 'Plank · Long line'], [0.07, 'Inhale · Lift one leg'], [0.22, 'Hold · Steady hips'], [0.31, 'Exhale · Lower'], [0.45, 'Plank · Long line'], [0.55, 'Inhale · Lift other leg'], [0.7, 'Hold · Steady hips'], [0.79, 'Exhale · Lower'], [0.93, 'Plank · Long line']],
        mod(p, t, b, ev) {
          const LINE = -18;
          const UP = 28;
          const u1 = clamp(p.lift1, 0, 1);
          const u2 = clamp(p.lift2, 0, 1);
          // The pointed foot follows the thigh a beat late.
          const v1 = clamp(ev('lift1', -0.02), 0, 1);
          const v2 = clamp(ev('lift2', -0.02), 0, 1);
          p.l1 = p.k1 = LINE + UP * u1;
          p.l2 = p.k2 = LINE + UP * u2;
          p.k1 -= 2.5 * (u1 - v1);
          p.k2 -= 2.5 * (u2 - v2);
          p.f1 = -95 + (p.k1 - 10 + 95) * smooth(v1 * 1.5);
          p.f2 = -95 + (p.k2 - 10 + 95) * smooth(v2 * 1.5);
          const hold = Math.max(u1, u2);
          // Supporting heel presses back and the trunk braces as a leg floats.
          p.f2 -= 10 * u1 * (1 - u2);
          p.f1 -= 10 * u2 * (1 - u1);
          p.px -= 4.5 * hold;
          p.cl += 1.1 * hold;
          p.cu += 0.8 * hold + 0.5 * (b - 0.5);
          p.hd += 2 * hold;
          const sup = u1 > u2 ? 2 : 1;
          const l = p['l' + sup];
          const f = p['f' + sup];
          p.py = MAT_Y - 3.1 - ((TH + SH) * -Math.sin(l * D2R) + FT * -Math.sin(f * D2R));
        },
        ikWorld(sk) {
          ikArm(sk, 'arm1', [137, MAT_Y - 4.6], 1, 1, 180);
          ikArm(sk, 'arm2', [142, MAT_Y - 4.6], 1, 1, 180);
        }
      },
      {
        id: 'full-side-bend',
        period: 7200,
        ground: false,
        front: true,
        rib: true,
        still: 0.47,
        spine: true,
        trail: ['hand1'],
        trailLen: 0.11,
        lag: { cu: 50, nk: 110, hd: 170, a1: 60 },
        alias: { e1: ['a1', 0], ha1: ['a1', 0] },
        frames: [
          { t: 0, th: 161, cl: 1, cu: 1.5, nk: -4, hd: 0, a1: -14 },
          { t: 0.1, th: 161, cl: 1, cu: 1.5, nk: -4, a1: -14 },
          { t: 0.4, th: 146.5, cl: 5.5, cu: 9.2, nk: 10, a1: 172 },
          { t: 0.56, th: 146, cl: 5.8, cu: 9.6, nk: 11, a1: 175 },
          { t: 0.86, th: 161, cl: 1, cu: 1.5, nk: -4, a1: -14 }
        ],
        breath: [[0, 0.3], [0.1, 0.3], [0.4, 1], [0.56, 0.9], [0.86, 0.2], [1, 0.3]],
        cues: [[0, 'Prepare · Side plank'], [0.1, 'Inhale · Lift into arch'], [0.4, 'Hold · Long rainbow'], [0.56, 'Exhale · Lower with control'], [0.86, 'Prepare · Side plank']],
        mod(p) {
          const F = [292, MAT_Y - 4];
          const W2 = [126, MAT_Y - 4.4];
          const H1 = add(F, p.th, TH + SH);
          // Local spine chord from pelvis P to bottom shoulder S2 at sa = 0
          let lx = 0, ly = 0, la = 0;
          let prevX = 0, prevY = 0;
          for (let i = 0; i < NSEG; i++) {
            if (i > 0) la += p.cl + (p.cu - p.cl) * ((i - 1) / (NSEG - 2));
            prevX = lx;
            prevY = ly;
            const d = dir(la);
            lx += d[0] * SEG;
            ly += d[1] * SEG;
          }
          const sbx = prevX + (lx - prevX) * 0.62;
          const sby = prevY + (ly - prevY) * 0.62;
          const d90 = dir(la + 90);
          const s2x = sbx + d90[0] * 12.5;
          const s2y = sby + d90[1] * 12.5;
          const Lt = Math.hypot(s2x, s2y);
          const phiT = Math.atan2(-s2y, s2x) / D2R;

          let sa = 152;
          let P = add(H1, sa + 90, 7.5);
          for (let it = 0; it < 3; it++) {
            P = add(H1, sa + 90, 7.5);
            const sol = ik2(P, Lt, UA + FA, W2, -1);
            sa = sol.a1 - phiT;
          }
          P = add(H1, sa + 90, 7.5);
          p.sa = sa;
          p.px = P[0];
          p.py = P[1];
          p.l1 = p.k1 = p.th - 180;
          p.e1 = p.ha1 = p.a1;
          p.f1 = 14;
          p.f2 = 16;
        },
        ikWorld(sk) {
          const W2 = [126, MAT_Y - 4.4];
          const angArm2 = Math.atan2(-(W2[1] - sk.S2[1]), W2[0] - sk.S2[0]) / D2R;
          sk.arm2 = makeArm(sk.S2, angArm2, angArm2, 196);
          const dyLeg = (MAT_Y - 4) - sk.H2[1];
          const angLeg2 = -Math.asin(clamp(dyLeg / (TH + SH), 0.08, 0.995)) / D2R;
          sk.leg2 = makeLeg(sk.H2, angLeg2, angLeg2, 16);
        }
      }
    ];

    function rigAt(mv, t) {
      const p = {};
      const lag = mv._lag;
      const tracks = mv._tracks;
      Object.keys(tracks).forEach((k) => {
        p[k] = evalTrack(tracks[k], lag[k] ? wrap(t - lag[k]) : t);
      });
      if (mv.alias) {
        Object.keys(mv.alias).forEach((k) => {
          const src = mv.alias[k];
          p[k] = evalTrack(tracks[src[0]], wrap(t - (lag[k] || 0))) + src[1];
        });
      }
      const b = clamp(evalTrack(mv._breath, t), 0, 1);
      const ev = (key, dt) => evalTrack(tracks[key], wrap(t + dt));
      if (mv.mod) mv.mod(p, t, b, ev);
      const sk = skeleton(mv, p);
      if (mv.ikBody) mv.ikBody(sk, p, t);
      if (mv.ground) ground(sk, mv);
      if (mv.ikWorld) mv.ikWorld(sk, p, t);
      sk.p = p;
      sk.b = b;
      return sk;
    }

    const LIB = {};
    DEFS.forEach((def) => {
      def.face = def.face || 1;
      def._tracks = buildTracks(def.frames);
      def._breath = buildBreath(def.breath);
      def._lag = {};
      Object.keys(def.lag || {}).forEach((k) => {
        def._lag[k] = def.lag[k] / def.period;
      });
      // Fit a camera to everything the body reaches over one full loop.
      let minX = Infinity;
      let maxX = -Infinity;
      let top = Infinity;
      for (let i = 0; i < 96; i++) {
        radiiList(rigAt(def, i / 96), def).forEach((entry) => {
          minX = Math.min(minX, entry[0][0] - entry[1]);
          maxX = Math.max(maxX, entry[0][0] + entry[1]);
          top = Math.min(top, entry[0][1] - entry[1]);
        });
      }
      const s = clamp(Math.min(328 / (maxX - minX + 10), 236 / (MAT_Y - top + 8)), 1.05, 1.98);
      def._cam = { s: f2(s), cx: f2((minX + maxX) / 2) };
      LIB[def.id] = def;
    });

    function cueInfo(mv, t) {
      if (mv.cue) return { label: mv.cue(t), alpha: 1 };
      const cues = mv.cues;
      let i = 0;
      cues.forEach((c, idx) => {
        if (t >= c[0]) i = idx;
      });
      const n = cues.length;
      const start = cues[i][0];
      const end = i + 1 < n ? cues[i + 1][0] : 1;
      const prev = cues[(i - 1 + n) % n][1];
      const next = cues[(i + 1) % n][1];
      const label = cues[i][1];
      let alpha = 1;
      if (prev !== label) alpha *= smooth(((t - start) * mv.period) / 280);
      if (next !== label) alpha *= smooth(((end - t) * mv.period) / 200);
      return { label, alpha };
    }

    const cueAt = (mv, t) => cueInfo(mv, t).label;

    /* ---- SVG drawing helpers (every sub-path winds the same way, so the
       parts of a limb fuse into one clean silhouette under nonzero fill) ---- */
    function curve(pts) {
      let d = '';
      const n = pts.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(n - 1, i + 2)];
        d += 'C' + f2(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f2(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
          f2(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f2(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + xy(p2);
      }
      return d;
    }

    const outline = (plus, minus) => 'M' + xy(plus[0]) + curve(plus) + 'L' + xy(minus[0]) + curve(minus) + 'Z';

    const disc = (c, r) => 'M' + f2(c[0] - r) + ' ' + f2(c[1]) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';

    /* One contoured bone. `side` (+1/-1) says which way the profile's "front" faces. */
    function bone(A, B, prof, side) {
      const dx = B[0] - A[0];
      const dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 0.001;
      const nx = -dy / len;
      const ny = dx / len;
      const plus = [];
      const minus = [];
      prof.forEach((st) => {
        const cx = A[0] + dx * st[0];
        const cy = A[1] + dy * st[0];
        const wp = side > 0 ? st[1] : st[2];
        const wm = side > 0 ? st[2] : st[1];
        plus.push([cx + nx * wp, cy + ny * wp]);
        minus.unshift([cx - nx * wm, cy - ny * wm]);
      });
      return outline(plus, minus);
    }

    function cap(A, B, ra, rb) {
      const dx = B[0] - A[0];
      const dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 0.001;
      const nx = -dy / len;
      const ny = dx / len;
      return 'M' + f2(A[0] + nx * ra) + ' ' + f2(A[1] + ny * ra) +
        'L' + f2(B[0] + nx * rb) + ' ' + f2(B[1] + ny * rb) +
        'A' + rb + ' ' + rb + ' 0 0 0 ' + f2(B[0] - nx * rb) + ' ' + f2(B[1] - ny * rb) +
        'L' + f2(A[0] - nx * ra) + ' ' + f2(A[1] - ny * ra) +
        'A' + ra + ' ' + ra + ' 0 0 0 ' + f2(A[0] + nx * ra) + ' ' + f2(A[1] + ny * ra) + 'Z';
    }

    function armPath(a) {
      const tip = add(a.W, a.h, 11);
      return disc(a.S, 5) + bone(a.S, a.E, PROF.upper, 1) + disc(a.E, 3.88) + bone(a.E, a.W, PROF.fore, 1) +
        disc(a.W, 2.7) + bone(a.W, tip, PROF.hand, 1) + disc(tip, 1.7);
    }

    function legPath(g, mv) {
      // Quads face away from the limb normal for a figure facing "up"; flip for prone.
      const side = mv.front ? 1 : -mv.face;
      const heel = add(g.A, g.f + 180, 2.4);
      const toe = add(g.A, g.f, FT + 4.5);
      return disc(g.H, 9) + bone(g.H, g.K, PROF.thigh, side) + disc(g.K, 5.8) + bone(g.K, g.A, PROF.shin, side) +
        disc(heel, 3.3) + bone(heel, toe, PROF.foot, 1) + disc(toe, 1.8);
    }

    function torsoPath(sk, mv, b) {
      const J = sk.J;
      const T = mv.front ? TORSO_FRONT : TORSO_SIDE;
      const rib = (mv.rib ? 1.5 : 0.9) * b;
      const plus = [];
      const minus = [];
      for (let i = 0; i <= NSEG; i++) {
        const a0 = sk.A[Math.max(0, i - 1)];
        const a1 = sk.A[Math.min(NSEG - 1, i)];
        const d = dir((a0 + a1) / 2);
        const nx = -d[1];
        const ny = d[0];
        let wf = T[i][0] + rib * RIB[i];
        let wb = T[i][1] + rib * RIB[i] * (mv.front ? 1 : 0.35);
        if (mv.face < 0) {
          const tmp = wf;
          wf = wb;
          wb = tmp;
        }
        plus.push([J[i][0] + nx * wf, J[i][1] + ny * wf]);
        minus.unshift([J[i][0] - nx * wb, J[i][1] - ny * wb]);
      }
      let d = outline(plus, minus) + disc(J[0], mv.front ? 9.6 : 8.6) + disc(J[NSEG], 5.9) + bone(J[NSEG], sk.N, PROF.neck, mv.face) + disc(sk.N, 4.5);
      if (mv.front) d += cap(sk.S1, sk.S2, 6.4, 6.4) + cap(sk.H1, sk.H2, 9.3, 9.3);
      return d;
    }

    function jointOf(sk, key) {
      switch (key) {
        case 'head': return sk.Hd;
        case 'hand1': return sk.arm1.T;
        case 'hand2': return sk.arm2.T;
        case 'toe1': return sk.leg1.T;
        case 'toe2': return sk.leg2.T;
        default: return sk.P;
      }
    }

    function spinePoints(sk, count) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const s = 0.7 + (i * (NSEG - 1.1)) / (count - 1);
        const seg = Math.min(NSEG - 1, Math.floor(s));
        pts.push(mix(sk.J[seg], sk.J[seg + 1], s - seg));
      }
      return pts;
    }

    const trailDots = () => new Array(TRAIL_N + 1).join('<circle r="0" fill="#A87654"/>');

    const MARKUP =
      '<svg class="motion-svg" viewBox="0 0 360 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="mjmpMotionBg" cx="50%" cy="30%" r="78%"><stop offset="0%" stop-color="#FCF8EF"/><stop offset="55%" stop-color="#E9F0EB"/><stop offset="100%" stop-color="#CFDDD4"/></radialGradient>' +
      '<radialGradient id="mjmpMotionGlow"><stop offset="0%" stop-color="#F9EBDB" stop-opacity="0.95"/><stop offset="60%" stop-color="#F3E7D8" stop-opacity="0.38"/><stop offset="100%" stop-color="#F3E7D8" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="mjmpMotionSun" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.8"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="mjmpMotionShadow"><stop offset="0%" stop-color="#1C2C25" stop-opacity="0.5"/><stop offset="70%" stop-color="#1C2C25" stop-opacity="0.16"/><stop offset="100%" stop-color="#1C2C25" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="360" height="450" fill="url(#mjmpMotionBg)"/>' +
      '<polygon points="236,0 360,0 360,250 96,334" fill="url(#mjmpMotionSun)" opacity="0.5"/>' +
      '<path d="M30 430 V180 C30 97 97 30 180 30 C263 30 330 97 330 180 V430" fill="none" stroke="#456254" stroke-opacity="0.1" stroke-width="1.2"/>' +
      '<circle data-k="glow" cx="180" cy="242" r="96" fill="url(#mjmpMotionGlow)"/>' +
      '<g data-k="cam">' +
      '<rect data-k="mat" x="52" y="' + MAT_Y + '" width="256" height="7" rx="3.5" fill="#7D988A"/>' +
      '<rect data-k="matTop" x="54" y="' + MAT_Y + '" width="252" height="1.6" rx="0.8" fill="#FFFFFF" fill-opacity="0.34"/>' +
      '<ellipse data-k="shadow" cx="180" cy="' + (MAT_Y + 1.6) + '" rx="40" ry="4" fill="url(#mjmpMotionShadow)"/>' +
      '<g data-k="trail1">' + trailDots() + '</g>' +
      '<g data-k="trail2">' + trailDots() + '</g>' +
      '<g data-k="fig">' +
      '<path data-k="armB"/><path data-k="legB"/>' +
      '<path data-k="legA"/>' +
      '<path data-k="torso"/>' +
      '<circle data-k="bun" r="4.9"/><ellipse data-k="head" rx="' + (HEAD_R + 1) + '" ry="' + (HEAD_R - 0.9) + '"/>' +
      '<path data-k="spine" fill="none" stroke="#F4F2EC" stroke-width="1.2" stroke-linecap="round"/>' +
      '<g data-k="dots"><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/><circle r="1.4"/></g>' +
      '<path data-k="armA"/>' +
      '</g>' +
      '</g>' +
      '<text data-k="cue" x="180" y="380" text-anchor="middle" fill="#456254" font-family="\'Plus Jakarta Sans MJ\', \'Segoe UI\', sans-serif" font-size="11.5" font-weight="600" letter-spacing="1.8"></text>' +
      '<line data-k="breathBase" x1="148" y1="392" x2="212" y2="392" stroke="#456254" stroke-opacity="0.16" stroke-width="1.6" stroke-linecap="round"/>' +
      '<line data-k="breath" x1="170" y1="392" x2="190" y2="392" stroke="#A87654" stroke-opacity="0.85" stroke-width="1.6" stroke-linecap="round"/>' +
      '</svg>';

    function setAttrs(el, attrs) {
      Object.keys(attrs).forEach((k) => {
        el.setAttribute(k, attrs[k]);
      });
    }

    function colorize(els, dots, mv) {
      const far = mv.front ? COLOR.ink : COLOR.far;
      // The near arm sits a shade lighter so it reads when it crosses the trunk.
      els.armA.setAttribute('fill', mv.front ? COLOR.ink : COLOR.near);
      els.legA.setAttribute('fill', COLOR.ink);
      els.armB.setAttribute('fill', far);
      els.legB.setAttribute('fill', far);
      ['torso', 'head', 'bun'].forEach((k) => els[k].setAttribute('fill', COLOR.ink));
      els.spine.style.display = '';
      els.dots.style.display = '';
      els.spine.setAttribute('stroke-opacity', '0.3');
      dots.forEach((d) => {
        d.setAttribute('fill', '#F4D5B5');
        d.setAttribute('fill-opacity', '0.9');
      });
      const trailCount = mv.trail ? mv.trail.length : 0;
      els.trail1.style.display = trailCount > 0 ? '' : 'none';
      els.trail2.style.display = trailCount > 1 ? '' : 'none';
      const cam = mv._cam;
      els.cam.setAttribute('transform', 'translate(180 ' + MAT_Y + ') scale(' + cam.s + ') translate(' + -cam.cx + ' ' + -MAT_Y + ')');
      els.mat.setAttribute('x', f2(cam.cx - 128));
      els.matTop.setAttribute('x', f2(cam.cx - 126));
    }

    function paint(els, dots, mv, t, prevCue) {
      const sk = rigAt(mv, t);
      const b = sk.b;
      const front = !!mv.front;
      const J = sk.J;

      els.torso.setAttribute('d', torsoPath(sk, mv, b));
      els.armA.setAttribute('d', armPath(sk.arm1));
      els.armB.setAttribute('d', armPath(sk.arm2));
      els.legA.setAttribute('d', legPath(sk.leg1, mv));
      els.legB.setAttribute('d', legPath(sk.leg2, mv));
      setAttrs(els.head, { cx: f2(sk.Hd[0]), cy: f2(sk.Hd[1]), transform: 'rotate(' + f2(-sk.aH) + ' ' + xy(sk.Hd) + ')' });
      const bun = add(sk.Hd, sk.aH + (front ? 0 : 52 * mv.face), front ? 12.4 : 11.4);
      setAttrs(els.bun, { cx: f2(bun[0]), cy: f2(bun[1]) });

      // Spine contour + illuminating vertebrae on all movements
      const sp = J.concat([sk.N]);
      els.spine.setAttribute('d', 'M' + xy(sp[1]) + curve(sp.slice(1)));
      const bend = Math.abs(sk.p.cl) + Math.abs(sk.p.cu);
      const engage = Math.max(sk.p.lift1 || 0, sk.p.lift2 || 0);
      spinePoints(sk, dots.length).forEach((pt, i) => {
        const u = i / (dots.length - 1);
        const local = Math.abs(sk.p.cl + (sk.p.cu - sk.p.cl) * u);
        const flexGlow = clamp(local / 11, 0, 1) * clamp(bend / 9, 0, 1);
        const wave = 0.5 + 0.5 * Math.sin(TAU * (t - u * 0.28));
        const pulseGlow = clamp(0.22 + 0.55 * b + 0.35 * engage, 0, 1) * (0.6 + 0.4 * wave);
        const glow = Math.max(flexGlow, mv.spineWave ? pulseGlow : pulseGlow * 0.35);
        setAttrs(dots[i], {
          cx: f2(pt[0]),
          cy: f2(pt[1]),
          r: f2(1.25 + 0.9 * glow),
          'fill-opacity': f2(0.42 + 0.56 * glow)
        });
      });

      // Mat contact shadow (glides with the body's weight)
      let sw = 0;
      let sx = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      radiiList(sk, mv).forEach((entry) => {
        const pt = entry[0];
        const gap = MAT_Y - (pt[1] + entry[1]);
        const w = clamp(1 - gap / 40, 0, 1);
        if (w > 0) {
          sw += w;
          sx += w * pt[0];
          if (w > 0.45) {
            minX = Math.min(minX, pt[0]);
            maxX = Math.max(maxX, pt[0]);
          }
        }
      });
      const scx = sw > 0 ? sx / sw : 180;
      const srx = isFinite(minX) ? (maxX - minX) / 2 + 18 : 26;
      setAttrs(els.shadow, { cx: f2(scx), rx: f2(srx), opacity: f2(0.5 + 0.4 * clamp(sw / 7, 0, 1)) });

      // Motion trails: tapered beads sampled from earlier phases of the same deterministic rig
      const trails = mv.trail || [];
      [els.trail1, els.trail2].forEach((group, idx) => {
        const key = trails[idx];
        if (!key) return;
        const beads = group.children;
        const head = jointOf(sk, key);
        let prev = head;
        let travelled = 0;
        const pts = [];
        for (let k = 1; k <= TRAIL_N; k++) {
          const pt = jointOf(rigAt(mv, wrap(t - (k * mv.trailLen) / TRAIL_N)), key);
          travelled += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
          pts.push(pt);
          prev = pt;
        }
        // Fade the whole trail in with speed so it disappears on holds.
        const speed = smooth((travelled - 5) / 22);
        for (let k = 0; k < TRAIL_N; k++) {
          const u = 1 - k / TRAIL_N;
          setAttrs(beads[k], { cx: f2(pts[k][0]), cy: f2(pts[k][1]), r: f2(0.5 + 1.25 * u), 'fill-opacity': f2(0.62 * u * u * speed) });
        }
      });

      // Warm light behind the body swells with the breath
      const cx = 180 + (((J[0][0] + J[3][0] + J[NSEG][0]) / 3) - mv._cam.cx) * mv._cam.s * 0.5;
      setAttrs(els.glow, { cx: f2(cx), r: f2(92 + 16 * b), opacity: f2(0.5 + 0.4 * b) });

      // Breath meter under the cue
      const half = 7 + 25 * b;
      setAttrs(els.breath, { x1: f2(180 - half), x2: f2(180 + half) });

      const info = cueInfo(mv, t);
      const cue = info.label.toUpperCase();
      if (cue !== prevCue) els.cue.textContent = cue;
      els.cue.setAttribute('opacity', f2(info.alpha));
      return cue;
    }

    function createStage(slot) {
      slot.innerHTML = MARKUP;
      const svg = slot.querySelector('svg');
      const els = {};
      svg.querySelectorAll('[data-k]').forEach((node) => {
        els[node.getAttribute('data-k')] = node;
      });
      const dots = Array.prototype.slice.call(els.dots.children);
      let mv = null;
      let elapsed = 0;
      let paused = false;
      let visible = true;
      let raf = 0;
      let last = 0;
      let cue = '';

      const phase = () => (mv ? (((elapsed / mv.period) % 1) + 1) % 1 : 0);
      const draw = () => {
        if (mv) cue = paint(els, dots, mv, phase(), cue);
      };
      const halt = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
      };
      const loop = () => {
        if (!raf && mv && !paused && visible && !document.hidden) raf = requestAnimationFrame(tick);
      };
      function tick(ts) {
        raf = 0;
        if (!last) last = ts;
        elapsed += clamp(ts - last, 0, 64);
        last = ts;
        draw();
        loop();
      }

      return {
        svg,
        setMovement(id, opts) {
          const next = LIB[id];
          if (!next) return;
          mv = next;
          const ph = opts && typeof opts.phase === 'number' ? opts.phase : paused ? mv.still : 0;
          elapsed = clamp(ph, 0, 1) * mv.period;
          colorize(els, dots, mv);
          halt();
          draw();
          loop();
        },
        setPaused(v) {
          paused = !!v;
          if (paused) halt();
          else {
            last = 0;
            loop();
          }
        },
        setVisible(v) {
          visible = !!v;
          if (!visible) halt();
          else {
            last = 0;
            loop();
          }
        },
        setPhase(t) {
          if (!mv) return;
          elapsed = clamp(t, 0, 0.99999) * mv.period;
          draw();
        },
        stop: halt,
        state() {
          return { id: mv ? mv.id : null, t: Number(phase().toFixed(4)), cue, paused, running: !!raf };
        }
      };
    }

    /* Deterministic self-check used by QA: samples every movement and reports
       mat penetration, frame clearance, limb-length integrity, NaNs and the
       largest per-sample joint jump (a pop detector for the loop seam). */
    function check(samples) {
      const n = samples || 120;
      const report = {};
      const dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
      Object.keys(LIB).forEach((id) => {
        const mv = LIB[id];
        const cam = mv._cam;
        let maxPen = -Infinity;
        let minClear = Infinity;
        let topY = Infinity;
        let lenErr = 0;
        let nan = 0;
        let maxStep = 0;
        let prev = null;
        for (let i = 0; i <= n; i++) {
          const sk = rigAt(mv, (i % n) / n);
          const list = radiiList(sk, mv);
          list.forEach((entry, idx) => {
            const pt = entry[0];
            const r = entry[1];
            if (!isFinite(pt[0]) || !isFinite(pt[1])) nan++;
            maxPen = Math.max(maxPen, pt[1] + r - MAT_Y);
            // Position on the 360 x 450 stage after the camera transform
            const sx = 180 + (pt[0] - cam.cx) * cam.s;
            const sy = MAT_Y + (pt[1] - MAT_Y) * cam.s;
            const sr = r * cam.s;
            topY = Math.min(topY, sy - sr);
            const clear = sy < 180 ? 180 - Math.hypot(sx - 180, sy - 180) - sr : Math.min(sx - sr, 360 - sx - sr);
            minClear = Math.min(minClear, clear);
            if (prev) maxStep = Math.max(maxStep, dist(pt, prev[idx][0]) * cam.s);
          });
          prev = list;
          ['arm1', 'arm2'].forEach((k) => {
            const a = sk[k];
            lenErr = Math.max(lenErr, Math.abs(dist(a.S, a.E) - UA), Math.abs(dist(a.E, a.W) - FA));
          });
          ['leg1', 'leg2'].forEach((k) => {
            const g = sk[k];
            lenErr = Math.max(lenErr, Math.abs(dist(g.H, g.K) - TH), Math.abs(dist(g.K, g.A) - SH));
          });
          for (let s = 0; s < NSEG; s++) lenErr = Math.max(lenErr, Math.abs(dist(sk.J[s], sk.J[s + 1]) - SEG));
        }
        report[id] = {
          camera: cam,
          maxMatPenetration: Number(maxPen.toFixed(2)),
          minFrameClearance: Number(minClear.toFixed(1)),
          topY: Number(topY.toFixed(1)),
          maxLimbLengthError: Number(lenErr.toFixed(4)),
          maxStepPerSample: Number(maxStep.toFixed(2)),
          nan
        };
      });
      return report;
    }

    return {
      LIB,
      ids: Object.keys(LIB),
      createStage,
      rigAt: (id, t) => rigAt(LIB[id], t),
      cueAt: (id, t) => cueAt(LIB[id], t),
      check,
      MAT_Y
    };
  })();

  if (typeof window !== 'undefined') {
    window.__mjmpRig = MotionRig;
  }

  function initMovementShowcase() {
    const tabsContainer = document.querySelector('[data-movement-tabs]');
    const stageVisual = document.querySelector('[data-movement-visual]');
    const titleEl = document.querySelector('[data-movement-title]');
    const eyebrowEl = document.querySelector('[data-movement-eyebrow]');
    const focusEl = document.querySelector('[data-movement-focus]');
    const descEl = document.querySelector('[data-movement-desc]');
    const modEl = document.querySelector('[data-movement-mod]');
    const motionBtn = document.querySelector('[data-motion-toggle]');
    const svgSlot = stageVisual ? stageVisual.querySelector('[data-movement-svg-slot]') : null;
    if (!tabsContainer || !stageVisual || !titleEl || !svgSlot) return;

    let isPaused = prefersReducedMotion;
    let stage = null;
    let current = null;
    let swapTimer = 0;
    let onScreen = true;

    function ensureStage() {
      if (!stage || !svgSlot.contains(stage.svg)) {
        stage = MotionRig.createStage(svgSlot);
        stage.setPaused(isPaused);
        stage.setVisible(onScreen);
      }
      return stage;
    }

    function syncMotionState() {
      stageVisual.classList.toggle('is-paused', isPaused);
      const vid = svgSlot.querySelector('video.movement-video');
      if (vid) {
        if (isPaused) vid.pause();
        else vid.play().catch(() => {});
      }
      if (stage && svgSlot.contains(stage.svg)) stage.setPaused(isPaused);
      if (motionBtn) {
        motionBtn.setAttribute('aria-pressed', String(isPaused));
        motionBtn.setAttribute('aria-label', isPaused ? 'Play movement animation' : 'Pause movement animation');
        motionBtn.textContent = isPaused ? '▶ Play' : '❚❚ Pause';
      }
    }

    function renderVisual(m, opts) {
      svgSlot.setAttribute('data-movement-slot-id', m.id);
      if (m.videoSrc) {
        if (stage) stage.stop();
        stage = null;
        const posterAttr = m.posterSrc ? ` poster="${escapeHtml(m.posterSrc)}"` : '';
        svgSlot.innerHTML =
          `<video class="movement-video" src="${escapeHtml(m.videoSrc)}"${posterAttr} ` +
          `${isPaused ? '' : 'autoplay '}loop muted playsinline aria-label="${escapeHtml(m.title)} Mat Pilates movement loop"></video>`;
        return;
      }
      ensureStage().setMovement(m.id, opts);
    }

    function selectMovement(id, opts) {
      const options = opts || {};
      const m = MOVEMENTS.find((item) => item.id === id) || MOVEMENTS[0];
      tabsContainer.querySelectorAll('[role="tab"]').forEach((tab) => {
        const active = tab.getAttribute('data-movement-id') === m.id;
        tab.setAttribute('aria-selected', String(active));
        tab.setAttribute('tabindex', active ? '0' : '-1');
      });
      if (eyebrowEl) eyebrowEl.textContent = m.principles.join(' · ');
      titleEl.textContent = m.title;
      if (focusEl) focusEl.textContent = m.focus;
      if (descEl) descEl.textContent = m.description;
      if (modEl) modEl.textContent = m.modification;

      const changed = current !== m.id;
      current = m.id;
      clearTimeout(swapTimer);
      if (!changed && !options.force && typeof options.phase !== 'number') {
        syncMotionState();
        return;
      }
      if (options.instant || prefersReducedMotion || !stage) {
        svgSlot.classList.remove('is-switching');
        renderVisual(m, options);
        syncMotionState();
        return;
      }
      svgSlot.classList.add('is-switching');
      swapTimer = setTimeout(() => {
        renderVisual(m, options);
        syncMotionState();
        requestAnimationFrame(() => svgSlot.classList.remove('is-switching'));
      }, 200);
    }

    const tabs = Array.from(tabsContainer.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => {
        selectMovement(tab.getAttribute('data-movement-id'));
      });
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
        if (next !== null) {
          e.preventDefault();
          tabs[next].focus();
          selectMovement(tabs[next].getAttribute('data-movement-id'));
        }
      });
    });

    if (motionBtn) {
      motionBtn.addEventListener('click', () => {
        isPaused = !isPaused;
        syncMotionState();
      });
    }

    // Only animate while the stage is on screen and the tab is visible.
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          onScreen = entry.isIntersecting;
          if (stage) stage.setVisible(onScreen);
        });
      }, { threshold: 0.05 });
      io.observe(stageVisual);
    }
    document.addEventListener('visibilitychange', () => {
      if (stage) stage.setVisible(onScreen && !document.hidden);
    });

    // Deterministic QA hooks: sample any movement at any phase t in [0, 1].
    window.__mjmpSetMovementPhase = (id, t) => {
      isPaused = true;
      selectMovement(id, { instant: true, force: true, phase: Number(t) || 0 });
      if (stage) stage.setPhase(Number(t) || 0);
      return stage ? stage.state() : null;
    };
    window.__mjmpMovementState = () => (stage ? stage.state() : null);

    selectMovement(MOVEMENTS[0].id, { instant: true, force: true });
  }

  /* ---------- First-Timer FAQ Accordion ---------- */
  function initFaqAccordion() {
    const items = document.querySelectorAll('[data-faq-item]');
    if (!items.length) return;

    items.forEach((item) => {
      const btn = item.querySelector('[data-faq-trigger]');
      if (!btn) return;
      btn.addEventListener('click', () => {
        const wasOpen = item.classList.contains('is-open');
        item.classList.toggle('is-open', !wasOpen);
        btn.setAttribute('aria-expanded', String(!wasOpen));
      });
    });
  }

  /* ---------- Free Intro Reservation + Waiver Stepper Modal ---------- */
  function initIntroModal() {
    const overlay = document.querySelector('[data-intro-modal]');
    if (!overlay) return;

    const closeBtns = overlay.querySelectorAll('[data-modal-close]');
    const form = overlay.querySelector('[data-intro-form]');
    const step1Panel = overlay.querySelector('[data-modal-step="1"]');
    const step2Panel = overlay.querySelector('[data-modal-step="2"]');
    const pill1 = overlay.querySelector('[data-step-pill="1"]');
    const pill2 = overlay.querySelector('[data-step-pill="2"]');
    const radioCards = overlay.querySelectorAll('[data-session-card]');
    const memberCheck = overlay.querySelector('#intro-is-member');
    const memberNumWrap = overlay.querySelector('[data-intro-member-wrap]');
    const errorBox = overlay.querySelector('[data-intro-error]');
    const confirmSummary = overlay.querySelector('[data-intro-summary]');
    const waiverContinueLink = overlay.querySelector('[data-continue-waiver]');
    const emailReserveLink = overlay.querySelector('[data-email-reservation]');
    const backBtn = overlay.querySelector('[data-intro-back]');

    let lastFocused = null;

    function setStep(step) {
      const s1 = step === 1;
      if (step1Panel) step1Panel.classList.toggle('is-active', s1);
      if (step2Panel) step2Panel.classList.toggle('is-active', !s1);
      if (pill1) pill1.classList.toggle('is-active', s1);
      if (pill2) pill2.classList.toggle('is-active', !s1);
    }

    function syncRadioCards() {
      radioCards.forEach((card) => {
        const input = card.querySelector('input[type="radio"]');
        card.classList.toggle('is-selected', Boolean(input && input.checked && !input.disabled));
      });
    }

    function openModal(preselectSession) {
      lastFocused = document.activeElement;
      setStep(1);
      if (errorBox) {
        errorBox.textContent = '';
        errorBox.classList.remove('is-visible');
      }
      if (preselectSession) {
        const target = overlay.querySelector(`input[name="introSession"][value="${preselectSession}"]`);
        if (target && !target.disabled) {
          target.checked = true;
        } else {
          const fallback = overlay.querySelector('input[name="introSession"]:not(:disabled)');
          if (fallback) fallback.checked = true;
        }
      }
      syncRadioCards();
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
      const firstInput = overlay.querySelector('#intro-name');
      if (firstInput) setTimeout(() => firstInput.focus(), 60);
    }

    function closeModal() {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    document.querySelectorAll('[data-open-intro]').forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        const preset = trigger.getAttribute('data-open-intro') || '';
        openModal(preset);
      });
    });

    closeBtns.forEach((btn) => btn.addEventListener('click', closeModal));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('is-open')) closeModal();
    });

    radioCards.forEach((card) => {
      const input = card.querySelector('input[type="radio"]');
      if (input) {
        input.addEventListener('change', syncRadioCards);
      }
    });

    if (memberCheck && memberNumWrap) {
      const syncMember = () => {
        memberNumWrap.hidden = !memberCheck.checked;
      };
      syncMember();
      memberCheck.addEventListener('change', syncMember);
    }

    if (backBtn) {
      backBtn.addEventListener('click', () => setStep(1));
    }

    if (form) {
      const submitBtn = form.querySelector('button[type="submit"]');
      const defaultSubmitText = submitBtn ? submitBtn.textContent : 'Continue to liability waiver →';

      function showIntroError(msg) {
        if (!errorBox) return;
        errorBox.textContent = msg;
        errorBox.classList.add('is-visible');
      }

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = (form.querySelector('#intro-name')?.value || '').trim();
        const email = (form.querySelector('#intro-email')?.value || '').trim();
        const phone = (form.querySelector('#intro-phone')?.value || '').trim();
        const sessionRadio = form.querySelector('input[name="introSession"]:checked');
        const sessionVal = sessionRadio ? sessionRadio.value : 'thu-jan-21';
        const isMember = Boolean(memberCheck && memberCheck.checked);
        const memberNum = (form.querySelector('#intro-member-num')?.value || '').trim();

        if (!sessionRadio || sessionRadio.disabled) {
          showIntroError('Please select an available introductory session, or email info@mjmatpilates.com to join the waitlist.');
          return;
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!name || !emailPattern.test(email) || !phone) {
          showIntroError('Please enter your full name, a valid email address, and phone number to hold your intro spot.');
          return;
        }

        if (errorBox) errorBox.classList.remove('is-visible');

        const sessionLabel =
          sessionVal === 'sat-jan-23'
            ? 'Saturday, January 23, 2027 (10:00 am – 11:00 am)'
            : 'Thursday, January 21, 2027 (8:00 am – 9:00 am)';

        let reservationId = '';
        let alreadyReserved = false;
        let emailSent = false;

        if (isHttpOrigin && typeof fetch === 'function') {
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.dataset.loading = 'true';
            submitBtn.textContent = 'Reserving your spot…';
          }
          try {
            const res = await fetch('/api/reserve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                classId: sessionVal,
                name,
                email,
                phone,
                isMember,
                memberNumber: memberNum
              })
            });

            let data = null;
            try {
              data = await res.json();
            } catch (_) {}

            if (res.status === 409) {
              showIntroError((data && data.error) || 'This session is currently full (8 of 8 spots taken).');
              await refreshAvailability();
              return;
            }

            if (!res.ok || !data || !data.ok) {
              showIntroError(
                (data && data.error) ||
                  'Unable to save your reservation right now. Please try again or email info@mjmatpilates.com.'
              );
              return;
            }

            reservationId = data.reservationId || '';
            alreadyReserved = Boolean(data.alreadyReserved);
            emailSent = Boolean(data.emailSent);
          } catch (_) {
            showIntroError('Could not reach the booking server. Please check your connection and try again, or email info@mjmatpilates.com.');
            return;
          } finally {
            if (submitBtn) {
              delete submitBtn.dataset.loading;
              submitBtn.disabled = false;
              submitBtn.textContent = defaultSubmitText;
            }
          }
        }

        const payload = {
          name,
          email,
          phone,
          session: sessionVal,
          sessionLabel,
          isMember,
          memberNum,
          reservationId
        };

        try {
          sessionStorage.setItem(STORAGE_RESERVATION_KEY, JSON.stringify(payload));
        } catch (_) {}

        if (isHttpOrigin) {
          refreshAvailability();
        }

        if (confirmSummary) {
          const heading = alreadyReserved
            ? `Spot already held for ${escapeHtml(name)}`
            : `Spot held for ${escapeHtml(name)}`;
          const refLine = reservationId
            ? `<br><span class="text-sm">Reservation reference: <code>${escapeHtml(reservationId.slice(0, 8))}</code>${emailSent ? ' · Confirmation email sent.' : ''}</span>`
            : '';
          confirmSummary.innerHTML =
            `<strong>${heading}</strong><br>` +
            `${escapeHtml(sessionLabel)} · The Loft at Camano Country Club` +
            refLine +
            `<br><span class="text-sm">Final step: complete your one-time liability waiver by January 15, 2027 to confirm your place in class.</span>`;
        }

        if (waiverContinueLink) {
          const isClassesPage = window.location.pathname.toLowerCase().endsWith('classes.html');
          if (isClassesPage) {
            waiverContinueLink.setAttribute('href', '#waiver');
            waiverContinueLink.onclick = (ev) => {
              ev.preventDefault();
              closeModal();
              applyWaiverPrefill();
              const waiverEl = document.getElementById('waiver');
              if (waiverEl) waiverEl.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
            };
          } else {
            waiverContinueLink.setAttribute('href', `classes.html?session=${encodeURIComponent(sessionVal)}#waiver`);
          }
        }

        if (emailReserveLink) {
          const subject = encodeURIComponent(`Free Intro Session Reservation — ${sessionLabel}`);
          const body = encodeURIComponent(
            `Hi Minet,\n\nI would like to reserve a spot for the free introductory Mat Pilates session:\n\n` +
            (reservationId ? `Reservation ID: ${reservationId}\n` : '') +
            `Session: ${sessionLabel}\n` +
            `Name: ${name}\n` +
            `Email: ${email}\n` +
            `Phone: ${phone}\n` +
            `Camano Country Club Member: ${isMember ? `Yes (${memberNum || 'number to follow'})` : 'No (Non-member)'}\n\n` +
            `I will complete the online liability waiver by January 15, 2027.\n`
          );
          emailReserveLink.setAttribute('href', `mailto:info@mjmatpilates.com?subject=${subject}&body=${body}`);
        }

        setStep(2);
      });
    }
  }

  /* ---------- Interactive 11-Section Digital Liability Waiver (Classes Page) ---------- */
  function applyWaiverPrefill() {
    const form = document.querySelector('[data-waiver-form]');
    if (!form) return;

    let saved = null;
    try {
      const raw = sessionStorage.getItem(STORAGE_RESERVATION_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}

    const params = new URLSearchParams(window.location.search);
    const paramSession = params.get('session');

    if (saved) {
      const nameEl = form.querySelector('#w-name');
      const emailEl = form.querySelector('#w-email');
      const phoneEl = form.querySelector('#w-phone');
      const sessionEl = form.querySelector('#w-session');
      const memberEl = form.querySelector('#w-is-member');
      const memberNumEl = form.querySelector('#w-member-num');
      const banner = document.querySelector('[data-prefill-banner]');

      if (nameEl && !nameEl.value && saved.name) nameEl.value = saved.name;
      if (emailEl && !emailEl.value && saved.email) emailEl.value = saved.email;
      if (phoneEl && !phoneEl.value && saved.phone) phoneEl.value = saved.phone;
      if (sessionEl && saved.session) sessionEl.value = saved.session;
      if (memberEl && saved.isMember) {
        memberEl.checked = true;
        memberEl.dispatchEvent(new Event('change'));
      }
      if (memberNumEl && saved.memberNum) memberNumEl.value = saved.memberNum;
      if (banner && saved.sessionLabel) {
        banner.querySelector('[data-prefill-text]').textContent =
          `Pre-filled from your reservation for ${saved.sessionLabel}. Review all 11 sections below and type your name to confirm your spot.`;
        banner.classList.add('is-visible');
      }
    } else if (paramSession) {
      const sessionEl = form.querySelector('#w-session');
      if (sessionEl) sessionEl.value = paramSession;
    }
  }

  function initLiabilityWaiver() {
    const form = document.querySelector('[data-waiver-form]');
    if (!form) return;

    const memberCheck = form.querySelector('#w-is-member');
    const memberWrap = form.querySelector('[data-waiver-member-wrap]');
    const sigInput = form.querySelector('#w-signature');
    const sigPreview = document.querySelector('[data-signature-preview]');
    const sigDateEl = document.querySelector('[data-signature-date]');
    const sigAgree = form.querySelector('#w-sec-11-agree');
    const progressText = document.querySelector('[data-waiver-progress-text]');
    const progressBar = document.querySelector('[data-waiver-progress-bar]');
    const summaryError = form.querySelector('[data-waiver-summary-error]');
    const receipt = document.querySelector('[data-waiver-receipt]');
    const editAgainBtn = document.querySelector('[data-waiver-reset]');
    const printBtn = document.querySelector('[data-waiver-print]');
    const groupSignupBtn = document.querySelector('[data-group-signup-jump]');

    const todayFormatted = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(new Date());

    if (sigDateEl) sigDateEl.textContent = `Date: ${todayFormatted}`;

    if (memberCheck && memberWrap) {
      const syncMember = () => {
        memberWrap.hidden = !memberCheck.checked;
      };
      syncMember();
      memberCheck.addEventListener('change', syncMember);
    }

    if (groupSignupBtn) {
      groupSignupBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const sessionSelect = form.querySelector('#w-session');
        if (sessionSelect) sessionSelect.value = 'feb-group';
        const waiverEl = document.getElementById('waiver');
        if (waiverEl) waiverEl.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        setTimeout(() => {
          const nameInput = form.querySelector('#w-name');
          if (nameInput) nameInput.focus();
        }, 350);
      });
    }

    function updateProgress() {
      let completedCount = 0;

      // Sections 1-9: required checkboxes
      for (let i = 1; i <= 9; i++) {
        const cb = form.querySelector(`#w-sec-${i}`);
        const done = Boolean(cb && cb.checked);
        if (done) completedCount++;
        const card = cb ? cb.closest('.waiver-section-item') : null;
        if (card) {
          card.classList.toggle('is-checked', done);
          if (done) card.classList.remove('has-error');
        }
        const railItem = document.querySelector(`[data-rail-sec="${i}"]`);
        if (railItem) {
          railItem.classList.toggle('is-done', done);
          const dot = railItem.querySelector('.check-dot');
          if (dot) dot.textContent = done ? '✓' : String(i);
        }
      }

      // Section 10: optional (always counts as ready once reviewed, or highlighted when checked)
      const sec10Cb = form.querySelector('#w-sec-10');
      const sec10Checked = Boolean(sec10Cb && sec10Cb.checked);
      const sec10Card = sec10Cb ? sec10Cb.closest('.waiver-section-item') : null;
      if (sec10Card) sec10Card.classList.toggle('is-checked', sec10Checked);
      // Count section 10 as ready because it is explicitly optional
      completedCount++;
      const rail10 = document.querySelector('[data-rail-sec="10"]');
      if (rail10) {
        rail10.classList.toggle('is-done', true);
        const dot = rail10.querySelector('.check-dot');
        if (dot) dot.textContent = sec10Checked ? '✓' : '10';
      }

      // Section 11: typed signature + attestation checkbox
      const sigVal = (sigInput?.value || '').trim();
      const sec11Done = sigVal.length >= 2 && Boolean(sigAgree && sigAgree.checked);
      if (sec11Done) completedCount++;
      const sec11Card = sigInput ? sigInput.closest('.waiver-section-item') : null;
      if (sec11Card) {
        sec11Card.classList.toggle('is-checked', sec11Done);
        if (sec11Done) sec11Card.classList.remove('has-error');
      }
      const rail11 = document.querySelector('[data-rail-sec="11"]');
      if (rail11) {
        rail11.classList.toggle('is-done', sec11Done);
        const dot = rail11.querySelector('.check-dot');
        if (dot) dot.textContent = sec11Done ? '✓' : '11';
      }

      if (progressText) progressText.textContent = `${completedCount} of 11 sections ready`;
      if (progressBar) progressBar.style.width = `${Math.round((completedCount / 11) * 100)}%`;
    }

    function updateSignaturePreview() {
      if (!sigPreview || !sigInput) return;
      const val = sigInput.value.trim();
      if (val) {
        sigPreview.textContent = val;
        sigPreview.classList.remove('is-empty');
      } else {
        sigPreview.textContent = 'Your typed signature will appear here';
        sigPreview.classList.add('is-empty');
      }
    }

    form.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', updateProgress);
    });

    if (sigInput) {
      sigInput.addEventListener('input', () => {
        updateSignaturePreview();
        updateProgress();
      });
    }

    // Clear individual field errors on input
    form.querySelectorAll('.input, .select').forEach((ctrl) => {
      ctrl.addEventListener('input', () => {
        const field = ctrl.closest('.field');
        if (field) field.classList.remove('has-error');
      });
    });

    applyWaiverPrefill();
    updateSignaturePreview();
    updateProgress();

    const waiverSubmitBtn = form.querySelector('button[type="submit"]');
    const defaultWaiverBtnText = waiverSubmitBtn ? waiverSubmitBtn.textContent : 'Sign & submit liability waiver';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let firstInvalid = null;
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      function validateField(id, testFn) {
        const el = form.querySelector(id);
        if (!el) return true;
        const field = el.closest('.field');
        const ok = testFn(el.value.trim());
        if (field) field.classList.toggle('has-error', !ok);
        if (!ok && !firstInvalid) firstInvalid = el;
        return ok;
      }

      validateField('#w-name', (v) => v.length >= 2);
      validateField('#w-email', (v) => emailPattern.test(v));
      validateField('#w-phone', (v) => v.length >= 7);
      validateField('#w-em-name', (v) => v.length >= 2);
      validateField('#w-em-phone', (v) => v.length >= 7);

      // Required sections 1-9
      for (let i = 1; i <= 9; i++) {
        const cb = form.querySelector(`#w-sec-${i}`);
        const card = cb ? cb.closest('.waiver-section-item') : null;
        const ok = Boolean(cb && cb.checked);
        if (card) card.classList.toggle('has-error', !ok);
        if (!ok && !firstInvalid) firstInvalid = cb;
      }

      // Section 11 signature + checkbox
      const sigVal = (sigInput?.value || '').trim();
      const sigOk = sigVal.length >= 2 && Boolean(sigAgree && sigAgree.checked);
      const sec11Card = sigInput ? sigInput.closest('.waiver-section-item') : null;
      if (sec11Card) sec11Card.classList.toggle('has-error', !sigOk);
      if (!sigOk && !firstInvalid) firstInvalid = sigVal.length < 2 ? sigInput : sigAgree;

      if (firstInvalid) {
        if (summaryError) {
          summaryError.textContent = 'Please complete all required participant fields, acknowledge sections 1–9, and add your typed electronic signature in section 11.';
          summaryError.classList.add('is-visible');
        }
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        return;
      }

      if (summaryError) summaryError.classList.remove('is-visible');

      const name = form.querySelector('#w-name').value.trim();
      const email = form.querySelector('#w-email').value.trim();
      const phone = form.querySelector('#w-phone').value.trim();
      const sessionEl = form.querySelector('#w-session');
      const sessionId = sessionEl ? sessionEl.value : 'feb-group';
      const sessionText = sessionEl ? sessionEl.options[sessionEl.selectedIndex].text : 'Mat Pilates Sessions';
      const isMember = Boolean(memberCheck && memberCheck.checked);
      const memberNum = (form.querySelector('#w-member-num')?.value || '').trim();
      const emName = form.querySelector('#w-em-name').value.trim();
      const emPhone = form.querySelector('#w-em-phone').value.trim();
      const photoOptIn = Boolean(form.querySelector('#w-sec-10')?.checked);

      let serverRecord = null;
      if (isHttpOrigin && typeof fetch === 'function') {
        if (waiverSubmitBtn) {
          waiverSubmitBtn.disabled = true;
          waiverSubmitBtn.textContent = 'Submitting & securing waiver…';
        }
        try {
          const res = await fetch('/api/waiver', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fullName: name,
              email,
              phone,
              sessionId,
              sessionLabel: sessionText,
              isMember,
              memberNumber: memberNum,
              emergencyName: emName,
              emergencyPhone: emPhone,
              photoRelease: photoOptIn,
              sections1to9: true,
              typedSignature: sigVal,
              signatureAgreed: true
            })
          });

          let data = null;
          try {
            data = await res.json();
          } catch (_) {}

          if (!res.ok || !data || !data.ok) {
            if (summaryError) {
              summaryError.textContent =
                (data && data.error) ||
                'Unable to save your signed waiver right now. Please try again or email info@mjmatpilates.com.';
              summaryError.classList.add('is-visible');
              summaryError.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
            }
            return;
          }

          serverRecord = data;
          refreshAvailability();
        } catch (_) {
          if (summaryError) {
            summaryError.textContent =
              'Could not reach the waiver server. Please check your connection and try again, or email info@mjmatpilates.com.';
            summaryError.classList.add('is-visible');
            summaryError.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
          }
          return;
        } finally {
          if (waiverSubmitBtn) {
            waiverSubmitBtn.disabled = false;
            waiverSubmitBtn.textContent = defaultWaiverBtnText;
          }
        }
      }

      const setReceipt = (sel, text) => {
        const node = document.querySelector(sel);
        if (node) node.textContent = text;
      };

      const signedAtIso = (serverRecord && serverRecord.signedAtUtc) || new Date().toISOString();
      try {
        localStorage.setItem(
          STORAGE_WAIVER_SIGNED_KEY,
          JSON.stringify({
            email: email.toLowerCase(),
            isMember,
            signedAt: signedAtIso
          })
        );
      } catch (_) {}
      try {
        sessionStorage.setItem(STORAGE_TIER_KEY, isMember ? 'member' : 'nonmember');
      } catch (_) {}

      setReceipt('[data-rcpt-name]', name);
      setReceipt('[data-rcpt-email]', `${email} · ${phone}`);
      setReceipt('[data-rcpt-session]', sessionText);
      setReceipt('[data-rcpt-member]', isMember ? `Camano Country Club Member${memberNum ? ` (#${memberNum})` : ''}` : 'Non-member community guest');
      setReceipt('[data-rcpt-emergency]', `${emName} (${emPhone})`);
      setReceipt('[data-rcpt-photo]', photoOptIn ? 'Opted in (granted)' : 'Declined (optional)');
      setReceipt('[data-rcpt-signature]', sigVal);
      setReceipt(
        '[data-rcpt-date]',
        serverRecord && serverRecord.signedAtUtc
          ? `Signed electronically · ${serverRecord.signedAtUtc}`
          : `Signed electronically on ${todayFormatted}`
      );

      const storageBadge = document.querySelector('[data-rcpt-storage-badge]');
      const verifyBox = document.querySelector('[data-rcpt-verification]');
      const emailStatusEl = document.querySelector('[data-rcpt-email-status]');

      if (serverRecord) {
        if (storageBadge) storageBadge.hidden = false;
        setReceipt('[data-rcpt-waiver-id]', serverRecord.waiverId || '—');
        setReceipt('[data-rcpt-utc]', serverRecord.signedAtUtc || '—');
        setReceipt('[data-rcpt-sha256]', serverRecord.waiverSha256 || '—');
        if (verifyBox) verifyBox.hidden = false;
        if (emailStatusEl) {
          emailStatusEl.textContent = serverRecord.emailSent
            ? 'An automated confirmation email with your verification receipt has been sent to you and Minet.'
            : 'Your signed waiver is stored securely on file. Automated email receipts are currently offline, so you may optionally use the button below to email a copy to Minet.';
          emailStatusEl.hidden = false;
        }
      } else {
        if (storageBadge) storageBadge.hidden = true;
        if (verifyBox) verifyBox.hidden = true;
        if (emailStatusEl) emailStatusEl.hidden = true;
      }

      const emailReceiptLink = document.querySelector('[data-waiver-email-copy]');
      if (emailReceiptLink) {
        const subject = encodeURIComponent(`Signed Pilates Liability Waiver — ${name}`);
        const body = encodeURIComponent(
          `Hi Minet,\n\nI have completed and electronically signed the m.j. Mat Pilates Liability Waiver.\n\n` +
          (serverRecord && serverRecord.waiverId ? `Waiver ID: ${serverRecord.waiverId}\n` : '') +
          (serverRecord && serverRecord.signedAtUtc ? `Signed (UTC): ${serverRecord.signedAtUtc}\n` : '') +
          (serverRecord && serverRecord.waiverSha256 ? `SHA-256 Hash: ${serverRecord.waiverSha256}\n` : '') +
          `Participant: ${name}\n` +
          `Email: ${email}\n` +
          `Phone: ${phone}\n` +
          `Session Interest: ${sessionText}\n` +
          `Club Membership: ${isMember ? `Member (${memberNum || 'not provided'})` : 'Non-member'}\n` +
          `Emergency Contact: ${emName} (${emPhone})\n` +
          `Sections 1–9 Acknowledged: Yes\n` +
          `Section 10 Photo/Video Release (Optional): ${photoOptIn ? 'Yes' : 'No'}\n` +
          `Electronic Signature: ${sigVal}\n` +
          `Date Signed: ${todayFormatted}\n`
        );
        emailReceiptLink.setAttribute('href', `mailto:info@mjmatpilates.com?subject=${subject}&body=${body}`);
      }

      form.closest('.waiver-form-card').hidden = true;
      if (receipt) {
        receipt.classList.add('is-visible');
        receipt.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
    });

    if (printBtn) {
      printBtn.addEventListener('click', () => window.print());
    }

    if (editAgainBtn) {
      editAgainBtn.addEventListener('click', () => {
        if (receipt) receipt.classList.remove('is-visible');
        form.closest('.waiver-form-card').hidden = false;
      });
    }

    const buyClassBtn = document.querySelector('[data-waiver-buy-class]');
    if (buyClassBtn) {
      buyClassBtn.addEventListener('click', (e) => {
        const step2 = document.getElementById('step-2');
        if (!step2) return;
        e.preventDefault();
        step2.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        step2.classList.remove('is-highlighted');
        void step2.offsetWidth;
        step2.classList.add('is-highlighted');
        setTimeout(() => step2.classList.remove('is-highlighted'), 2200);
        const step2Link = step2.querySelector('a');
        if (step2Link) setTimeout(() => step2Link.focus({ preventScroll: true }), 420);
      });
    }
  }

  /* ---------- Payment Information Page (pay.html) ---------- */
  const PACKAGE_NAMES = {
    single: (p) => `Single class (${p.groupSingle})`,
    pack: (p) => `Monthly 8-class pack (${p.groupPack})`,
    'solo-single': (p) => `Private Solo — single session (${p.soloSingle})`,
    'solo-pack': (p) => `Private Solo — 3+ sessions (${p.soloPack} / session)`,
    'duo-single': (p) => `Private Duo — single session (${p.duoSingle} / person)`,
    'duo-pack': (p) => `Private Duo — 3+ sessions (${p.duoPack} / person)`,
    'private-group': (p) => `Private Group of 3–8 (${p.privateGroup} / person)`
  };

  function initPayPage() {
    const payRoot = document.querySelector('[data-pay-page]');
    if (!payRoot) return;

    const statusPill = payRoot.querySelector('[data-waiver-status-pill]');
    const checkCopy = payRoot.querySelector('[data-waiver-check-copy]');
    const checkForm = payRoot.querySelector('[data-waiver-check-form]');
    const checkEmailInput = payRoot.querySelector('#pay-check-email');
    const checkBtn = payRoot.querySelector('[data-waiver-check-btn]');
    const checkResult = payRoot.querySelector('[data-waiver-check-result]');
    const fallbackPanel = payRoot.querySelector('[data-pay-fallback-panel]');
    const selectedLabelEl = payRoot.querySelector('[data-pay-selected-label]');
    const confirmBtn = payRoot.querySelector('[data-pay-confirm-btn]');
    const emailBtn = payRoot.querySelector('[data-pay-email-btn]');

    let selectedSlot = 'pack';

    function formatShortDate(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
    }

    function showWaiverPill(kind, text) {
      if (!statusPill) return;
      statusPill.textContent = text;
      statusPill.classList.remove('is-signed', 'is-missing');
      statusPill.classList.add(kind === 'signed' ? 'is-signed' : 'is-missing');
      statusPill.hidden = false;
    }

    function updateFallbackDetails(tier) {
      const pricing = PRICING_DATA[tier] || PRICING_DATA.member;
      const fn = PACKAGE_NAMES[selectedSlot] || PACKAGE_NAMES.pack;
      const label = `${pricing.tierLabel} — ${fn(pricing)}`;
      if (selectedLabelEl) selectedLabelEl.textContent = label;

      if (emailBtn) {
        const email = getKnownParticipantEmail();
        const subject = encodeURIComponent(`Mat Pilates Session Selection — ${fn(pricing)}`);
        const body = encodeURIComponent(
          `Hi Minet,\n\nI selected the following m.j. Mat Pilates package and would like to arrange payment via Cash or Zelle:\n\n` +
          `Package: ${label}\n` +
          (email ? `Email on file: ${email}\n` : '') +
          `\nThanks!\n`
        );
        emailBtn.setAttribute('href', `mailto:info@mjmatpilates.com?subject=${subject}&body=${body}`);
      }
    }

    window.__mjmpSyncPayFallback = (tier) => {
      updateFallbackDetails(tier);
    };

    const savedWaiver = getSavedWaiverRecord();
    if (savedWaiver) {
      if (checkEmailInput && !checkEmailInput.value) checkEmailInput.value = savedWaiver.email;
      const dateStr = formatShortDate(savedWaiver.signedAt);
      showWaiverPill('signed', '✓ One-time waiver on file');
      if (checkCopy) {
        checkCopy.textContent =
          `Your one-time liability waiver${dateStr ? ` (signed ${dateStr})` : ''} is on file for ${savedWaiver.email} — ready to buy classes directly below.`;
      }
      setPricingTier(savedWaiver.isMember ? 'member' : 'nonmember');
    } else {
      const knownEmail = getKnownParticipantEmail();
      if (checkEmailInput && knownEmail && !checkEmailInput.value) {
        checkEmailInput.value = knownEmail;
      }
    }

    if (checkForm && checkEmailInput) {
      checkForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = checkEmailInput.value.trim().toLowerCase();
        const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRe.test(email)) {
          if (checkResult) {
            checkResult.className = 'waiver-check-result is-warn';
            checkResult.textContent = 'Please enter a valid email address to check your waiver status.';
            checkResult.hidden = false;
          }
          return;
        }

        const defaultBtnLabel = checkBtn ? checkBtn.textContent : 'Check waiver status';
        if (checkBtn) {
          checkBtn.disabled = true;
          checkBtn.textContent = 'Checking…';
        }
        try {
          if (!isHttpOrigin) {
            const localMatch = savedWaiver && savedWaiver.email === email;
            if (checkResult) {
              checkResult.className = `waiver-check-result ${localMatch ? 'is-ok' : 'is-warn'}`;
              checkResult.textContent = localMatch
                ? 'Waiver found on this browser — go straight to checkout below.'
                : 'No waiver found in this browser. Live lookup runs on mjmatpilates.com.';
              checkResult.hidden = false;
            }
            return;
          }

          const res = await fetch('/api/waiver-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || !data.ok) {
            if (checkResult) {
              checkResult.className = 'waiver-check-result is-warn';
              checkResult.textContent = (data && data.error) || 'Unable to check waiver status right now.';
              checkResult.hidden = false;
            }
            return;
          }

          if (data.signed) {
            try {
              localStorage.setItem(
                STORAGE_WAIVER_SIGNED_KEY,
                JSON.stringify({
                  email,
                  isMember: Boolean(data.isMember),
                  signedAt: data.signedAtUtc || ''
                })
              );
            } catch (_) {}
            showWaiverPill('signed', '✓ Waiver found on file');
            setPricingTier(data.isMember ? 'member' : 'nonmember');
            if (checkResult) {
              const dateStr = formatShortDate(data.signedAtUtc);
              checkResult.className = 'waiver-check-result is-ok';
              checkResult.textContent =
                `Waiver found on file${dateStr ? ` (signed ${dateStr})` : ''} — go straight to checkout below. Your email will pre-fill at Stripe.`;
              checkResult.hidden = false;
            }
          } else {
            showWaiverPill('missing', 'Waiver not found yet');
            if (checkResult) {
              checkResult.className = 'waiver-check-result is-warn';
              checkResult.innerHTML =
                `We didn’t find a signed waiver for <strong>${escapeHtml(email)}</strong> yet. ` +
                `<a class="link-editorial text-sm" href="classes.html#waiver">Complete the one-time waiver before your first class <span class="arrow" aria-hidden="true">→</span></a>`;
              checkResult.hidden = false;
            }
          }
          updatePaymentButtons(activeTier);
        } catch (_) {
          if (checkResult) {
            checkResult.className = 'waiver-check-result is-warn';
            checkResult.textContent = 'Could not reach the studio server right now. You can still choose your session below.';
            checkResult.hidden = false;
          }
        } finally {
          if (checkBtn) {
            checkBtn.disabled = false;
            checkBtn.textContent = defaultBtnLabel;
          }
        }
      });
    }

    payRoot.querySelectorAll('[data-pay-fallback]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSlot = btn.getAttribute('data-pay-fallback') || 'pack';
        updateFallbackDetails(activeTier);
        if (fallbackPanel) {
          fallbackPanel.hidden = false;
          fallbackPanel.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        }
      });
    });

    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const pricing = PRICING_DATA[activeTier] || PRICING_DATA.member;
        const fn = PACKAGE_NAMES[selectedSlot] || PACKAGE_NAMES.pack;
        const email = getKnownParticipantEmail();
        try {
          sessionStorage.setItem(
            STORAGE_LAST_PURCHASE_KEY,
            JSON.stringify({
              slot: selectedSlot,
              tier: activeTier,
              label: `${pricing.tierLabel} — ${fn(pricing)}`,
              email,
              method: 'cash_or_zelle',
              savedAt: new Date().toISOString()
            })
          );
        } catch (_) {}
        window.location.href = 'thank-you.html';
      });
    }

    updateFallbackDetails(activeTier);
  }

  /* ---------- Thank You Page (thank-you.html) ---------- */
  function initThankYouPage() {
    const root = document.querySelector('[data-thankyou-page]');
    if (!root) return;

    const waiverNote = root.querySelector('[data-thankyou-waiver-note]');
    const purchaseBox = root.querySelector('[data-thankyou-purchase]');
    const purchaseText = root.querySelector('[data-thankyou-purchase-text]');

    const savedWaiver = getSavedWaiverRecord();
    if (waiverNote && savedWaiver) {
      waiverNote.innerHTML = `<span class="waiver-inline-ok">✓ One-time liability waiver on file</span> (${escapeHtml(savedWaiver.email)})`;
    }

    try {
      const rawPurchase = sessionStorage.getItem(STORAGE_LAST_PURCHASE_KEY);
      if (rawPurchase && purchaseBox && purchaseText) {
        const parsed = JSON.parse(rawPurchase);
        if (parsed && parsed.label) {
          purchaseText.textContent =
            parsed.method === 'cash_or_zelle'
              ? `${parsed.label} — pay via Cash or Zelle at The Loft (or email info@mjmatpilates.com with questions).`
              : parsed.label;
          purchaseBox.hidden = false;
        }
      }
    } catch (_) {}
  }

  /* ---------- Gentle Scroll Reveal ---------- */
  function initScrollReveal() {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) return;
    const targets = document.querySelectorAll('.reveal');
    if (!targets.length) return;

    document.documentElement.classList.add('js-ready');
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.05 }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('is-visible');
      } else {
        io.observe(el);
      }
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initHeaderScroll();
    initMobileNav();
    initPricingToggle();
    initMovementShowcase();
    initFaqAccordion();
    initIntroModal();
    initLiabilityWaiver();
    initPayPage();
    initThankYouPage();
    initAvailability();
    initScrollReveal();
  });
})();
