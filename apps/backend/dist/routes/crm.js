"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.crmRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const activity_1 = require("../services/activity");
const date_time_1 = require("../utils/date-time");
const typeMap = {
    "Gọi điện": "CALL",
    "Nhắn tin": "MESSAGE",
    "Tư vấn": "CONSULTATION",
    "Follow-up": "FOLLOW_UP",
    "Hẹn gặp": "APPOINTMENT",
    "Ghi chú chăm sóc": "NOTE",
};
const typeLabel = {
    CALL: "Gọi điện",
    MESSAGE: "Nhắn tin",
    CONSULTATION: "Tư vấn",
    FOLLOW_UP: "Follow-up",
    APPOINTMENT: "Hẹn gặp",
    NOTE: "Ghi chú chăm sóc",
};
const statusMap = {
    "Chưa xử lý": "PENDING",
    "Đã xử lý": "DONE",
};
const statusLabel = { PENDING: "Chưa xử lý", DONE: "Đã xử lý" };
const priorityMap = {
    "Thấp": "LOW", "Bình thường": "NORMAL", "Cao": "HIGH", "Khẩn cấp": "URGENT",
    LOW: "LOW", NORMAL: "NORMAL", HIGH: "HIGH", URGENT: "URGENT",
};
const priorityLabel = { LOW: "Thấp", NORMAL: "Bình thường", HIGH: "Cao", URGENT: "Khẩn cấp" };
const include = {
    member: true,
    lead: true,
    createdBy: { select: { id: true, fullName: true, email: true } },
    assignedTo: { select: { id: true, fullName: true, role: true } },
};
const out = (x) => ({
    id: x.id,
    member: x.member?.fullName ?? "",
    lead: x.lead?.fullName ?? "",
    memberId: x.memberId ?? "",
    memberPhone: x.member?.phone ?? "",
    memberEmail: x.member?.email ?? "",
    leadId: x.leadId ?? "",
    type: typeLabel[x.type],
    note: x.note ?? "",
    priority: priorityLabel[x.priority] ?? "Bình thường",
    priorityKey: x.priority ?? "NORMAL",
    outcome: x.outcome ?? "",
    nextAction: x.nextAction ?? "",
    assignedToId: x.assignedToId ?? "",
    assignedTo: x.assignedTo?.fullName ?? "Chưa phân công",
    status: statusLabel[x.status],
    date: x.scheduledAt?.toISOString() ?? "",
    createdBy: x.createdBy?.fullName ?? "—",
    overdue: x.status === "PENDING" && x.scheduledAt instanceof Date && x.scheduledAt.getTime() < Date.now(),
    overdueLabel: x.status === "PENDING" && x.scheduledAt instanceof Date && x.scheduledAt.getTime() < Date.now() ? "Quá hạn" : "—",
});
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
function parseScheduledAt(value) {
    if (value === undefined || value === null || String(value).trim() === "") {
        return { valid: true, date: null };
    }
    const date = (0, date_time_1.parseDateTime)(value);
    return { valid: date !== null, date };
}
exports.crmRoutes = (0, express_1.Router)();
exports.crmRoutes.get("/assignees", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "crm.read");
        const users = await prisma_1.prisma.user.findMany({
            where: { role: { in: ["SUPER_ADMIN", "BRANCH_MANAGER", "STAFF"] }, isActive: true, approvalStatus: "ACTIVE" },
            select: { id: true, fullName: true, role: true },
            orderBy: [{ role: "asc" }, { fullName: "asc" }],
        });
        return res.json({ data: users });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[crm] assignee list failed", error);
        return res.status(500).json({ message: "Không thể lấy danh sách nhân viên phụ trách." });
    }
});
exports.crmRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "crm.read");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const rows = await prisma_1.prisma.crmActivity.findMany({
            where: ids === null ? {} : { branchId: { in: ids } },
            include,
            orderBy: [{ status: "asc" }, { scheduledAt: "asc" }, { createdAt: "desc" }],
        });
        return res.json({ data: rows.map(out), cached: false });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[crm] list failed", error);
        return res.status(500).json({ message: "Không thể lấy lịch sử chăm sóc CRM." });
    }
});
exports.crmRoutes.post("/", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "crm.create");
        const body = req.body ?? {};
        const memberId = String(body.memberId ?? "").trim() || null;
        const leadId = String(body.leadId ?? "").trim() || null;
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const member = memberId
            ? await prisma_1.prisma.member.findFirst({ where: { id: memberId, ...(ids === null ? {} : { branchId: { in: ids } }) } })
            : null;
        const lead = leadId
            ? await prisma_1.prisma.lead.findFirst({ where: { id: leadId, ...(ids === null ? {} : { branchId: { in: ids } }) } })
            : null;
        if (memberId && !member)
            return res.status(404).json({ message: "Không tìm thấy hội viên hoặc hội viên không thuộc phạm vi truy cập." });
        if (leadId && !lead)
            return res.status(404).json({ message: "Không tìm thấy Lead hoặc Lead không thuộc phạm vi truy cập." });
        if (!member && !lead)
            return res.status(400).json({ message: "Phải chọn hội viên hoặc Lead hợp lệ." });
        if (member && lead && member.branchId !== lead.branchId) {
            return res.status(400).json({ message: "Hội viên và Lead phải thuộc cùng phạm vi quản lý." });
        }
        const branchId = member?.branchId ?? lead?.branchId;
        if (!branchId)
            return res.status(400).json({ message: "Không xác định được phạm vi của hoạt động CRM." });
        const typeInput = body.type === undefined ? "Gọi điện" : String(body.type);
        const statusInput = body.status === undefined ? "Chưa xử lý" : String(body.status);
        if (!typeMap[typeInput])
            return res.status(400).json({ message: "Loại chăm sóc không hợp lệ." });
        if (!statusMap[statusInput])
            return res.status(400).json({ message: "Trạng thái chăm sóc không hợp lệ." });
        const note = String(body.note ?? "").trim();
        if (!note)
            return res.status(400).json({ message: "Vui lòng nhập nội dung hoặc kết quả chăm sóc." });
        const priorityInput = String(body.priority ?? "Bình thường");
        if (!priorityMap[priorityInput])
            return res.status(400).json({ message: "Mức ưu tiên CRM không hợp lệ." });
        const assignedToId = String(body.assignedToId ?? user.id).trim() || user.id;
        const assignee = await prisma_1.prisma.user.findFirst({
            where: { id: assignedToId, role: { in: ["SUPER_ADMIN", "BRANCH_MANAGER", "STAFF"] }, isActive: true, approvalStatus: "ACTIVE" },
            select: { id: true },
        });
        if (!assignee)
            return res.status(400).json({ message: "Nhân viên phụ trách không hợp lệ hoặc đã bị khóa." });
        const scheduled = parseScheduledAt(body.date);
        if (!scheduled.valid)
            return res.status(400).json({ message: "Ngày giờ follow-up không hợp lệ." });
        const row = await prisma_1.prisma.crmActivity.create({
            data: {
                branchId,
                memberId: member?.id,
                leadId: lead?.id,
                createdById: user.id,
                assignedToId: assignee.id,
                type: typeMap[typeInput],
                note,
                priority: priorityMap[priorityInput],
                outcome: String(body.outcome ?? "").trim() || null,
                nextAction: String(body.nextAction ?? "").trim() || null,
                status: statusMap[statusInput],
                scheduledAt: scheduled.date,
            },
            include,
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.crm("all"));
        await (0, activity_1.recordActivity)({
            req,
            action: "đã tạo hoạt động CRM",
            entity: "crm",
            entityId: row.id,
            targetName: member?.fullName ?? lead?.fullName,
            branchId,
            details: typeLabel[row.type] + ": " + note,
        });
        return res.status(201).json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[crm] create failed", error);
        return res.status(500).json({ message: "Không thể tạo hoạt động CRM." });
    }
});
exports.crmRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "crm.update");
        const body = req.body ?? {};
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.crmActivity.findFirst({
            where: { id: String(body.id ?? ""), ...(ids === null ? {} : { branchId: { in: ids } }) },
            include,
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy hoạt động CRM." });
        const typeInput = hasOwn(body, "type") ? String(body.type) : null;
        const statusInput = hasOwn(body, "status") ? String(body.status) : null;
        if (typeInput !== null && !typeMap[typeInput])
            return res.status(400).json({ message: "Loại chăm sóc không hợp lệ." });
        if (statusInput !== null && !statusMap[statusInput])
            return res.status(400).json({ message: "Trạng thái chăm sóc không hợp lệ." });
        const scheduled = hasOwn(body, "date") ? parseScheduledAt(body.date) : null;
        if (scheduled && !scheduled.valid)
            return res.status(400).json({ message: "Ngày giờ follow-up không hợp lệ." });
        const note = hasOwn(body, "note") ? String(body.note ?? "").trim() || null : existing.note;
        const priorityInput = hasOwn(body, "priority") ? String(body.priority) : null;
        if (priorityInput !== null && !priorityMap[priorityInput])
            return res.status(400).json({ message: "Mức ưu tiên CRM không hợp lệ." });
        let assignedToId;
        if (hasOwn(body, "assignedToId")) {
            assignedToId = String(body.assignedToId ?? "").trim();
            if (!assignedToId)
                return res.status(400).json({ message: "Phải chọn nhân viên phụ trách." });
            const assignee = await prisma_1.prisma.user.findFirst({
                where: { id: assignedToId, role: { in: ["SUPER_ADMIN", "BRANCH_MANAGER", "STAFF"] }, isActive: true, approvalStatus: "ACTIVE" },
                select: { id: true },
            });
            if (!assignee)
                return res.status(400).json({ message: "Nhân viên phụ trách không hợp lệ hoặc đã bị khóa." });
        }
        const row = await prisma_1.prisma.crmActivity.update({
            where: { id: existing.id },
            data: {
                ...(typeInput !== null ? { type: typeMap[typeInput] } : {}),
                ...(statusInput !== null ? { status: statusMap[statusInput] } : {}),
                ...(hasOwn(body, "note") ? { note } : {}),
                ...(priorityInput !== null ? { priority: priorityMap[priorityInput] } : {}),
                ...(hasOwn(body, "outcome") ? { outcome: String(body.outcome ?? "").trim() || null } : {}),
                ...(hasOwn(body, "nextAction") ? { nextAction: String(body.nextAction ?? "").trim() || null } : {}),
                ...(assignedToId ? { assignedToId } : {}),
                ...(scheduled ? { scheduledAt: scheduled.date } : {}),
            },
            include,
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.crm("all"));
        await (0, activity_1.recordActivity)({
            req,
            action: "đã cập nhật hoạt động CRM",
            entity: "crm",
            entityId: row.id,
            targetName: existing.member?.fullName ?? existing.lead?.fullName,
            branchId: existing.branchId,
            details: "Cập nhật hoạt động chăm sóc: " + (row.note ?? ""),
        });
        return res.json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[crm] update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật hoạt động CRM." });
    }
});
exports.crmRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "crm.delete");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.crmActivity.findFirst({
            where: { id: String(req.body?.id ?? ""), ...(ids === null ? {} : { branchId: { in: ids } }) },
            include,
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy hoạt động CRM." });
        await prisma_1.prisma.crmActivity.delete({ where: { id: existing.id } });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.crm("all"));
        await (0, activity_1.recordActivity)({
            req,
            action: "đã xóa hoạt động CRM",
            entity: "crm",
            entityId: existing.id,
            targetName: existing.member?.fullName ?? existing.lead?.fullName,
            branchId: existing.branchId,
            details: "Đã xóa hoạt động chăm sóc: " + (existing.note ?? ""),
        });
        return res.json({ message: "Đã xóa hoạt động CRM." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[crm] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa hoạt động CRM." });
    }
});
