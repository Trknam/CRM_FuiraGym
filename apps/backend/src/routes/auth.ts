import { Router } from "express";
import { prisma } from "../db/prisma";
import { hashPassword, verifyPassword } from "../auth/password";
import { isEmail, isVietnamPhone, normalizePhone, parseDateOnly, validateRegister } from "../validation/auth";
import { clearSessionCookie, createSession, destroySession, getCurrentUser } from "../auth/session";
import { ROLE_PERMISSIONS } from "../auth/permissions";
import { getMainBranchId } from "../api/branches";
import { cacheDelete } from "../cache/valkey";
import { cacheKeys } from "../cache/keys";

export const authRoutes = Router();

authRoutes.post("/login", async (req, res) => {
  try {
    const identifier = String(req.body?.identifier ?? "").trim();
    const password = String(req.body?.password ?? "");
    if (!identifier || !password) return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin." });
    const user = await prisma.user.findFirst({ where: isEmail(identifier) ? { email: identifier.toLowerCase() } : { phone: normalizePhone(identifier) } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) return res.status(401).json({ message: "Thông tin đăng nhập không chính xác." });
    if (user.approvalStatus === "PENDING") return res.status(403).json({ message: "Tài khoản đang chờ quản trị viên phê duyệt." });
    if (user.approvalStatus === "REJECTED") return res.status(403).json({ message: "Tài khoản đã bị từ chối." });
    if (!user.isActive) return res.status(403).json({ message: "Tài khoản đã bị khóa." });
    await createSession(user.id, res);
    return res.json({ user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, permissions: ROLE_PERMISSIONS[user.role as keyof typeof ROLE_PERMISSIONS] ?? [] } });
  } catch { return res.status(500).json({ message: "Không thể đăng nhập lúc này." }); }
});

authRoutes.post("/register", async (req, res) => {
  try {
    const input = { fullName: String(req.body?.fullName ?? ""), identifier: String(req.body?.identifier ?? ""), password: String(req.body?.password ?? ""), confirmPassword: String(req.body?.confirmPassword ?? "") };
    const errors = validateRegister(input);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Dữ liệu đăng ký không hợp lệ.", errors });
    const email = isEmail(input.identifier) ? input.identifier.trim().toLowerCase() : null;
    const phone = email ? null : normalizePhone(input.identifier);
    const existingUsers = await prisma.user.findMany({ select: { id: true, email: true, phone: true } });
    const existing = existingUsers.find((item) => (email && item.email?.trim().toLowerCase() === email) || (phone && item.phone && normalizePhone(item.phone) === phone));
    if (existing) return res.status(409).json({ message: "Email hoặc số điện thoại đã được đăng ký." });
    const branchId = await getMainBranchId();
    const result = await prisma.$transaction(async (tx) => {
      const branchMembers = await tx.member.findMany({
        where: { branchId },
        select: { id: true, email: true, phone: true },
      });
      const existingMember = branchMembers.find((item) =>
        (email && item.email?.trim().toLowerCase() === email) ||
        (phone && item.phone && normalizePhone(item.phone) === phone)
      );

      let memberId: string | null = null;
      if (existingMember) {
        const linked = await tx.user.findUnique({ where: { memberId: existingMember.id }, select: { id: true } });
        if (linked) throw new Error("MEMBER_ACCOUNT_EXISTS");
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
          passwordHash: await hashPassword(input.password),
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
      if (error instanceof Error && error.message === "MEMBER_ACCOUNT_EXISTS") throw error;
      throw error;
    });
    const user = result;
    try {
      const admins = await prisma.user.findMany({
      where: { role: "SUPER_ADMIN", isActive: true, approvalStatus: "ACTIVE" },
      select: { id: true },
    });
    if (admins.length) {
      await prisma.notification.createMany({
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
    } catch (notificationError) {
      console.error("[auth] registration notification failed after account creation", notificationError);
    }
    try {
      await prisma.auditLog.create({
      data: {
        actorUserId: user.id,
        branchId,
        action: "đã đăng ký tài khoản",
        entity: "user",
        entityId: user.id,
        targetName: user.fullName,
      },
    });
    } catch (auditError) {
      console.error("[auth] registration audit log failed after account creation", auditError);
    }
    return res.status(201).json({ user, message: "Đăng ký thành công. Tài khoản đang chờ quản trị viên phê duyệt." });
  } catch (error) {
    if (error instanceof Error && error.message === "MEMBER_ACCOUNT_EXISTS") {
      return res.status(409).json({ message: "Hồ sơ hội viên này đã có tài khoản đăng nhập." });
    }
    if (error instanceof Error && error.message === "MEMBER_LINK_REQUIRES_ADMIN") {
      return res.status(409).json({ message: "Thông tin trùng với hồ sơ hội viên đã có. Vui lòng liên hệ trung tâm để quản trị viên xác minh và tạo/liên kết tài khoản." });
    }
    if (error && typeof error === "object" && "code" in error && ["P2002", "P2034"].includes(String((error as { code?: string }).code))) {
      return res.status(409).json({ message: "Thông tin đăng ký vừa được sử dụng hoặc có yêu cầu đăng ký đồng thời. Vui lòng kiểm tra lại và thử lại." });
    }
    return res.status(500).json({ message: "Không thể tạo tài khoản lúc này." });
  }
});

authRoutes.post("/logout", async (req, res) => {
  try { await destroySession(req, res); return res.json({ message: "Đã đăng xuất." }); }
  catch { return res.status(500).json({ message: "Không thể đăng xuất." }); }
});

authRoutes.get("/me", async (req, res) => {
  const user = await getCurrentUser(req);
  if (!user) {
    clearSessionCookie(res);
    return res.status(401).json({ user: null, message: "UNAUTHORIZED" });
  }
  return res.json({ user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, permissions: ROLE_PERMISSIONS[user.role as keyof typeof ROLE_PERMISSIONS] ?? [] } });
});

authRoutes.patch("/me", async (req, res) => {
  try {
    const current = await getCurrentUser(req);
    if (!current) return res.status(401).json({ message: "UNAUTHORIZED" });
    const body = req.body ?? {};
    const fullName = String(body.fullName ?? current.fullName).trim();
    const email = String(body.email ?? current.email ?? "").trim().toLowerCase() || null;
    const phone = normalizePhone(String(body.phone ?? current.phone ?? "")) || null;
    if (!fullName || !phone || !isVietnamPhone(phone)) return res.status(400).json({ message: "Họ tên và số điện thoại hợp lệ là bắt buộc." });
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: "Email không hợp lệ." });
    const otherUsers = await prisma.user.findMany({ where: { id: { not: current.id } }, select: { phone: true, email: true } });
    const duplicate = otherUsers.some((item) => (item.phone && normalizePhone(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email));
    if (duplicate) return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng." });
    const hasDateOfBirth = Object.prototype.hasOwnProperty.call(body, "dateOfBirth");
    const dateOfBirth = !hasDateOfBirth ? undefined : String(body.dateOfBirth ?? "").trim() ? parseDateOnly(String(body.dateOfBirth)) : null;
    if (hasDateOfBirth && body.dateOfBirth && !dateOfBirth) return res.status(400).json({ message: "Ngày sinh không hợp lệ." });
    if (dateOfBirth && dateOfBirth > new Date()) return res.status(400).json({ message: "Ngày sinh không thể ở tương lai." });
    const address = body.address === undefined ? undefined : String(body.address).trim() || null;
    if (current.role === "MEMBER" && current.memberId) {
      const ownMember = await prisma.member.findUnique({
        where: { id: current.memberId },
        select: { branchId: true },
      });
      const otherMembers = await prisma.member.findMany({
        where: { id: { not: current.memberId }, ...(ownMember?.branchId ? { branchId: ownMember.branchId } : {}) },
        select: { id: true, phone: true },
      });
      if (otherMembers.some((item) => normalizePhone(item.phone) === phone)) {
        return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên khác." });
      }
    }
    const updated = await prisma.$transaction(async (tx) => {
      const txOtherUsers = await tx.user.findMany({ where: { id: { not: current.id } }, select: { phone: true, email: true } });
      if (txOtherUsers.some((item) => (item.phone && normalizePhone(item.phone) === phone) || (email && item.email?.trim().toLowerCase() === email))) {
        throw new Error("DUPLICATE_USER_CONTACT");
      }
      if (current.role === "MEMBER" && current.memberId) {
        const ownMember = await tx.member.findUnique({ where: { id: current.memberId }, select: { branchId: true } });
        const txOtherMembers = await tx.member.findMany({
          where: { id: { not: current.memberId }, ...(ownMember?.branchId ? { branchId: ownMember.branchId } : {}) },
          select: { phone: true },
        });
        if (txOtherMembers.some((item) => normalizePhone(item.phone) === phone)) throw new Error("DUPLICATE_MEMBER_PHONE");
      }
      const account = await tx.user.update({ where: { id: current.id }, data: { fullName, email, phone } });
      if (current.role === "MEMBER" && current.memberId) {
        await tx.member.update({ where: { id: current.memberId }, data: { fullName, email, phone, ...(dateOfBirth === undefined ? {} : { dateOfBirth }), ...(address === undefined ? {} : { address }) } });
      }
      return account;
    }, { isolationLevel: "Serializable" });
    if (current.role === "MEMBER" && current.memberId) {
      const linkedMember = await prisma.member.findUnique({ where: { id: current.memberId }, select: { branchId: true } });
      if (linkedMember) {
        try {
          await cacheDelete(cacheKeys.members(linkedMember.branchId));
        } catch (cacheError) {
          console.error("[auth] member cache invalidation failed after profile update", cacheError);
        }
      }
    }
    return res.json({ user: { id: updated.id, fullName: updated.fullName, email: updated.email, phone: updated.phone, role: updated.role, permissions: ROLE_PERMISSIONS[updated.role as keyof typeof ROLE_PERMISSIONS] ?? [] }, message: "Đã cập nhật thông tin cá nhân." });
  } catch (error) {
    if (error instanceof Error && error.message === "DUPLICATE_USER_CONTACT") return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng." });
    if (error instanceof Error && error.message === "DUPLICATE_MEMBER_PHONE") return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên khác." });
    if (error && typeof error === "object" && "code" in error && ["P2002", "P2034"].includes(String((error as { code?: string }).code))) {
      return res.status(409).json({ message: "Email hoặc số điện thoại đã được sử dụng hoặc có cập nhật đồng thời. Vui lòng tải lại." });
    }
    console.error("[auth] profile update failed", error);
    return res.status(500).json({ message: "Không thể cập nhật thông tin cá nhân." });
  }
});
