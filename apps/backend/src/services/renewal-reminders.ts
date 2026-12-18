import { prisma } from "../db/prisma";
import { sendMemberBrandedEmail } from "./email";
import { sendMemberSms } from "./sms";
import { createRenewalToken } from "./renewal-token";
import { env } from "../config/env";
import { getExpiredRenewalPaymentFilter } from "./renewal-expiry";
import { isMembershipEligibleForCheckIn } from "./membership-eligibility";

let renewalReminderJobInProgress = false;

export async function cancelExpiredRenewalPayments() {
  const now = new Date();
  const result = await prisma.payment.updateMany({
    where: getExpiredRenewalPaymentFilter(now),
    data: { status: "CANCELLED" },
  });
  return result.count;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\'/g, "&#039;");
}

function formatVietnamDate(value: Date) {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(value);
}

export async function sendRenewalReminders() {
  if (renewalReminderJobInProgress) return { scanned: 0, emailSent: 0, smsSent: 0, inAppCreated: 0 };
  renewalReminderJobInProgress = true;
  try {
  if (env.renewalSecret.length < 32) {
    console.warn("[renewal] reminder skipped: RENEWAL_SECRET must contain at least 32 characters");
    return { scanned: 0, emailSent: 0, smsSent: 0, inAppCreated: 0 };
  }

  const now = new Date();
  const until = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const memberships = await prisma.membership.findMany({
    where: { status: "ACTIVE", startDate: { lte: now }, endDate: { gt: now, lte: until }, member: { status: "ACTIVE" } },
    include: {
      member: { select: { fullName: true, email: true, phone: true, smsNotificationConsent: true, user: { select: { id: true } } } },
      package: { select: { name: true } },
      payments: { select: { amount: true, status: true } },
    },
  });

  let emailSent = 0;
  let smsSent = 0;
  let inAppCreated = 0;
  const eligibleMemberships = memberships.filter((membership) => isMembershipEligibleForCheckIn(membership, now));
  for (const membership of eligibleMemberships) {
    const memberName = membership.member.fullName;
    const packageName = membership.package.name;
    const endDate = formatVietnamDate(membership.endDate);
    const token = createRenewalToken(membership.id, membership.endDate);
    const renewalUrl = env.publicAppUrl.replace(/\/$/, "") + "/renewal?membership=" + encodeURIComponent(membership.id) + "&token=" + encodeURIComponent(token);

    if (membership.member.email && !membership.renewalEmailSentAt && process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()) {
      const sent = await sendMemberBrandedEmail(
        membership.member.email,
        memberName,
        "Nhắc gia hạn gói tập - FuiraGym",
        "<p>Gói <strong>" + escapeHtml(packageName) + "</strong> của anh/chị sẽ hết hạn vào <strong>" + endDate + "</strong>.</p>" +
          "<p>Anh/chị có thể chủ động gia hạn trực tuyến tại liên kết dưới đây:</p>" +
          "<p><a href=\"" + renewalUrl + "\" style=\"display:inline-block;padding:12px 20px;background:#111827;color:#fff;text-decoration:none;border-radius:8px;font-weight:600\">Xem và gia hạn gói tập</a></p>" +
          "<p>Cảm ơn anh/chị đã đồng hành cùng FuiraGym.</p>",
      );
      if (sent) {
        await prisma.membership.update({ where: { id: membership.id }, data: { renewalEmailSentAt: new Date(), renewalReminderSentAt: new Date() } });
        emailSent += 1;
      }
    }

    if (membership.member.phone && membership.member.smsNotificationConsent && !membership.renewalSmsSentAt && env.twilioAccountSid && env.twilioAuthToken && env.twilioFromNumber) {
      const message = "FuiraGym: Goi " + packageName + " cua ban se het han ngay " + endDate + ". Gia han tai: " + renewalUrl;
      const sent = await sendMemberSms(membership.member.phone, message);
      if (sent) {
        await prisma.membership.update({ where: { id: membership.id }, data: { renewalSmsSentAt: new Date(), renewalReminderSentAt: new Date() } });
        smsSent += 1;
      }
    }

    const userId = membership.member.user?.id;
    if (userId) {
      try {
      const existingNotification = await prisma.notification.findFirst({
        where: { userId, type: "MEMBERSHIP_EXPIRING", entity: "membership", entityId: membership.id },
        select: { id: true },
      });
      if (!existingNotification) {
        await prisma.notification.create({
          data: {
            userId,
            type: "MEMBERSHIP_EXPIRING",
            title: "Gói tập sắp hết hạn",
            message: "Gói " + packageName + " sẽ hết hạn vào " + endDate + ". Hãy gia hạn để tiếp tục tập luyện.",
            entity: "membership",
            entityId: membership.id,
          },
        });
        inAppCreated += 1;
      }
      } catch (notificationError) {
        console.error("[renewal] in-app notification failed", notificationError);
      }
    }
  }

  return { scanned: eligibleMemberships.length, emailSent, smsSent, inAppCreated };
  } finally {
    renewalReminderJobInProgress = false;
  }
}
