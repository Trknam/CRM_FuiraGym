"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const membership_eligibility_1 = require("./membership-eligibility");
(0, node_test_1.default)("new paid memberships remain locked until payment is confirmed", () => {
    const state = (0, membership_eligibility_1.initialMembershipActivation)(300000);
    strict_1.default.equal(state.status, "CANCELLED");
    strict_1.default.equal((0, membership_eligibility_1.isPendingPurchaseMembership)(state), true);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...state, startDate: new Date(0), endDate: new Date("2999-01-01") }, new Date()), false);
});
(0, node_test_1.default)("zero-price memberships require an explicit manual activation", () => {
    const state = (0, membership_eligibility_1.initialMembershipActivation)(0);
    strict_1.default.equal((0, membership_eligibility_1.isAwaitingManualActivation)(state), true);
    strict_1.default.equal((0, membership_eligibility_1.hasExactMembershipPayment)(0, 0), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...state, startDate: new Date(0), endDate: new Date("2999-01-01") }, new Date()), false);
});
(0, node_test_1.default)("payment amount must equal the full package price", () => {
    strict_1.default.equal((0, membership_eligibility_1.hasExactMembershipPayment)(300000, 300000), true);
    strict_1.default.equal((0, membership_eligibility_1.hasExactMembershipPayment)(300000, 150000), false);
    strict_1.default.equal((0, membership_eligibility_1.hasExactMembershipPayment)(300000, 300001), false);
});
(0, node_test_1.default)("operational status matches paid amount while preserving legacy records without linked payments", () => {
    const membership = { status: "ACTIVE", price: 300000, note: null };
    strict_1.default.equal((0, membership_eligibility_1.getMembershipOperationalStatus)({ ...membership, payments: [{ amount: 150000, status: "PAID" }] }), "PAYMENT_PENDING");
    strict_1.default.equal((0, membership_eligibility_1.getMembershipOperationalStatus)({ ...membership, payments: [{ amount: 300000, status: "PAID" }] }), "ACTIVE");
    strict_1.default.equal((0, membership_eligibility_1.getMembershipOperationalStatus)({ ...membership, payments: [] }), "ACTIVE");
    strict_1.default.equal((0, membership_eligibility_1.getMembershipOperationalStatus)({ ...membership, note: "PAYMENT_EXCEPTION:MANUAL:approved", payments: [] }), "ACTIVE");
});
(0, node_test_1.default)("active memberships are eligible only within their dates; legacy records remain compatible", () => {
    const now = new Date("2026-12-17T10:00:00+07:00");
    const active = { status: "ACTIVE", startDate: new Date("2026-12-01T00:00:00+07:00"), endDate: new Date("2026-12-31T23:59:59+07:00"), note: null };
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)(active, now), true);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, startDate: new Date("2027-01-01T00:00:00+07:00") }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, endDate: new Date("2026-12-01T00:00:00+07:00") }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, note: "PAYMENT_PENDING" }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, note: "MANUAL_ACTIVATION_REQUIRED" }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, note: "PAYMENT_EXCEPTION:MANUAL:approved" }, now), true);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, price: 300000, payments: [{ amount: 300000, status: "PENDING" }] }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, price: 300000, payments: [{ amount: 150000, status: "PAID" }] }, now), false);
    strict_1.default.equal((0, membership_eligibility_1.isMembershipEligibleForCheckIn)({ ...active, price: 300000, payments: [{ amount: 150000, status: "PAID" }, { amount: 150000, status: "PAID" }] }, now), true);
});
(0, node_test_1.default)("manual activation audit note preserves reason and actor", () => {
    const note = (0, membership_eligibility_1.manualActivationNote)("Miễn phí theo chương trình khuyến mại", "staff-1", new Date("2026-12-17T03:00:00Z"));
    strict_1.default.match(note, /PAYMENT_EXCEPTION:MANUAL:/);
    strict_1.default.match(note, /staff-1/);
    strict_1.default.match(note, /Miễn phí theo chương trình khuyến mại/);
});
