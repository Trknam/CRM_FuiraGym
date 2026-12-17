import test from "node:test";
import assert from "node:assert/strict";
import {
  hasExactMembershipPayment,
  getMembershipOperationalStatus,
  initialMembershipActivation,
  isAwaitingManualActivation,
  isMembershipEligibleForCheckIn,
  isPendingPurchaseMembership,
  manualActivationNote,
} from "./membership-eligibility";

test("new paid memberships remain locked until payment is confirmed", () => {
  const state = initialMembershipActivation(300000);
  assert.equal(state.status, "CANCELLED");
  assert.equal(isPendingPurchaseMembership(state), true);
  assert.equal(isMembershipEligibleForCheckIn({ ...state, startDate: new Date(0), endDate: new Date("2999-01-01") }, new Date()), false);
});

test("zero-price memberships require an explicit manual activation", () => {
  const state = initialMembershipActivation(0);
  assert.equal(isAwaitingManualActivation(state), true);
  assert.equal(hasExactMembershipPayment(0, 0), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...state, startDate: new Date(0), endDate: new Date("2999-01-01") }, new Date()), false);
});

test("payment amount must equal the full package price", () => {
  assert.equal(hasExactMembershipPayment(300000, 300000), true);
  assert.equal(hasExactMembershipPayment(300000, 150000), false);
  assert.equal(hasExactMembershipPayment(300000, 300001), false);
});

test("operational status matches paid amount while preserving legacy records without linked payments", () => {
  const membership = { status: "ACTIVE", price: 300000, note: null };
  assert.equal(getMembershipOperationalStatus({ ...membership, payments: [{ amount: 150000, status: "PAID" }] }), "PAYMENT_PENDING");
  assert.equal(getMembershipOperationalStatus({ ...membership, payments: [{ amount: 300000, status: "PAID" }] }), "ACTIVE");
  assert.equal(getMembershipOperationalStatus({ ...membership, payments: [] }), "ACTIVE");
  assert.equal(getMembershipOperationalStatus({ ...membership, note: "PAYMENT_EXCEPTION:MANUAL:approved", payments: [] }), "ACTIVE");
});

test("active memberships are eligible only within their dates; legacy records remain compatible", () => {
  const now = new Date("2026-12-17T10:00:00+07:00");
  const active = { status: "ACTIVE", startDate: new Date("2026-12-01T00:00:00+07:00"), endDate: new Date("2026-12-31T23:59:59+07:00"), note: null };
  assert.equal(isMembershipEligibleForCheckIn(active, now), true);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, startDate: new Date("2027-01-01T00:00:00+07:00") }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, endDate: new Date("2026-12-01T00:00:00+07:00") }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, note: "PAYMENT_PENDING" }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, note: "MANUAL_ACTIVATION_REQUIRED" }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, note: "PAYMENT_EXCEPTION:MANUAL:approved" }, now), true);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, price: 300000, payments: [{ amount: 300000, status: "PENDING" }] }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, price: 300000, payments: [{ amount: 150000, status: "PAID" }] }, now), false);
  assert.equal(isMembershipEligibleForCheckIn({ ...active, price: 300000, payments: [{ amount: 150000, status: "PAID" }, { amount: 150000, status: "PAID" }] }, now), true);
});

test("manual activation audit note preserves reason and actor", () => {
  const note = manualActivationNote("Miễn phí theo chương trình khuyến mại", "staff-1", new Date("2026-12-17T03:00:00Z"));
  assert.match(note, /PAYMENT_EXCEPTION:MANUAL:/);
  assert.match(note, /staff-1/);
  assert.match(note, /Miễn phí theo chương trình khuyến mại/);
});