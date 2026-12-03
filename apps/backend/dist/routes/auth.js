"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const password_1 = require("../auth/password");
const auth_1 = require("../validation/auth");
const session_1 = require("../auth/session");
const permissions_1 = require("../auth/permissions");
const branches_1 = require("../api/branches");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
exports.authRoutes = (0, express_1.Router)();
exports.authRoutes.post("/login", async (req, res) => {
    try {
        const identifier = String(req.body?.identifier ?? "").trim();
        const password = String(req.body?.password ?? "");
        if (!identifier || !password)
            return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin." });
        const user = await prisma_1.prisma.user.findFirst({ where: (0, auth_1.isEmail)(identifier) ? { email: identifier.toLowerCase() } : { phone: (0, auth_1.normalizePhone)(identifier) } });
        if (!user || !(await (0, password_1.verifyPassword)(password, user.passwordHash)))
            return res.status(401).json({ message: "Thông tin đăng nhập không chính xác." });
        if (user.approvalStatus === "PENDING")
            return res.status(403).json({ message: "Tài khoản đang chờ quản trị viên phê duyệt." });
        if (user.approvalStatus === "REJECTED")
            return res.status(403).json({ message: "Tài khoản đã bị từ chối." });
        if (!user.isActive)
            return res.status(403).json({ message: "Tài khoản đã bị khóa." });
        await (0, session_1.createSession)(user.id, res);
        return res.json({ user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, permissions: permissions_1.ROLE_PERMISSIONS[user.role] ?? [] } });
    }
    catch {
        return res.status(500).json({ message: "Không thể đăng nhập lúc này." });
    }
});
exports.authRoutes.post("/register", async (req, res) => {
    try {
        const input = { fullName: String(req.body?.fullName ?? ""), identifier: String(req.body?.identifier ?? ""), password: String(req.body?.password ?? ""), confirmPassword: String(req.body?.confirmPassword ?? "") };
        const errors = (0, auth_1.validateRegister)(input);
        if (Object.keys(errors).length)
            return res.status(400).json({ message: "Dữ liệu đăng ký không hợp lệ.", errors });
        const email = (0, auth_1.isEmail)(input.identifier) ? input.identifier.trim().toLowerCase() : null;
        const phone = email ? null : (0, auth_1.normalizePhone)(input.identifier);
        const existingUsers = await prisma_1.prisma.user.findMany({ select: { id: true, email: true, phone: true } });
        const existing = existingUsers.find((item) => (email && item.email?.trim().toLowerCase() === email) || (phone && item.phone && (0, auth_1.normalizePhone)(item.phone) === phone));
        if (existing)
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được đăng ký." });
        const branchId = await (0, branches_1.getMainBranchId)();
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const branchMembers = await tx.member.findMany({
                where: { branchId },
                select: { id: true, email: true, phone: true },
            });
            const existingMember = branchMembers.find((item) => (email && item.email?.trim().toLowerCase() === email) ||
                (phone && item.phone && (0, auth_1.normalizePhone)(item.phone) === phone));
            let memberId = null;
            if (existingMember) {
                const linked = await tx.user.findUnique({ where: { memberId: existingMember.id }, select: { id: true } });
                if (linked)
                    throw new Error("MEMBER_ACCOUNT_EXISTS");
                // Không liên kết tài khoản với hồ sơ đã tồn tại chỉ dựa vào email/điện thoại chưa xác minh.
                throw new Error("MEMBER_LINK_REQUIRES_ADMIN");
            }
            const count = await tx.member.count({ where: { branchId } });
            let nextCode = `MB-${String(count + 1).padStart(5, "0")}`;
            while (await tx.member.findUnique({ where: { memberCode: nextCode }, select: { id: true } })) {
                const nextNumber = Number(nextCode.replace("MB-", "")) + 1;
                nextCode = `MB-${String(nextNumber).padStart(5, "0")}`;
            }
            const member = await tx.member.create({
                data: {
                    branchId,
                    memberCode: nextCode,
                    fullName: input.fullName.trim(),
                    phone: phone ?? "",
                    email,
                    status: "ACTIVE",
                },
                select: { id: true },
            });
            memberId = member.id;
            const user = await tx.user.create({
                data: {
                    fullName: input.fullName.trim(),
                    email,
                    phone,
                    passwordHash: await (0, password_1.hashPassword)(input.password),
                    role: "MEMBER",
                    memberId,
                    isActive: false,
                    approvalStatus: "PENDING",
                },
                select: { id: true, fullName: true, email: true, phone: true, role: true, memberId: true, approvalStatus: true },
            });
            await tx.userBranch.create({ data: { userId: user.id, branchId } });
            return user;
        }, { isolationLevel: "Serializable" }).catch((error) => {
            if (error instanceof Error && error.message === "MEMBER_ACCOUNT_EXISTS")
                throw error;
            throw error;
        });
        const user = result;
        try {
            const admins = await prisma_1.prisma.user.findMany({
                where: { role: "SUPER_ADMIN", isActive: true, approvalStatus: "ACTIVE" },
                select: { id: true },
            });
            if (admins.length) {
                await prisma_1.prisma.notification.createMany({
                    data: admins.map((admin) => ({
                        userId: admin.id,
                        type: "ACCOUNT_APPROVAL",
                        title: "Có tài khoản chờ duyệt",
                        message: "Tài khoản " + user.fullName + " vừa đăng ký và đang chờ quản trị viên phê duyệt.",
                        entity: "user",
                        entityId: user.id,
                    })),
                });
            }
        }
        catch (notificationError) {
            console.error("[auth] registration notification failed after account creation", notificationError);
        }
        try {
            await prisma_1.prisma.auditLog.create({
                data: {
                    actorUserId: user.id,
                    branchId,
                    action: "đã đăng ký tài khoản",
                    entity: "user",
                    entityId: user.id,
                    targetName: user.fullName,
                },
            });
        }
        catch (auditError) {
            console.error("[auth] registration audit log failed after account creation", auditError);
        }
        return res.status(201).json({ user, message: "Đăng ký thành công. Tài khoản đang chờ quản trị viên phê duyệt." });
    }
    catch (error) {
        if (error instanceof Error && error.message === "MEMBER_ACCOUNT_EXISTS") {
            return res.status(409).json({ message: "Hồ sơ hội viên này đã có tài khoản đăng nhập." });
        }
        if (error instanceof Error && error.message === "MEMBER_LINK_REQUIRES_ADMIN") {
            return res.status(409).json({ message: "Thông tin trùng với hồ sơ hội viên đã có. Vui lòng liên hệ trung tâm để quản trị viên xác minh và tạo/liên kết tài khoản." });
        }
        if (error && typeof error === "object" && "code" in error && ["P2002", "P2034"].includes(String(error.code))) {
            return res.status(409).json({ message: "Thông tin đăng ký vừa được sử dụng hoặc có yêu cầu đăng ký đồng thời. Vui lòng kiểm tra lại và thử lại." });
        }
        return res.status(500).json({ message: "Không thể tạo tài khoản lúc này." });
    }
});
exports.authRoutes.post("/logout", async (req, res) => {
    try {
        await (0, session_1.destroySession)(req, res);
        return res.json({ message: "Đã đăng xuất." });
    }
    catch {
        return res.status(500).json({ message: "Không thể đăng xuất." });
    }
});
exports.authRoutes.get("/me", async (req, res) => {
    const user = await (0, session_1.getCurrentUser)(req);
    if (!user) {
        (0, session_1.clearSessionCookie)(res);
        return res.status(401).json({ user: null, message: "UNAUTHORIZED" });
    }
    return res.json({ user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, permissions: permissions_1.ROLE_PERMISSIONS[user.role] ?? [] } });
});
exports.authRoutes.patch("/me", async (req, res) => {
    try {
        const current = await (0, session_1.getCurrentUser)(req);
        if (!current)
            return res.status(401).json({ message: "UNAUTHORIZED" });
        const body = req.body ?? {};
        const fullName = String(body.fullName ?? current.fullName).trim();
        const email = String(body.email ?? current.email ?? "").trim().toLowerCase() || null;
        const phone = (0, auth_1.normalizePhone)(String(body.phone ?? current.phone ?? "")) || null;
        if (!fullName || !phone || !(0, auth_1.isVietnamPhone)(phone))
            return res.status(400).json({ message: "Họ tên và số điện thoại hợp lệ là bắt buộc." });
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email không hợp lệ." });
        const otherUsers = await prisma_1.prisma.user.findMany({ where: { id: { not: current.id } }, select: { phone: true, email: true } });
        const duplicate = otherUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email));
        if (duplicate)
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng." });
        const hasDateOfBirth = Object.prototype.hasOwnProperty.call(body, "dateOfBirth");
        const dateOfBirth = !hasDateOfBirth ? undefined : String(body.dateOfBirth ?? "").trim() ? (0, auth_1.parseDateOnly)(String(body.dateOfBirth)) : null;
        if (hasDateOfBirth && body.dateOfBirth && !dateOfBirth)
            return res.status(400).json({ message: "Ngày sinh không hợp lệ." });
        if (dateOfBirth && dateOfBirth > new Date())
            return res.status(400).json({ message: "Ngày sinh không thể ở tương lai." });
        const address = body.address === undefined ? undefined : String(body.address).trim() || null;
        if (current.role === "MEMBER" && current.memberId) {
            const ownMember = await prisma_1.prisma.member.findUnique({
                where: { id: current.memberId },
                select: { branchId: true },
            });
            const otherMembers = await prisma_1.prisma.member.findMany({
                where: { id: { not: current.memberId }, ...(ownMember?.branchId ? { branchId: ownMember.branchId } : {}) },
                select: { id: true, phone: true },
            });
            if (otherMembers.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone)) {
                return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên khác." });
            }
        }
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const txOtherUsers = await tx.user.findMany({ where: { id: { not: current.id } }, select: { phone: true, email: true } });
            if (txOtherUsers.some((item) => (item.phone && (0, auth_1.normalizePhone)(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email))) {
                throw new Error("DUPLICATE_USER_CONTACT");
            }
            if (current.role === "MEMBER" && current.memberId) {
                const ownMember = await tx.member.findUnique({ where: { id: current.memberId }, select: { branchId: true } });
                const txOtherMembers = await tx.member.findMany({
                    where: { id: { not: current.memberId }, ...(ownMember?.branchId ? { branchId: ownMember.branchId } : {}) },
                    select: { phone: true },
                });
                if (txOtherMembers.some((item) => (0, auth_1.normalizePhone)(item.phone) === phone))
                    throw new Error("DUPLICATE_MEMBER_PHONE");
            }
            const account = await tx.user.update({ where: { id: current.id }, data: { fullName, email, phone } });
            if (current.role === "MEMBER" && current.memberId) {
                await tx.member.update({ where: { id: current.memberId }, data: { fullName, email, phone, ...(dateOfBirth === undefined ? {} : { dateOfBirth }), ...(address === undefined ? {} : { address }) } });
            }
            return account;
        }, { isolationLevel: "Serializable" });
        if (current.role === "MEMBER" && current.memberId) {
            const linkedMember = await prisma_1.prisma.member.findUnique({ where: { id: current.memberId }, select: { branchId: true } });
            if (linkedMember) {
                try {
                    await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.members(linkedMember.branchId));
                }
                catch (cacheError) {
                    console.error("[auth] member cache invalidation failed after profile update", cacheError);
                }
            }
        }
        return res.json({ user: { id: updated.id, fullName: updated.fullName, email: updated.email, phone: updated.phone, role: updated.role, permissions: permissions_1.ROLE_PERMISSIONS[updated.role] ?? [] }, message: "Đã cập nhật thông tin cá nhân." });
    }
    catch (error) {
        if (error instanceof Error && error.message === "DUPLICATE_USER_CONTACT")
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng." });
        if (error instanceof Error && error.message === "DUPLICATE_MEMBER_PHONE")
            return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên khác." });
        if (error && typeof error === "object" && "code" in error && ["P2002", "P2034"].includes(String(error.code))) {
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng hoặc có cập nhật đồng thời. Vui lòng tải lại." });
        }
        console.error("[auth] profile update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật thông tin cá nhân." });
    }
});
