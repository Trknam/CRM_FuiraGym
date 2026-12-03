"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUpgradePaymentNote = parseUpgradePaymentNote;
exports.matchesUpgradeAmount = matchesUpgradeAmount;
exports.confirmUpgradePayment = confirmUpgradePayment;
const prisma_1 = require("../db/prisma");
function parseUpgradePaymentNote(note, targetMembershipId) {
    const match = note.match(/^UPGRADE_PENDING:([^|]+)\|TARGET_MEMBERSHIP:([^|]+)$/);
    if (!match || match[2] !== targetMembershipId)
        return null;
    return { previousMembershipId: match[1], targetMembershipId: match[2] };
}
function matchesUpgradeAmount(paymentAmount, previousPrice, targetPrice) {
    const expectedAmount = Math.round((targetPrice - previousPrice) * 100);
    const actualAmount = Math.round(paymentAmount * 100);
    return expectedAmount > 0 && actualAmount === expectedAmount;
}
/**
 * Xác nhận khoản thu chênh lệch sau khi nhân viên đã nhận tiền.
 * Gói cũ chỉ bị đóng và gói mới chỉ được kích hoạt trong cùng transaction
 * với việc chuyển Payment sang PAID.
 */
async function confirmUpgradePayment(paymentId, branchIds) {
    const now = new Date();
    return prisma_1.prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findFirst({
            where: { id: paymentId, branchId: { in: branchIds } },
            include: {
                member: true,
                membership: { include: { package: true } },
            },
        });
        if (!payment || !payment.note?.startsWith("UPGRADE_PENDING:") || !payment.membership) {
            throw new Error("Không tìm thấy giao dịch nâng cấp gói hợp lệ.");
        }
        if (payment.status !== "PENDING") {
            throw new Error("Giao dịch nâng cấp không còn ở trạng thái chờ thanh toán.");
        }
        const upgradeLink = parseUpgradePaymentNote(payment.note, payment.membership.id);
        if (!upgradeLink) {
            throw new Error("Thông tin liên kết giao dịch nâng cấp không hợp lệ.");
        }
        const previousMembership = await tx.membership.findFirst({
            where: {
                id: upgradeLink.previousMembershipId,
                memberId: payment.memberId,
                status: { in: ["ACTIVE", "EXPIRED"] },
            },
        });
        const targetMembership = payment.membership;
        if (!previousMembership ||
            targetMembership.memberId !== payment.memberId ||
            targetMembership.status !== "CANCELLED" ||
            targetMembership.note !== "UPGRADE_PENDING_FROM:" + previousMembership.id ||
            payment.member.branchId !== payment.branchId ||
            targetMembership.package.branchId !== payment.branchId) {
            throw new Error("Giao dịch không còn khớp với hội viên hoặc gói nâng cấp. Cần kiểm tra thủ công.");
        }
        if (!matchesUpgradeAmount(Number(payment.amount), Number(previousMembership.price), Number(targetMembership.price))) {
            throw new Error("Số tiền giao dịch không khớp phần chênh lệch gói tập.");
        }
        const claimed = await tx.payment.updateMany({
            where: { id: payment.id, status: "PENDING", note: payment.note },
            data: {
                status: "PAID",
                paidAt: now,
                note: "UPGRADE_COMPLETED:" + previousMembership.id + "|TARGET_MEMBERSHIP:" + targetMembership.id,
            },
        });
        if (claimed.count !== 1) {
            throw new Error("Giao dịch nâng cấp vừa được xử lý ở một yêu cầu khác. Hãy tải lại.");
        }
        await tx.membership.update({
            where: { id: previousMembership.id },
            data: { status: "CANCELLED" },
        });
        await tx.membership.update({
            where: { id: targetMembership.id },
            data: {
                status: targetMembership.endDate > now ? "ACTIVE" : "EXPIRED",
                note: "Nâng cấp được kích hoạt sau khi xác nhận thanh toán ngày " + now.toLocaleDateString("vi-VN"),
                renewalReminderSentAt: null,
            },
        });
        const confirmedPayment = await tx.payment.findUniqueOrThrow({
            where: { id: payment.id },
            include: { member: true, membership: { include: { package: true } } },
        });
        return { payment: confirmedPayment, packageName: targetMembership.package.name };
    }, { isolationLevel: "Serializable" });
}
