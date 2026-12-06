import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateWelcomeReservation} from '../bot/utils/welcomeReservationPlan.js';

const plan={baseAwardTPG:2,referralAwardTPG:3,totalCapTPG:30,baseReserveTPG:18,referralReserveTPG:9,
  existingUnpaidUpperBound:4,newSignupsUpperBound:5,distinctEligibleInvitersUpperBound:3};

test('an explicit reserved plan covers both base cohorts and distinct verified inviter bound',()=>{
  const out=evaluateWelcomeReservation(plan);
  assert.equal(out.activation,false);
  assert.equal(out.coverageAtSuppliedBounds,true);
  assert.equal(out.unallocatedTPG,3);
  assert.deepEqual(out.base,{claimsUpperBound:9,requiredTPG:18,reserveTPG:18,shortfallTPG:0,awardSlots:9});
  assert.deepEqual(out.referral,{claimsUpperBound:3,requiredTPG:9,reserveTPG:9,shortfallTPG:0,awardSlots:3});
});

test('base reserve surplus does not pretend to cover a deficient referral reserve',()=>{
  const out=evaluateWelcomeReservation({...plan,baseReserveTPG:24,referralReserveTPG:6});
  assert.equal(out.coverageAtSuppliedBounds,false);
  assert.equal(out.base.shortfallTPG,0);
  assert.equal(out.referral.shortfallTPG,3);
});

test('no assumed award or cap; reject impossible bounds, fractional amounts and arithmetic overflow',()=>{
  for (const patch of [{baseAwardTPG:undefined},{referralAwardTPG:0},{totalCapTPG:26},{referralAwardTPG:1.5},
      {distinctEligibleInvitersUpperBound:6},{existingUnpaidUpperBound:Number.MAX_SAFE_INTEGER},
      {baseAwardTPG:Number.MAX_SAFE_INTEGER}]) {
    assert.throws(()=>evaluateWelcomeReservation({...plan,...patch}),RangeError);
  }
});
