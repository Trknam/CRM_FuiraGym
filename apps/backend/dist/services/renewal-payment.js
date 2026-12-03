"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmRenewalPayment = confirmRenewalPayment;
const prisma_1 = require("../db/prisma");
async function confirmRenewalPayment(paymentId, branchIds) {
    const now = new Date();
    return prisma_1.prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findFirst({
            where: { id: paymentId, branchId: { in: branchIds } },
            include: {
                member: true,
                membership: { include: { package: true, member: true } },
            },
        });
        if (!payment || !payment.note?.startsWith("RENEWAL:") || !payment.membership) {
            throw new Error("Không tìm thấy giao dịch gia hạn hợp lệ.");
        }
        if (payment.status === "CANCELLED") {
            throw new Error("Không thể xác nhận giao dịch gia hạn đã hủy.");
        }
        if (payment.status === "PAID") {
            throw new Error("Giao dịch gia hạn đã được xác nhận trước đó.");
        }
        if (payment.expiresAt && payment.expiresAt.getTime() <= now.getTime()) {
            throw new Error("Mã QR đã hết hạn. Không thể xác nhận giao dịch này.");
        }
        const membership = payment.membership;
        const baseDate = membership.endDate > now ? membership.endDate : now;
        const endDate = new Date(baseDate.getTime() + membership.package.durationDays * 24 * 60 * 60 * 1000);
        const claim = await tx.payment.updateMany({
            where: { id: payment.id, status: "PENDING", note: { startsWith: "RENEWAL:" } },
            data: {
                status: "PAID",
                paidAt: now,
                note: "RENEWAL_COMPLETED:" + membership.id,
            },
        });
        if (claim.count !== 1) {
            throw new Error("Giao dịch gia hạn đã được xác nhận hoặc đã thay đổi trạng thái.");
        }
        const updatedPayment = await tx.payment.findUniqueOrThrow({
            where: { id: payment.id },
            include: { member: true, membership: { include: { package: true } } },
        });
        await tx.membership.update({
            where: { id: membership.id },
            data: {
                endDate,
                status: "ACTIVE",
                renewalReminderSentAt: now,
                note: "Gia hạn sau khi nhân viên xác nhận thanh toán ngày " + now.toLocaleDateString("vi-VN"),
            },
        });
        return { payment: updatedPayment, membership, endDate };
    });
}
