import { Router } from "express";
import { prisma } from "../db/prisma";
import { requireUser } from "../auth/authorization";
import { getMainBranchId } from "../api/branches";

export const supportRoutes = Router();

const categories = new Set(["PACKAGE", "PAYMENT", "MEMBERSHIP", "TRAINING", "ACCOUNT", "GENERAL"]);
const statuses = new Set(["OPEN", "WAITING", "IN_PROGRESS", "RESOLVED", "CLOSED"]);

// Hotline is read from the same center record maintained in General Settings.
supportRoutes.get("/contact", async (req, res) => {
  try {
    await requireUser(req);
    const branchId = await getMainBranchId();
    const center = await prisma.branch.findUnique({ where: { id: branchId }, select: { name: true, phone: true, email: true } });
    return res.json({ data: center ?? { name: "FuiraGym", phone: null, email: null } });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể tải thông tin liên hệ trung tâm." }); }
});

async function scopeFor(user: any) {
  if (user.role === "MEMBER") {
    const linked = await prisma.user.findUnique({ where: { id: user.id }, select: { memberId: true } });
    if (!linked?.memberId) return { memberId: "__none__" };
    return { memberId: linked.memberId };
  }
  // Staff được truy cập các cuộc trò chuyện được giao cho chính mình,
  // kể cả khi hồ sơ phân công cũ chưa có liên kết userBranches đầy đủ.
  if (user.role === "STAFF") return { assignedToId: user.id };
  return { branchId: await getMainBranchId() };
}

function canManage(user: any) { return user.role === "SUPER_ADMIN" || user.role === "STAFF" || user.role === "BRANCH_MANAGER"; }

supportRoutes.get("/conversations", async (req, res) => {
  try {
    const user = await requireUser(req);
    const scope = await scopeFor(user);
    const rows = await prisma.supportConversation.findMany({
      // Staff chỉ thấy hội thoại đã được giao cho chính mình; không có quyền
      // tự nhận hoặc đọc các hội thoại của đồng nghiệp.
      where: { ...scope, ...(user.role === "STAFF" ? { assignedToId: user.id } : {}) },
      orderBy: { lastMessageAt: "desc" }, take: 50,
      include: { member: { select: { fullName: true, memberCode: true } }, assignedTo: { select: { fullName: true } },
        messages: { take: 1, orderBy: { createdAt: "desc" }, select: { body: true, createdAt: true, senderId: true } },
        _count: { select: { messages: true } } },
    });
    return res.json({ data: rows.map((row) => ({ ...row, unreadCount: 0 })) });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể tải hội thoại." }); }
});

supportRoutes.post("/conversations", async (req, res) => {
  try {
    const user = await requireUser(req);
    if (user.role !== "MEMBER") return res.status(403).json({ message: "Chỉ hội viên mới được mở yêu cầu hỗ trợ từ khu vực này." });
    const scope = await scopeFor(user);
    const member = await prisma.member.findUnique({ where: { id: scope.memberId } });
    if (!member) return res.status(404).json({ message: "Không tìm thấy hồ sơ hội viên." });
    const subject = String(req.body?.subject ?? "").trim().slice(0, 120);
    const body = String(req.body?.message ?? "").trim();
    const category = String(req.body?.category ?? "GENERAL");
    if (!subject || !body || body.length > 4000 || !categories.has(category)) return res.status(400).json({ message: "Vui lòng nhập tiêu đề, nội dung hợp lệ và chọn chủ đề." });
    let staff = await prisma.user.findMany({ where: { role: "STAFF", isActive: true, approvalStatus: "ACTIVE", userBranches: { some: { branchId: member.branchId } } }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 });
    // Single-location deployment: nếu Staff chưa được gắn userBranches,
    // vẫn ưu tiên giao cho Staff đang hoạt động thay vì đẩy thẳng lên Admin.
    if (!staff.length) staff = await prisma.user.findMany({ where: { role: "STAFF", isActive: true, approvalStatus: "ACTIVE" }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 });
    const admin = staff.length ? [] : await prisma.user.findMany({ where: { role: "SUPER_ADMIN", isActive: true, approvalStatus: "ACTIVE" }, select: { id: true }, take: 1 });
    const assigneeId = staff[0]?.id ?? admin[0]?.id ?? null;
    const conversation = await prisma.supportConversation.create({ data: {
      branchId: member.branchId, memberId: member.id, createdById: user.id, assignedToId: assigneeId,
      subject, category, status: "OPEN", messages: { create: { senderId: user.id, body } },
    }, select: { id: true, subject: true, status: true, createdAt: true } });
    if (assigneeId) await prisma.notification.create({ data: { userId: assigneeId, type: "SUPPORT_CHAT", title: "Yêu cầu hỗ trợ mới", message: `${member.fullName}: ${subject}`, entity: "support", entityId: conversation.id } });
    return res.status(201).json({ data: conversation });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể tạo hội thoại." }); }
});

supportRoutes.get("/conversations/:id/messages", async (req, res) => {
  try {
    const user = await requireUser(req);
    const scope = await scopeFor(user);
    const conversation = await prisma.supportConversation.findFirst({ where: { id: req.params.id, ...scope,
      ...(user.role === "STAFF" ? { assignedToId: user.id } : {}) }, select: { id: true, status: true } });
    if (!conversation) return res.status(404).json({ message: "Không tìm thấy hội thoại." });
    const messages = await prisma.supportMessage.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: "asc" }, take: 200, include: { sender: { select: { id: true, fullName: true, role: true } } } });
    await prisma.supportMessage.updateMany({ where: { conversationId: conversation.id, senderId: { not: user.id }, readAt: null }, data: { readAt: new Date() } });
    return res.json({ data: messages, conversation });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể tải tin nhắn." }); }
});

supportRoutes.post("/conversations/:id/messages", async (req, res) => {
  try {
    const user = await requireUser(req);
    const scope = await scopeFor(user);
    const body = String(req.body?.body ?? "").trim();
    if (!body || body.length > 4000) return res.status(400).json({ message: "Tin nhắn phải có nội dung và không quá 4.000 ký tự." });
    const conversation = await prisma.supportConversation.findFirst({ where: { id: req.params.id, ...scope,
      ...(user.role === "STAFF" ? { assignedToId: user.id } : {}) } });
    if (!conversation) return res.status(404).json({ message: "Không tìm thấy hội thoại." });
    if (conversation.status === "CLOSED") return res.status(409).json({ message: "Hội thoại đã đóng. Hãy tạo yêu cầu hỗ trợ mới." });
    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.supportMessage.create({ data: { conversationId: conversation.id, senderId: user.id, body }, include: { sender: { select: { id: true, fullName: true, role: true } } } });
      await tx.supportConversation.update({ where: { id: conversation.id }, data: { lastMessageAt: created.createdAt, status: user.role === "MEMBER" ? "WAITING" : "IN_PROGRESS" } });
      const recipientId = user.role === "MEMBER" ? conversation.assignedToId : conversation.memberId;
      if (recipientId) {
        const recipient = user.role === "MEMBER" ? recipientId : (await tx.user.findUnique({ where: { memberId: recipientId }, select: { id: true } }))?.id;
        if (recipient) await tx.notification.create({ data: { userId: recipient, type: "SUPPORT_CHAT_MESSAGE", title: "Tin nhắn hỗ trợ mới", message: body.slice(0, 180), entity: "support", entityId: conversation.id } });
      }
      return created;
    });
    return res.status(201).json({ data: message });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể gửi tin nhắn." }); }
});

supportRoutes.patch("/conversations/:id", async (req, res) => {
  try {
    const user = await requireUser(req);
    if (!canManage(user)) return res.status(403).json({ message: "Bạn không có quyền cập nhật hội thoại." });
    const conversation = await prisma.supportConversation.findFirst({ where: { id: req.params.id, ...(user.role === "STAFF" ? { assignedToId: user.id } : { branchId: await getMainBranchId() }) } });
    if (!conversation) return res.status(404).json({ message: "Không tìm thấy hội thoại." });
    const status = String(req.body?.status ?? "");
    const data: any = {};
    if (status) { if (!statuses.has(status)) return res.status(400).json({ message: "Trạng thái không hợp lệ." }); data.status = status; if (status === "RESOLVED") data.resolvedAt = new Date(); if (status === "CLOSED") data.closedAt = new Date(); }
    if (req.body?.assignToMe === true) {
      if (user.role === "STAFF" && conversation.assignedToId && conversation.assignedToId !== user.id) {
        return res.status(409).json({ message: "Hội thoại đã được giao cho nhân viên khác." });
      }
      data.assignedToId = user.id;
    }
    if (!Object.keys(data).length) return res.status(400).json({ message: "Không có thay đổi hợp lệ." });
    const updated = await prisma.supportConversation.update({ where: { id: conversation.id }, data, select: { id: true, status: true, assignedToId: true } });
    if (conversation.crmActivityId && data.assignedToId) {
      await prisma.crmActivity.update({ where: { id: conversation.crmActivityId }, data: { assignedToId: data.assignedToId } });
    }
    return res.json({ data: updated });
  } catch (error) { const status = (error as any)?.status; return res.status(status ?? 500).json({ message: status ? (error as any).message : "Không thể cập nhật hội thoại." }); }
});