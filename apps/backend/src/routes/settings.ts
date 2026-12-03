import { Router } from "express";
import { prisma } from "../db/prisma";
import { requirePermission, getAccessibleBranchIds } from "../auth/authorization";
import { cacheDelete, cacheGet, cacheSet } from "../cache/valkey";
import { cacheKeys } from "../cache/keys";
import { defaultBranchId } from "../api/branches";
import { recordActivity } from "../services/activity";
const out = (x: any) => ({ id: x.id, name: x.name, value: x.value, group: x.group });
export const settingsRoutes = Router();
settingsRoutes.get("/center", async (req, res) => {
    try {
        await requirePermission(req, "settings.read");
        const branchId = await defaultBranchId(req);
        if (!branchId) return res.status(404).json({ message: "Chưa có thông tin trung tâm." });
        const branch = await prisma.branch.findUnique({
            where: { id: branchId },
            select: { id: true, code: true, name: true, address: true, phone: true, email: true },
        });
        if (!branch) return res.status(404).json({ message: "Không tìm thấy thông tin trung tâm." });
        return res.json({ data: branch });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any)?.message });
        return res.status(500).json({ message: "Không thể lấy thông tin trung tâm." });
    }
});
settingsRoutes.patch("/center", async (req, res) => {
    try {
        await requirePermission(req, "settings.update");
        const branchId = await defaultBranchId(req);
        if (!branchId) return res.status(404).json({ message: "Chưa có thông tin trung tâm." });
        const name = String(req.body?.name ?? "").trim();
        const address = String(req.body?.address ?? "").trim() || null;
        const phone = String(req.body?.phone ?? "").replace(/\s+/g, "").trim() || null;
        const email = String(req.body?.email ?? "").trim().toLowerCase() || null;
        if (!name) return res.status(400).json({ message: "Tên trung tâm là bắt buộc." });
        if (email && !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: "Email trung tâm không hợp lệ." });
        const branch = await prisma.branch.update({
            where: { id: branchId },
            data: { name, address, phone, email },
            select: { id: true, code: true, name: true, address: true, phone: true, email: true },
        });
        await cacheDelete(cacheKeys.settings("all"));
        await recordActivity({ req, action: "đã cập nhật thông tin trung tâm", entity: "center", entityId: branch.id, targetName: branch.name, branchId });
        return res.json({ data: branch });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any)?.message });
        return res.status(500).json({ message: "Không thể cập nhật thông tin trung tâm." });
    }
});
settingsRoutes.get("/", async (req, res) => {
    try {
        await requirePermission(req, "settings.read");
        const ids = await getAccessibleBranchIds(req),
            key = cacheKeys.settings(ids === null ? "all" : ids.sort().join(",") || "none"),
            cached = await cacheGet<any[]>(key);
        if (cached) return res.json({ data: cached, cached: true });
        const rows = await prisma.gymSetting.findMany({
            where: ids === null ? {} : { branchId: { in: ids } },
            orderBy: { name: "asc" },
        });
        const data = rows.map(out);
        await cacheSet(key, data, 120);
        return res.json({ data, cached: false });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[settings] list failed", error);
        return res.status(500).json({ message: "Không thể lấy cài đặt." });
    }
});
settingsRoutes.post("/", async (req, res) => {
    try {
        await requirePermission(req, "settings.update");
        const b = req.body ?? {},
            branchId = await defaultBranchId(req),
            name = String(b.name ?? "").trim();
        if (!name) return res.status(400).json({ message: "Tên cài đặt là bắt buộc." });
        const duplicate = await prisma.gymSetting.findFirst({ where: { branchId, name } });
        if (duplicate) return res.status(409).json({ message: "Tên cài đặt đã tồn tại." });
        const row = await prisma.gymSetting.create({
            data: {
                branchId,
                name,
                value: String(b.value ?? "").trim(),
                group: String(b.group ?? "Hệ thống").trim() || "Hệ thống",
            },
        });
        await cacheDelete(cacheKeys.settings("all"));
        await recordActivity({ req, action: "đã tạo cấu hình", entity: "setting", entityId: row.id, targetName: row.name, branchId, details: "Nhóm cấu hình: " + row.group + ". Không ghi giá trị cấu hình vào audit." });
        return res.status(201).json({ data: out(row) });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[settings] create failed", error);
        return res.status(500).json({ message: "Không thể tạo cài đặt." });
    }
});
settingsRoutes.patch("/", async (req, res) => {
    try {
        await requirePermission(req, "settings.update");
        const ids = await getAccessibleBranchIds(req),
            id = String(req.body?.id ?? ""),
            existing = await prisma.gymSetting.findFirst({
                where: { id, ...(ids === null ? {} : { branchId: { in: ids } }) },
            });
        if (!existing) return res.status(404).json({ message: "Không tìm thấy cài đặt." });
        const b = req.body ?? {},
            name = String(b.name ?? existing.name).trim();
        if (!name) return res.status(400).json({ message: "Tên cài đặt là bắt buộc." });
        const duplicate = await prisma.gymSetting.findFirst({
            where: { branchId: existing.branchId, name, id: { not: id } },
        });
        if (duplicate) return res.status(409).json({ message: "Tên cài đặt đã tồn tại." });
        const row = await prisma.gymSetting.update({
            where: { id },
            data: {
                name,
                value: String(b.value ?? existing.value).trim(),
                group: String(b.group ?? existing.group).trim() || "Hệ thống",
            },
        });
        await cacheDelete(cacheKeys.settings("all"));
        await recordActivity({ req, action: "đã cập nhật cấu hình", entity: "setting", entityId: row.id, targetName: row.name, branchId: row.branchId, details: "Nhóm cấu hình: " + row.group + ". Không ghi giá trị cấu hình vào audit." });
        return res.json({ data: out(row) });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[settings] update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật cài đặt." });
    }
});
settingsRoutes.delete("/", async (req, res) => {
    try {
        await requirePermission(req, "settings.update");
        const ids = await getAccessibleBranchIds(req),
            id = String(req.body?.id ?? ""),
            existing = await prisma.gymSetting.findFirst({
                where: { id, ...(ids === null ? {} : { branchId: { in: ids } }) },
            });
        if (!existing) return res.status(404).json({ message: "Không tìm thấy cài đặt." });
        await prisma.gymSetting.delete({ where: { id } });
        await cacheDelete(cacheKeys.settings("all"));
        await recordActivity({ req, action: "đã xóa cấu hình", entity: "setting", entityId: existing.id, targetName: existing.name, branchId: existing.branchId, details: "Nhóm cấu hình: " + existing.group + "." });
        return res.json({ message: "Đã xóa cài đặt." });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[settings] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa cài đặt." });
    }
});
