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
        const expectedPrefix = `RENEWAL:${membership.id}|`;
        if (payment.membershipId !== membership.id ||
            !payment.note.startsWith(expectedPrefix) ||
            membership.memberId !== payment.memberId ||
            membership.member.branchId !== payment.branchId ||
            membership.package.branchId !== payment.branchId ||
            !Number.isFinite(Number(payment.amount)) ||
            Number(payment.amount) !== Number(membership.package.price)) {
            throw new Error("Giao dịch gia hạn không khớp hội viên, gói tập, cơ sở hoặc số tiền. Cần kiểm tra thủ công.");
        }
        // Không cho phép hai hóa đơn gia hạn cùng một gói được xác nhận riêng rẽ:
        // nếu tồn tại hóa đơn chờ khác, nhân viên cần xử lý trùng trước để tránh cộng
        // thời hạn hai lần cho cùng một lần gia hạn.
        const otherPendingRenewals = await tx.payment.count({
            where: {
                id: { not: payment.id },
                membershipId: membership.id,
                memberId: payment.memberId,
                branchId: payment.branchId,
                status: "PENDING",
                note: { startsWith: `RENEWAL:${membership.id}|` },
            },
        });
        if (otherPendingRenewals > 0) {
            throw new Error("Gói tập đang có hóa đơn gia hạn khác chờ thanh toán. Cần hủy hoặc đối soát hóa đơn trùng trước.");
        }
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
    }, { isolationLevel: "Serializable" });
}
