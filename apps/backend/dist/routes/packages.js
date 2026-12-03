"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.packagesRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const branches_1 = require("../api/branches");
const activity_1 = require("../services/activity");
exports.packagesRoutes = (0, express_1.Router)();
const label = (s) => (s === "ACTIVE" ? "Đang bán" : "Tạm dừng");
const formatDuration = (days) => days % 365 === 0 ? `${days / 365} năm` : days % 30 === 0 ? `${days / 30} tháng` : `${days} ngày`;
const map = (x) => ({
    id: x.id,
    name: x.name,
    duration: formatDuration(x.durationDays),
    durationDays: x.durationDays,
    price: Number(x.price),
    status: label(x.status),
});
exports.packagesRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "package.read");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const scope = ids === null ? "all" : ids.sort().join(",") || "none";
        const status = String(req.query.status ?? "all");
        const key = keys_1.cacheKeys.packages(scope, status);
        const cached = await (0, valkey_1.cacheGet)(key);
        if (cached)
            return res.json({ data: cached, cached: true });
        const rows = await prisma_1.prisma.gymPackage.findMany({
            where: {
                ...(ids === null ? {} : { branchId: { in: ids } }),
                ...(status === "ACTIVE" || status === "INACTIVE" ? { status } : {}),
            },
            orderBy: { createdAt: "desc" },
        });
        const data = rows.map(map);
        await (0, valkey_1.cacheSet)(key, data, 60);
        return res.json({ data, cached: false });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy danh sách gói tập." });
    }
});
exports.packagesRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "package.create");
        const b = req.body ?? {};
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const branchId = await (0, branches_1.defaultBranchId)(req);
        const durationDays = Number(b.durationDays ?? (Number(b.duration) * 30));
        const price = Number(b.price);
        if (!branchId ||
            !String(b.name ?? "").trim() ||
            !Number.isSafeInteger(durationDays) ||
            durationDays <= 0 ||
            !Number.isFinite(price) ||
            price < 0)
            return res.status(400).json({ message: "Thông tin gói tập không hợp lệ." });
        if (ids !== null && !ids.includes(branchId))
            return res.status(403).json({ message: "Bạn không có quyền tại chi nhánh này." });
        const count = await prisma_1.prisma.gymPackage.count({ where: { branchId } });
        const row = await prisma_1.prisma.gymPackage.create({
            data: {
                branchId,
                code: `PKG-${String(count + 1).padStart(4, "0")}`,
                name: String(b.name).trim(),
                durationDays,
                price,
                status: b.status === "Tạm dừng" ? "INACTIVE" : "ACTIVE",
            },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages("all", "all"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "all"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "ACTIVE"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "INACTIVE"));
        await (0, activity_1.recordActivity)({ req, action: "đã tạo gói tập", entity: "package", entityId: row.id, targetName: row.name, branchId, details: "Thời hạn: " + row.durationDays + " ngày; giá: " + Number(row.price).toLocaleString("vi-VN") + " VNĐ." });
        return res.status(201).json({ data: map(row) });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể tạo gói tập." });
    }
});
exports.packagesRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "package.update");
        const b = req.body ?? {};
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const existing = await prisma_1.prisma.gymPackage.findFirst({
            where: { id: String(b.id), ...(ids === null ? {} : { branchId: { in: ids } }) },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy gói tập." });
        const durationDays = Number(b.durationDays ?? (b.duration !== undefined ? Number(b.duration) * 30 : existing.durationDays));
        const price = Number(b.price ?? existing.price);
        if (!String(b.name ?? existing.name).trim() ||
            !Number.isSafeInteger(durationDays) ||
            durationDays <= 0 ||
            !Number.isFinite(price) ||
            price < 0)
            return res.status(400).json({ message: "Thông tin gói tập không hợp lệ." });
        const row = await prisma_1.prisma.gymPackage.update({
            where: { id: existing.id },
            data: {
                name: String(b.name ?? existing.name).trim(),
                durationDays,
                price,
                status: b.status === "Tạm dừng" ? "INACTIVE" : "ACTIVE",
            },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages("all", "all"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(existing.branchId, "all"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(existing.branchId, "ACTIVE"));
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(existing.branchId, "INACTIVE"));
        await (0, activity_1.recordActivity)({ req, action: "đã cập nhật gói tập", entity: "package", entityId: row.id, targetName: row.name, branchId: row.branchId, details: "Thời hạn: " + row.durationDays + " ngày; giá: " + Number(row.price).toLocaleString("vi-VN") + " VNĐ; trạng thái: " + row.status + "." });
        return res.json({ data: map(row) });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể cập nhật gói tập." });
    }
});
exports.packagesRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "package.delete");
        const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
        const packageIds = Array.from(new Set(Array.isArray(req.body?.ids) ? req.body.ids.map((value) => String(value).trim()).filter(Boolean) : [String(req.body?.id ?? "").trim()].filter(Boolean)));
        if (packageIds.length === 0)
            return res.status(400).json({ message: "Chưa chọn gói tập." });
        const existing = await prisma_1.prisma.gymPackage.findMany({
            where: { id: { in: packageIds }, ...(ids === null ? {} : { branchId: { in: ids } }) },
        });
        if (existing.length === 0)
            return res.status(404).json({ message: "Không tìm thấy gói tập." });
        await prisma_1.prisma.gymPackage.updateMany({ where: { id: { in: existing.map((item) => item.id) } }, data: { status: "INACTIVE" } });
        const updated = await prisma_1.prisma.gymPackage.findMany({ where: { id: { in: existing.map((item) => item.id) } } });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages("all", "all"));
        for (const branchId of Array.from(new Set(existing.map((item) => item.branchId)))) {
            await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "all"));
            await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "ACTIVE"));
            await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.packages(branchId, "INACTIVE"));
        }
        for (const item of existing)
            await (0, activity_1.recordActivity)({ req, action: "đã tạm dừng gói tập", entity: "package", entityId: item.id, targetName: item.name, branchId: item.branchId });
        return res.json({ message: "Đã tạm dừng gói tập.", data: updated.map(map) });
    }
    catch (error) {
        const s = error?.status;
        if (s)
            return res.status(s).json({ message: error.message });
        return res.status(500).json({ message: "Không thể xóa gói tập." });
    }
});
