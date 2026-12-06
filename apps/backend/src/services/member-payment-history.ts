type PaymentLike = {
  amount: number | string | { toString(): string };
  paidAt?: Date | null;
  createdAt: Date;
  note?: string | null;
  membership?: { package?: { name?: string | null } | null } | null;
};

type MembershipLike = {
  price: number | string | { toString(): string };
  startDate: Date;
  endDate: Date;
  package?: { name?: string | null } | null;
};

/** Chỉ suy ra tên gói khi có đúng một membership khớp cả số tiền và thời điểm. */
export function resolvePaymentPackageName(
  payment: PaymentLike,
  memberships: MembershipLike[],
): string | null {
  const linkedName = payment.membership?.package?.name;
  if (linkedName) return linkedName;

  const paymentTime = payment.paidAt ?? payment.createdAt;
  const matches = memberships.filter((membership) =>
    Number(membership.price) === Number(payment.amount) &&
    membership.startDate <= paymentTime &&
    membership.endDate >= paymentTime,
  );

  return matches.length === 1 ? matches[0].package?.name ?? null : null;
}

export function extractPaymentCode(note?: string | null): string | null {
  return note?.match(/(?:^|\|)SEPAY_CODE:([A-Z0-9]+)/i)?.[1]?.toUpperCase() ?? null;
}