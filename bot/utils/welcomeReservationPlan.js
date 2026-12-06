// Offline decision aid. It does not import settlement, access a database, or enable anything.
const safeWhole = value => Number.isSafeInteger(value) && value >= 0;
const product = (left,right) => {
  const value=left*right;
  if (!Number.isSafeInteger(value)) throw new RangeError('welcome_plan_out_of_range');
  return value;
};

/** All counts must be approved bounds. Never treat estimates as guaranteed capacity. */
export function evaluateWelcomeReservation(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('welcome_plan_inputs_required');
  const {
    baseAwardTPG, referralAwardTPG, totalCapTPG, baseReserveTPG, referralReserveTPG,
    existingUnpaidUpperBound, newSignupsUpperBound, distinctEligibleInvitersUpperBound
  } = input;
  if (![baseAwardTPG,referralAwardTPG,totalCapTPG,baseReserveTPG,referralReserveTPG,
      existingUnpaidUpperBound,newSignupsUpperBound,distinctEligibleInvitersUpperBound].every(safeWhole) ||
      !baseAwardTPG || !referralAwardTPG || !totalCapTPG) throw new RangeError('welcome_plan_invalid_input');
  if (baseReserveTPG > totalCapTPG || referralReserveTPG > totalCapTPG-baseReserveTPG) {
    throw new RangeError('welcome_plan_reserves_exceed_cap');
  }
  if (distinctEligibleInvitersUpperBound > newSignupsUpperBound) throw new RangeError('welcome_plan_referrals_exceed_signups');
  const combinedBaseUpperBound=existingUnpaidUpperBound+newSignupsUpperBound;
  if (!safeWhole(combinedBaseUpperBound)) throw new RangeError('welcome_plan_out_of_range');
  const baseRequiredTPG=product(combinedBaseUpperBound,baseAwardTPG);
  const referralRequiredTPG=product(distinctEligibleInvitersUpperBound,referralAwardTPG);
  const baseShortfallTPG=Math.max(0,baseRequiredTPG-baseReserveTPG);
  const referralShortfallTPG=Math.max(0,referralRequiredTPG-referralReserveTPG);
  return {
    activation:false,
    coverageAtSuppliedBounds:!baseShortfallTPG && !referralShortfallTPG,
    unallocatedTPG:totalCapTPG-baseReserveTPG-referralReserveTPG,
    base:{claimsUpperBound:combinedBaseUpperBound,requiredTPG:baseRequiredTPG,
      reserveTPG:baseReserveTPG,shortfallTPG:baseShortfallTPG,awardSlots:Math.floor(baseReserveTPG/baseAwardTPG)},
    referral:{claimsUpperBound:distinctEligibleInvitersUpperBound,requiredTPG:referralRequiredTPG,
      reserveTPG:referralReserveTPG,shortfallTPG:referralShortfallTPG,awardSlots:Math.floor(referralReserveTPG/referralAwardTPG)}
  };
}
