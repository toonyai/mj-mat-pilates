/**
 * m.j. Mat Pilates — Live Stripe Checkout Payment Links
 *
 * Connected to Minet Javellana's live Stripe account (Mj Mat Pilates).
 * All links redirect to https://mjmatpilates.com/thank-you.html after checkout.
 */
window.MJMP_PAYMENT_LINKS = {
  // Group sessions (4 tiers)
  memberSingle: 'https://book.stripe.com/5kQ5kD0PodvT0G1cGJcs800',          // Camano Country Club Member — Single class ($10)
  memberPack: 'https://book.stripe.com/3cI7sL55E63rfAV9uxcs801',            // Camano Country Club Member — Monthly 8-class pack ($72)
  nonmemberSingle: 'https://book.stripe.com/eVq00jfKi2RfdsNeORcs802',       // Non-Member — Single class ($15)
  nonmemberPack: 'https://book.stripe.com/cNidR969I2Rf88tayBcs803',         // Non-Member — Monthly 8-class pack ($108)

  // Private sessions — Solo (4 tiers)
  memberSoloSingle: 'https://book.stripe.com/7sYdR9fKi77v4Wh0Y1cs804',      // Camano Country Club Member — Solo single session ($65)
  memberSoloPack: 'https://book.stripe.com/dRmbJ1gOmdvTdsN9uxcs805',        // Camano Country Club Member — Solo 3+ sessions ($58 / session)
  nonmemberSoloSingle: 'https://book.stripe.com/4gM3cvfKifE1gEZeORcs806',   // Non-Member — Solo single session ($75)
  nonmemberSoloPack: 'https://book.stripe.com/3cI14n69I2Rf0G17mpcs807',     // Non-Member — Solo 3+ sessions ($60 / session)

  // Private sessions — Duo, per participant (4 tiers)
  memberDuoSingle: 'https://book.stripe.com/4gMcN541A3VjbkFayBcs808',       // Camano Country Club Member — Duo single session ($33 / person)
  memberDuoPack: 'https://book.stripe.com/eVq8wP8hQ2RfbkFeORcs809',         // Camano Country Club Member — Duo 3+ sessions ($29 / person)
  nonmemberDuoSingle: 'https://book.stripe.com/3cI9AT2Xw0J7ewRcGJcs80a',    // Non-Member — Duo single session ($37 / person)
  nonmemberDuoPack: 'https://book.stripe.com/cNicN59lU8bz9cxfSVcs80b',      // Non-Member — Duo 3+ sessions ($30 / person)

  // Private sessions — Group of 3–8, per participant (2 tiers)
  memberPrivateGroup: 'https://book.stripe.com/aFacN5fKi0J73SdbCFcs80c',    // Camano Country Club Member — Private group 3–8 ($24 / person)
  nonmemberPrivateGroup: 'https://book.stripe.com/aFadR969I8bzagB4adcs80d'  // Non-Member — Private group 3–8 ($28 / person)
};
