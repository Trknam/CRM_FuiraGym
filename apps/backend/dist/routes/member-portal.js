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
exports.memberPortalRoutes = (0, express_1.Router)();
function qrUrl(bankId, accountNo, accountName, amount, addInfo) {
    const params = new URLSearchParams({
        amount: String(Math.round(amount)),
        addInfo: addInfo.slice(0, 25),
        accountName,
    });
    return ("https://img.vietqr.io/image/" +
        encodeURIComponent(bankId) +
        "-" +
        encodeURIComponent(accountNo) +
        "-compact2.png?" +
        params.toString());
}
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
async function loadPortalData(memberId) {
    const now = new Date();
    const member = await prisma_1.prisma.member.findUnique({
        where: { id: memberId },
        include: {
            memberships: {
                orderBy: [{ status: "asc" }, { endDate: "desc" }],
                include: { package: true },
            },
            checkIns: { orderBy: { checkedInAt: "desc" } },
            payments: { orderBy: { createdAt: "desc" }, include: { membership: { include: { package: true } } } },
            workoutPlans: {
                orderBy: { createdAt: "desc" },
                take: 10,
                include: {
                    days: {
                        orderBy: { dayNumber: "asc" },
                        include: {
                            exercises: {
                                orderBy: { sortOrder: "asc" },
                                include: { exercise: { include: { media: { orderBy: [{ type: "asc" }, { sortOrder: "asc" }] } } } },
                            },
                        },
                    },
                },
            },
            branch: { select: { id: true, name: true, phone: true, email: true, address: true } },
        },
    });
    if (!member)
        return null;
    const activeMembership = member.memberships.find((item) => item.status === "ACTIVE" && item.endDate >= now) ??
        [...member.memberships].sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0] ??
        null;
    const trainers = await prisma_1.prisma.trainer.findMany({
        where: { branchId: member.branchId, isActive: true },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, phone: true, email: true, specialty: true, bio: true },
        take: 20,
    });
    const exercises = await prisma_1.prisma.exercise.findMany({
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
                orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
                select: { id: true, type: true, url: true, originalName: true, mimeType: true, fileSize: true, sortOrder: true },
            },
        },
        take: 100,
    });
    return {
        member: {
            id: member.id,
            memberCode: member.memberCode,
            fullName: member.fullName,
            phone: member.phone,
            email: member.email,
            dateOfBirth: member.dateOfBirth,
            address: member.address,
            status: member.status,
            joinedAt: member.joinedAt,
            branch: member.branch,
        },
        membership: activeMembership,
        memberships: member.memberships,
        checkIns: member.checkIns,
        payments: member.payments,
        workoutPlans: member.workoutPlans,
        trainers,
        exercises,
    };
}
exports.memberPortalRoutes.get("/", async (req, res) => {
    try {
        const user = await (0, authorization_1.requireRole)(req, "MEMBER");
        const member = await resolveMember(user.id);
        if (!member)
            return res.status(404).json({ message: "Tài khoản chưa được liên kết với hồ sơ hội viên." });
        const data = await loadPortalData(member.id);
        if (!data)
            return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
        const notifications = await prisma_1.prisma.notification.findMany({
            where: { userId: user.id, type: { not: "AUDIT" } },
            orderBy: { createdAt: "desc" },
            take: 20,
        });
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
        const addInfo = ("FU" + member.memberCode + " GIA HAN").slice(0, 25);
        let payment = existingPending;
        if (payment?.expiresAt && payment.expiresAt <= new Date()) {
            await prisma_1.prisma.payment.updateMany({
                where: { id: payment.id, status: "PENDING" },
                data: { status: "CANCELLED" },
            });
            payment = null;
        }
        if (payment) {
            return res.json({
                data: {
                    paymentId: payment.id,
                    amount: Number(payment.amount),
                    packageName: membership.package.name,
                    expiresAt: payment.expiresAt,
                    bankId,
                    accountNo,
                    accountName,
                    addInfo,
                    qrUrl: qrUrl(bankId, accountNo, accountName, Number(payment.amount), addInfo),
                    message: "Đã có yêu cầu gia hạn đang chờ thanh toán.",
                },
            });
        }
        // Cho hội viên đủ thời gian hoàn tất chuyển khoản và để nhân viên đối soát.
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        payment = await prisma_1.prisma.payment.create({
            data: {
                branchId: member.branchId,
                memberId: member.id,
                membershipId: membership.id,
                amount: membership.package.price,
                method: "BANK_TRANSFER",
                status: "PENDING",
                expiresAt,
                note: "RENEWAL:" + membership.id,
            },
        });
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
        return res.status(201).json({
            data: {
                paymentId: payment.id,
                amount: Number(payment.amount),
                packageName: membership.package.name,
                expiresAt,
                bankId,
                accountNo,
                accountName,
                addInfo,
                qrUrl: accountNo
                    ? qrUrl(bankId, accountNo, accountName, Number(payment.amount), addInfo)
                    : null,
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
        console.error("[member-portal] renewal failed", error);
        return res.status(500).json({ message: "Không thể tạo yêu cầu gia hạn." });
    }
});
