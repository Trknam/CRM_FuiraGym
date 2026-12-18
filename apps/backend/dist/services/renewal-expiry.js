"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getExpiredRenewalPaymentFilter = getExpiredRenewalPaymentFilter;
function getExpiredRenewalPaymentFilter(now) {
    return {
        status: "PENDING",
        expiresAt: { lt: now },
        note: {
            startsWith: "RENEWAL:",
            // Hội viên đã báo chuyển khoản: giữ hóa đơn để nhân viên đối soát,
            // kể cả khi QR hết hạn hoặc thông báo đến muộn.
            not: { contains: "|MEMBER_REPORTED_PAID:" },
        },
    };
}
