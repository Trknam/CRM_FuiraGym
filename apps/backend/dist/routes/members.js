"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.membersRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const authorization_1 = require("../auth/authorization");
const branches_1 = require("../api/branches");
const activity_1 = require("../services/activity");
const email_1 = require("../services/email");
const member_lifecycle_1 = require("../services/member-lifecycle");
const member_payment_history_1 = require("../services/member-payment-history");
const membership_eligibility_1 = require("../services/membership-eligibility");
const auth_1 = require("../validation/auth");
exports.membersRoutes = (0, express_1.Router)();
function mapMember(member) {
    const membership = member.status === "INACTIVE" ? undefined : member.memberships?.[0];
    const isWaitingForRenewal = member.status === "ACTIVE" &&
        membership?.status === "EXPIRED" &&
        membership.endDate < new Date() &&
        membership.endDate >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const operationalMembershipStatus = membership ? (0, membership_eligibility_1.getMembershipOperationalStatus)(membership) : "";
    const memberLabel = member.status === "ACTIVE"
        ? isWaitingForRenewal ? "Đang chờ cập nhật" : "Đang hoạt động"
        : member.status === "BLOCKED" ? "Bị khóa" : "Tạm nghỉ";
    return {
        id: member.id,
        memberCode: member.memberCode,
        name: member.fullName,
        phone: member.phone,
        email: member.email ?? "",
        dateOfBirth: member.dateOfBirth?.toISOString().slice(0, 10) ?? "",
        address: member.address ?? "",
        packageId: membership?.packageId ?? "",
        package: membership?.package?.name ?? "Chưa có gói",
        status: memberLabel,
        memberStatus: memberLabel,
        membershipStatus: isWaitingForRenewal ? "Đang chờ cập nhật"
            : operationalMembershipStatus === "PAYMENT_PENDING" ? "Chờ thanh toán"
                : operationalMembershipStatus === "MANUAL_ACTIVATION_REQUIRED" ? "Chờ kích hoạt"
                    : operationalMembershipStatus === "ACTIVE" ? "Đang hoạt động"
                        : operationalMembershipStatus === "EXPIRED" ? "Hết hạn"
                            : operationalMembershipStatus === "CANCELLED" ? "Đã hủy" : "",
        startDate: membership?.startDate?.toISOString().slice(0, 10) ?? "",
        endDate: membership?.endDate?.toISOString().slice(0, 10) ?? "",
        expiry: membership?.endDate?.toISOString().slice(0, 10) ?? "",
    };
}
const visibleMembershipWhere = {
    OR: [
        { status: { in: ["ACTIVE", "EXPIRED"] } },
        { status: "CANCELLED", note: { in: ["PAYMENT_PENDING", "MANUAL_ACTIVATION_REQUIRED"] } },
    ],
};
function memberStatus(value, fallback) {
    const text = String(value ?? "").trim().toUpperCase();
    if (text === "ĐANG HOẠT ĐỘNG" || text === "ACTIVE")
        return "ACTIVE";
    if (text === "TẠM NGHỈ" || text === "INACTIVE")
        return "INACTIVE";
    if (text === "BỊ KHÓA" || text === "BLOCKED")
        return "BLOCKED";
    return fallback;
}
function membershipStatus(value, fallback) {
    const text = String(value ?? "").trim().toUpperCase();
    if (text === "ĐANG HOẠT ĐỘNG" || text === "ACTIVE")
        return "ACTIVE";
    if (text === "HẾT HẠN" || text === "EXPIRED")
        return "EXPIRED";
    if (text === "ĐÃ HỦY" || text === "CANCELLED")
        return "CANCELLED";
    return fallback;
}
function parseDate(value, fallback) {
    if (value === undefined || value === null || String(value).trim() === "")
        return fallback ?? null;
    // Chỉ nhận ngày dạng YYYY-MM-DD; không để JavaScript tự diễn giải các định dạng mơ hồ.
    return (0, auth_1.parseDateOnly)(String(value).trim());
}
function isPrismaUniqueError(error) {
    return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}
function isPrismaSerializationError(error) {
    return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2034");
}
async function invalidate(branchId) {
    try {
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.members(branchId));
    }
    catch (error) {
        console.error("[members] cache invalidation failed", error);
    }
}
async function safeRecordActivity(input) {
    try {
        await (0, activity_1.recordActivity)(input);
    }
    catch (error) {
        console.error("[members] activity log failed after committed change", error);
    }
}
async function syncExpiredMemberships(branchId) {
    const now = new Date();
    const [expired, restored] = await Promise.all([
        prisma_1.prisma.membership.updateMany({
            where: {
                member: { branchId },
                status: "ACTIVE",
                endDate: { lt: now },
            },
            data: { status: "EXPIRED" },
        }),
        prisma_1.prisma.membership.updateMany({
            where: {
                member: { branchId },
                status: "EXPIRED",
                endDate: { gte: now },
            },
            data: { status: "ACTIVE" },
        }),
    ]);
    if (expired.count > 0 || restored.count > 0) {
        await invalidate(branchId);
    }
    return expired.count + restored.count;
}
function resolveMembershipStatus(value, endDate, fallback) {
    const requested = membershipStatus(value, fallback);
    if (requested === "CANCELLED")
        return "CANCELLED";
    return endDate < new Date() ? "EXPIRED" : "ACTIVE";
}
exports.membersRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        await (0, member_lifecycle_1.syncMemberLifecycle)();
        await syncExpiredMemberships(branchId);
        const key = keys_1.cacheKeys.members(branchId);
        const cached = await (0, valkey_1.cacheGet)(key);
        if (cached)
            return res.json({ data: cached, cached: true });
        const members = await prisma_1.prisma.member.findMany({
            where: { branchId },
            orderBy: { createdAt: "desc" },
            include: { memberships: { where: visibleMembershipWhere, orderBy: { endDate: "desc" }, take: 1, include: { package: true, payments: { select: { amount: true, status: true } } } } },
        });
        const data = members.map(mapMember);
        await (0, valkey_1.cacheSet)(key, data, 60);
        return res.json({ data, cached: false });
    }
    catch (error) {
        console.error("[members] list failed", error);
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy danh sách hội viên." });
    }
});
exports.membersRoutes.get("/search", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const query = String(req.query.q ?? "").trim();
        if (query.length < 2)
            return res.json({ data: [] });
        const phoneTerms = (0, auth_1.phoneSearchVariants)(query);
        const members = await prisma_1.prisma.member.findMany({
            where: {
                branchId,
                OR: [
                    { fullName: { contains: query, mode: "insensitive" } },
                    { memberCode: { contains: query, mode: "insensitive" } },
                    ...phoneTerms.map((phone) => ({ phone: { contains: phone } })),
                ],
            },
            orderBy: { createdAt: "desc" },
            take: 20,
            include: { memberships: { where: visibleMembershipWhere, orderBy: { endDate: "desc" }, take: 1, include: { package: true, payments: { select: { amount: true, status: true } } } } },
        });
        return res.json({ data: members.map(mapMember) });
    }
    catch (error) {
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        console.error("[members] search failed", error);
        return res.status(500).json({ message: "Không thể tìm kiếm hội viên." });
    }
});
exports.membersRoutes.get("/:id", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        await syncExpiredMemberships(branchId);
        const member = await prisma_1.prisma.member.findFirst({
            where: { id: String(req.params.id), branchId },
            include: {
                convertedFromLead: {
                    select: { id: true, source: true, sourceDetail: true, sourceCampaign: true, createdAt: true, convertedAt: true },
                },
                memberships: {
                    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
                    include: { package: true, payments: { select: { amount: true, status: true } } },
                },
                payments: {
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                    include: { membership: { include: { package: true } } },
                },
                checkIns: { orderBy: [{ checkedInAt: "desc" }, { id: "desc" }] },
                user: { select: { id: true, email: true, phone: true, role: true, isActive: true, approvalStatus: true, createdAt: true } },
            },
        });
        if (!member)
            return res.status(404).json({ message: "Không tìm thấy hội viên." });
        return res.json({
            data: {
                member: {
                    id: member.id,
                    memberCode: member.memberCode,
                    fullName: member.fullName,
                    phone: member.phone,
                    email: member.email,
                    smsNotificationConsent: member.smsNotificationConsent,
                    dateOfBirth: member.dateOfBirth,
                    address: member.address,
                    status: member.status,
                    joinedAt: member.joinedAt,
                    createdAt: member.createdAt,
                    updatedAt: member.updatedAt,
                    leadSource: member.convertedFromLead ? {
                        id: member.convertedFromLead.id,
                        source: member.convertedFromLead.source,
                        sourceDetail: member.convertedFromLead.sourceDetail,
                        sourceCampaign: member.convertedFromLead.sourceCampaign,
                        createdAt: member.convertedFromLead.createdAt,
                        convertedAt: member.convertedFromLead.convertedAt,
                    } : null,
                },
                account: member.user,
                memberships: member.memberships,
                payments: member.payments.map((payment) => ({
                    ...payment,
                    packageName: (0, member_payment_history_1.resolvePaymentPackageName)(payment, member.memberships),
                    paymentCode: (0, member_payment_history_1.extractPaymentCode)(payment.note),
                })),
                checkIns: member.checkIns,
            },
        });
    }
    catch (error) {
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        console.error("[members] detail failed", error);
        return res.status(500).json({ message: "Không thể tải hồ sơ hội viên." });
    }
});
exports.membersRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.create");
        const body = req.body ?? {};
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const fullName = String(body.name ?? "").trim();
        const phone = (0, auth_1.normalizePhone)(String(body.phone ?? ""));
        const email = String(body.email ?? "").trim().toLowerCase() || null;
        if (!fullName || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!(0, auth_1.isVietnamPhone)(phone))
            return res.status(400).json({ message: "Số điện thoại Việt Nam không hợp lệ." });
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email không hợp lệ." });
        const dateOfBirth = parseDate(body.dateOfBirth);
        if (body.dateOfBirth && !dateOfBirth)
            return res.status(400).json({ message: "Ngày sinh không hợp lệ." });
        if (dateOfBirth && dateOfBirth > new Date())
            return res.status(400).json({ message: "Ngày sinh không thể ở tương lai." });
        const existingPhones = await prisma_1.prisma.member.findMany({ where: { branchId }, select: { id: true, phone: true } });
        const duplicate = existingPhones.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone);
        if (duplicate)
            return res.status(409).json({ message: "Số điện thoại hội viên đã tồn tại." });
        const existingUsers = await prisma_1.prisma.user.findMany({ select: { phone: true, email: true } });
        const duplicateUser = existingUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email));
        if (duplicateUser)
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng." });
        const member = await prisma_1.prisma.$transaction(async (tx) => {
            const txExistingPhones = await tx.member.findMany({ where: { branchId }, select: { phone: true } });
            if (txExistingPhones.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone))
                throw new Error("DUPLICATE_MEMBER_PHONE");
            const txExistingUsers = await tx.user.findMany({ select: { phone: true, email: true } });
            if (txExistingUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email)))
                throw new Error("DUPLICATE_USER_CONTACT");
            const count = await tx.member.count({ where: { branchId } });
            let memberCode = `MB-${String(count + 1).padStart(5, "0")}`;
            while (await tx.member.findUnique({ where: { memberCode }, select: { id: true } })) {
                memberCode = `MB-${String(Number(memberCode.replace("MB-", "")) + 1).padStart(5, "0")}`;
            }
            const created = await tx.member.create({
                data: { branchId, memberCode, fullName, phone, email, dateOfBirth, address: String(body.address ?? "").trim() || null, status: memberStatus(body.memberStatus, "ACTIVE") },
            });
            const packageId = String(body.packageId ?? "").trim();
            if (packageId) {
                const pkg = await tx.gymPackage.findFirst({ where: { id: packageId, branchId, status: "ACTIVE" } });
                if (!pkg)
                    throw new Error("INVALID_PACKAGE");
                const startDate = body.startDate ? parseDate(body.startDate) : new Date();
                if (body.startDate && !startDate)
                    throw new Error("INVALID_MEMBERSHIP_DATES");
                const endDate = body.endDate ? parseDate(body.endDate) : new Date((startDate ?? new Date()).getTime() + pkg.durationDays * 24 * 60 * 60 * 1000);
                if (body.endDate && !endDate)
                    throw new Error("INVALID_MEMBERSHIP_DATES");
                if (!startDate || !endDate || endDate <= startDate)
                    throw new Error("INVALID_MEMBERSHIP_DATES");
                const activation = (0, membership_eligibility_1.initialMembershipActivation)(Number(pkg.price));
                await tx.membership.create({ data: { memberId: created.id, packageId: pkg.id, startDate, endDate, price: pkg.price, ...activation } });
            }
            return tx.member.findUniqueOrThrow({ where: { id: created.id }, include: { memberships: { where: visibleMembershipWhere, orderBy: { endDate: "desc" }, take: 1, include: { package: true, payments: { select: { amount: true, status: true } } } } } });
        }, { isolationLevel: "Serializable" });
        await invalidate(branchId);
        await safeRecordActivity({
            req,
            action: "đã tạo hội viên",
            entity: "member",
            entityId: member.id,
            targetName: member.fullName,
            branchId,
        });
        const membership = member.memberships?.[0];
        if (member.email) {
            void (0, email_1.sendMemberBrandedEmail)(member.email, member.fullName, membership?.package ? "Đăng ký gói tập đang chờ xác nhận" : "Cảm ơn bạn đã đăng ký hội viên", membership?.package
                ? "<p>Trung tâm đã ghi nhận đăng ký gói <b>" + membership.package.name + "</b>.</p>" +
                    "<p>Gói tập chỉ được kích hoạt sau khi thanh toán đủ hoặc được nhân viên phê duyệt ngoại lệ.</p>" +
                    "<p>Thời hạn dự kiến: " + membership.startDate.toLocaleDateString("vi-VN") +
                    " - " + membership.endDate.toLocaleDateString("vi-VN") + ".</p>"
                : "<p>Cảm ơn anh/chị đã đăng ký hội viên tại FuiraGym.</p>" +
                    "<p>Chúc anh/chị có những buổi tập hiệu quả và vui vẻ.</p>").catch((emailError) => console.error("[members] welcome email delivery failed after create", emailError));
        }
        return res.status(201).json({ data: mapMember(member) });
    }
    catch (error) {
        console.error("[members] create failed", error);
        if (isPrismaUniqueError(error) || isPrismaSerializationError(error))
            return res.status(409).json({ message: "Thông tin hội viên bị trùng hoặc có yêu cầu tạo đồng thời. Vui lòng tải lại và thử lại." });
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        if (error instanceof Error && error.message === "DUPLICATE_USER_CONTACT")
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng." });
        if (error instanceof Error && error.message === "DUPLICATE_MEMBER_PHONE")
            return res.status(409).json({ message: "Số điện thoại hội viên đã tồn tại." });
        if (error instanceof Error && error.message === "INVALID_PACKAGE")
            return res.status(400).json({ message: "Gói tập không hợp lệ hoặc đã ngừng bán." });
        if (error instanceof Error && error.message === "INVALID_MEMBERSHIP_DATES")
            return res.status(400).json({ message: "Ngày bắt đầu và ngày hết hạn không hợp lệ." });
        return res.status(500).json({ message: "Không thể tạo hội viên." });
    }
});
exports.membersRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.update");
        const body = req.body ?? {};
        const id = String(body.id ?? "").trim();
        const branchId = await (0, branches_1.defaultBranchId)(req);
        if (!id)
            return res.status(400).json({ message: "Thiếu mã hội viên." });
        const existing = await prisma_1.prisma.member.findFirst({ where: { id, branchId }, include: { memberships: { where: visibleMembershipWhere, orderBy: { endDate: "desc" }, take: 1 }, user: { select: { id: true } } } });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy hội viên." });
        const fullName = String(body.name ?? existing.fullName).trim();
        const phone = (0, auth_1.normalizePhone)(String(body.phone ?? existing.phone));
        if (!fullName || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!(0, auth_1.isVietnamPhone)(phone))
            return res.status(400).json({ message: "Số điện thoại Việt Nam không hợp lệ." });
        const email = String(body.email ?? existing.email ?? "").trim().toLowerCase() || null;
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email không hợp lệ." });
        const dateOfBirth = parseDate(body.dateOfBirth, existing.dateOfBirth);
        if (body.dateOfBirth && !dateOfBirth)
            return res.status(400).json({ message: "Ngày sinh không hợp lệ." });
        if (dateOfBirth && dateOfBirth > new Date())
            return res.status(400).json({ message: "Ngày sinh không thể ở tương lai." });
        const existingPhones = await prisma_1.prisma.member.findMany({ where: { branchId, id: { not: id } }, select: { id: true, phone: true } });
        const duplicate = existingPhones.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone);
        if (duplicate)
            return res.status(409).json({ message: "Số điện thoại hội viên đã tồn tại." });
        const existingUsers = await prisma_1.prisma.user.findMany({
            where: existing.user ? { id: { not: existing.user.id } } : undefined,
            select: { phone: true, email: true },
        });
        const duplicateUser = existingUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email));
        if (duplicateUser)
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng." });
        const nextMemberStatus = memberStatus(body.memberStatus, existing.status);
        const shouldSendPausedEmail = existing.status !== "INACTIVE" &&
            nextMemberStatus === "INACTIVE" &&
            Boolean(email);
        let upgradeAmount = 0;
        let upgradePaymentId = null;
        const manualActivationAudit = {
            reason: null,
            membershipId: null,
            cancelled: false,
        };
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const txExistingPhones = await tx.member.findMany({ where: { branchId, id: { not: id } }, select: { phone: true } });
            if (txExistingPhones.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone))
                throw new Error("DUPLICATE_MEMBER_PHONE");
            const txExistingUsers = await tx.user.findMany({ where: existing.user ? { id: { not: existing.user.id } } : undefined, select: { phone: true, email: true } });
            if (txExistingUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email)))
                throw new Error("DUPLICATE_USER_CONTACT");
            const memberWrite = await tx.member.updateMany({
                where: { id, branchId },
                data: { fullName, phone, email, dateOfBirth, address: body.address === undefined ? existing.address : String(body.address).trim() || null, status: nextMemberStatus },
            });
            if (memberWrite.count !== 1)
                throw new Error("MEMBER_SCOPE_CHANGED");
            if (existing.user) {
                await tx.user.update({ where: { id: existing.user.id }, data: { fullName, phone, email } });
            }
            const packageId = String(body.packageId ?? "").trim();
            const currentMembership = existing.memberships[0];
            const isPendingActivation = (0, membership_eligibility_1.isPendingActivationMembership)(currentMembership);
            if (isPendingActivation) {
                if (packageId && packageId !== currentMembership?.packageId)
                    throw new Error("MEMBERSHIP_PAYMENT_PENDING");
                const requestedMembershipStatus = membershipStatus(body.membershipStatus, "CANCELLED");
                if (requestedMembershipStatus === "ACTIVE") {
                    const reason = String(body.activationReason ?? "").trim();
                    if (reason.length < 8 || reason.length > 500)
                        throw new Error("MEMBERSHIP_ACTIVATION_REASON_REQUIRED");
                    const now = new Date();
                    if (currentMembership.endDate < now)
                        throw new Error("MEMBERSHIP_ALREADY_EXPIRED");
                    const membershipWrite = await tx.membership.updateMany({
                        where: { id: currentMembership.id, memberId: id, status: "CANCELLED", note: currentMembership.note },
                        data: {
                            status: currentMembership.endDate < now ? "EXPIRED" : "ACTIVE",
                            note: (0, membership_eligibility_1.manualActivationNote)(reason, null, now),
                            renewalReminderSentAt: null,
                        },
                    });
                    if (membershipWrite.count !== 1)
                        throw new Error("MEMBERSHIP_SCOPE_CHANGED");
                    manualActivationAudit.reason = reason;
                    manualActivationAudit.membershipId = currentMembership.id;
                }
                else if (requestedMembershipStatus === "CANCELLED") {
                    const membershipWrite = await tx.membership.updateMany({
                        where: { id: currentMembership.id, memberId: id, status: "CANCELLED", note: currentMembership.note },
                        data: { note: "PAYMENT_CANCELLED_BY_STAFF:" + new Date().toISOString() },
                    });
                    if (membershipWrite.count !== 1)
                        throw new Error("MEMBERSHIP_SCOPE_CHANGED");
                    manualActivationAudit.reason = "Đã hủy yêu cầu đăng ký gói tập đang chờ xử lý.";
                    manualActivationAudit.membershipId = currentMembership.id;
                    manualActivationAudit.cancelled = true;
                }
            }
            else {
                const isNewMembership = existing.status === "INACTIVE" && Boolean(packageId);
                if (nextMemberStatus === "INACTIVE" && !isNewMembership) {
                    if (currentMembership && !isNewMembership) {
                        const membershipWrite = await tx.membership.updateMany({
                            where: { id: currentMembership.id, memberId: id },
                            data: { status: "CANCELLED" },
                        });
                        if (membershipWrite.count !== 1)
                            throw new Error("MEMBERSHIP_SCOPE_CHANGED");
                    }
                }
                else if (isNewMembership || (packageId && packageId !== currentMembership?.packageId)) {
                    const pkg = await tx.gymPackage.findFirst({ where: { id: packageId, branchId, status: "ACTIVE" } });
                    if (!pkg)
                        throw new Error("INVALID_PACKAGE");
                    if (currentMembership && !isNewMembership && Number(pkg.price) <= Number(currentMembership.price)) {
                        throw new Error("PACKAGE_DOWNGRADE_NOT_ALLOWED");
                    }
                    upgradeAmount = currentMembership && !isNewMembership
                        ? Math.max(0, Number(pkg.price) - Number(currentMembership.price))
                        : 0;
                    // Khi đổi gói lúc sửa hội viên, không cho nhập lại ngày thủ công.
                    // Giữ nguyên ngày bắt đầu hiện tại và tính lại ngày hết hạn theo thời lượng gói mới.
                    const startDate = isNewMembership ? new Date() : (currentMembership?.startDate ?? new Date());
                    const endDate = new Date(startDate.getTime() + pkg.durationDays * 24 * 60 * 60 * 1000);
                    if (endDate <= startDate)
                        throw new Error("INVALID_MEMBERSHIP_DATES");
                    if (currentMembership && !isNewMembership) {
                        // Giữ nguyên membership cũ để các hóa đơn trước đây không bị đổi
                        // ngược tên gói. Membership mới ở trạng thái hủy cho đến khi thu đủ tiền.
                        if (upgradeAmount > 0) {
                            const pendingUpgrade = await tx.payment.findFirst({
                                where: { memberId: id, branchId, status: "PENDING", note: { startsWith: "UPGRADE_PENDING:" } },
                                select: { id: true },
                            });
                            if (pendingUpgrade)
                                throw new Error("UPGRADE_PAYMENT_PENDING");
                            const targetMembership = await tx.membership.create({
                                data: {
                                    memberId: id,
                                    packageId: pkg.id,
                                    startDate,
                                    endDate,
                                    price: pkg.price,
                                    status: "CANCELLED",
                                    note: "UPGRADE_PENDING_FROM:" + currentMembership.id,
                                },
                            });
                            const payment = await tx.payment.create({
                                data: {
                                    branchId,
                                    memberId: id,
                                    membershipId: targetMembership.id,
                                    amount: upgradeAmount,
                                    method: "CASH",
                                    status: "PENDING",
                                    note: "UPGRADE_PENDING:" + currentMembership.id + "|TARGET_MEMBERSHIP:" + targetMembership.id,
                                },
                            });
                            upgradePaymentId = payment.id;
                        }
                        else {
                            const activation = (0, membership_eligibility_1.initialMembershipActivation)(Number(pkg.price));
                            await tx.membership.create({
                                data: { memberId: id, packageId: pkg.id, startDate, endDate, price: pkg.price, ...activation, renewalReminderSentAt: null },
                            });
                        }
                    }
                    else {
                        const activation = (0, membership_eligibility_1.initialMembershipActivation)(Number(pkg.price));
                        await tx.membership.create({ data: { memberId: id, packageId: pkg.id, startDate, endDate, price: pkg.price, ...activation, renewalReminderSentAt: null } });
                    }
                    if (isNewMembership) {
                        const reactivatedMember = await tx.member.updateMany({
                            where: { id, branchId },
                            data: { status: "ACTIVE", lastInactivityReminderSentAt: null },
                        });
                        if (reactivatedMember.count !== 1)
                            throw new Error("MEMBER_SCOPE_CHANGED");
                    }
                }
                else if (currentMembership) {
                    // Không đổi gói thì giữ nguyên mốc thời gian hiện tại.
                    // Ngày bắt đầu/kết thúc không còn là trường người dùng chỉnh thủ công khi sửa.
                    const membershipWrite = await tx.membership.updateMany({
                        where: { id: currentMembership.id, memberId: id },
                        data: { status: resolveMembershipStatus(body.membershipStatus, currentMembership.endDate, currentMembership.status), renewalReminderSentAt: null },
                    });
                    if (membershipWrite.count !== 1)
                        throw new Error("MEMBERSHIP_SCOPE_CHANGED");
                }
            }
            return tx.member.findFirstOrThrow({ where: { id, branchId }, include: { memberships: { where: visibleMembershipWhere, orderBy: { endDate: "desc" }, take: 1, include: { package: true, payments: { select: { amount: true, status: true } } } } } });
        }, { isolationLevel: "Serializable" });
        await invalidate(branchId);
        await safeRecordActivity({
            req,
            action: "đã cập nhật hội viên",
            entity: "member",
            entityId: updated.id,
            targetName: updated.fullName,
            branchId,
        });
        if (manualActivationAudit.reason) {
            await safeRecordActivity({
                req,
                action: manualActivationAudit.cancelled ? "đã hủy yêu cầu đăng ký gói tập" : "đã kích hoạt gói tập ngoại lệ",
                entity: "membership",
                entityId: manualActivationAudit.membershipId ?? undefined,
                targetName: updated.fullName,
                branchId,
                details: manualActivationAudit.cancelled ? manualActivationAudit.reason : "Lý do: " + manualActivationAudit.reason,
            });
        }
        if (upgradePaymentId) {
            await safeRecordActivity({
                req,
                action: "đã tạo yêu cầu thu chênh lệch nâng cấp gói",
                entity: "payment",
                entityId: upgradePaymentId,
                targetName: updated.fullName,
                branchId,
                details: "Số tiền chờ thu: " + upgradeAmount.toLocaleString("vi-VN") + " VNĐ; phương thức thu tại quầy: tiền mặt.",
            });
        }
        let emailSent = null;
        if (shouldSendPausedEmail) {
            try {
                emailSent = await (0, email_1.sendMemberPausedEmail)(updated.email, updated.fullName);
            }
            catch (emailError) {
                emailSent = false;
                console.error("[members] pause email delivery failed after update", emailError);
            }
        }
        const responseData = {
            ...mapMember(updated),
            upgradeAmount,
            upgradePaymentId,
        };
        return res.json({
            data: responseData,
            emailSent,
            message: upgradeAmount > 0
                ? "Đã tạo yêu cầu thu chênh lệch " + upgradeAmount.toLocaleString("vi-VN") + " VNĐ. Gói cũ vẫn có hiệu lực cho đến khi nhân viên xác nhận đã nhận đủ tiền mặt."
                : undefined,
        });
    }
    catch (error) {
        console.error("[members] update failed", error);
        if (error instanceof Error && error.message === "DUPLICATE_USER_CONTACT")
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng." });
        if (error instanceof Error && error.message === "DUPLICATE_MEMBER_PHONE")
            return res.status(409).json({ message: "Số điện thoại hội viên đã tồn tại." });
        if (error instanceof Error && (error.message === "MEMBER_SCOPE_CHANGED" || error.message === "MEMBERSHIP_SCOPE_CHANGED"))
            return res.status(409).json({ message: "Hồ sơ hoặc gói tập vừa thay đổi. Vui lòng tải lại và thử lại." });
        if (isPrismaUniqueError(error) || isPrismaSerializationError(error))
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng hoặc có cập nhật đồng thời. Vui lòng tải lại." });
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        if (error instanceof Error && error.message === "INVALID_PACKAGE")
            return res.status(400).json({ message: "Gói tập không hợp lệ hoặc đã ngừng bán." });
        if (error instanceof Error && error.message === "PACKAGE_DOWNGRADE_NOT_ALLOWED")
            return res.status(400).json({ message: "Không hỗ trợ đổi từ gói hiện tại xuống gói có giá thấp hơn hoặc bằng. Hội viên chỉ được nâng cấp lên gói đắt hơn." });
        if (error instanceof Error && error.message === "UPGRADE_PAYMENT_PENDING")
            return res.status(409).json({ message: "Hội viên đang có yêu cầu nâng cấp chờ thanh toán. Hãy xác nhận hoặc hủy giao dịch đó trước khi tạo yêu cầu mới." });
        if (error instanceof Error && error.message === "MEMBERSHIP_PAYMENT_PENDING")
            return res.status(409).json({ message: "Gói tập đang chờ thanh toán hoặc kích hoạt. Hãy hoàn tất hoặc hủy yêu cầu hiện tại trước khi đổi gói." });
        if (error instanceof Error && error.message === "MEMBERSHIP_ACTIVATION_REASON_REQUIRED")
            return res.status(400).json({ message: "Cần nhập lý do từ 8 đến 500 ký tự khi kích hoạt gói ngoại lệ." });
        if (error instanceof Error && error.message === "MEMBERSHIP_ALREADY_EXPIRED")
            return res.status(409).json({ message: "Gói đã hết hạn; không thể kích hoạt ngoại lệ. Hãy tạo yêu cầu gia hạn hoặc gói mới." });
        if (error instanceof Error && error.message === "INVALID_MEMBERSHIP_DATES")
            return res.status(400).json({ message: "Ngày bắt đầu và ngày hết hạn không hợp lệ." });
        return res.status(500).json({ message: "Không thể cập nhật hội viên." });
    }
});
exports.membersRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "member.delete");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const ids = Array.from(new Set(Array.isArray(req.body?.ids) ? req.body.ids.map((value) => String(value).trim()).filter(Boolean) : [String(req.body?.id ?? "").trim()].filter(Boolean)));
        if (!branchId || ids.length === 0)
            return res.status(400).json({ message: "Chưa chọn hội viên." });
        const existing = await prisma_1.prisma.member.findMany({ where: { id: { in: ids }, branchId }, select: { id: true } });
        if (existing.length === 0)
            return res.status(404).json({ message: "Không tìm thấy hội viên." });
        await prisma_1.prisma.member.updateMany({ where: { id: { in: existing.map((item) => item.id) }, branchId }, data: { status: "INACTIVE" } });
        const updated = await prisma_1.prisma.member.findMany({
            where: { id: { in: existing.map((item) => item.id) }, branchId },
            include: { memberships: { where: { status: { in: ["ACTIVE", "EXPIRED"] } }, orderBy: { endDate: "desc" }, take: 1, include: { package: true } } },
        });
        await invalidate(branchId);
        for (const item of updated) {
            await safeRecordActivity({
                req,
                action: "đã ngừng hội viên",
                entity: "member",
                entityId: item.id,
                targetName: item.fullName,
                branchId,
            });
            if (item.email) {
                try {
                    await (0, email_1.sendMemberPausedEmail)(item.email, item.fullName);
                }
                catch (emailError) {
                    console.error("[members] pause email delivery failed after status update", emailError);
                }
            }
        }
        return res.json({ message: "Đã ngừng hoạt động hội viên.", data: updated.map(mapMember) });
    }
    catch (error) {
        console.error("[members] delete failed", error);
        if (error instanceof Error && "status" in error)
            return res.status(Number(error.status)).json({ message: error.message });
        return res.status(500).json({ message: "Không thể xóa hội viên." });
    }
});
