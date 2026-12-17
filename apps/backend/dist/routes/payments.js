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
const upgrade_payment_1 = require("../services/upgrade-payment");
const membership_eligibility_1 = require("../services/membership-eligibility");
const sepay_reconciliation_1 = require("../services/sepay-reconciliation");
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
const publicPaymentNote = (note) => String(note ?? "")
    .split("|")
    .filter((part) => !/^SEPAY_(?:TX|REF):/i.test(part))
    .join("|");
const out = (x) => ({
    id: x.id,
    member: x.member.fullName,
    memberId: x.memberId,
    membershipId: x.membershipId ?? "",
    membership: x.membership?.package?.name ?? "Chưa liên kết gói",
    amount: Number(x.amount),
    method: methods[x.method],
    status: statuses[x.status],
    date: x.paidAt?.toISOString().slice(0, 10) ?? "",
    paidAt: x.paidAt?.toISOString() ?? null,
    note: publicPaymentNote(x.note),
});
exports.paymentsRoutes = (0, express_1.Router)();
// Giao dịch đã commit không được trả lỗi 500 chỉ vì cache hoặc Audit gặp sự cố.
async function safeInvalidatePayments() {
    try {
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.payments("all"));
    }
    catch (error) {
        console.error("[payments] cache invalidation failed after committed change", error);
    }
}
async function safeRecordPaymentActivity(input) {
    try {
        await (0, activity_1.recordActivity)(input);
    }
    catch (error) {
        console.error("[payments] activity log failed after committed change", error);
    }
}
exports.paymentsRoutes.get("/memberships", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.read");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const rows = await prisma_1.prisma.membership.findMany({
            where: {
                member: { branchId: { in: ids } },
                OR: [
                    { status: { in: ["ACTIVE", "EXPIRED"] } },
                    { status: "CANCELLED", note: "PAYMENT_PENDING" },
                ],
            },
            include: {
                member: { select: { fullName: true } },
                package: { select: { name: true } },
                payments: { select: { amount: true, status: true } },
            },
            orderBy: [{ createdAt: "desc" }, { endDate: "desc" }],
        });
        return res.json({
            data: rows.map((item) => ({
                id: item.id,
                memberName: item.member.fullName,
                packageName: item.package.name,
                price: Number(item.price),
                startDate: item.startDate.toISOString().slice(0, 10),
                endDate: item.endDate.toISOString().slice(0, 10),
                status: {
                    PAYMENT_PENDING: "Chờ thanh toán",
                    MANUAL_ACTIVATION_REQUIRED: "Chờ kích hoạt",
                    ACTIVE: "Đang hoạt động",
                    EXPIRED: "Hết hạn",
                    CANCELLED: "Đã hủy",
                }[(0, membership_eligibility_1.getMembershipOperationalStatus)(item)] ?? item.status,
            })),
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể tải danh sách gói hội viên." });
    }
});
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
        const paymentCode = String(req.query.addInfo ?? "")
            .trim()
            .slice(0, 25);
        const useSevqrPrefix = String(req.query.legacy ?? "") !== "1";
        const addInfo = (0, sepay_reconciliation_1.formatSePayTransferContent)(paymentCode, useSevqrPrefix);
        if (!branchId || !bankId || !accountNo || !accountName)
            return res.status(503).json({ message: "Chưa cấu hình tài khoản nhận tiền. Vui lòng vào Cài đặt để cấu hình trước khi tạo QR." });
        await (0, sepay_reconciliation_1.assertSePayReceivingAccount)(accountNo, bankId, accountName);
        if (!Number.isFinite(amount) || amount <= 0)
            return res
                .status(400)
                .json({ message: "Số tiền không hợp lệ." });
        const normalizedBankId = (0, sepay_reconciliation_1.normalizeVietQrBankId)(bankId);
        const qrUrl = (0, sepay_reconciliation_1.createVietQrUrl)(normalizedBankId, accountNo, accountName, amount, addInfo);
        return res.json({ data: { qrUrl, bankId: normalizedBankId, accountNo, accountName, amount, addInfo } });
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
            include: { member: true, membership: { include: { package: true } } },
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
        const method = methodMap[String(b.method)] ?? "CASH";
        const membership = membershipId
            ? await prisma_1.prisma.membership.findFirst({
                where: { id: membershipId, memberId, member: { branchId: { in: ids } } },
                select: { id: true, status: true, price: true, note: true },
            })
            : null;
        const pendingPurchase = (0, membership_eligibility_1.isPendingPurchaseMembership)(membership);
        if (!member ||
            !membershipId ||
            !membership ||
            (!pendingPurchase && !["ACTIVE", "EXPIRED"].includes(membership.status)) ||
            !Number.isFinite(amount) ||
            amount <= 0)
            return res
                .status(400)
                .json({ message: "Vui lòng chọn đúng hội viên, gói tập đang có hiệu lực hoặc đã hết hạn và số tiền hợp lệ." });
        if (pendingPurchase) {
            if (!(0, membership_eligibility_1.hasExactMembershipPayment)(Number(membership.price), amount)) {
                return res.status(400).json({ message: "Gói mới phải được thanh toán đủ đúng giá trị trước khi kích hoạt. Không hỗ trợ thanh toán một phần." });
            }
        }
        const row = await prisma_1.prisma.$transaction(async (tx) => {
            if (pendingPurchase) {
                const latestMembership = await tx.membership.findFirst({
                    where: { id: membershipId, memberId, status: "CANCELLED", note: "PAYMENT_PENDING" },
                    select: { id: true },
                });
                if (!latestMembership)
                    throw new Error("MEMBERSHIP_PAYMENT_STATE_CHANGED");
                const existingPayment = await tx.payment.findFirst({
                    where: { membershipId, status: { in: ["PENDING", "PAID"] } },
                    select: { id: true, status: true },
                });
                if (existingPayment)
                    throw new Error(existingPayment.status === "PAID" ? "MEMBERSHIP_ALREADY_PAID" : "MEMBERSHIP_PAYMENT_EXISTS");
            }
            return tx.payment.create({
                data: {
                    branchId: member.branchId,
                    memberId,
                    membershipId: membershipId || null,
                    amount,
                    method,
                    status,
                    paidAt,
                    note: method === "BANK_TRANSFER" ? "SEPAY_CODE:" + (0, sepay_reconciliation_1.createSePayPaymentCode)() + "|SEPAY_PREFIX:SEVQR" : null,
                },
                include: { member: true, membership: { include: { package: true } } },
            });
        }, { isolationLevel: "Serializable" });
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã tạo giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.status(201).json({ data: out(row) });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Gói tập vừa được tạo giao dịch ở thao tác khác. Vui lòng tải lại." });
        if (error instanceof Error && error.message === "MEMBERSHIP_PAYMENT_STATE_CHANGED")
            return res.status(409).json({ message: "Gói tập vừa thay đổi trạng thái. Vui lòng tải lại." });
        if (error instanceof Error && error.message === "MEMBERSHIP_ALREADY_PAID")
            return res.status(409).json({ message: "Gói này đã có giao dịch thanh toán thành công." });
        if (error instanceof Error && error.message === "MEMBERSHIP_PAYMENT_EXISTS")
            return res.status(409).json({ message: "Gói này đã có giao dịch đang chờ thanh toán." });
        return res.status(500).json({ message: "Không thể tạo giao dịch." });
    }
});
exports.paymentsRoutes.post("/:id/reconcile-sepay", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.update");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const result = await (0, sepay_reconciliation_1.reconcileSePayPayment)(String(req.params.id), ids);
        const manualReview = "manualReview" in result && result.manualReview === true;
        const reconcileMessage = "message" in result ? result.message : undefined;
        await safeInvalidatePayments();
        if (result.status === "PAID") {
            if (!result.alreadyPaid) {
                await safeRecordPaymentActivity({ req, action: "đã đối soát thanh toán qua SePay", entity: "payment", entityId: result.payment.id, targetName: result.payment.member.fullName, branchId: result.payment.branchId, details: "Mã giao dịch SePay đã được xác minh tự động." });
            }
            return res.json({ data: out(result.payment), message: result.alreadyPaid ? "Giao dịch đã được xác nhận trước đó." : "SePay đã xác nhận tiền về thành công." });
        }
        if (result.status === "EXPIRED") {
            return res.status(410).json({ data: result, message: "Yêu cầu thanh toán đã hết hạn. Không tự động kích hoạt gói; cần nhân viên kiểm tra giao dịch đến muộn." });
        }
        if (result.status !== "PENDING") {
            return res.status(409).json({ data: { status: result.status }, message: "Giao dịch không còn ở trạng thái chờ thanh toán nên không thể đối soát tiếp." });
        }
        return res.status(202).json({
            data: result,
            message: manualReview
                ? reconcileMessage
                : "SePay chưa ghi nhận giao dịch khớp mã và số tiền này. Vẫn giữ trạng thái chờ thanh toán.",
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Giao dịch vừa được xử lý hoặc thay đổi ở một thao tác khác. Vui lòng tải lại." });
        console.error("[payments] SePay reconciliation failed", error);
        return res.status(500).json({ message: "Không thể đối soát giao dịch SePay." });
    }
});
exports.paymentsRoutes.post("/:id/confirm", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "payment.update");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.payment.findFirst({
            where: { id: String(req.params.id), branchId: { in: ids } },
            include: { member: true, membership: true },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.status === "PENDING" && existing.method === "BANK_TRANSFER") {
            const result = await (0, sepay_reconciliation_1.reconcileSePayPayment)(existing.id, ids);
            if (result.status !== "PAID") {
                if (result.status !== "PENDING" && result.status !== "EXPIRED") {
                    return res.status(409).json({ data: { status: result.status }, message: "Giao dịch không còn ở trạng thái chờ thanh toán nên không thể xác nhận tiếp." });
                }
                const manualReview = "manualReview" in result && result.manualReview === true;
                const reconcileMessage = "message" in result ? result.message : undefined;
                return res.status(result.status === "EXPIRED" ? 410 : 409).json({
                    message: result.status === "EXPIRED"
                        ? "Yêu cầu đã hết hạn. Nếu tiền đã chuyển, nhân viên cần đối soát thủ công trước khi xử lý."
                        : manualReview
                            ? reconcileMessage
                            : "SePay chưa ghi nhận giao dịch khớp. Hệ thống vẫn giữ trạng thái chờ thanh toán.",
                });
            }
            await safeInvalidatePayments();
            if (!result.alreadyPaid) {
                await safeRecordPaymentActivity({ req, action: "đã đối soát thanh toán qua SePay", entity: "payment", entityId: result.payment.id, targetName: result.payment.member.fullName, branchId: result.payment.branchId, details: "Mã giao dịch SePay đã được xác minh tự động." });
            }
            return res.json({ data: out(result.payment), message: "SePay đã xác nhận tiền về thành công." });
        }
        if (existing.note?.startsWith("RENEWAL_COMPLETED:")) {
            return res.status(409).json({ message: "Giao dịch gia hạn này đã được xác nhận trước đó." });
        }
        if (existing.status === "PAID") {
            return res.status(409).json({ message: "Giao dịch đã thanh toán trước đó; không thể xác nhận lần nữa." });
        }
        if (existing.status === "CANCELLED")
            return res.status(400).json({ message: "Không thể xác nhận giao dịch đã hủy." });
        const activatesPendingMembership = (0, membership_eligibility_1.isPendingPurchaseMembership)(existing.membership);
        if (activatesPendingMembership && !(0, membership_eligibility_1.hasExactMembershipPayment)(Number(existing.membership.price), Number(existing.amount))) {
            return res.status(409).json({ message: "Số tiền giao dịch không khớp toàn bộ giá gói tập. Không thể kích hoạt gói." });
        }
        if (existing.note?.startsWith("UPGRADE_PENDING:")) {
            const result = await (0, upgrade_payment_1.confirmUpgradePayment)(existing.id, ids);
            await safeInvalidatePayments();
            await safeRecordPaymentActivity({
                req,
                action: "đã xác nhận thanh toán nâng cấp gói",
                entity: "payment",
                entityId: result.payment.id,
                targetName: result.payment.member.fullName,
                branchId: result.payment.branchId,
                details: "Số tiền: " + Number(result.payment.amount).toLocaleString("vi-VN") + " VNĐ; gói mới: " + result.packageName,
            });
            return res.json({ data: out(result.payment), message: "Đã nhận đủ tiền. Gói mới đã được kích hoạt." });
        }
        if (existing.note?.startsWith("RENEWAL:")) {
            const result = await (0, renewal_payment_1.confirmRenewalPayment)(existing.id, ids);
            await safeInvalidatePayments();
            await safeRecordPaymentActivity({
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
        const row = await prisma_1.prisma.$transaction(async (tx) => {
            const claimed = await tx.payment.updateMany({
                where: {
                    id: existing.id,
                    branchId: { in: ids },
                    status: "PENDING",
                    method: existing.method,
                    note: existing.note,
                },
                data: { status: "PAID", paidAt: new Date() },
            });
            if (claimed.count !== 1)
                return null;
            if (activatesPendingMembership && existing.membership) {
                const now = new Date();
                const activated = await tx.membership.updateMany({
                    where: {
                        id: existing.membership.id,
                        memberId: existing.memberId,
                        status: "CANCELLED",
                        note: "PAYMENT_PENDING",
                    },
                    data: {
                        status: existing.membership.endDate < now ? "EXPIRED" : "ACTIVE",
                        note: "PAYMENT_CONFIRMED:" + existing.id,
                        renewalReminderSentAt: null,
                    },
                });
                if (activated.count !== 1)
                    throw new Error("Membership đã thay đổi trước khi kích hoạt. Vui lòng tải lại.");
            }
            return tx.payment.findUniqueOrThrow({
                where: { id: existing.id },
                include: { member: true, membership: { include: { package: true } } },
            });
        });
        if (!row)
            return res.status(409).json({ message: "Giao dịch vừa được hủy hoặc thay đổi ở thao tác khác. Hãy tải lại danh sách trước khi xác nhận." });
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã xác nhận thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ" });
        return res.json({ data: out(row), message: "Đã xác nhận thanh toán thành công." });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Giao dịch vừa được xử lý ở một thao tác khác. Vui lòng tải lại." });
        if (error instanceof Error && /giao dịch gia hạn|nâng cấp|membership|số tiền giao dịch|đã hủy|đã được xác nhận|hết hạn/i.test(error.message)) {
            return res.status(409).json({ message: error.message });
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
            include: { membership: true },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        const requestedStatus = statusMap[String(b.status)] ?? existing.status;
        if (existing.note?.startsWith("RENEWAL:")) {
            if (existing.status !== "PENDING") {
                return res.status(409).json({ message: "Chỉ có thể hủy hóa đơn gia hạn đang chờ thanh toán." });
            }
            if (requestedStatus !== "CANCELLED") {
                return res.status(400).json({ message: "Không sửa số tiền hoặc phương thức của hóa đơn gia hạn. Chỉ có thể xác nhận thanh toán sau đối soát hoặc hủy hóa đơn." });
            }
            if (existing.note.includes("|MEMBER_REPORTED_PAID:")) {
                return res.status(409).json({ message: "Hội viên đã báo chuyển khoản. Không hủy hóa đơn trước khi nhân viên kiểm tra giao dịch ngân hàng và xử lý đối soát." });
            }
            const cancelledAt = new Date();
            const cancelled = await prisma_1.prisma.$transaction(async (tx) => {
                const claimed = await tx.payment.updateMany({
                    where: { id: existing.id, status: "PENDING", note: existing.note },
                    data: {
                        status: "CANCELLED",
                        paidAt: null,
                        note: existing.note + "|CANCELLED_BY_STAFF:" + cancelledAt.toISOString(),
                    },
                });
                if (claimed.count !== 1)
                    return null;
                return tx.payment.findUniqueOrThrow({
                    where: { id: existing.id },
                    include: { member: true, membership: { include: { package: true } } },
                });
            }, { isolationLevel: "Serializable" });
            if (!cancelled)
                return res.status(409).json({ message: "Hóa đơn gia hạn vừa được xử lý ở thao tác khác. Vui lòng tải lại." });
            (0, sepay_reconciliation_1.invalidateSePayReconciliationCache)(cancelled.id);
            await safeInvalidatePayments();
            await safeRecordPaymentActivity({
                req,
                action: "đã hủy hóa đơn gia hạn",
                entity: "payment",
                entityId: cancelled.id,
                targetName: cancelled.member.fullName,
                branchId: cancelled.branchId,
                details: "Hủy hóa đơn chờ thanh toán; giữ nguyên bản ghi để bảo toàn lịch sử. Gói hội viên chưa được gia hạn.",
            });
            return res.json({ data: out(cancelled), message: "Đã hủy hóa đơn gia hạn. Lịch sử được giữ lại và gói hội viên chưa thay đổi." });
        }
        if (existing.status !== "PENDING") {
            return res.status(409).json({ message: "Chỉ được chỉnh sửa giao dịch đang chờ thanh toán. Giao dịch đã thanh toán hoặc đã hủy được giữ nguyên để bảo toàn lịch sử doanh thu." });
        }
        const nextAmount = Number(b.amount ?? existing.amount);
        if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
            return res.status(400).json({ message: "Số tiền giao dịch phải lớn hơn 0." });
        }
        if (requestedStatus === "PAID") {
            return res.status(400).json({ message: "Dùng thao tác Xác nhận thanh toán sau khi đã kiểm tra tiền về." });
        }
        if ((0, membership_eligibility_1.isPendingPurchaseMembership)(existing.membership) && !(0, membership_eligibility_1.hasExactMembershipPayment)(Number(existing.membership.price), nextAmount)) {
            return res.status(400).json({ message: "Không thể thay đổi số tiền của hóa đơn đăng ký gói. Số tiền phải bằng toàn bộ giá gói tập." });
        }
        if (existing.note?.startsWith("UPGRADE_PENDING:")) {
            if (requestedStatus !== "CANCELLED") {
                return res.status(400).json({ message: "Không sửa số tiền hoặc phương thức của yêu cầu nâng cấp. Chỉ có thể hủy yêu cầu rồi tạo lại." });
            }
            const cancelled = await prisma_1.prisma.$transaction(async (tx) => {
                const claimed = await tx.payment.updateMany({
                    where: { id: existing.id, status: "PENDING", note: existing.note },
                    data: { status: "CANCELLED", paidAt: null, note: "UPGRADE_CANCELLED:" + existing.note },
                });
                if (claimed.count !== 1)
                    return null;
                return tx.payment.findUniqueOrThrow({
                    where: { id: existing.id },
                    include: { member: true, membership: { include: { package: true } } },
                });
            });
            if (!cancelled)
                return res.status(409).json({ message: "Yêu cầu nâng cấp vừa được xử lý ở một thao tác khác. Hãy tải lại danh sách." });
            (0, sepay_reconciliation_1.invalidateSePayReconciliationCache)(cancelled.id);
            await safeInvalidatePayments();
            await safeRecordPaymentActivity({ req, action: "đã hủy yêu cầu nâng cấp gói", entity: "payment", entityId: cancelled.id, targetName: cancelled.member.fullName, branchId: cancelled.branchId, details: "Gói hiện tại của hội viên được giữ nguyên." });
            return res.json({ data: out(cancelled), message: "Đã hủy yêu cầu nâng cấp. Gói hiện tại của hội viên vẫn được giữ nguyên." });
        }
        const row = await prisma_1.prisma.$transaction(async (tx) => {
            const claimed = await tx.payment.updateMany({
                where: { id: existing.id, status: "PENDING", note: existing.note },
                data: {
                    amount: nextAmount,
                    method: methodMap[String(b.method)] ?? existing.method,
                    status: requestedStatus,
                    paidAt: null,
                },
            });
            if (claimed.count !== 1)
                return null;
            return tx.payment.findUniqueOrThrow({
                where: { id: existing.id },
                include: { member: true, membership: { include: { package: true } } },
            });
        });
        if (!row)
            return res.status(409).json({ message: "Giao dịch vừa được xác nhận hoặc thay đổi ở thao tác khác. Hãy tải lại danh sách." });
        // Mọi thay đổi trên hóa đơn đều làm mất hiệu lực cache đối soát cũ.
        (0, sepay_reconciliation_1.invalidateSePayReconciliationCache)(row.id);
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã cập nhật giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Giao dịch vừa được xử lý hoặc thay đổi ở một thao tác khác. Vui lòng tải lại." });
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
            include: { member: { select: { fullName: true } } },
        });
        if (existing.length !== paymentIds.length)
            return res.status(404).json({ message: "Một hoặc nhiều giao dịch không tồn tại hoặc nằm ngoài phạm vi được phép." });
        if (existing.some((payment) => payment.status === "PAID")) {
            return res.status(409).json({ message: "Không thể xóa giao dịch đã thanh toán vì giao dịch này là căn cứ doanh thu và lịch sử kiểm toán." });
        }
        if (existing.some((payment) => payment.note?.startsWith("RENEWAL:"))) {
            return res.status(409).json({ message: "Không xóa hóa đơn gia hạn để bảo toàn lịch sử. Hãy dùng thao tác sửa trạng thái để hủy hóa đơn đang chờ thanh toán." });
        }
        const deletedIds = existing.map((item) => item.id);
        await prisma_1.prisma.$transaction(async (tx) => {
            const deleted = await tx.payment.deleteMany({
                where: {
                    id: { in: deletedIds },
                    ...(ids === null ? {} : { branchId: { in: ids } }),
                    status: { not: "PAID" },
                },
            });
            if (deleted.count !== deletedIds.length) {
                throw Object.assign(new Error("Có giao dịch vừa được xác nhận thanh toán. Không xóa để bảo toàn lịch sử doanh thu."), { status: 409 });
            }
        });
        for (const paymentId of deletedIds)
            (0, sepay_reconciliation_1.invalidateSePayReconciliationCache)(paymentId);
        await safeInvalidatePayments();
        for (const payment of existing) {
            await safeRecordPaymentActivity({ req, action: "đã xóa giao dịch thanh toán", entity: "payment", entityId: payment.id, targetName: payment.member.fullName, branchId: payment.branchId, details: "Số tiền: " + Number(payment.amount).toLocaleString("vi-VN") + " VNĐ" });
        }
        return res.json({ message: "Đã xóa giao dịch khỏi lịch sử.", deletedIds });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Giao dịch vừa được xác nhận hoặc thay đổi ở thao tác khác. Vui lòng tải lại." });
        console.error("[payments] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa giao dịch." });
    }
});
