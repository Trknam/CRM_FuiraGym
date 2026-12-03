import { Router } from "express";
import { prisma } from "../db/prisma";
import { env } from "../config/env";
import { verifyRenewalToken } from "../services/renewal-token";
import { assertSePayReceivingAccount, createSePayPaymentCode, createVietQrUrl, formatSePayTransferContent, normalizeVietQrBankId } from "../services/sepay-reconciliation";

export const publicRenewalRoutes = Router();

const PAYMENT_WINDOW_MS = 7 * 60 * 1000;

// TODO(GIA_HAN_THUC_TE):
// Khi FuiraGym tích hợp API/webhook ngân hàng, dùng webhook để xác nhận tiền về
// thay cho nút "Tôi đã thanh toán" ở frontend.
//
// Luồng thật dự kiến:
// 1. Ngân hàng/payment provider gọi POST /api/public/renewal/bank-webhook.
// 2. Backend xác thực chữ ký webhook.
// 3. Tìm Payment bằng mã giao dịch/nội dung chuyển khoản.
// 4. Kiểm tra đúng số tiền + đúng membershipId + chưa hết expiresAt.
// 5. Chỉ cập nhật Payment và Membership sau khi webhook hợp lệ.
//
// Ví dụ skeleton khi tích hợp provider:
//
// publicRenewalRoutes.post("/bank-webhook", async (req, res) => {
//   // const signature = req.header("x-webhook-signature");
//   // verifyBankSignature(req.body, signature);
//   // const { transactionId, amount, transferContent } = req.body;
//   // const payment = await findPendingRenewalPayment(transferContent);
//   // if (!payment || Number(payment.amount) !== Number(amount)) return res.status(400).end();
//   // Gọi service xác nhận gia hạn sau khi webhook đã xác thực.
//   // return res.json({ received: true });
// });

async function getPaymentQr(branchId: string, amount: number, paymentCode: string) {
  const rows = await prisma.gymSetting.findMany({
    where: {
      branchId,
      name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] },
    },
  });
  const map = new Map(rows.map((x) => [x.name, x.value]));
  const bankId = String(map.get("PAYMENT_BANK_ID") ?? "").trim();
  const accountNo = String(map.get("PAYMENT_ACCOUNT_NO") ?? "").trim();
  const accountName = String(map.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
  if (!bankId || !accountNo || !accountName) {
    throw Object.assign(new Error("Chưa cấu hình đầy đủ ngân hàng, số tài khoản và tên chủ tài khoản nhận tiền."), { status: 503 });
  }
  await assertSePayReceivingAccount(accountNo, bankId, accountName);
  const normalizedBankId = normalizeVietQrBankId(bankId);
  const addInfo = formatSePayTransferContent(paymentCode);
  return {
    qrUrl: createVietQrUrl(normalizedBankId, accountNo, accountName, amount, addInfo),
    bankId: normalizedBankId,
    accountNo,
    accountName,
    addInfo,
  };
}

async function loadMembership(membershipId: string) {
  return prisma.membership.findUnique({
    where: { id: membershipId },
    include: {
      member: { select: { id: true, memberCode: true, fullName: true, email: true, branchId: true } },
      package: { select: { name: true, durationDays: true, price: true } },
    },
  });
}

publicRenewalRoutes.post("/:membershipId", async (req, res) => {
  try {
    const membershipId = String(req.params.membershipId ?? "").trim();
    const token = String(req.body?.token ?? "").trim();
    const action = String(req.body?.action ?? "").trim().toLowerCase();
    if (env.renewalSecret.length < 32) {
      return res.status(503).json({ message: "Chức năng gia hạn chưa sẵn sàng. Quản trị viên cần cấu hình RENEWAL_SECRET tối thiểu 32 ký tự." });
    }
    const verified = verifyRenewalToken(token, membershipId);
    if (!verified) return res.status(400).json({ message: "Liên kết gia hạn không hợp lệ hoặc đã hết hạn." });

    const membership = await loadMembership(membershipId);
    if (!membership || !membership.member.email) {
      return res.status(404).json({ message: "Không tìm thấy thông tin hội viên." });
    }
    if (membership.endDate.getTime() !== verified.endAt) {
      return res.status(400).json({ message: "Gói tập đã được thay đổi. Vui lòng liên hệ trung tâm." });
    }

    if (action === "dismiss") {
      return res.json({ data: { action: "dismissed", message: "Đã đóng lựa chọn gia hạn." } });
    }
    if (action !== "renew") {
      return res.status(400).json({ message: "Thao tác gia hạn không hợp lệ." });
    }

    const expiresAt = new Date(Date.now() + PAYMENT_WINDOW_MS);
    const paymentCode = createSePayPaymentCode();
    const qr = await getPaymentQr(
      membership.member.branchId,
      Number(membership.package.price),
      paymentCode,
    );
    await prisma.payment.updateMany({
      where: { membershipId, status: "PENDING", note: { startsWith: "RENEWAL:" } },
      data: { status: "CANCELLED" },
    });
    const payment = await prisma.payment.create({
      data: {
        branchId: membership.member.branchId,
        memberId: membership.member.id,
        membershipId,
        amount: membership.package.price,
        method: "BANK_TRANSFER",
        status: "PENDING",
        expiresAt,
        note: "RENEWAL:" + membershipId + "|SEPAY_CODE:" + paymentCode + "|SEPAY_PREFIX:SEVQR",
      },
    });
    return res.json({
      data: {
        action: "payment_required",
        paymentId: payment.id,
        amount: Number(membership.package.price),
        packageName: membership.package.name,
        expiresAt,
        ...qr,
        message: "Vui lòng thanh toán trong 7 phút để hoàn tất gia hạn.",
      },
    });
  } catch (error) {
    console.error("[renewal] create payment failed", error);
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể tạo yêu cầu thanh toán gia hạn." });
  }
});

publicRenewalRoutes.post("/:membershipId/payment", async (req, res) => {
  try {
    const membershipId = String(req.params.membershipId ?? "").trim();
    const paymentId = String(req.body?.paymentId ?? "").trim();
    const token = String(req.body?.token ?? "").trim();
    if (env.renewalSecret.length < 32) {
      return res.status(503).json({ message: "Chức năng gia hạn chưa sẵn sàng. Quản trị viên cần cấu hình RENEWAL_SECRET tối thiểu 32 ký tự." });
    }
    const verified = verifyRenewalToken(token, membershipId);
    if (!verified) return res.status(400).json({ message: "Liên kết gia hạn không hợp lệ." });

    const payment = await prisma.payment.findFirst({
      where: { id: paymentId, membershipId, note: { startsWith: "RENEWAL:" } },
    });
    if (!payment) return res.status(404).json({ message: "Không tìm thấy giao dịch gia hạn." });
    if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now() && payment.status === "PENDING") {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "CANCELLED" } });
      return res.status(410).json({ message: "Mã QR đã hết hạn. Yêu cầu gia hạn đã được hủy." });
    }
    if (payment.status === "CANCELLED") {
      return res.status(410).json({ message: "Yêu cầu gia hạn đã bị hủy." });
    }
    if (payment.status !== "PENDING") {
      return res.status(409).json({ message: "Giao dịch không còn ở trạng thái chờ xác nhận." });
    }
    if (payment.note?.includes(":MEMBER_REPORTED_PAID:")) {
      return res.status(202).json({
        data: {
          action: "awaiting_confirmation",
          message: "Đã ghi nhận thông báo thanh toán. Gói tập chỉ được gia hạn sau khi nhân viên xác minh và xác nhận giao dịch.",
        },
      });
    }

    const admins = await prisma.user.findMany({
      where: { role: "SUPER_ADMIN", isActive: true, approvalStatus: "ACTIVE" },
      select: { id: true },
    });
    const reportedAt = new Date();
    const reported = await prisma.$transaction(async (tx) => {
      const changed = await tx.payment.updateMany({
        where: { id: payment.id, status: "PENDING", note: payment.note },
        data: { note: (payment.note ?? "RENEWAL:" + membershipId) + "|MEMBER_REPORTED_PAID:" + reportedAt.toISOString() },
      });
      if (changed.count !== 1) return false;
      if (admins.length) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "PAYMENT_REPORTED",
            title: "Hội viên báo đã thanh toán",
            message: "Có yêu cầu gia hạn đang chờ xác minh thanh toán. Mã giao dịch: " + payment.id,
            entity: "payment",
            entityId: payment.id,
          })),
        });
      }
      return true;
    });
    if (!reported) {
      return res.status(409).json({ message: "Giao dịch đã thay đổi trạng thái. Vui lòng tải lại trang hoặc liên hệ trung tâm." });
    }

    // Hội viên không được tự xác nhận tiền về. Nhân viên xác minh giao dịch
    // trong màn hình Thanh toán rồi xác nhận bằng endpoint có phân quyền.
    return res.status(202).json({
      data: {
        action: "awaiting_confirmation",
        message: "Đã ghi nhận thông báo thanh toán. Gói tập chỉ được gia hạn sau khi nhân viên xác minh và xác nhận giao dịch.",
      },
    });
  } catch (error) {
    console.error("[renewal] payment confirmation failed", error);
    return res.status(500).json({ message: error instanceof Error ? error.message : "Không thể hoàn tất gia hạn." });
  }
});

// Endpoint công khai chỉ ghi nhận thông báo. Không chuyển trạng thái giao dịch
// sang PAID và không gia hạn gói; nhân viên phải xác minh tiền về trước.