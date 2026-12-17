"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE = exports.MEMBERSHIP_PAYMENT_PENDING_NOTE = void 0;
exports.initialMembershipActivation = initialMembershipActivation;
exports.isPendingPurchaseMembership = isPendingPurchaseMembership;
exports.isAwaitingManualActivation = isAwaitingManualActivation;
exports.isPendingActivationMembership = isPendingActivationMembership;
exports.hasExactMembershipPayment = hasExactMembershipPayment;
exports.getMembershipOperationalStatus = getMembershipOperationalStatus;
exports.isMembershipEligibleForCheckIn = isMembershipEligibleForCheckIn;
exports.manualActivationNote = manualActivationNote;
exports.MEMBERSHIP_PAYMENT_PENDING_NOTE = "PAYMENT_PENDING";
exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE = "MANUAL_ACTIVATION_REQUIRED";
function initialMembershipActivation(price) {
    return {
        status: "CANCELLED",
        note: price > 0
            ? exports.MEMBERSHIP_PAYMENT_PENDING_NOTE
            : exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE,
    };
}
function isPendingPurchaseMembership(membership) {
    return membership?.status === "CANCELLED"
        && membership.note === exports.MEMBERSHIP_PAYMENT_PENDING_NOTE;
}
function isAwaitingManualActivation(membership) {
    return membership?.status === "CANCELLED"
        && membership.note === exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE;
}
function isPendingActivationMembership(membership) {
    return isPendingPurchaseMembership(membership) || isAwaitingManualActivation(membership);
}
function hasExactMembershipPayment(price, amount) {
    return Number.isFinite(price) && price > 0
        && Number.isFinite(amount)
        && Math.round(price * 100) === Math.round(amount * 100);
}
function getMembershipOperationalStatus(membership) {
    if (membership.note === exports.MEMBERSHIP_PAYMENT_PENDING_NOTE)
        return "PAYMENT_PENDING";
    if (membership.note === exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE)
        return "MANUAL_ACTIVATION_REQUIRED";
    if (membership.note?.startsWith("PAYMENT_EXCEPTION:MANUAL:"))
        return membership.status;
    const payments = membership.payments ?? [];
    if (membership.status === "ACTIVE" && payments.length > 0) {
        const price = Number(membership.price ?? 0);
        const paidTotal = payments
            .filter((payment) => payment.status === "PAID")
            .reduce((total, payment) => total + Number(payment.amount), 0);
        if (price <= 0 || paidTotal + 0.0001 < price)
            return "PAYMENT_PENDING";
    }
    return membership.status;
}
/**
 * Existing memberships without a pending marker are grandfathered to avoid
 * locking out legacy records whose historical payments are not linked reliably.
 * Every newly-created membership is marked pending and must be activated through
 * a confirmed payment or an audited manual exception.
 */
function isMembershipEligibleForCheckIn(membership, at) {
    if (membership.status !== "ACTIVE")
        return false;
    if (membership.startDate.getTime() > at.getTime() || membership.endDate.getTime() < at.getTime())
        return false;
    if (membership.note === exports.MEMBERSHIP_PAYMENT_PENDING_NOTE
        || membership.note === exports.MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE)
        return false;
    if (membership.note?.startsWith("PAYMENT_EXCEPTION:MANUAL:"))
        return true;
    const payments = membership.payments ?? [];
    if (payments.length > 0) {
        const price = Number(membership.price ?? 0);
        if (price <= 0)
            return false;
        const paidTotal = payments
            .filter((payment) => payment.status === "PAID")
            .reduce((total, payment) => total + Number(payment.amount), 0);
        if (paidTotal + 0.0001 < price)
            return false;
    }
    return true;
}
function manualActivationNote(reason, actorId, at) {
    return `PAYMENT_EXCEPTION:MANUAL:${at.toISOString()}:${actorId ?? "unknown"}:${reason.trim()}`;
}
