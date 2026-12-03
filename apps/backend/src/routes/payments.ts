import { Router } from "express";
import { prisma } from "../db/prisma";
import { requirePermission, getAccessibleBranchIds } from "../auth/authorization";
import { cacheDelete, cacheGet, cacheSet } from "../cache/valkey";
import { cacheKeys } from "../cache/keys";
import { recordActivity } from "../services/activity";
import { confirmRenewalPayment } from "../services/renewal-payment";
import { confirmUpgradePayment } from "../services/upgrade-payment";
import { assertSePayReceivingAccount, createSePayPaymentCode, createVietQrUrl, formatSePayTransferContent, normalizeVietQrBankId, reconcileSePayPayment } from "../services/sepay-reconciliation";
const methodMap: Record<string, "CASH" | "BANK_TRANSFER" | "CARD"> = {
    "Tiền mặt": "CASH",
    "Chuyển khoản": "BANK_TRANSFER",
    Thẻ: "CARD",
};
const statusMap: Record<string, "PAID" | "PENDING" | "CANCELLED"> = {
    "Đã thanh toán": "PAID",
    "Chờ thanh toán": "PENDING",
    "Đã hủy": "CANCELLED",
};
const methods = { CASH: "Tiền mặt", BANK_TRANSFER: "Chuyển khoản", CARD: "Thẻ" };
const statuses = { PAID: "Đã thanh toán", PENDING: "Chờ thanh toán", CANCELLED: "Đã hủy" };
const out = (x: any) => ({
    id: x.id,
    member: x.member.fullName,
    memberId: x.memberId,
    membershipId: x.membershipId ?? "",
    membership: x.membership?.package?.name ?? "Chưa liên kết gói",
    amount: Number(x.amount),
    method: methods[x.method as keyof typeof methods],
    status: statuses[x.status as keyof typeof statuses],
    date: x.paidAt?.toISOString().slice(0, 10) ?? "",
    paidAt: x.paidAt?.toISOString() ?? null,
    note: x.note ?? "",
});
export const paymentsRoutes = Router();

// Giao dịch đã commit không được trả lỗi 500 chỉ vì cache hoặc Audit gặp sự cố.
async function safeInvalidatePayments() {
    try {
        await cacheDelete(cacheKeys.payments("all"));
    } catch (error) {
        console.error("[payments] cache invalidation failed after committed change", error);
    }
}

async function safeRecordPaymentActivity(input: Parameters<typeof recordActivity>[0]) {
    try {
        await recordActivity(input);
    } catch (error) {
        console.error("[payments] activity log failed after committed change", error);
    }
}
paymentsRoutes.get("/memberships", async (req, res) => {
    try {
        await requirePermission(req, "payment.read");
        const ids = await getAccessibleBranchIds(req);
        const rows = await prisma.membership.findMany({
            where: {
                member: { branchId: { in: ids } },
                status: { in: ["ACTIVE", "EXPIRED"] },
            },
            include: {
                member: { select: { fullName: true } },
                package: { select: { name: true } },
            },
            orderBy: [{ createdAt: "desc" }, { endDate: "desc" }],
        });
        return res.json({
            data: rows.map((item) => ({
                id: item.id,
                memberName: item.member.fullName,
                packageName: item.package.name,
                startDate: item.startDate.toISOString().slice(0, 10),
                endDate: item.endDate.toISOString().slice(0, 10),
                status: item.status,
            })),
        });
    } catch (error) {
        const status = (error as any)?.status;
        if (status) return res.status(status).json({ message: (error as any).message });
        return res.status(500).json({ message: "Không thể tải danh sách gói hội viên." });
    }
});
paymentsRoutes.get("/qr", async (req, res) => {
    try {
        await requirePermission(req, "payment.read");
        const ids = await getAccessibleBranchIds(req);
        const branchId = ids[0];
        const rows = await prisma.gymSetting.findMany({
            where: {
                branchId,
                name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] },
            },
        });
        const map = new Map(rows.map((x: { name: string; value: string }) => [x.name, x.value]));
        const bankId = String(map.get("PAYMENT_BANK_ID") ?? "").trim(),
            accountNo = String(map.get("PAYMENT_ACCOUNT_NO") ?? "").trim(),
            accountName = String(map.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
        const amount = Math.round(Number(req.query.amount));
        const paymentCode = String(req.query.addInfo ?? "")
            .trim()
            .slice(0, 25);
        const useSevqrPrefix = String(req.query.legacy ?? "") !== "1";
        const addInfo = formatSePayTransferContent(paymentCode, useSevqrPrefix);
        if (!branchId || !bankId || !accountNo || !accountName)
            return res.status(503).json({ message: "Chưa cấu hình tài khoản nhận tiền. Vui lòng vào Cài đặt để cấu hình trước khi tạo QR." });
        await assertSePayReceivingAccount(accountNo, bankId, accountName);
        if (!Number.isFinite(amount) || amount <= 0)
            return res
                .status(400)
                .json({ message: "Số tiền không hợp lệ." });
        const normalizedBankId = normalizeVietQrBankId(bankId);
        const qrUrl = createVietQrUrl(normalizedBankId, accountNo, accountName, amount, addInfo);
        return res.json({ data: { qrUrl, bankId: normalizedBankId, accountNo, accountName, amount, addInfo } });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        return res.status(500).json({ message: "Không thể tạo QR thanh toán." });
    }
});
paymentsRoutes.get("/", async (req, res) => {
    try {
        await requirePermission(req, "payment.read");
        const ids = await getAccessibleBranchIds(req);
        const rows = await prisma.payment.findMany({
            where: { branchId: { in: ids } },
            include: { member: true, membership: { include: { package: true } } },
            orderBy: { createdAt: "desc" },
        });
        return res.json({ data: rows.map(out), cached: false });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        return res.status(500).json({ message: "Không thể lấy giao dịch." });
    }
});
paymentsRoutes.post("/", async (req, res) => {
    try {
        await requirePermission(req, "payment.create");
        const b = req.body ?? {},
            memberId = String(b.memberId ?? "").trim(),
            amount = Number(b.amount);
        const ids = await getAccessibleBranchIds(req);
        const member = await prisma.member.findFirst({
            where: { id: memberId, branchId: { in: ids } },
        });
        // Giao dịch mới luôn chờ xác nhận; không cho phép bỏ qua bước xác minh.
        const status = "PENDING" as const;
        const paidAt = null;
        const membershipId = String(b.membershipId ?? "").trim();
        const method = methodMap[String(b.method)] ?? "CASH";
        const membership = membershipId
            ? await prisma.membership.findFirst({
                  where: { id: membershipId, memberId, member: { branchId: { in: ids } } },
                  select: { id: true, status: true },
              })
            : null;
        if (
            !member ||
            !membershipId ||
            !membership ||
            !["ACTIVE", "EXPIRED"].includes(membership.status) ||
            !Number.isFinite(amount) ||
            amount <= 0
        )
            return res
                .status(400)
                .json({ message: "Vui lòng chọn đúng hội viên, gói tập đang có hiệu lực hoặc đã hết hạn và số tiền hợp lệ." });
        const row = await prisma.payment.create({
            data: {
                branchId: member.branchId,
                memberId,
                membershipId: membershipId || null,
                amount,
                method,
                status,
                paidAt,
                note: method === "BANK_TRANSFER" ? "SEPAY_CODE:" + createSePayPaymentCode() + "|SEPAY_PREFIX:SEVQR" : null,
            },
            include: { member: true, membership: { include: { package: true } } },
        });
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã tạo giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.status(201).json({ data: out(row) });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        return res.status(500).json({ message: "Không thể tạo giao dịch." });
    }
});
paymentsRoutes.post("/:id/reconcile-sepay", async (req, res) => {
    try {
        await requirePermission(req, "payment.update");
        const ids = await getAccessibleBranchIds(req);
        const result = await reconcileSePayPayment(String(req.params.id), ids);
        const manualReview = "manualReview" in result && result.manualReview === true;
        const reconcileMessage = "message" in result ? result.message : undefined;
        await safeInvalidatePayments();
        if (result.status === "PAID") {
            return res.json({ data: result, message: result.alreadyPaid ? "Giao dịch đã được xác nhận trước đó." : "SePay đã xác nhận tiền về thành công." });
        }
        if (result.status === "EXPIRED") {
            return res.status(410).json({ data: result, message: "Yêu cầu thanh toán đã hết hạn. Không tự động kích hoạt gói; cần nhân viên kiểm tra giao dịch đến muộn." });
        }
        return res.status(202).json({
            data: result,
            message: manualReview
                ? reconcileMessage
                : "SePay chưa ghi nhận giao dịch khớp mã và số tiền này. Vẫn giữ trạng thái chờ thanh toán.",
        });
    } catch (error) {
        const status = (error as any)?.status;
        if (status) return res.status(status).json({ message: (error as any).message });
        console.error("[payments] SePay reconciliation failed", error);
        return res.status(500).json({ message: "Không thể đối soát giao dịch SePay." });
    }
});

paymentsRoutes.post("/:id/confirm", async (req, res) => {
    try {
        await requirePermission(req, "payment.update");
        const ids = await getAccessibleBranchIds(req);
        const existing = await prisma.payment.findFirst({
            where: { id: String(req.params.id), branchId: { in: ids } },
            include: { member: true },
        });
        if (!existing) return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.status === "PENDING" && existing.method === "BANK_TRANSFER") {
            const result = await reconcileSePayPayment(existing.id, ids);
            if (result.status !== "PAID") {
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
            const confirmed = await prisma.payment.findUnique({ where: { id: existing.id }, include: { member: true, membership: { include: { package: true } } } });
            if (!confirmed) return res.status(404).json({ message: "Không tìm thấy giao dịch sau đối soát." });
            await safeInvalidatePayments();
            await safeRecordPaymentActivity({ req, action: "đã đối soát thanh toán qua SePay", entity: "payment", entityId: confirmed.id, targetName: confirmed.member.fullName, branchId: confirmed.branchId, details: "Mã giao dịch SePay đã được xác minh tự động." });
            return res.json({ data: out(confirmed), message: "SePay đã xác nhận tiền về thành công." });
        }
        if (existing.note?.startsWith("RENEWAL_COMPLETED:")) {
            return res.status(409).json({ message: "Giao dịch gia hạn này đã được xác nhận trước đó." });
        }
        if (existing.status === "PAID") {
            return res.status(409).json({ message: "Giao dịch đã thanh toán trước đó; không thể xác nhận lần nữa." });
        }
        if (existing.status === "CANCELLED")
            return res.status(400).json({ message: "Không thể xác nhận giao dịch đã hủy." });
        if (existing.note?.startsWith("UPGRADE_PENDING:")) {
            const result = await confirmUpgradePayment(existing.id, ids);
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
            const result = await confirmRenewalPayment(existing.id, ids);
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
        const row = await prisma.payment.update({
            where: { id: existing.id },
            data: { status: "PAID", paidAt: new Date() },
            include: { member: true, membership: { include: { package: true } } },
        });
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã xác nhận thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ" });
        return res.json({ data: out(row), message: "Đã xác nhận thanh toán thành công." });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        if (error instanceof Error && /giao dịch gia hạn|nâng cấp|membership|số tiền giao dịch|đã hủy|đã được xác nhận|hết hạn/i.test(error.message)) {
            return res.status(409).json({ message: error.message });
        }
        return res.status(500).json({ message: "Không thể xác nhận thanh toán." });
    }
});
paymentsRoutes.patch("/", async (req, res) => {
    try {
        await requirePermission(req, "payment.update");
        const b = req.body ?? {},
            ids = await getAccessibleBranchIds(req);
        const existing = await prisma.payment.findFirst({
            where: { id: String(b.id), ...(ids === null ? {} : { branchId: { in: ids } }) },
        });
        if (!existing) return res.status(404).json({ message: "Không tìm thấy giao dịch." });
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
        if (existing.note?.startsWith("UPGRADE_PENDING:")) {
            if (requestedStatus !== "CANCELLED") {
                return res.status(400).json({ message: "Không sửa số tiền hoặc phương thức của yêu cầu nâng cấp. Chỉ có thể hủy yêu cầu rồi tạo lại." });
            }
            const cancelled = await prisma.payment.update({
                where: { id: existing.id },
                data: { status: "CANCELLED", paidAt: null, note: "UPGRADE_CANCELLED:" + existing.note },
                include: { member: true, membership: { include: { package: true } } },
            });
            await safeInvalidatePayments();
            return res.json({ data: out(cancelled), message: "Đã hủy yêu cầu nâng cấp. Gói hiện tại của hội viên vẫn được giữ nguyên." });
        }
        const row = await prisma.payment.update({
            where: { id: existing.id },
            data: {
                amount: nextAmount,
                method: methodMap[String(b.method)] ?? existing.method,
                status: requestedStatus,
                paidAt: null,
            },
            include: { member: true, membership: { include: { package: true } } },
        });
        await safeInvalidatePayments();
        await safeRecordPaymentActivity({ req, action: "đã cập nhật giao dịch thanh toán", entity: "payment", entityId: row.id, targetName: row.member.fullName, branchId: row.branchId, details: "Số tiền: " + Number(row.amount).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + statuses[row.status] });
        return res.json({ data: out(row) });
    } catch {
        return res.status(500).json({ message: "Không thể cập nhật giao dịch." });
    }
});
paymentsRoutes.delete("/", async (req, res) => {
    try {
        await requirePermission(req, "payment.delete");
        const ids = await getAccessibleBranchIds(req);
        const paymentIds: string[] = Array.from(new Set<string>(
            Array.isArray(req.body?.ids)
                ? req.body.ids.map((value: unknown) => String(value).trim()).filter(Boolean)
                : [String(req.body?.id ?? "").trim()].filter(Boolean),
        ));
        if (paymentIds.length === 0) return res.status(400).json({ message: "Chưa chọn giao dịch." });
        const existing = await prisma.payment.findMany({
            where: { id: { in: paymentIds }, ...(ids === null ? {} : { branchId: { in: ids } }) },
            include: { member: { select: { fullName: true } } },
        });
        if (existing.length === 0) return res.status(404).json({ message: "Không tìm thấy giao dịch." });
        if (existing.some((payment) => payment.status === "PAID")) {
            return res.status(409).json({ message: "Không thể xóa giao dịch đã thanh toán vì giao dịch này là căn cứ doanh thu và lịch sử kiểm toán." });
        }
        const deletedIds = existing.map((item) => item.id);
        await prisma.payment.deleteMany({
            where: { id: { in: deletedIds } },
        });
        await safeInvalidatePayments();
        for (const payment of existing) {
            await safeRecordPaymentActivity({ req, action: "đã xóa giao dịch thanh toán", entity: "payment", entityId: payment.id, targetName: payment.member.fullName, branchId: payment.branchId, details: "Số tiền: " + Number(payment.amount).toLocaleString("vi-VN") + " VNĐ" });
        }
        return res.json({ message: "Đã xóa giao dịch khỏi lịch sử.", deletedIds });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[payments] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa giao dịch." });
    }
});
