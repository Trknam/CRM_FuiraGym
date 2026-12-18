"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usersRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const password_1 = require("../auth/password");
const authorization_1 = require("../auth/authorization");
const permissions_1 = require("../auth/permissions");
const activity_1 = require("../services/activity");
const branches_1 = require("../api/branches");
const auth_1 = require("../validation/auth");
exports.usersRoutes = (0, express_1.Router)();
const MANAGED_ROLES = ["SUPER_ADMIN", "STAFF", "MEMBER"];
// Activity Log là tác vụ hậu commit; lỗi audit không được làm API báo thất bại giả.
async function safeRecordUserActivity(input) {
    try {
        await (0, activity_1.recordActivity)(input);
    }
    catch (error) {
        console.error("[users] activity log failed after committed change", error);
    }
}
const ROLE_LABELS = {
    SUPER_ADMIN: "Quản trị hệ thống",
    STAFF: "Nhân viên",
    MEMBER: "Hội viên",
};
const PERMISSION_LABELS = {
    "branch.read": "Xem thông tin phòng Gym",
    "branch.create": "Thêm phòng Gym",
    "branch.update": "Sửa thông tin phòng Gym",
    "branch.delete": "Xóa phòng Gym",
    "user.read": "Xem tài khoản",
    "user.create": "Tạo tài khoản",
    "user.update": "Sửa tài khoản / phân quyền",
    "user.delete": "Khóa tài khoản",
    "member.read": "Xem hội viên",
    "member.create": "Thêm hội viên",
    "member.update": "Sửa hội viên",
    "member.delete": "Ngừng hội viên",
    "lead.read": "Xem Lead",
    "lead.create": "Thêm Lead",
    "lead.update": "Sửa Lead",
    "lead.delete": "Xóa Lead",
    "crm.read": "Xem CRM chăm sóc",
    "crm.create": "Tạo hoạt động CRM",
    "crm.update": "Sửa hoạt động CRM",
    "crm.delete": "Xóa hoạt động CRM",
    "payment.read": "Xem thanh toán",
    "payment.create": "Tạo thanh toán",
    "payment.update": "Sửa thanh toán",
    "payment.delete": "Hủy / xóa thanh toán",
    "package.read": "Xem gói tập",
    "package.create": "Thêm gói tập",
    "package.update": "Sửa gói tập",
    "package.delete": "Ngừng gói tập",
    "checkin.read": "Xem Check-in",
    "checkin.create": "Tạo Check-in",
    "checkin.update": "Sửa Check-in",
    "checkin.delete": "Xóa Check-in",
    "trainer.read": "Xem PT / Trainer",
    "trainer.create": "Thêm PT / Trainer",
    "trainer.update": "Sửa PT / Trainer",
    "trainer.delete": "Xóa PT / Trainer",
    "trainer.assign": "Phân công PT cho hội viên",
    "trainer.session.manage": "Quản lý lịch buổi tập PT",
    "exercise.read": "Xem Exercise Database",
    "exercise.create": "Thêm bài tập",
    "exercise.update": "Sửa bài tập",
    "exercise.delete": "Xóa bài tập",
    "workout.read": "Xem giáo án",
    "workout.generate": "Tạo giáo án AI",
    "report.read": "Xem báo cáo",
    "settings.read": "Xem cài đặt",
    "settings.update": "Sửa cài đặt",
};
function managedRole(value) {
    return MANAGED_ROLES.includes(value) ? value : null;
}
function mapUser(user) {
    const role = managedRole(user.role) ?? "STAFF";
    return {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role,
        roleLabel: ROLE_LABELS[role],
        memberId: user.memberId,
        isActive: user.isActive,
        approvalStatus: user.approvalStatus,
        createdAt: user.createdAt,
    };
}
exports.usersRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requireRole)(req, "SUPER_ADMIN");
        const users = await prisma_1.prisma.user.findMany({
            where: { role: { in: MANAGED_ROLES } },
            orderBy: [{ approvalStatus: "asc" }, { role: "asc" }, { createdAt: "asc" }],
            select: {
                id: true, fullName: true, email: true, phone: true, role: true,
                memberId: true, isActive: true, approvalStatus: true, createdAt: true,
            },
        });
        return res.json({ data: users.map(mapUser) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[users] list failed", error);
        return res.status(500).json({ message: "Không thể lấy danh sách tài khoản." });
    }
});
exports.usersRoutes.get("/permissions", async (req, res) => {
    try {
        await (0, authorization_1.requireRole)(req, "SUPER_ADMIN");
        return res.json({
            roles: MANAGED_ROLES.map((role) => ({
                role,
                label: ROLE_LABELS[role],
                permissions: permissions_1.ROLE_PERMISSIONS[role].map((permission) => ({
                    key: permission,
                    label: PERMISSION_LABELS[permission],
                })),
            })),
        });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy cấu hình quyền." });
    }
});
exports.usersRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requireRole)(req, "SUPER_ADMIN");
        const fullName = String(req.body?.fullName ?? "").trim();
        const identifier = String(req.body?.identifier ?? "").trim();
        const password = String(req.body?.password ?? "");
        const role = managedRole(req.body?.role) ?? "STAFF";
        const memberId = role === "MEMBER" ? String(req.body?.memberId ?? "").trim() || null : null;
        if (!fullName || !identifier || password.length < 8) {
            return res.status(400).json({ message: "Họ tên, tài khoản và mật khẩu tối thiểu 8 ký tự là bắt buộc." });
        }
        const email = identifier.includes("@") ? identifier.toLowerCase() : null;
        const phone = email ? null : (0, auth_1.normalizePhone)(identifier);
        if (email && !/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ message: "Email không hợp lệ." });
        }
        if (!email && (!phone || !(0, auth_1.isVietnamPhone)(phone))) {
            return res.status(400).json({ message: "Email hoặc số điện thoại không hợp lệ." });
        }
        if (role === "MEMBER" && !memberId) {
            return res.status(400).json({ message: "Tài khoản Hội viên phải được liên kết với một hồ sơ hội viên." });
        }
        const branchId = memberId ? await (0, branches_1.getMainBranchId)() : null;
        const passwordHash = await (0, password_1.hashPassword)(password);
        const user = await prisma_1.prisma.$transaction(async (tx) => {
            const existingUsers = await tx.user.findMany({ select: { email: true, phone: true } });
            const duplicateContact = existingUsers.some((item) => (email && item.email?.trim().toLowerCase() === email) ||
                (phone && item.phone && (0, auth_1.normalizePhone)(item.phone) === phone));
            if (duplicateContact)
                throw Object.assign(new Error("Email hoặc số điện thoại đã tồn tại."), { status: 409 });
            if (memberId) {
                const member = await tx.member.findFirst({
                    where: { id: memberId, branchId: branchId },
                    select: { id: true, phone: true, email: true },
                });
                if (!member)
                    throw Object.assign(new Error("Không tìm thấy hồ sơ hội viên trong cơ sở hiện tại."), { status: 404 });
                const linked = await tx.user.findUnique({ where: { memberId }, select: { id: true } });
                if (linked)
                    throw Object.assign(new Error("Hồ sơ hội viên này đã có tài khoản đăng nhập."), { status: 409 });
                if (phone || email) {
                    const otherMembers = await tx.member.findMany({
                        where: { branchId: branchId, id: { not: memberId } },
                        select: { phone: true, email: true },
                    });
                    if (otherMembers.some((item) => (phone && (0, auth_1.normalizePhone)(item.phone) === phone) ||
                        (email && item.email?.trim().toLowerCase() === email))) {
                        throw Object.assign(new Error("Email hoặc số điện thoại đã thuộc hồ sơ hội viên khác."), { status: 409 });
                    }
                }
                // Tài khoản và hồ sơ phải cùng một thông tin liên hệ ngay từ lúc liên kết.
                await tx.member.update({
                    where: { id: memberId },
                    data: { fullName, ...(email ? { email } : {}), ...(phone ? { phone } : {}) },
                });
            }
            return tx.user.create({
                data: {
                    fullName,
                    email,
                    phone,
                    passwordHash,
                    role,
                    memberId,
                    isActive: true,
                    approvalStatus: "ACTIVE",
                },
                select: {
                    id: true, fullName: true, email: true, phone: true, role: true,
                    memberId: true, isActive: true, approvalStatus: true, createdAt: true,
                },
            });
        }, { isolationLevel: "Serializable" });
        await safeRecordUserActivity({ req, action: "đã tạo tài khoản", entity: "user", entityId: user.id, targetName: user.fullName });
        return res.status(201).json({ data: mapUser(user) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2002" || error?.code === "P2034") {
            return res.status(409).json({ message: "Thông tin tài khoản hoặc liên kết hội viên vừa được sử dụng ở thao tác khác. Vui lòng tải lại." });
        }
        console.error("[users] create failed", error);
        return res.status(500).json({ message: "Không thể tạo tài khoản." });
    }
});
exports.usersRoutes.patch("/", async (req, res) => {
    try {
        const current = await (0, authorization_1.requireRole)(req, "SUPER_ADMIN");
        const id = String(req.body?.id ?? "");
        if (!id)
            return res.status(400).json({ message: "Thiếu mã tài khoản." });
        const existing = await prisma_1.prisma.user.findUnique({
            where: { id },
            select: { id: true, fullName: true, email: true, phone: true, role: true, isActive: true, memberId: true },
        });
        if (!existing || !MANAGED_ROLES.includes(existing.role)) {
            return res.status(404).json({ message: "Không tìm thấy tài khoản." });
        }
        const nextRole = req.body?.role === undefined ? managedRole(existing.role) : managedRole(req.body.role);
        if (!nextRole)
            return res.status(400).json({ message: "Vai trò tài khoản không hợp lệ." });
        const nextMemberId = req.body?.memberId === undefined
            ? existing.memberId
            : String(req.body.memberId ?? "").trim() || null;
        if (nextRole === "MEMBER" && !nextMemberId) {
            return res.status(400).json({ message: "Tài khoản Hội viên phải được liên kết với hồ sơ hội viên." });
        }
        const mainBranchId = nextMemberId ? await (0, branches_1.getMainBranchId)() : null;
        const data = {};
        if (nextRole)
            data.role = nextRole;
        data.memberId = nextRole === "MEMBER" ? nextMemberId : null;
        if (typeof req.body?.isActive === "boolean")
            data.isActive = req.body.isActive;
        if (req.body?.approvalStatus === "ACTIVE") {
            data.approvalStatus = "ACTIVE";
            data.isActive = true;
        }
        if (req.body?.approvalStatus === "REJECTED") {
            data.approvalStatus = "REJECTED";
            data.isActive = false;
        }
        if (req.body?.password !== undefined) {
            const password = String(req.body.password);
            if (password.length < 8)
                return res.status(400).json({ message: "Mật khẩu phải có ít nhất 8 ký tự." });
            data.passwordHash = await (0, password_1.hashPassword)(password);
        }
        if (id === current.id && data.isActive === false)
            return res.status(400).json({ message: "Không thể khóa tài khoản đang đăng nhập." });
        if (id === current.id && data.role && data.role !== "SUPER_ADMIN")
            return res.status(400).json({ message: "Không thể hạ quyền tài khoản quản trị đang đăng nhập." });
        if (existing.role === "SUPER_ADMIN" && data.isActive === false) {
            const activeAdmins = await prisma_1.prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
            if (activeAdmins <= 1)
                return res.status(400).json({ message: "Phải giữ lại ít nhất một tài khoản quản trị hoạt động." });
        }
        const user = await prisma_1.prisma.$transaction(async (tx) => {
            if (nextRole === "MEMBER" && nextMemberId) {
                const member = await tx.member.findFirst({
                    where: { id: nextMemberId, branchId: mainBranchId },
                    select: { id: true },
                });
                if (!member)
                    throw Object.assign(new Error("Không tìm thấy hồ sơ hội viên trong cơ sở hiện tại."), { status: 404 });
                const linked = await tx.user.findFirst({
                    where: { memberId: nextMemberId, id: { not: id } },
                    select: { id: true },
                });
                if (linked)
                    throw Object.assign(new Error("Hồ sơ hội viên này đã có tài khoản."), { status: 409 });
                if (existing.phone || existing.email) {
                    const otherMembers = await tx.member.findMany({
                        where: { branchId: mainBranchId, id: { not: nextMemberId } },
                        select: { phone: true, email: true },
                    });
                    if (otherMembers.some((item) => (existing.phone && (0, auth_1.normalizePhone)(item.phone) === (0, auth_1.normalizePhone)(existing.phone)) ||
                        (existing.email && item.email?.trim().toLowerCase() === existing.email.trim().toLowerCase()))) {
                        throw Object.assign(new Error("Email hoặc số điện thoại tài khoản đã thuộc hồ sơ hội viên khác."), { status: 409 });
                    }
                }
                await tx.member.update({
                    where: { id: nextMemberId },
                    data: {
                        fullName: existing.fullName,
                        ...(existing.email ? { email: existing.email.trim().toLowerCase() } : {}),
                        ...(existing.phone ? { phone: (0, auth_1.normalizePhone)(existing.phone) } : {}),
                    },
                });
            }
            return tx.user.update({
                where: { id },
                data,
                select: {
                    id: true, fullName: true, email: true, phone: true, role: true,
                    memberId: true, isActive: true, approvalStatus: true, createdAt: true,
                },
            });
        }, { isolationLevel: "Serializable" });
        if (req.body?.approvalStatus === "ACTIVE" || req.body?.approvalStatus === "REJECTED") {
            try {
                await prisma_1.prisma.notification.create({
                    data: {
                        userId: user.id,
                        type: req.body.approvalStatus === "ACTIVE" ? "ACCOUNT_APPROVED" : "ACCOUNT_REJECTED",
                        title: req.body.approvalStatus === "ACTIVE" ? "Tài khoản đã được duyệt" : "Tài khoản chưa được duyệt",
                        message: req.body.approvalStatus === "ACTIVE"
                            ? "Tài khoản của bạn đã được quản trị viên phê duyệt. Bạn có thể đăng nhập vào khu vực Hội viên."
                            : "Tài khoản của bạn chưa được phê duyệt. Vui lòng liên hệ trung tâm để được hỗ trợ.",
                        entity: "user",
                        entityId: user.id,
                    },
                });
            }
            catch (notificationError) {
                console.error("[users] account notification failed after update", notificationError);
            }
        }
        const approvalAction = req.body?.approvalStatus === "ACTIVE"
            ? "đã duyệt tài khoản"
            : req.body?.approvalStatus === "REJECTED"
                ? "đã từ chối tài khoản"
                : "đã cập nhật tài khoản";
        await safeRecordUserActivity({ req, action: approvalAction, entity: "user", entityId: user.id, targetName: user.fullName });
        return res.json({ data: mapUser(user) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2002" || error?.code === "P2034") {
            return res.status(409).json({ message: "Thông tin tài khoản hoặc liên kết hội viên vừa được sử dụng ở thao tác khác. Vui lòng tải lại." });
        }
        console.error("[users] update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật tài khoản." });
    }
});
exports.usersRoutes.delete("/", async (req, res) => {
    try {
        const current = await (0, authorization_1.requireRole)(req, "SUPER_ADMIN");
        const id = String(req.body?.id ?? req.query?.id ?? "");
        if (!id)
            return res.status(400).json({ message: "Thiếu mã tài khoản." });
        if (id === current.id)
            return res.status(400).json({ message: "Không thể khóa tài khoản đang đăng nhập." });
        const existing = await prisma_1.prisma.user.findUnique({ where: { id }, select: { role: true, isActive: true } });
        if (!existing || !MANAGED_ROLES.includes(existing.role))
            return res.status(404).json({ message: "Không tìm thấy tài khoản." });
        if (existing.role === "SUPER_ADMIN" && existing.isActive) {
            const activeAdmins = await prisma_1.prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
            if (activeAdmins <= 1)
                return res.status(400).json({ message: "Phải giữ lại ít nhất một tài khoản quản trị hoạt động." });
        }
        await prisma_1.prisma.user.update({ where: { id }, data: { isActive: false } });
        await safeRecordUserActivity({ req, action: "đã khóa tài khoản", entity: "user", entityId: id });
        return res.json({ message: "Đã khóa tài khoản." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[users] delete failed", error);
        return res.status(500).json({ message: "Không thể khóa tài khoản." });
    }
});
