"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trainersRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const branches_1 = require("../api/branches");
const activity_1 = require("../services/activity");
exports.trainersRoutes = (0, express_1.Router)();
const sessionStatuses = ["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"];
function parseSessionWindow(startValue, endValue) {
    const start = new Date(String(startValue ?? ""));
    const end = new Date(String(endValue ?? ""));
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()))
        return null;
    const duration = end.getTime() - start.getTime();
    if (duration < 15 * 60_000 || duration > 4 * 60 * 60_000)
        return null;
    return { start, end };
}
exports.trainersRoutes.get("/assignments", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const status = String(req.query.status ?? "").trim();
        const rows = await prisma_1.prisma.trainerAssignment.findMany({
            where: { branchId, ...(status ? { status: status } : {}) },
            include: {
                trainer: { select: { id: true, fullName: true, phone: true, specialty: true } },
                member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
                assignedBy: { select: { id: true, fullName: true } },
            },
            orderBy: [{ status: "asc" }, { startedAt: "desc" }],
            take: 300,
        });
        return res.json({ data: rows });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] assignment list failed", error);
        return res.status(500).json({ message: "Không thể lấy danh sách phân công PT." });
    }
});
exports.trainersRoutes.post("/assignments", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "trainer.assign");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const memberId = String(req.body?.memberId ?? "").trim();
        const trainerId = String(req.body?.trainerId ?? "").trim();
        const note = String(req.body?.note ?? "").trim() || null;
        if (!memberId || !trainerId)
            return res.status(400).json({ message: "Phải chọn hội viên và PT." });
        const assignment = await prisma_1.prisma.$transaction(async (tx) => {
            const [member, trainer] = await Promise.all([
                tx.member.findFirst({ where: { id: memberId, branchId }, select: { id: true, fullName: true, status: true } }),
                tx.trainer.findFirst({ where: { id: trainerId, branchId }, select: { id: true, fullName: true, isActive: true } }),
            ]);
            if (!member)
                throw Object.assign(new Error("Không tìm thấy hội viên trong phạm vi hiện tại."), { status: 404 });
            if (member.status !== "ACTIVE")
                throw Object.assign(new Error("Chỉ có thể phân công PT cho hội viên đang hoạt động."), { status: 409 });
            if (!trainer || !trainer.isActive)
                throw Object.assign(new Error("PT không tồn tại hoặc đang tạm nghỉ."), { status: 404 });
            const current = await tx.trainerAssignment.findFirst({
                where: { branchId, memberId, status: "ACTIVE" },
                orderBy: { startedAt: "desc" },
            });
            if (current?.trainerId === trainerId)
                return current;
            if (current) {
                await tx.trainerAssignment.update({ where: { id: current.id }, data: { status: "ENDED", endedAt: new Date() } });
                await tx.trainerSession.updateMany({
                    where: { assignmentId: current.id, status: "SCHEDULED", scheduledStart: { gte: new Date() } },
                    data: { status: "CANCELLED", note: "Buổi tập được hủy do thay đổi PT phụ trách." },
                });
            }
            return tx.trainerAssignment.create({ data: { branchId, memberId, trainerId, assignedById: user.id, note } });
        }, { isolationLevel: "Serializable" });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.trainers("all"));
        try {
            await (0, activity_1.recordActivity)({ req, action: "đã phân công PT cho hội viên", entity: "trainer-assignment", entityId: assignment.id, targetName: memberId, branchId });
        }
        catch (activityError) {
            console.error("[trainers] assignment activity log failed after commit", activityError);
        }
        return res.status(201).json({ data: assignment });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Phân công vừa được thay đổi đồng thời. Vui lòng tải lại." });
        console.error("[trainers] assignment create failed", error);
        return res.status(500).json({ message: "Không thể phân công PT." });
    }
});
exports.trainersRoutes.patch("/assignments", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "trainer.assign");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const id = String(req.body?.id ?? "").trim();
        if (!id)
            return res.status(400).json({ message: "Thiếu mã phân công." });
        const current = await prisma_1.prisma.trainerAssignment.findFirst({ where: { id, branchId, status: "ACTIVE" } });
        if (!current)
            return res.status(404).json({ message: "Không tìm thấy phân công PT đang hoạt động." });
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const row = await tx.trainerAssignment.update({ where: { id }, data: { status: "ENDED", endedAt: new Date() } });
            await tx.trainerSession.updateMany({
                where: { assignmentId: id, status: "SCHEDULED", scheduledStart: { gte: new Date() } },
                data: { status: "CANCELLED", note: "Buổi tập được hủy do kết thúc phân công PT." },
            });
            return row;
        }, { isolationLevel: "Serializable" });
        try {
            await (0, activity_1.recordActivity)({ req, action: "đã kết thúc phân công PT", entity: "trainer-assignment", entityId: updated.id, targetName: updated.memberId, branchId, details: `Thao tác bởi ${user.fullName}` });
        }
        catch (activityError) {
            console.error("[trainers] assignment activity log failed after commit", activityError);
        }
        return res.json({ data: updated });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Phân công vừa được thay đổi đồng thời. Vui lòng tải lại." });
        console.error("[trainers] assignment end failed", error);
        return res.status(500).json({ message: "Không thể kết thúc phân công PT." });
    }
});
exports.trainersRoutes.get("/sessions", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const rows = await prisma_1.prisma.trainerSession.findMany({
            where: {
                branchId,
                ...(req.query.trainerId ? { trainerId: String(req.query.trainerId) } : {}),
                ...(req.query.memberId ? { memberId: String(req.query.memberId) } : {}),
                ...(req.query.status ? { status: String(req.query.status) } : {}),
            },
            include: {
                trainer: { select: { id: true, fullName: true } },
                member: { select: { id: true, fullName: true, memberCode: true } },
                workoutPlan: { select: { id: true, goal: true } },
            },
            orderBy: { scheduledStart: "desc" },
            take: 300,
        });
        return res.json({ data: rows });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] session list failed", error);
        return res.status(500).json({ message: "Không thể lấy lịch buổi tập PT." });
    }
});
exports.trainersRoutes.post("/sessions", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "trainer.session.manage");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const trainerId = String(req.body?.trainerId ?? "").trim();
        const memberId = String(req.body?.memberId ?? "").trim();
        const title = String(req.body?.title ?? "").trim();
        const window = parseSessionWindow(req.body?.scheduledStart, req.body?.scheduledEnd);
        const workoutPlanId = String(req.body?.workoutPlanId ?? "").trim() || null;
        const note = String(req.body?.note ?? "").trim() || null;
        if (!trainerId || !memberId || !title || !window) {
            return res.status(400).json({ message: "PT, hội viên, tên buổi tập và khoảng thời gian hợp lệ là bắt buộc (15 phút đến 4 giờ)." });
        }
        const session = await prisma_1.prisma.$transaction(async (tx) => {
            const assignment = await tx.trainerAssignment.findFirst({ where: { branchId, trainerId, memberId, status: "ACTIVE", trainer: { is: { isActive: true } } } });
            if (!assignment)
                throw Object.assign(new Error("Hội viên chưa được phân công cho PT này."), { status: 409 });
            if (workoutPlanId) {
                const plan = await tx.workoutPlan.findFirst({ where: { id: workoutPlanId, branchId, memberId } });
                if (!plan)
                    throw Object.assign(new Error("Giáo án không thuộc hội viên đã chọn."), { status: 400 });
            }
            const conflict = await tx.trainerSession.findFirst({
                where: {
                    branchId,
                    status: "SCHEDULED",
                    scheduledStart: { lt: window.end },
                    scheduledEnd: { gt: window.start },
                    OR: [{ trainerId }, { memberId }],
                },
                select: { id: true, trainerId: true, memberId: true },
            });
            if (conflict)
                throw Object.assign(new Error("Khung giờ bị trùng lịch của PT hoặc hội viên."), { status: 409 });
            return tx.trainerSession.create({
                data: {
                    branchId, trainerId, memberId, assignmentId: assignment.id, workoutPlanId,
                    createdById: user.id, title, note, scheduledStart: window.start, scheduledEnd: window.end,
                },
                include: { trainer: { select: { fullName: true } }, member: { select: { fullName: true } } },
            });
        }, { isolationLevel: "Serializable" });
        try {
            await (0, activity_1.recordActivity)({ req, action: "đã tạo lịch buổi tập PT", entity: "trainer-session", entityId: session.id, targetName: session.member.fullName, branchId, details: `${session.title} - ${session.trainer.fullName}` });
        }
        catch (activityError) {
            console.error("[trainers] session activity log failed after commit", activityError);
        }
        return res.status(201).json({ data: session });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        if (error?.code === "P2034")
            return res.status(409).json({ message: "Lịch vừa được thay đổi đồng thời. Vui lòng tải lại." });
        console.error("[trainers] session create failed", error);
        return res.status(500).json({ message: "Không thể tạo lịch buổi tập PT." });
    }
});
exports.trainersRoutes.patch("/sessions", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "trainer.session.manage");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const id = String(req.body?.id ?? "").trim();
        const status = String(req.body?.status ?? "").trim();
        if (!id || !sessionStatuses.includes(status))
            return res.status(400).json({ message: "Mã buổi tập hoặc trạng thái không hợp lệ." });
        const current = await prisma_1.prisma.trainerSession.findFirst({ where: { id, branchId } });
        if (!current)
            return res.status(404).json({ message: "Không tìm thấy buổi tập." });
        if (current.status !== "SCHEDULED" || status === "SCHEDULED")
            return res.status(409).json({ message: "Chỉ có thể cập nhật buổi tập đang ở trạng thái đã lên lịch." });
        const updated = await prisma_1.prisma.trainerSession.update({
            where: { id },
            data: { status: status, completedAt: status === "COMPLETED" ? new Date() : null },
        });
        try {
            await (0, activity_1.recordActivity)({ req, action: "đã cập nhật trạng thái buổi tập PT", entity: "trainer-session", entityId: updated.id, targetName: updated.memberId, branchId, details: `Trạng thái: ${status}; thao tác bởi ${user.fullName}` });
        }
        catch (activityError) {
            console.error("[trainers] session activity log failed after commit", activityError);
        }
        return res.json({ data: updated });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] session update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật trạng thái buổi tập." });
    }
});
function mapTrainer(trainer) {
    return {
        id: trainer.id,
        name: trainer.fullName,
        email: trainer.email ?? "",
        phone: trainer.phone,
        specialty: trainer.specialty ?? "",
        bio: trainer.bio ?? "",
        hourlyRate: trainer.hourlyRate == null ? "" : String(trainer.hourlyRate),
        status: trainer.isActive ? "Đang hoạt động" : "Tạm nghỉ",
    };
}
function normalizePhone(value) {
    return String(value ?? "").replace(/\s+/g, "").trim();
}
async function trainerInScope(id, branchId) {
    return prisma_1.prisma.trainer.findFirst({ where: { id, branchId } });
}
exports.trainersRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.read");
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const rows = await prisma_1.prisma.trainer.findMany({ where: { branchId }, orderBy: { createdAt: "desc" } });
        return res.json({ data: rows.map(mapTrainer), cached: false });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] list failed", error);
        return res.status(500).json({ message: "Không thể lấy danh sách PT / Trainer." });
    }
});
exports.trainersRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.create");
        const body = req.body ?? {};
        const branchId = await (0, branches_1.defaultBranchId)(req);
        if (!branchId)
            return res.status(400).json({ message: "Chưa có cơ sở để tạo PT." });
        const name = String(body.name ?? "").trim();
        const email = String(body.email ?? "").trim().toLowerCase() || null;
        const phone = normalizePhone(body.phone);
        const specialty = String(body.specialty ?? "").trim() || null;
        const bio = String(body.bio ?? "").trim() || null;
        const hourlyRate = body.hourlyRate === undefined || body.hourlyRate === "" ? null : Number(body.hourlyRate);
        if (!name || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!/^\d{9,11}$/.test(phone))
            return res.status(400).json({ message: "Số điện thoại PT không hợp lệ." });
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email PT không hợp lệ." });
        if (hourlyRate !== null && (!Number.isFinite(hourlyRate) || hourlyRate < 0))
            return res.status(400).json({ message: "Mức phí PT không hợp lệ." });
        const duplicate = await prisma_1.prisma.trainer.findFirst({ where: { branchId, OR: [{ phone }, ...(email ? [{ email }] : [])] }, select: { id: true } });
        if (duplicate)
            return res.status(409).json({ message: "Email hoặc số điện thoại PT đã tồn tại." });
        const trainer = await prisma_1.prisma.trainer.create({ data: { branchId, fullName: name, email, phone, specialty, bio, hourlyRate: hourlyRate === null ? undefined : hourlyRate } });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.trainers("all"));
        await (0, activity_1.recordActivity)({ req, action: "đã tạo PT / Trainer", entity: "trainer", entityId: trainer.id, targetName: trainer.fullName, branchId });
        return res.status(201).json({ data: mapTrainer(trainer) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] create failed", error);
        return res.status(500).json({ message: "Không thể tạo PT / Trainer." });
    }
});
exports.trainersRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.update");
        const body = req.body ?? {};
        const id = String(body.id ?? "").trim();
        const branchId = await (0, branches_1.defaultBranchId)(req);
        if (!id)
            return res.status(400).json({ message: "Thiếu mã PT." });
        const existing = await trainerInScope(id, branchId);
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy PT." });
        const name = String(body.name ?? existing.fullName).trim();
        const email = body.email === undefined ? existing.email : String(body.email ?? "").trim().toLowerCase() || null;
        const phone = normalizePhone(body.phone === undefined ? existing.phone : body.phone);
        const specialty = body.specialty === undefined ? existing.specialty : String(body.specialty ?? "").trim() || null;
        const bio = body.bio === undefined ? existing.bio : String(body.bio ?? "").trim() || null;
        const hourlyRate = body.hourlyRate === undefined || body.hourlyRate === "" ? existing.hourlyRate : Number(body.hourlyRate);
        const isActive = body.status === undefined ? existing.isActive : body.status === "Đang hoạt động";
        if (!name || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!/^\d{9,11}$/.test(phone))
            return res.status(400).json({ message: "Số điện thoại PT không hợp lệ." });
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: "Email PT không hợp lệ." });
        if (hourlyRate !== null && (!Number.isFinite(Number(hourlyRate)) || Number(hourlyRate) < 0))
            return res.status(400).json({ message: "Mức phí PT không hợp lệ." });
        const duplicate = await prisma_1.prisma.trainer.findFirst({ where: { branchId, id: { not: id }, OR: [{ phone }, ...(email ? [{ email }] : [])] }, select: { id: true } });
        if (duplicate)
            return res.status(409).json({ message: "Email hoặc số điện thoại PT đã được sử dụng." });
        const updated = await prisma_1.prisma.trainer.update({ where: { id }, data: { fullName: name, email, phone, specialty, bio, hourlyRate, isActive } });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.trainers("all"));
        await (0, activity_1.recordActivity)({ req, action: "đã cập nhật PT / Trainer", entity: "trainer", entityId: updated.id, targetName: updated.fullName, branchId });
        return res.json({ data: mapTrainer(updated) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật PT / Trainer." });
    }
});
exports.trainersRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "trainer.delete");
        const id = String(req.body?.id ?? req.query?.id ?? "").trim();
        const branchId = await (0, branches_1.defaultBranchId)(req);
        if (!id)
            return res.status(400).json({ message: "Thiếu mã PT." });
        const existing = await trainerInScope(id, branchId);
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy PT." });
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.trainer.update({ where: { id }, data: { isActive: false } });
            const activeAssignments = await tx.trainerAssignment.findMany({
                where: { branchId, trainerId: id, status: "ACTIVE" },
                select: { id: true },
            });
            const assignmentIds = activeAssignments.map((item) => item.id);
            if (assignmentIds.length) {
                await tx.trainerAssignment.updateMany({
                    where: { id: { in: assignmentIds }, status: "ACTIVE" },
                    data: { status: "ENDED", endedAt: new Date() },
                });
                await tx.trainerSession.updateMany({
                    where: { assignmentId: { in: assignmentIds }, status: "SCHEDULED", scheduledStart: { gte: new Date() } },
                    data: { status: "CANCELLED", note: "Buổi tập được hủy do PT chuyển sang trạng thái tạm nghỉ." },
                });
            }
        }, { isolationLevel: "Serializable" });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.trainers("all"));
        await (0, activity_1.recordActivity)({ req, action: "đã chuyển PT sang trạng thái Tạm nghỉ", entity: "trainer", entityId: existing.id, targetName: existing.fullName, branchId });
        return res.json({ message: "Đã chuyển PT sang trạng thái Tạm nghỉ." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[trainers] delete failed", error);
        return res.status(500).json({ message: "Không thể cập nhật PT." });
    }
});
