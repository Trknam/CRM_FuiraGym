"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentsRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const activity_1 = require("../services/activity");
const renewal_payment_1 = require("../services/renewal-payment");
const methodMap = {
    "Tiền mặt": "CASH",
    "Chuyển khoản": "BANK_TRANSFER",
    Thẻ: "CARD",
};
const statusMap = {
    "Đã thanh toán": "PAID",
    "Chờ thanh toán": "PENDING",
    "Đã hủy": "CANCELLED",
};
const methods = { CASH: "Tiền mặt", BANK_TRANSFER: "Chuyển khoản", CARD: "Thẻ" };
const statuses = { PAID: "Đã thanh toán", PENDING: "Chờ thanh toán", CANCELLED: "Đã hủy" };
const out = (x) => ({
    id: x.id,
    member: x.member.fullName,
    memberId: x.memberId,
    membershipId: x.membershipId ?? "",
    amount: Number(x.amount),
    method: methods[x.method],
    status: statuses[x.status],
    date: x.paidAt?.toISOString().slice(0, 10) ?? "",
    paidAt: x.paidAt?.toISOString() ?? null,
    note: x.note ?? "",
});
exports.paymentsRoutes = (0, express_1.Router)();
exports.paymentsRoutes.get("/qr", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.read");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const branchId = ids[0];
        const rows = await prisma_1.prisma.gymSetting.findMany({
            where: {
                branchId,
                name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] },
            },
        });
        const map = new Map(rows.map((x) => [x.name, x.value]));
        const bankId = String(map.get("PAYMENT_BANK_ID") ?? "").trim(), accountNo = String(map.get("PAYMENT_ACCOUNT_NO") ?? "").trim(), accountName = String(map.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
        const amount = Math.round(Number(req.query.amount));
        const addInfo = String(req.query.addInfo ?? "")
            .trim()
            .slice(0, 25);
        if (!branchId || !bankId || !accountNo || !accountName)
            return res.status(503).json({ message: "Chưa cấu hình tài khoản nhận tiền. Vui lòng vào Cài đặt để cấu hình trước khi tạo QR." });
        if (!Number.isFinite(amount) || amount <= 0)
            return res
                .status(400)
                .json({ message: "Số tiền không hợp lệ." });
        const params = new URLSearchParams({ amount: String(amount), addInfo, accountName });
        const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
        return res.json({ data: { qrUrl, bankId, accountNo, accountName, amount, addInfo } });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể tạo QR thanh toán." });
    }
});
exports.paymentsRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.read");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const rows = await prisma_1.prisma.payment.findMany({
            where: { branchId: { in: ids } },
            include: { member: true },
            orderBy: { createdAt: "desc" },
        });
        return res.json({ data: rows.map(out), cached: false });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy giao dịch." });
    }
});
exports.paymentsRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.create");
        const b = req.body ?? {}, memberId = String(b.memberId ?? "").trim(), amount = Number(b.amount);
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const member = await prisma_1.prisma.member.findFirst({
            where: { id: memberId, branchId: { in: ids } },
        });
        // Giao dịch mới luôn chờ xác nhận; không cho phép bỏ qua bước xác minh.
        const status = "PENDING";
        const paidAt = null;
        const membershipId = String(b.membershipId ?? "").trim();
        const membership = membershipId
            ? await prisma_1.prisma.membership.findFirst({
                where: { id: membershipId, memberId, member: { branchId: { in: ids } } },
                select: { id: true },
            })
            : null;
        if (!member ||
            (membershipId && !membership) ||
            !Number.isFinite(amount) ||
            amount <= 0)
            return res
                .status(400)
                .json({ message: "Hội viên hoặc số tiền giao dịch không hợp lệ." });
        const row = await prisma_1.prisma.payment.create({
            data: {
                branchId: member.branchId,
                memberId,
                membershipId: membershipId || null,
                amount,
                method: methodMap[String(b.method)] ?? "CASH",
                status,
                paidAt,
            },
            include: { member: true },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
        await (0, activity_1.recordActivity)({ req, action: "đã tạo giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.status(201).json({ data: out(row) });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể tạo giao dịch." });
    }
});
exports.paymentsRoutes.post("/:id/confirm", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.update");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.payment.findFirst({
            where: { id: String(req.params.id), branchId: { in: ids } },
            include: { member: true },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.note?.startsWith("RENEWAL_COMPLETED:")) {
            return res.status(409).json({ message: "Giao dịch gia hạn này đã được xác nhận trước đó." });
        }
        if (existing.status === "PAID") {
            return res.status(409).json({ message: "Giao dịch đã thanh toán trước đó; không thể xác nhận lần nữa." });
        }
        if (existing.status === "CANCELLED")
            return res.status(400).json({ message: "Không thể xác nhận giao dịch đã hủy." });
        if (existing.note?.startsWith("RENEWAL:")) {
            const result = await (0, renewal_payment_1.confirmRenewalPayment)(existing.id, ids);
            await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
            await (0, activity_1.recordActivity)({
                req,
                action: "đã xác nhận thanh toán gia hạn",
                entity: "payment",
                entityId: result.payment.id,
                targetName: result.payment.member.fullName,
                branchId: result.payment.branchId,
                details: "Số tiền: " + Number(result.payment.amount).toLocaleString("vi-VN") + " VNĐ; hết hạn mới: " + result.endDate.toLocaleDateString("vi-VN"),
            });
            return res.json({
                data: out(result.payment),
                message: "Đã xác nhận thanh toán và gia hạn gói tập đến " + result.endDate.toLocaleDateString("vi-VN") + ".",
                membershipEndDate: result.endDate,
            });
        }
        const row = await prisma_1.prisma.payment.update({
            where: { id: existing.id },
            data: { status: "PAID", paidAt: new Date() },
            include: { member: true },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
        await (0, activity_1.recordActivity)({ req, action: "đã xác nhận thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ" });
        return res.json({ data: out(row), message: "Đã xác nhận thanh toán thành công." });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        if (error instanceof Error && /giao dịch gia hạn|đã hủy|đã được xác nhận|hết hạn/i.test(error.message)) {
            return res.status(400).json({ message: error.message });
        }
        return res.status(500).json({ message: "Không thể xác nhận thanh toán." });
    }
});
exports.paymentsRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.update");
        const b = req.body ?? {}, ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.payment.findFirst({
            where: { id: String(b.id), ...(ids === null ? {} : { branchId: { in: ids } }) },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.note?.startsWith("RENEWAL:")) {
            return res.status(400).json({ message: "Không sửa trạng thái giao dịch gia hạn tại đây. Hãy dùng thao tác Xác nhận thanh toán để cập nhật gói tập đồng bộ." });
        }
        if (existing.status !== "PENDING") {
            return res.status(409).json({ message: "Chỉ được chỉnh sửa giao dịch đang chờ thanh toán. Giao dịch đã thanh toán hoặc đã hủy được giữ nguyên để bảo toàn lịch sử doanh thu." });
        }
        const nextAmount = Number(b.amount ?? existing.amount);
        const requestedStatus = statusMap[String(b.status)] ?? existing.status;
        if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
            return res.status(400).json({ message: "Số tiền giao dịch phải lớn hơn 0." });
        }
        if (requestedStatus === "PAID") {
            return res.status(400).json({ message: "Dùng thao tác Xác nhận thanh toán sau khi đã kiểm tra tiền về." });
        }
        const row = await prisma_1.prisma.payment.update({
            where: { id: existing.id },
            data: {
                amount: nextAmount,
                method: methodMap[String(b.method)] ?? existing.method,
                status: requestedStatus,
                paidAt: null,
            },
            include: { member: true },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
        const member = await prisma_1.prisma.member.findUnique({ where: { id: row.memberId }, select: { fullName: true } });
        await (0, activity_1.recordActivity)({ req, action: "đã cập nhật giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: member?.fullName ?? null, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.json({ data: out(row) });
    }
    catch {
        return res.status(500).json({ message: "Không thể cập nhật giao dịch." });
    }
});
exports.paymentsRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.delete");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const paymentIds = Array.from(new Set(Array.isArray(req.body?.ids)
            ? req.body.ids.map((value) => String(value).trim()).filter(Boolean)
            : [String(req.body?.id ?? "").trim()].filter(Boolean)));
        if (paymentIds.length === 0)
            return res.status(400).json({ message: "Chưa chọn giao dịch." });
        const existing = await prisma_1.prisma.payment.findMany({
            where: { id: { in: paymentIds }, ...(ids === null ? {} : { branchId: { in: ids } }) },
        });
        if (existing.length === 0)
            return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.some((payment) => payment.status === "PAID")) {
            return res.status(409).json({ message: "Không thể xóa giao dịch đã thanh toán vì giao dịch này là căn cứ doanh thu và lịch sử kiểm toán." });
        }
        const deletedIds = existing.map((item) => item.id);
        await prisma_1.prisma.payment.deleteMany({
            where: { id: { in: deletedIds } },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
        for (const payment of existing) {
            await (0, activity_1.recordActivity)({ req, action: "đã xóa giao dịch thanh toán", entity: "payment", entityId: payment.id, targetName: (await prisma_1.prisma.member.findUnique({ where: { id: payment.memberId }, select: { fullName: true } }))?.fullName ?? null, branchId: payment.branchId, details: "Số tiền: " + Number(payment.amount).toLocaleString("vi-VN") + " VNĐ" });
        }
        return res.json({ message: "Đã xóa giao dịch khỏi lịch sử.", deletedIds });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        console.error("[payments] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa giao dịch." });
    }
});
