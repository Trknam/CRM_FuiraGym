"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.memberPortalRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const activity_1 = require("../services/activity");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const auth_1 = require("../validation/auth");
const member_payment_history_1 = require("../services/member-payment-history");
const membership_eligibility_1 = require("../services/membership-eligibility");
const sepay_reconciliation_1 = require("../services/sepay-reconciliation");
exports.memberPortalRoutes = (0, express_1.Router)();
async function resolveMember(userId) {
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: { memberId: true },
    });
    // Không dò hồ sơ bằng email/số điện thoại: liên kết phải rõ ràng để tránh lộ dữ liệu hội viên khác.
    if (!user?.memberId)
        return null;
    return prisma_1.prisma.member.findUnique({ where: { id: user.memberId } });
}
async function loadPortalData(memberId, section, userId) {
    const now = new Date();
    const includeMemberships = ["overview", "membership", "payments"].includes(section);
    const includeCheckIns = ["overview", "check-ins"].includes(section);
    const includePayments = section === "payments";
    const includeWorkoutPlans = section === "schedule";
    const includeTrainer = section === "trainer" || section === "schedule";
    const member = await prisma_1.prisma.member.findUnique({
        where: { id: memberId },
        include: {
            memberships: includeMemberships ? {
                orderBy: [{ status: "asc" }, { endDate: "desc" }],
                include: { package: true, payments: { select: { amount: true, status: true } } },
            } : false,
            checkIns: includeCheckIns ? { orderBy: { checkedInAt: "desc" } } : false,
            payments: includePayments ? { orderBy: { createdAt: "desc" }, include: { membership: { include: { package: true } } } } : false,
            workoutPlans: includeWorkoutPlans ? {
                orderBy: { createdAt: "desc" },
                take: 10,
                include: {
                    days: {
                        orderBy: { dayNumber: "asc" },
                        include: {
                            exercises: {
                                orderBy: { sortOrder: "asc" },
                                include: { exercise: { include: { media: { where: { rightsStatus: { in: ["DECLARED", "VERIFIED"] } }, orderBy: [{ type: "asc" }, { sortOrder: "asc" }] } } } },
                            },
                        },
                    },
                },
            } : false,
            branch: { select: { id: true, name: true, phone: true, email: true, address: true } },
        },
    });
    if (!member)
        return null;
    const memberships = (member.memberships ?? []).map((item) => ({
        ...item,
        operationalStatus: (0, membership_eligibility_1.getMembershipOperationalStatus)(item),
    }));
    const activeMembership = memberships.find((item) => (0, membership_eligibility_1.isMembershipEligibleForCheckIn)(item, now)) ??
        [...memberships].sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0] ??
        null;
    // Không đoán tên gói khi hóa đơn cũ thiếu membershipId và không khớp duy nhất.
    const payments = (member.payments ?? []).map((payment) => ({
        ...payment,
        packageName: (0, member_payment_history_1.resolvePaymentPackageName)(payment, memberships),
        paymentCode: (0, member_payment_history_1.extractPaymentCode)(payment.note),
    }));
    const trainerAssignment = includeTrainer ? await prisma_1.prisma.trainerAssignment.findFirst({
        where: { memberId: member.id, branchId: member.branchId, status: "ACTIVE" },
        orderBy: { startedAt: "desc" },
        include: {
            trainer: { select: { id: true, fullName: true, phone: true, email: true, specialty: true, bio: true, hourlyRate: true } },
            assignedBy: { select: { fullName: true } },
        },
    }) : null;
    const trainerSessions = includeTrainer ? await prisma_1.prisma.trainerSession.findMany({
        where: { memberId: member.id, branchId: member.branchId, scheduledStart: { gte: now }, status: "SCHEDULED" },
        orderBy: { scheduledStart: "asc" },
        take: 10,
        include: { trainer: { select: { id: true, fullName: true, phone: true } }, workoutPlan: { select: { id: true, goal: true } } },
    }) : [];
    const previousTrainerSessions = includeTrainer ? await prisma_1.prisma.trainerSession.findMany({
        where: { memberId: member.id, branchId: member.branchId, scheduledStart: { lt: now } },
        orderBy: { scheduledStart: "desc" },
        take: 5,
        include: { trainer: { select: { id: true, fullName: true, phone: true } }, workoutPlan: { select: { id: true, goal: true } } },
    }) : [];
    const exercises = section === "exercises" ? await prisma_1.prisma.exercise.findMany({
        where: { isActive: true },
        orderBy: [{ muscle: "asc" }, { name: "asc" }],
        select: {
            id: true,
            name: true,
            muscle: true,
            equipment: true,
            level: true,
            description: true,
            instructions: true,
            safetyNotes: true,
            media: {
                where: { rightsStatus: { in: ["DECLARED", "VERIFIED"] } },
                orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
                select: {
                    id: true,
                    type: true,
                    url: true,
                    originalName: true,
                    mimeType: true,
                    fileSize: true,
                    sortOrder: true,
                    sourceType: true,
                    rightsStatus: true,
                    sourceName: true,
                    sourceUrl: true,
                    licenseName: true,
                    licenseUrl: true,
                    attribution: true,
                    verifiedAt: true,
                },
            },
        },
    }) : [];
    const [availablePackages, consultationRequests] = section === "membership" ? await Promise.all([
        prisma_1.prisma.gymPackage.findMany({
            where: { branchId: member.branchId, status: "ACTIVE" },
            orderBy: [{ price: "asc" }, { durationDays: "asc" }],
            select: { id: true, name: true, durationDays: true, price: true, description: true },
        }),
        prisma_1.prisma.crmActivity.findMany({
            where: {
                memberId: member.id,
                createdById: userId,
                type: "CONSULTATION",
                note: { startsWith: "Yêu cầu tư vấn gói tập:" },
            },
            orderBy: { createdAt: "desc" },
            take: 10,
            include: { assignedTo: { select: { fullName: true } } },
        }),
    ]) : [[], []];
    return {
        member: {
            id: member.id,
            memberCode: member.memberCode,
            qrCode: member.qrCode,
            fullName: member.fullName,
            phone: member.phone,
            email: member.email,
            smsNotificationConsent: member.smsNotificationConsent,
            dateOfBirth: member.dateOfBirth,
            address: member.address,
            status: member.status,
            joinedAt: member.joinedAt,
            branch: member.branch,
        },
        membership: activeMembership,
        memberships,
        checkIns: member.checkIns ?? [],
        payments,
        workoutPlans: member.workoutPlans ?? [],
        trainers: trainerAssignment ? [trainerAssignment.trainer] : [],
        trainerAssignment,
        trainerSessions: [...trainerSessions, ...previousTrainerSessions],
        exercises,
        availablePackages: availablePackages.map((item) => ({ ...item, price: Number(item.price) })),
        consultationRequests: consultationRequests.map((item) => ({
            id: item.id,
            packageName: item.note?.slice("Yêu cầu tư vấn gói tập:".length).split(".")[0]?.trim() ?? "Gói tập",
            status: item.status === "DONE" ? "Đã xử lý" : "Chưa xử lý",
            assignedTo: item.assignedTo?.fullName ?? "Đang phân công",
            createdAt: item.createdAt,
            note: item.note ?? "",
        })),
    };
}
exports.memberPortalRoutes.get("/", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const allowedSections = new Set(["overview", "membership", "profile", "trainer", "notifications", "check-ins", "payments", "ai-workout", "schedule", "exercises"]);
        const requestedSection = String(req.query.section ?? "overview");
        const section = allowedSections.has(requestedSection) ? requestedSection : "overview";
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Tài khoản chưa được liên kết với hồ sơ hội viên." });
        const data = await loadPortalData(member.id, section, user.id);
        if (!data)
            return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
        // Trang tổng quan hiển thị số thông báo chưa đọc, vì vậy cũng cần tải
        // danh sách thông báo ở section overview.
        const notifications = ["overview", "notifications"].includes(section) ? await prisma_1.prisma.notification.findMany({
            where: { userId: user.id, type: { not: "AUDIT" } },
            orderBy: { createdAt: "desc" },
            take: 20,
        }) : [];
        data.notifications = notifications;
        return res.json({ data });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] load failed", error);
        return res.status(500).json({ message: "Không thể tải trang hội viên." });
    }
});
exports.memberPortalRoutes.post("/consultations", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Tài khoản chưa được liên kết với hồ sơ hội viên." });
        const packageId = String(req.body?.packageId ?? "").trim();
        const message = String(req.body?.message ?? "").trim();
        if (!packageId)
            return res.status(400).json({ message: "Vui lòng chọn gói tập muốn tư vấn." });
        if (message.length > 500)
            return res.status(400).json({ message: "Nội dung tư vấn không được vượt quá 500 ký tự." });
        const gymPackage = await prisma_1.prisma.gymPackage.findFirst({
            where: { id: packageId, branchId: member.branchId, status: "ACTIVE" },
            select: { id: true, name: true },
        });
        if (!gymPackage)
            return res.status(404).json({ message: "Gói tập không còn được mở bán. Vui lòng tải lại danh sách." });
        const notePrefix = `Yêu cầu tư vấn gói tập: ${gymPackage.name}.`;
        const existing = await prisma_1.prisma.crmActivity.findFirst({
            where: { memberId: member.id, createdById: user.id, type: "CONSULTATION", status: "PENDING", note: { startsWith: notePrefix } },
            select: { id: true },
        });
        if (existing)
            return res.status(409).json({ message: "Bạn đã có yêu cầu tư vấn gói này đang chờ Staff xử lý." });
        let assignees = await prisma_1.prisma.user.findMany({
            where: { role: "STAFF", isActive: true, approvalStatus: "ACTIVE", userBranches: { some: { branchId: member.branchId } } },
            select: { id: true, fullName: true },
            orderBy: { createdAt: "asc" },
        });
        // Cơ sở chỉ có một địa điểm: nếu tài khoản Staff chưa được gắn bản ghi
        // userBranches, vẫn giao yêu cầu cho Staff đang hoạt động trước Admin.
        if (!assignees.length) {
            assignees = await prisma_1.prisma.user.findMany({
                where: { role: "STAFF", isActive: true, approvalStatus: "ACTIVE" },
                select: { id: true, fullName: true },
                orderBy: { createdAt: "asc" },
            });
        }
        if (!assignees.length) {
            assignees = await prisma_1.prisma.user.findMany({
                where: { role: "SUPER_ADMIN", isActive: true, approvalStatus: "ACTIVE" },
                select: { id: true, fullName: true },
                orderBy: { createdAt: "asc" },
            });
        }
        const assignee = assignees[0];
        if (!assignee)
            return res.status(503).json({ message: "Hiện chưa có nhân viên đang hoạt động để tiếp nhận yêu cầu. Vui lòng thử lại sau." });
        const note = `${notePrefix}${message ? ` Nội dung: ${message}` : " Hội viên đề nghị được liên hệ tư vấn."}`;
        const activity = await prisma_1.prisma.$transaction(async (tx) => {
            const createdActivity = await tx.crmActivity.create({
                data: {
                    branchId: member.branchId,
                    memberId: member.id,
                    createdById: user.id,
                    assignedToId: assignee.id,
                    type: "CONSULTATION",
                    note,
                    priority: "NORMAL",
                    nextAction: "Liên hệ hội viên qua Web Chat để tư vấn và xác nhận gói tập.",
                    status: "PENDING",
                },
                select: { id: true, createdAt: true },
            });
            const conversation = await tx.supportConversation.create({
                data: {
                    branchId: member.branchId,
                    memberId: member.id,
                    createdById: user.id,
                    assignedToId: assignee.id,
                    crmActivityId: createdActivity.id,
                    subject: `Tư vấn gói tập: ${gymPackage.name}`,
                    category: "PACKAGE",
                    status: "OPEN",
                    messages: { create: { senderId: user.id, body: message || `Tôi muốn được tư vấn gói ${gymPackage.name}.` } },
                },
                select: { id: true },
            });
            return { ...createdActivity, conversationId: conversation.id };
        });
        try {
            await prisma_1.prisma.notification.create({
                data: {
                    userId: assignee.id,
                    type: "MEMBER_PACKAGE_CONSULTATION",
                    title: "Yêu cầu tư vấn gói tập mới",
                    message: `${member.fullName} (${member.phone}) muốn được tư vấn gói ${gymPackage.name}. Mở Web Chat để trao đổi.`,
                    entity: "support",
                    entityId: activity.conversationId,
                },
            });
        }
        catch (notificationError) {
            console.error("[member-portal] consultation notification failed", notificationError);
        }
        await (0, activity_1.recordActivity)({ req, action: "đã gửi yêu cầu tư vấn gói tập", entity: "crm", entityId: activity.id, targetName: member.fullName, branchId: member.branchId, details: gymPackage.name, notify: false });
        return res.status(201).json({ data: { id: activity.id, conversationId: activity.conversationId, packageName: gymPackage.name, status: "Chưa xử lý", assignedTo: assignee.fullName, createdAt: activity.createdAt }, message: "Đã gửi yêu cầu. Nhân viên phụ trách sẽ trao đổi với bạn qua Web Chat." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] consultation request failed", error);
        return res.status(500).json({ message: "Không thể gửi yêu cầu tư vấn. Vui lòng thử lại." });
    }
});
exports.memberPortalRoutes.patch("/profile", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Tài khoản chưa được liên kết với hồ sơ hội viên." });
        const fullName = String(req.body?.fullName ?? member.fullName).trim();
        const phone = (0, auth_1.normalizePhone)(String(req.body?.phone ?? member.phone));
        const email = req.body?.email === undefined ? member.email : String(req.body.email ?? "").trim().toLowerCase() || null;
        const hasAddress = Object.prototype.hasOwnProperty.call(req.body ?? {}, "address");
        const address = hasAddress ? String(req.body.address ?? "").trim() || null : undefined;
        const hasDateOfBirth = Object.prototype.hasOwnProperty.call(req.body ?? {}, "dateOfBirth");
        const dateOfBirth = !hasDateOfBirth ? undefined : String(req.body.dateOfBirth ?? "").trim() ? (0, auth_1.parseDateOnly)(String(req.body.dateOfBirth)) : null;
        const hasSmsConsent = Object.prototype.hasOwnProperty.call(req.body ?? {}, "smsNotificationConsent");
        if (hasSmsConsent && typeof req.body.smsNotificationConsent !== "boolean") {
            return res.status(400).json({ message: "Lựa chọn nhận thông báo SMS không hợp lệ." });
        }
        if (!fullName || !(0, auth_1.isVietnamPhone)(phone))
            return res.status(400).json({ message: "Họ tên và số điện thoại hợp lệ là bắt buộc." });
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email không hợp lệ." });
        if (hasDateOfBirth && req.body.dateOfBirth && !dateOfBirth)
            return res.status(400).json({ message: "Ngày sinh không hợp lệ." });
        if (dateOfBirth && dateOfBirth > new Date())
            return res.status(400).json({ message: "Ngày sinh không thể ở tương lai." });
        await prisma_1.prisma.$transaction(async (tx) => {
            // Kiểm tra trùng trong cùng transaction để tránh hai yêu cầu đồng thời cùng vượt qua kiểm tra.
            const otherUsers = await tx.user.findMany({
                where: { id: { not: user.id } },
                select: { phone: true, email: true },
            });
            const duplicateUser = otherUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) ||
                (email && item.email?.trim().toLowerCase() === email));
            if (duplicateUser) {
                throw Object.assign(new Error("Email hoặc số điện thoại đã được sử dụng."), { code: "MEMBER_PROFILE_USER_CONFLICT" });
            }
            const otherMembers = await tx.member.findMany({
                where: { id: { not: member.id }, branchId: member.branchId },
                select: { phone: true },
            });
            if (otherMembers.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone)) {
                throw Object.assign(new Error("Số điện thoại đã thuộc hồ sơ hội viên khác."), { code: "MEMBER_PROFILE_PHONE_CONFLICT" });
            }
            await tx.member.update({
                where: { id: member.id },
                data: {
                    fullName,
                    phone,
                    email,
                    ...(address === undefined ? {} : { address }),
                    ...(dateOfBirth === undefined ? {} : { dateOfBirth }),
                    ...(hasSmsConsent ? { smsNotificationConsent: req.body.smsNotificationConsent } : {}),
                },
            });
            await tx.user.update({ where: { id: user.id }, data: { fullName, phone, email } });
        }, { isolationLevel: "Serializable" });
        try {
            await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.members(member.branchId));
        }
        catch (cacheError) {
            console.error("[member-portal] cache invalidation failed after profile update", cacheError);
        }
        try {
            await (0, activity_1.recordActivity)({
                req,
                action: "đã tự cập nhật hồ sơ hội viên",
                entity: "member",
                entityId: member.id,
                targetName: fullName,
                branchId: member.branchId,
                details: "Cập nhật thông tin cá nhân từ Member portal.",
            });
        }
        catch (activityError) {
            console.error("[member-portal] activity log failed after profile update", activityError);
        }
        return res.json({ message: "Đã cập nhật thông tin cá nhân." });
    }
    catch (error) {
        const errorCode = error && typeof error === "object" && "code" in error
            ? error.code
            : undefined;
        if (errorCode === "MEMBER_PROFILE_USER_CONFLICT" || errorCode === "P2002") {
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng." });
        }
        if (errorCode === "MEMBER_PROFILE_PHONE_CONFLICT") {
            return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên khác." });
        }
        if (errorCode === "P2034") {
            return res.status(409).json({ message: "Thông tin hội viên vừa được thay đổi đồng thời. Vui lòng tải lại và thử lại." });
        }
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] profile update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật thông tin cá nhân." });
    }
});
// Hội viên có thể mở lại QR cho mọi khoản chuyển khoản đang chờ, không tạo khoản thu mới.
exports.memberPortalRoutes.post("/payments/:paymentId/checkout", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
        const paymentId = String(req.params.paymentId ?? "").trim();
        let payment = await prisma_1.prisma.payment.findFirst({
            where: { id: paymentId, memberId: member.id, branchId: member.branchId },
            include: { membership: { include: { package: true } } },
        });
        if (!payment)
            return res.status(404).json({ message: "Không tìm thấy khoản thanh toán của hội viên." });
        if (payment.status !== "PENDING")
            return res.status(409).json({ message: "Khoản thanh toán này không còn ở trạng thái chờ thanh toán." });
        if (payment.method !== "BANK_TRANSFER")
            return res.status(409).json({ message: "Khoản thanh toán này không sử dụng phương thức chuyển khoản." });
        if (payment.expiresAt && payment.expiresAt <= new Date())
            return res.status(409).json({ message: "Yêu cầu thanh toán đã hết hạn. Vui lòng liên hệ nhân viên để được hỗ trợ." });
        let addInfo = payment.note?.match(/SEPAY_CODE:([A-Z0-9]+)/i)?.[1] ?? "";
        if (!addInfo) {
            addInfo = (0, sepay_reconciliation_1.createSePayPaymentCode)();
            const previousNote = payment.note?.trim();
            const nextNote = [previousNote, `SEPAY_CODE:${addInfo}`].filter(Boolean).join("|");
            const updated = await prisma_1.prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    memberId: member.id,
                    branchId: member.branchId,
                    status: "PENDING",
                    method: "BANK_TRANSFER",
                    note: payment.note,
                },
                data: { note: nextNote },
            });
            if (updated.count !== 1) {
                payment = await prisma_1.prisma.payment.findFirst({
                    where: { id: payment.id, memberId: member.id, branchId: member.branchId, status: "PENDING", method: "BANK_TRANSFER" },
                    include: { membership: { include: { package: true } } },
                });
                if (!payment)
                    return res.status(409).json({ message: "Khoản thanh toán vừa thay đổi. Vui lòng tải lại trang." });
                addInfo = payment.note?.match(/SEPAY_CODE:([A-Z0-9]+)/i)?.[1] ?? "";
                if (!addInfo)
                    return res.status(409).json({ message: "Không thể tạo mã đối soát cho khoản thanh toán. Vui lòng thử lại." });
            }
        }
        const branchSettings = await prisma_1.prisma.gymSetting.findMany({
            where: {
                branchId: member.branchId,
                name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] },
            },
        });
        const settings = new Map(branchSettings.map((item) => [item.name, item.value]));
        const bankId = String(settings.get("PAYMENT_BANK_ID") ?? "").trim();
        const accountNo = String(settings.get("PAYMENT_ACCOUNT_NO") ?? "").trim();
        const accountName = String(settings.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
        if (!bankId || !accountNo || !accountName)
            return res.status(503).json({ message: "Trung tâm chưa cấu hình đầy đủ tài khoản nhận tiền." });
        await (0, sepay_reconciliation_1.assertSePayReceivingAccount)(accountNo, bankId, accountName);
        const normalizedBankId = (0, sepay_reconciliation_1.normalizeVietQrBankId)(bankId);
        const amount = Number(payment.amount);
        // Hóa đơn cũ giữ nguyên nội dung đã phát hành; hóa đơn mới dùng tiền tố SEVQR.
        const transferContent = (0, sepay_reconciliation_1.formatSePayTransferContent)(addInfo, payment.note?.includes("SEPAY_PREFIX:SEVQR"));
        return res.json({
            data: {
                paymentId: payment.id,
                amount,
                packageName: payment.membership?.package?.name ?? "Thanh toán gói tập",
                expiresAt: payment.expiresAt,
                bankId: normalizedBankId,
                accountNo,
                accountName,
                addInfo: transferContent,
                qrUrl: (0, sepay_reconciliation_1.createVietQrUrl)(normalizedBankId, accountNo, accountName, amount, transferContent),
                status: payment.status,
                message: "Đây là khoản thanh toán đang chờ. Quét mã QR để chuyển khoản, sau đó kiểm tra giao dịch qua SePay.",
            },
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] payment checkout failed", error);
        return res.status(500).json({ message: "Không thể mở thông tin thanh toán." });
    }
});
exports.memberPortalRoutes.post("/payments/:paymentId/check", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
        const paymentId = String(req.params.paymentId ?? "").trim();
        const payment = await prisma_1.prisma.payment.findFirst({
            where: { id: paymentId, memberId: member.id, branchId: member.branchId, method: "BANK_TRANSFER", note: { contains: "SEPAY_CODE:" } },
            select: { id: true, status: true },
        });
        if (!payment)
            return res.status(404).json({ message: "Không tìm thấy khoản chuyển khoản của hội viên." });
        if (payment.status === "PAID")
            return res.json({ data: { status: "PAID" }, message: "Khoản thanh toán đã được ghi nhận." });
        if (payment.status !== "PENDING")
            return res.status(409).json({ message: "Khoản thanh toán không còn ở trạng thái chờ." });
        const result = await (0, sepay_reconciliation_1.reconcileSePayPayment)(payment.id, [member.branchId]);
        return res.json({
            data: { status: result.status },
            message: result.status === "PAID"
                ? "SePay đã xác nhận tiền về. Thanh toán đã được cập nhật."
                : result.status === "EXPIRED"
                    ? "Yêu cầu đã hết hạn. Nếu đã chuyển tiền, vui lòng liên hệ nhân viên để đối soát thủ công."
                    : "manualReview" in result && result.manualReview
                        ? result.message
                        : "Chưa tìm thấy giao dịch khớp. Vui lòng kiểm tra nội dung chuyển khoản và thử lại sau.",
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] payment check failed", error);
        return res.status(500).json({ message: "Không thể kiểm tra thanh toán SePay." });
    }
});
exports.memberPortalRoutes.post("/renewal", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Tài khoản chưa được liên kết với hồ sơ hội viên." });
        const membership = await prisma_1.prisma.membership.findFirst({
            where: { memberId: member.id, status: { in: ["ACTIVE", "EXPIRED"] } },
            orderBy: { endDate: "desc" },
            include: { package: true },
        });
        if (!membership)
            return res.status(404).json({ message: "Hội viên chưa có gói tập để gia hạn." });
        const existingPending = await prisma_1.prisma.payment.findFirst({
            where: {
                memberId: member.id,
                membershipId: membership.id,
                status: "PENDING",
                note: { startsWith: "RENEWAL:" },
            },
            orderBy: { createdAt: "desc" },
        });
        const branchSettings = await prisma_1.prisma.gymSetting.findMany({
            where: {
                branchId: member.branchId,
                name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] },
            },
        });
        const settings = new Map(branchSettings.map((item) => [item.name, item.value]));
        const bankId = String(settings.get("PAYMENT_BANK_ID") ?? "").trim();
        const accountNo = String(settings.get("PAYMENT_ACCOUNT_NO") ?? "").trim();
        const accountName = String(settings.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
        if (!bankId || !accountNo || !accountName) {
            return res.status(503).json({ message: "Chưa cấu hình đầy đủ tài khoản nhận tiền. Vui lòng liên hệ trung tâm trước khi đăng ký gia hạn." });
        }
        await (0, sepay_reconciliation_1.assertSePayReceivingAccount)(accountNo, bankId, accountName);
        const normalizedBankId = (0, sepay_reconciliation_1.normalizeVietQrBankId)(bankId);
        let addInfo = "";
        let payment = existingPending;
        if (payment?.expiresAt && payment.expiresAt <= new Date()) {
            await prisma_1.prisma.payment.updateMany({
                // Giữ phạm vi sở hữu hội viên/cơ sở ngay cả ở câu UPDATE có điều kiện,
                // không chỉ dựa vào lần SELECT trước đó.
                where: {
                    id: payment.id,
                    memberId: member.id,
                    branchId: member.branchId,
                    status: "PENDING",
                },
                data: { status: "CANCELLED" },
            });
            payment = null;
        }
        if (payment && !payment.note?.includes("SEPAY_CODE:")) {
            return res.status(409).json({ message: "Đang có yêu cầu gia hạn cũ chưa có mã đối soát SePay. Vui lòng nhờ nhân viên kiểm tra giao dịch trước khi tạo yêu cầu mới." });
        }
        if (payment) {
            addInfo = payment.note?.match(/SEPAY_CODE:([A-Z0-9]+)/i)?.[1] ?? "";
            const transferContent = (0, sepay_reconciliation_1.formatSePayTransferContent)(addInfo, payment.note?.includes("SEPAY_PREFIX:SEVQR"));
            return res.json({
                data: {
                    paymentId: payment.id,
                    amount: Number(payment.amount),
                    packageName: membership.package.name,
                    expiresAt: payment.expiresAt,
                    bankId: normalizedBankId,
                    accountNo,
                    accountName,
                    addInfo: transferContent,
                    qrUrl: (0, sepay_reconciliation_1.createVietQrUrl)(normalizedBankId, accountNo, accountName, Number(payment.amount), transferContent),
                    message: "Đã có yêu cầu gia hạn đang chờ thanh toán.",
                },
            });
        }
        // Cho hội viên đủ thời gian hoàn tất chuyển khoản và để nhân viên đối soát.
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        addInfo = (0, sepay_reconciliation_1.createSePayPaymentCode)();
        payment = await prisma_1.prisma.$transaction(async (tx) => {
            // Recheck inside a serializable transaction: two rapid clicks/tabs must
            // not create parallel renewal invoices for the same membership.
            const pending = await tx.payment.findFirst({
                where: {
                    memberId: member.id,
                    branchId: member.branchId,
                    membershipId: membership.id,
                    status: "PENDING",
                    note: { startsWith: `RENEWAL:${membership.id}|` },
                },
                orderBy: { createdAt: "desc" },
            });
            if (pending)
                return pending;
            return tx.payment.create({
                data: {
                    branchId: member.branchId,
                    memberId: member.id,
                    membershipId: membership.id,
                    amount: membership.package.price,
                    method: "BANK_TRANSFER",
                    status: "PENDING",
                    expiresAt,
                    note: "RENEWAL:" + membership.id + "|SEPAY_CODE:" + addInfo + "|SEPAY_PREFIX:SEVQR",
                },
            });
        }, { isolationLevel: "Serializable" });
        // Another request may have won the race and created the invoice while this
        // request was verifying the receiving account. Always return its own code.
        addInfo = payment.note?.match(/SEPAY_CODE:([A-Z0-9]+)/i)?.[1] ?? addInfo;
        // Payment đã commit; các tác vụ phụ không được làm yêu cầu gia hạn thất bại.
        try {
            await (0, activity_1.recordActivity)({
                req,
                action: "đã tạo yêu cầu gia hạn gói tập",
                entity: "payment",
                entityId: payment.id,
                targetName: member.fullName,
                branchId: member.branchId,
                details: "Yêu cầu gia hạn đang chờ nhân viên xác minh thanh toán.",
            });
        }
        catch (activityError) {
            console.error("[member-portal] renewal activity log failed after payment creation", activityError);
        }
        try {
            const paymentReviewers = await prisma_1.prisma.user.findMany({
                where: { role: { in: ["SUPER_ADMIN", "STAFF"] }, isActive: true, approvalStatus: "ACTIVE" },
                select: { id: true },
            });
            if (paymentReviewers.length) {
                await prisma_1.prisma.notification.createMany({
                    data: paymentReviewers.map((reviewer) => ({
                        userId: reviewer.id,
                        type: "MEMBER_RENEWAL_REQUEST",
                        title: "Hội viên đăng ký gia hạn",
                        message: member.fullName + " vừa đăng ký gia hạn gói " + membership.package.name + ".",
                        entity: "payment",
                        entityId: payment.id,
                    })),
                });
            }
        }
        catch (notificationError) {
            console.error("[member-portal] renewal reviewer notification failed after payment creation", notificationError);
        }
        const transferContent = (0, sepay_reconciliation_1.formatSePayTransferContent)(addInfo);
        return res.status(201).json({
            data: {
                paymentId: payment.id,
                amount: Number(payment.amount),
                packageName: membership.package.name,
                expiresAt: payment.expiresAt ?? expiresAt,
                bankId: normalizedBankId,
                accountNo,
                accountName,
                addInfo: transferContent,
                qrUrl: (0, sepay_reconciliation_1.createVietQrUrl)(normalizedBankId, accountNo, accountName, Number(payment.amount), transferContent),
                message: accountNo
                    ? "Yêu cầu đã tạo. Vui lòng chuyển khoản theo mã QR và chờ nhân viên xác nhận."
                    : "Yêu cầu gia hạn đã tạo. Trung tâm sẽ liên hệ để xác nhận thanh toán.",
            },
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034") {
            return res.status(409).json({ message: "Yêu cầu gia hạn vừa được tạo ở một thao tác khác. Vui lòng tải lại để sử dụng hóa đơn hiện có." });
        }
        console.error("[member-portal] renewal failed", error);
        return res.status(500).json({ message: "Không thể tạo yêu cầu gia hạn." });
    }
});
exports.memberPortalRoutes.post("/renewal/:paymentId/check", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
        const paymentId = String(req.params.paymentId ?? "").trim();
        const payment = await prisma_1.prisma.payment.findFirst({
            where: { id: paymentId, memberId: member.id, branchId: member.branchId, note: { contains: "SEPAY_CODE:" } },
            select: { id: true },
        });
        if (!payment)
            return res.status(404).json({ message: "Không tìm thấy yêu cầu thanh toán của hội viên." });
        const result = await (0, sepay_reconciliation_1.reconcileSePayPayment)(payment.id, [member.branchId]);
        return res.json({
            data: { status: result.status },
            message: result.status === "PAID"
                ? "SePay đã xác nhận tiền về. Gói tập đã được cập nhật."
                : result.status === "EXPIRED"
                    ? "Yêu cầu đã hết hạn. Nếu đã chuyển tiền, vui lòng liên hệ nhân viên để đối soát thủ công."
                    : "Chưa tìm thấy giao dịch khớp. Vui lòng kiểm tra nội dung chuyển khoản và thử lại sau.",
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[member-portal] SePay renewal check failed", error);
        return res.status(500).json({ message: "Không thể kiểm tra thanh toán SePay." });
    }
});
