/* ==========================================================================
   m.j. Mat Pilates — Interactive Behaviors
   Vanilla ES6, zero external dependencies, accessible & reduced-motion aware
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_TIER_KEY = 'mjmp_member_tier';
  const STORAGE_RESERVATION_KEY = 'mjmp_intro_reservation';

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

  function initPricingToggle() {
    const buttons = document.querySelectorAll('[data-tier-btn]');
    if (!buttons.length) return;

    function applyTier(tier) {
      const data = PRICING_DATA[tier] || PRICING_DATA.member;
      try {
        sessionStorage.setItem(STORAGE_TIER_KEY, tier);
      } catch (_) {}

      buttons.forEach((btn) => {
        const isActive = btn.getAttribute('data-tier-btn') === tier;
        btn.setAttribute('aria-pressed', String(isActive));
      });

      document.querySelectorAll('[data-price-field]').forEach((el) => {
        const key = el.getAttribute('data-price-field');
        if (key && Object.prototype.hasOwnProperty.call(data, key)) {
          el.textContent = data[key];
        }
      });
    }

    let initialTier = 'member';
    try {
      const saved = sessionStorage.getItem(STORAGE_TIER_KEY);
      if (saved === 'member' || saved === 'nonmember') initialTier = saved;
    } catch (_) {}

    applyTier(initialTier);

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.getAttribute('data-tier-btn');
        if (tier) applyTier(tier);
      });
    });
  }

  /* ---------- Interactive 7-Movement Showcase (Home) ----------
     Turnkey Video Loop Hook: Set `videoSrc` (e.g. 'assets/loops/hundreds.mp4')
     and optional `posterSrc` (e.g. 'assets/loops/hundreds.jpg') on any movement
     to automatically swap the SVG study for Minet's filmed studio loop.
     Recommended crop: 4:5 vertical or 4:3 horizontal, 6-8s muted H.264 <= 1.5MB. */
  const MOVEMENTS = [
    {
      id: 'hundreds',
      num: '01',
      title: 'Hundreds',
      videoSrc: '',
      posterSrc: '',
      principles: ['Breathing', 'Centering'],
      focus: 'Deep core endurance & warm circulation',
      description: 'Warms circulation and builds steady deep-core endurance through rhythmic breath (inhale 5, exhale 5) while gently pumping the arms from the shoulders.',
      modification: 'Rest your head on the mat or keep feet planted / knees in tabletop while you build neck and core stamina.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow1" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow1)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="202" r="92" stroke="#A87654" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="4 6"/>
          <circle class="anim-breath" cx="180" cy="202" r="58" stroke="#456254" stroke-opacity="0.22" stroke-width="1.2"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <line x1="58" y1="306" x2="302" y2="306" stroke="#456254" stroke-width="1.4" stroke-opacity="0.45"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="96" cy="256" r="13" fill="#FAF6EE"/>
            <path d="M109 267 C132 292, 170 301, 208 299"/>
            <path d="M208 299 L286 242"/>
            <path d="M212 301 L293 253" stroke-opacity="0.4"/>
            <path d="M124 274 L216 269" stroke="#456254" stroke-width="2.9"/>
            <path d="M184 257 C194 251, 205 251, 215 257" stroke="#A87654" stroke-width="1.6"/>
            <path d="M184 281 C194 287, 205 287, 215 281" stroke="#A87654" stroke-width="1.6"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">INHALE 5 · EXHALE 5 · RHYTHMIC BREATH</text>
        </svg>`
    },
    {
      id: 'rollup',
      num: '02',
      title: 'Roll up and roll down',
      videoSrc: '',
      posterSrc: '',
      principles: ['Control', 'Precision'],
      focus: 'Spinal articulation & abdominal strength',
      description: 'Articulates the spine vertebra by vertebra while strengthening the abdominals and lengthening the hamstrings with unhurried precision.',
      modification: 'Soften your knees, hold behind your thighs for gentle support, or practice a controlled half roll-back.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow2" cx="46%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow2)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="176" cy="214" r="90" stroke="#456254" stroke-opacity="0.22" stroke-width="1.2"/>
          <path d="M98 296 C112 214, 174 182, 236 208" stroke="#A87654" stroke-width="1.5" stroke-dasharray="4 5" stroke-opacity="0.65"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="184" cy="202" r="13" fill="#FAF6EE"/>
            <path d="M170 214 C138 232, 140 289, 186 299"/>
            <path d="M186 299 L298 299"/>
            <path d="M164 233 L256 233" stroke="#456254" stroke-width="2.9"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">VERTEBRA BY VERTEBRA · SMOOTH C-CURVE</text>
        </svg>`
    },
    {
      id: 'rolling-ball',
      num: '03',
      title: 'Rolling like a ball',
      videoSrc: '',
      posterSrc: '',
      principles: ['Centering', 'Flow'],
      focus: 'Spinal massage & playful balance',
      description: 'Massages the spine and trains deep abdominal control and playful balance without relying on momentum.',
      modification: 'Pause in seated balance with toes lightly hovering or touching the mat before adding the gentle rock.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow3" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow3)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="226" r="84" stroke="#A87654" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="4 6"/>
          <path d="M114 290 C148 318, 212 318, 246 290" stroke="#456254" stroke-width="1.5" stroke-dasharray="4 5" stroke-opacity="0.6"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="164" cy="198" r="13" fill="#FAF6EE"/>
            <path d="M152 210 C118 228, 128 294, 178 296"/>
            <path d="M178 296 C206 296, 224 270, 214 244 C206 226, 188 242, 186 270"/>
            <path d="M158 226 C176 242, 194 252, 211 258" stroke="#456254" stroke-width="2.9"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">SCOOPED CENTER · BALANCED ROCK</text>
        </svg>`
    },
    {
      id: 'open-leg-rock',
      num: '04',
      title: 'Open leg rock',
      videoSrc: '',
      posterSrc: '',
      principles: ['Balance', 'Control'],
      focus: 'Seated stability & hip mobility',
      description: 'Challenges seated core stability, hip mobility, and hamstring length in a smooth, poised V-shape balance.',
      modification: 'Keep knees gently bent and hold behind your calves or thighs to find steady balance first.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow4" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow4)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="222" r="88" stroke="#456254" stroke-opacity="0.22" stroke-width="1.2"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="128" cy="198" r="13" fill="#FAF6EE"/>
            <path d="M134 211 C140 250, 154 290, 178 298"/>
            <path d="M178 298 L244 190"/>
            <path d="M182 298 L260 205" stroke-opacity="0.4"/>
            <path d="M144 232 L234 206" stroke="#456254" stroke-width="2.9"/>
            <path d="M162 308 C174 314, 190 314, 202 308" stroke="#A87654" stroke-width="1.6"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">POISED BALANCE · LIFTED CHEST</text>
        </svg>`
    },
    {
      id: 'mermaid',
      num: '05',
      title: 'Mermaid',
      videoSrc: '',
      posterSrc: '',
      principles: ['Breathing', 'Flexibility'],
      focus: 'Rib expansion & graceful side stretch',
      description: 'Opens the ribs, waist, and shoulders with an expansive side bend that restores easy posture and spacious breathing.',
      modification: 'Sit with legs comfortably folded, stacked, or propped on a folded mat or cushion if your hips feel tight.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow5" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow5)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="214" r="90" stroke="#A87654" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="4 6"/>
          <path d="M124 172 C164 140, 222 150, 246 194" stroke="#456254" stroke-width="1.5" stroke-dasharray="4 5" stroke-opacity="0.65"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="190" cy="198" r="13" fill="#FAF6EE"/>
            <path d="M182 211 C166 238, 164 270, 176 300"/>
            <path d="M176 300 L128 300 L150 284"/>
            <path d="M176 300 L224 300"/>
            <path d="M174 226 C172 178, 214 166, 242 192" stroke="#456254" stroke-width="2.9"/>
            <path d="M172 238 L226 300" stroke="#A87654" stroke-width="2.4"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">OPEN RIBS · LENGTHENED SIDE WAIST</text>
        </svg>`
    },
    {
      id: 'front-leg-pull',
      num: '06',
      title: 'Front leg pull',
      videoSrc: '',
      posterSrc: '',
      principles: ['Strength', 'Alignment'],
      focus: 'Full-body plank stability & strength',
      description: 'Builds full-body stability across the core, shoulders, glutes, and legs from head to heel in one calm, connected line.',
      modification: 'Practice in a supported knee-down plank or forearm plank with small, steady heel lifts.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow6" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow6)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="222" r="90" stroke="#456254" stroke-opacity="0.22" stroke-width="1.2"/>
          <line x1="74" y1="212" x2="294" y2="288" stroke="#A87654" stroke-width="1.4" stroke-dasharray="4 5" stroke-opacity="0.6"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="96" cy="220" r="12.5" fill="#FAF6EE"/>
            <path d="M108 228 L278 300"/>
            <path d="M196 266 L292 269" stroke="#456254" stroke-width="2.9"/>
            <path d="M118 232 L118 301"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">HEAD-TO-HEEL LINE · STEADY SHOULDERS</text>
        </svg>`
    },
    {
      id: 'full-side-bend',
      num: '07',
      title: 'Full side bend',
      videoSrc: '',
      posterSrc: '',
      principles: ['Mobility', 'Posture'],
      focus: 'Oblique strength & rainbow side-body arc',
      description: 'Strengthens the obliques and shoulder stabilizers while lengthening the entire side body in one graceful lifted arc.',
      modification: 'Keep your bottom knee grounded on the mat for a supportive side-arch variation with the same side-body stretch.',
      svg: `
        <svg viewBox="0 0 360 450" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="glow7" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#FCF8EF"/>
              <stop offset="56%" stop-color="#E8F0EA"/>
              <stop offset="100%" stop-color="#D2E0D7"/>
            </radialGradient>
          </defs>
          <rect width="360" height="450" fill="url(#glow7)"/>
          <path d="M36 392 V180 C36 100 100 36 180 36 C260 36 324 100 324 180 V392" stroke="#456254" stroke-opacity="0.14" stroke-width="1.2"/>
          <circle class="anim-breath" cx="180" cy="216" r="90" stroke="#A87654" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="4 6"/>
          <path d="M100 226 C146 166, 214 166, 260 228" stroke="#456254" stroke-width="1.5" stroke-dasharray="4 5" stroke-opacity="0.65"/>
          <rect x="44" y="306" width="272" height="10" rx="5" fill="#456254" fill-opacity="0.2"/>
          <g class="anim-float" stroke="#22322B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="110" cy="218" r="12.5" fill="#FAF6EE"/>
            <path d="M122 224 C164 198, 214 210, 268 300"/>
            <path d="M134 220 L118 301"/>
            <path d="M144 216 C132 180, 98 180, 78 202" stroke="#456254" stroke-width="2.9"/>
          </g>
          <text x="180" y="352" text-anchor="middle" fill="#56655D" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" letter-spacing="1.7">GRACEFUL ARC · OBLIQUE &amp; SHOULDER SUPPORT</text>
        </svg>`
    }
  ];

  function initMovementShowcase() {
    const tabsContainer = document.querySelector('[data-movement-tabs]');
    const stageVisual = document.querySelector('[data-movement-visual]');
    const titleEl = document.querySelector('[data-movement-title]');
    const eyebrowEl = document.querySelector('[data-movement-eyebrow]');
    const focusEl = document.querySelector('[data-movement-focus]');
    const descEl = document.querySelector('[data-movement-desc]');
    const modEl = document.querySelector('[data-movement-mod]');
    const motionBtn = document.querySelector('[data-motion-toggle]');
    if (!tabsContainer || !stageVisual || !titleEl) return;

    let isPaused = prefersReducedMotion;

    function syncMotionState() {
      stageVisual.classList.toggle('is-paused', isPaused);
      const vid = stageVisual.querySelector('video.movement-video');
      if (vid) {
        if (isPaused) vid.pause();
        else vid.play().catch(() => {});
      }
      if (motionBtn) {
        motionBtn.setAttribute('aria-pressed', String(isPaused));
        motionBtn.textContent = isPaused ? '▶ Play' : '❚❚ Pause';
      }
    }

    function selectMovement(id) {
      const m = MOVEMENTS.find((item) => item.id === id) || MOVEMENTS[0];
      tabsContainer.querySelectorAll('[role="tab"]').forEach((tab) => {
        const active = tab.getAttribute('data-movement-id') === m.id;
        tab.setAttribute('aria-selected', String(active));
        tab.setAttribute('tabindex', active ? '0' : '-1');
      });

      const svgSlot = stageVisual.querySelector('[data-movement-svg-slot]');
      if (svgSlot) {
        svgSlot.setAttribute('data-movement-slot-id', m.id);
        if (m.videoSrc) {
          const posterAttr = m.posterSrc ? ` poster="${escapeHtml(m.posterSrc)}"` : '';
          svgSlot.innerHTML =
            `<video class="movement-video" src="${escapeHtml(m.videoSrc)}"${posterAttr} ` +
            `${isPaused ? '' : 'autoplay '}loop muted playsinline aria-label="${escapeHtml(m.title)} Mat Pilates movement loop"></video>`;
        } else {
          svgSlot.innerHTML = m.svg;
        }
      }
      if (eyebrowEl) eyebrowEl.textContent = m.principles.join(' · ');
      titleEl.textContent = m.title;
      if (focusEl) focusEl.textContent = m.focus;
      if (descEl) descEl.textContent = m.description;
      if (modEl) modEl.textContent = m.modification;
      syncMotionState();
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

    selectMovement(MOVEMENTS[0].id);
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
        card.classList.toggle('is-selected', Boolean(input && input.checked));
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
        if (target) target.checked = true;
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
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = (form.querySelector('#intro-name')?.value || '').trim();
        const email = (form.querySelector('#intro-email')?.value || '').trim();
        const phone = (form.querySelector('#intro-phone')?.value || '').trim();
        const sessionRadio = form.querySelector('input[name="introSession"]:checked');
        const sessionVal = sessionRadio ? sessionRadio.value : 'thu-jan-21';
        const isMember = Boolean(memberCheck && memberCheck.checked);
        const memberNum = (form.querySelector('#intro-member-num')?.value || '').trim();

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!name || !emailPattern.test(email) || !phone) {
          if (errorBox) {
            errorBox.textContent = 'Please enter your full name, a valid email address, and phone number to hold your intro spot.';
            errorBox.classList.add('is-visible');
          }
          return;
        }

        if (errorBox) errorBox.classList.remove('is-visible');

        const sessionLabel =
          sessionVal === 'sat-jan-23'
            ? 'Saturday, January 23, 2027 (10:00 am – 11:00 am)'
            : 'Thursday, January 21, 2027 (8:00 am – 9:00 am)';

        const payload = {
          name,
          email,
          phone,
          session: sessionVal,
          sessionLabel,
          isMember,
          memberNum
        };

        try {
          sessionStorage.setItem(STORAGE_RESERVATION_KEY, JSON.stringify(payload));
        } catch (_) {}

        if (confirmSummary) {
          confirmSummary.innerHTML =
            `<strong>Spot held for ${escapeHtml(name)}</strong><br>` +
            `${escapeHtml(sessionLabel)} · The Loft at Camano Country Club<br>` +
            `<span class="text-sm">Final step: complete your one-time liability waiver by January 15, 2027 to confirm your place in class.</span>`;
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

  /* ---------- Interactive 9-Section Digital Liability Waiver (Classes Page) ---------- */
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
          `Pre-filled from your reservation for ${saved.sessionLabel}. Review all 9 sections below and type your name to confirm your spot.`;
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
    const sigAgree = form.querySelector('#w-sec-9-agree');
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

      // Sections 1-7: required checkboxes
      for (let i = 1; i <= 7; i++) {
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

      // Section 8: optional (always counts as ready once reviewed, or highlighted when checked)
      const sec8Cb = form.querySelector('#w-sec-8');
      const sec8Checked = Boolean(sec8Cb && sec8Cb.checked);
      const sec8Card = sec8Cb ? sec8Cb.closest('.waiver-section-item') : null;
      if (sec8Card) sec8Card.classList.toggle('is-checked', sec8Checked);
      // Count section 8 as ready because it is explicitly optional
      completedCount++;
      const rail8 = document.querySelector('[data-rail-sec="8"]');
      if (rail8) {
        rail8.classList.toggle('is-done', true);
        const dot = rail8.querySelector('.check-dot');
        if (dot) dot.textContent = sec8Checked ? '✓' : '8';
      }

      // Section 9: typed signature + attestation checkbox
      const sigVal = (sigInput?.value || '').trim();
      const sec9Done = sigVal.length >= 2 && Boolean(sigAgree && sigAgree.checked);
      if (sec9Done) completedCount++;
      const sec9Card = sigInput ? sigInput.closest('.waiver-section-item') : null;
      if (sec9Card) {
        sec9Card.classList.toggle('is-checked', sec9Done);
        if (sec9Done) sec9Card.classList.remove('has-error');
      }
      const rail9 = document.querySelector('[data-rail-sec="9"]');
      if (rail9) {
        rail9.classList.toggle('is-done', sec9Done);
        const dot = rail9.querySelector('.check-dot');
        if (dot) dot.textContent = sec9Done ? '✓' : '9';
      }

      if (progressText) progressText.textContent = `${completedCount} of 9 sections ready`;
      if (progressBar) progressBar.style.width = `${Math.round((completedCount / 9) * 100)}%`;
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

    form.addEventListener('submit', (e) => {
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

      // Required sections 1-7
      for (let i = 1; i <= 7; i++) {
        const cb = form.querySelector(`#w-sec-${i}`);
        const card = cb ? cb.closest('.waiver-section-item') : null;
        const ok = Boolean(cb && cb.checked);
        if (card) card.classList.toggle('has-error', !ok);
        if (!ok && !firstInvalid) firstInvalid = cb;
      }

      // Section 9 signature + checkbox
      const sigVal = (sigInput?.value || '').trim();
      const sigOk = sigVal.length >= 2 && Boolean(sigAgree && sigAgree.checked);
      const sec9Card = sigInput ? sigInput.closest('.waiver-section-item') : null;
      if (sec9Card) sec9Card.classList.toggle('has-error', !sigOk);
      if (!sigOk && !firstInvalid) firstInvalid = sigVal.length < 2 ? sigInput : sigAgree;

      if (firstInvalid) {
        if (summaryError) {
          summaryError.textContent = 'Please complete all required participant fields, acknowledge sections 1–7, and add your typed electronic signature in section 9.';
          summaryError.classList.add('is-visible');
        }
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        return;
      }

      if (summaryError) summaryError.classList.remove('is-visible');

      // Populate confirmation receipt
      const name = form.querySelector('#w-name').value.trim();
      const email = form.querySelector('#w-email').value.trim();
      const phone = form.querySelector('#w-phone').value.trim();
      const sessionEl = form.querySelector('#w-session');
      const sessionText = sessionEl ? sessionEl.options[sessionEl.selectedIndex].text : 'Mat Pilates Sessions';
      const isMember = Boolean(memberCheck && memberCheck.checked);
      const memberNum = (form.querySelector('#w-member-num')?.value || '').trim();
      const emName = form.querySelector('#w-em-name').value.trim();
      const emPhone = form.querySelector('#w-em-phone').value.trim();
      const photoOptIn = Boolean(form.querySelector('#w-sec-8')?.checked);

      const setReceipt = (sel, text) => {
        const node = document.querySelector(sel);
        if (node) node.textContent = text;
      };

      setReceipt('[data-rcpt-name]', name);
      setReceipt('[data-rcpt-email]', `${email} · ${phone}`);
      setReceipt('[data-rcpt-session]', sessionText);
      setReceipt('[data-rcpt-member]', isMember ? `Camano Country Club Member${memberNum ? ` (#${memberNum})` : ''}` : 'Non-member community guest');
      setReceipt('[data-rcpt-emergency]', `${emName} (${emPhone})`);
      setReceipt('[data-rcpt-photo]', photoOptIn ? 'Opted in (granted)' : 'Declined (optional)');
      setReceipt('[data-rcpt-signature]', sigVal);
      setReceipt('[data-rcpt-date]', `Signed electronically on ${todayFormatted}`);

      const emailReceiptLink = document.querySelector('[data-waiver-email-copy]');
      if (emailReceiptLink) {
        const subject = encodeURIComponent(`Signed Pilates Liability Waiver — ${name}`);
        const body = encodeURIComponent(
          `Hi Minet,\n\nI have completed and electronically signed the m.j. Mat Pilates Liability Waiver.\n\n` +
          `Participant: ${name}\n` +
          `Email: ${email}\n` +
          `Phone: ${phone}\n` +
          `Session Interest: ${sessionText}\n` +
          `Club Membership: ${isMember ? `Member (${memberNum || 'not provided'})` : 'Non-member'}\n` +
          `Emergency Contact: ${emName} (${emPhone})\n` +
          `Sections 1–7 Acknowledged: Yes\n` +
          `Section 8 Photo/Video Release (Optional): ${photoOptIn ? 'Yes' : 'No'}\n` +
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
    initScrollReveal();
  });
})();
