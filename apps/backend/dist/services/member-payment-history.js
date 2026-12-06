"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePaymentPackageName = resolvePaymentPackageName;
exports.extractPaymentCode = extractPaymentCode;
/** Chỉ suy ra tên gói khi có đúng một membership khớp cả số tiền và thời điểm. */
function resolvePaymentPackageName(payment, memberships) {
    const linkedName = payment.membership?.package?.name;
    if (linkedName)
        return linkedName;
    const paymentTime = payment.paidAt ?? payment.createdAt;
    const matches = memberships.filter((membership) => Number(membership.price) === Number(payment.amount) &&
        membership.startDate <= paymentTime &&
        membership.endDate >= paymentTime);
    return matches.length === 1 ? matches[0].package?.name ?? null : null;
}
function extractPaymentCode(note) {
    return note?.match(/(?:^|\|)SEPAY_CODE:([A-Z0-9]+)/i)?.[1]?.toUpperCase() ?? null;
}
