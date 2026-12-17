export const MEMBERSHIP_PAYMENT_PENDING_NOTE = "PAYMENT_PENDING";
export const MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE = "MANUAL_ACTIVATION_REQUIRED";

type MembershipLike = {
  status: string;
  startDate: Date;
  endDate: Date;
  note?: string | null;
  price?: number | string | { toNumber(): number } | null;
  payments?: Array<{ amount: number | string | { toNumber(): number }; status: string }>;
};

export function initialMembershipActivation(price: number) {
  return {
    status: "CANCELLED" as const,
    note: price > 0
      ? MEMBERSHIP_PAYMENT_PENDING_NOTE
      : MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE,
  };
}

export function isPendingPurchaseMembership(membership: { status: string; note?: string | null } | null | undefined) {
  return membership?.status === "CANCELLED"
    && membership.note === MEMBERSHIP_PAYMENT_PENDING_NOTE;
}

export function isAwaitingManualActivation(membership: { status: string; note?: string | null } | null | undefined) {
  return membership?.status === "CANCELLED"
    && membership.note === MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE;
}

export function isPendingActivationMembership(membership: { status: string; note?: string | null } | null | undefined) {
  return isPendingPurchaseMembership(membership) || isAwaitingManualActivation(membership);
}

export function hasExactMembershipPayment(price: number, amount: number) {
  return Number.isFinite(price) && price > 0
    && Number.isFinite(amount)
    && Math.round(price * 100) === Math.round(amount * 100);
}

export function getMembershipOperationalStatus(membership: {
  status: string;
  note?: string | null;
  price?: number | string | { toNumber(): number } | null;
  payments?: Array<{ amount: number | string | { toNumber(): number }; status: string }>;
}) {
  if (membership.note === MEMBERSHIP_PAYMENT_PENDING_NOTE) return "PAYMENT_PENDING";
  if (membership.note === MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE) return "MANUAL_ACTIVATION_REQUIRED";
  if (membership.note?.startsWith("PAYMENT_EXCEPTION:MANUAL:")) return membership.status;
  const payments = membership.payments ?? [];
  if (membership.status === "ACTIVE" && payments.length > 0) {
    const price = Number(membership.price ?? 0);
    const paidTotal = payments
      .filter((payment) => payment.status === "PAID")
      .reduce((total, payment) => total + Number(payment.amount), 0);
    if (price <= 0 || paidTotal + 0.0001 < price) return "PAYMENT_PENDING";
  }
  return membership.status;
}

/**
 * Existing memberships without a pending marker are grandfathered to avoid
 * locking out legacy records whose historical payments are not linked reliably.
 * Every newly-created membership is marked pending and must be activated through
 * a confirmed payment or an audited manual exception.
 */
export function isMembershipEligibleForCheckIn(membership: MembershipLike, at: Date) {
  if (membership.status !== "ACTIVE") return false;
  if (membership.startDate.getTime() > at.getTime() || membership.endDate.getTime() < at.getTime()) return false;
  if (membership.note === MEMBERSHIP_PAYMENT_PENDING_NOTE
    || membership.note === MEMBERSHIP_MANUAL_ACTIVATION_REQUIRED_NOTE) return false;
  if (membership.note?.startsWith("PAYMENT_EXCEPTION:MANUAL:")) return true;
  const payments = membership.payments ?? [];
  if (payments.length > 0) {
    const price = Number(membership.price ?? 0);
    if (price <= 0) return false;
    const paidTotal = payments
      .filter((payment) => payment.status === "PAID")
      .reduce((total, payment) => total + Number(payment.amount), 0);
    if (paidTotal + 0.0001 < price) return false;
  }
  return true;
}

export function manualActivationNote(reason: string, actorId: string | null, at: Date) {
  return `PAYMENT_EXCEPTION:MANUAL:${at.toISOString()}:${actorId ?? "unknown"}:${reason.trim()}`;
}