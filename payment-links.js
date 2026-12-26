/**
 * m.j. Mat Pilates — Optional Stripe / Square / Checkout Payment Links
 *
 * Paste full https:// Live payment link URLs below to automatically display
 * "Pay online" buttons on the matching pricing cards across the site.
 * Leave any entry empty ('') to keep the card layout without a checkout button.
 */
window.MJMP_PAYMENT_LINKS = {
  // Group sessions (4 tiers)
  memberSingle: '',          // Camano Country Club Member — Single class ($10)
  memberPack: '',            // Camano Country Club Member — Monthly 8-class pack ($72)
  nonmemberSingle: '',       // Non-Member — Single class ($15)
  nonmemberPack: '',         // Non-Member — Monthly 8-class pack ($108)

  // Private sessions — Solo (4 tiers)
  memberSoloSingle: '',      // Camano Country Club Member — Solo single session ($65)
  memberSoloPack: '',        // Camano Country Club Member — Solo 3+ sessions ($58 / session)
  nonmemberSoloSingle: '',   // Non-Member — Solo single session ($75)
  nonmemberSoloPack: '',     // Non-Member — Solo 3+ sessions ($60 / session)

  // Private sessions — Duo, per participant (4 tiers)
  memberDuoSingle: '',       // Camano Country Club Member — Duo single session ($33 / person)
  memberDuoPack: '',         // Camano Country Club Member — Duo 3+ sessions ($29 / person)
  nonmemberDuoSingle: '',    // Non-Member — Duo single session ($37 / person)
  nonmemberDuoPack: '',      // Non-Member — Duo 3+ sessions ($30 / person)

  // Private sessions — Group of 3–8, per participant (2 tiers)
  memberPrivateGroup: '',    // Camano Country Club Member — Private group 3–8 ($24 / person)
  nonmemberPrivateGroup: ''  // Non-Member — Private group 3–8 ($28 / person)
};
