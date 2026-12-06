"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exercisesRoutes = void 0;
const express_1 = require("express");
const node_stream_1 = require("node:stream");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const valkey_1 = require("../cache/valkey");
const keys_1 = require("../cache/keys");
const activity_1 = require("../services/activity");
const exercise_media_storage_1 = require("../services/exercise-media-storage");
const mediaOut = (item) => ({
    id: item.id,
    type: item.type,
    url: item.url,
    storageKey: item.storageKey,
    originalName: item.originalName,
    mimeType: item.mimeType,
    fileSize: item.fileSize,
    sortOrder: item.sortOrder,
    sourceType: item.sourceType,
    rightsStatus: item.rightsStatus,
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    licenseName: item.licenseName,
    licenseUrl: item.licenseUrl,
    attribution: item.attribution,
    verifiedAt: item.verifiedAt,
});
const out = (x) => ({
    id: x.id,
    name: x.name,
    muscle: x.muscle,
    equipment: x.equipment ?? "",
    level: x.level,
    description: x.description ?? "",
    instructions: x.instructions ?? "",
    safetyNotes: x.safetyNotes ?? "",
    media: (x.media ?? []).map(mediaOut),
});
const mediaInclude = { media: { orderBy: [{ type: "asc" }, { sortOrder: "asc" }] } };
exports.exercisesRoutes = (0, express_1.Router)();
async function parseUploadedFiles(req) {
    const contentLength = Number(req.headers["content-length"] ?? 0);
    if (!contentLength || contentLength > 120 * 1024 * 1024) {
        throw new Error("Tổng dung lượng tải lên phải nhỏ hơn 120 MB.");
    }
    const headers = new Headers({ "content-type": String(req.headers["content-type"] ?? "") });
    const body = node_stream_1.Readable.toWeb(req);
    const request = new Request("http://localhost/exercise-media", {
        method: "POST",
        headers,
        body,
        duplex: "half",
    });
    const form = await request.formData();
    const files = form.getAll("files").filter((value) => typeof value !== "string");
    if (!files.length)
        throw new Error("Hãy chọn ít nhất một ảnh hoặc video.");
    if (files.length > 10)
        throw new Error("Mỗi lần chỉ được tải tối đa 10 tệp.");
    const actualTotalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (actualTotalBytes > 120 * 1024 * 1024)
        throw new Error("Tổng dung lượng các tệp phải nhỏ hơn 120 MB.");
    return { files, form };
}
exports.exercisesRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.read");
        const key = keys_1.cacheKeys.exercises();
        const cached = await (0, valkey_1.cacheGet)(key);
        if (cached)
            return res.json({ data: cached, cached: true });
        const rows = await prisma_1.prisma.exercise.findMany({
            where: { isActive: true },
            orderBy: { name: "asc" },
            include: mediaInclude,
        });
        const data = rows.map(out);
        await (0, valkey_1.cacheSet)(key, data, 300);
        return res.json({ data, cached: false });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy kho bài tập." });
    }
});
exports.exercisesRoutes.get("/:id", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.read");
        const row = await prisma_1.prisma.exercise.findFirst({
            where: { id: String(req.params.id), isActive: true },
            include: mediaInclude,
        });
        if (!row)
            return res.status(404).json({ message: "Không tìm thấy bài tập." });
        return res.json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy chi tiết bài tập." });
    }
});
exports.exercisesRoutes.post("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.create");
        const b = req.body ?? {};
        const name = String(b.name ?? "").trim();
        const muscle = String(b.muscle ?? "").trim();
        if (!name || !muscle)
            return res.status(400).json({ message: "Tên bài tập và nhóm cơ là bắt buộc." });
        const row = await prisma_1.prisma.exercise.create({
            data: {
                name,
                muscle,
                equipment: String(b.equipment ?? "").trim() || null,
                level: String(b.level ?? "Beginner").trim() || "Beginner",
                description: String(b.description ?? "").trim() || null,
                instructions: String(b.instructions ?? "").trim() || null,
                safetyNotes: String(b.safetyNotes ?? "").trim() || null,
            },
            include: mediaInclude,
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã tạo bài tập", entity: "exercise", entityId: row.id, targetName: row.name });
        return res.status(201).json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể tạo bài tập." });
    }
});
exports.exercisesRoutes.patch("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.update");
        const b = req.body ?? {};
        const id = String(b.id ?? "");
        const name = String(b.name ?? "").trim();
        const muscle = String(b.muscle ?? "").trim();
        if (!id || !name || !muscle)
            return res.status(400).json({ message: "Tên bài tập và nhóm cơ là bắt buộc." });
        const row = await prisma_1.prisma.exercise.update({
            where: { id },
            data: {
                name,
                muscle,
                equipment: String(b.equipment ?? "").trim() || null,
                level: String(b.level ?? "Beginner").trim() || "Beginner",
                description: String(b.description ?? "").trim() || null,
                instructions: String(b.instructions ?? "").trim() || null,
                safetyNotes: String(b.safetyNotes ?? "").trim() || null,
            },
            include: mediaInclude,
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã cập nhật bài tập", entity: "exercise", entityId: row.id, targetName: row.name });
        return res.json({ data: out(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể cập nhật bài tập." });
    }
});
exports.exercisesRoutes.post("/:id/media", async (req, res) => {
    const storedKeys = [];
    let databaseInsertSucceeded = false;
    try {
        const uploader = await (0, authorization_1.requirePermission)(req, "exercise.update");
        const exerciseId = String(req.params.id);
        const exercise = await prisma_1.prisma.exercise.findFirst({ where: { id: exerciseId, isActive: true } });
        if (!exercise)
            return res.status(404).json({ message: "Không tìm thấy bài tập." });
        const { files, form } = await parseUploadedFiles(req);
        if (form.get("rightsConfirmed") !== "true") {
            return res.status(400).json({ message: "Bạn phải xác nhận có quyền sử dụng ảnh/video trước khi tải lên." });
        }
        const [imageCount, videoCount] = await Promise.all([
            prisma_1.prisma.exerciseMedia.count({ where: { exerciseId, type: "IMAGE" } }),
            prisma_1.prisma.exerciseMedia.count({ where: { exerciseId, type: "VIDEO" } }),
        ]);
        const incomingImages = files.filter((file) => file.type.startsWith("image/")).length;
        const incomingVideos = files.length - incomingImages;
        if (imageCount + incomingImages > 8)
            throw new Error("Mỗi bài tập được đính kèm tối đa 8 ảnh.");
        if (videoCount + incomingVideos > 2)
            throw new Error("Mỗi bài tập được đính kèm tối đa 2 video.");
        const records = [];
        let nextImageOrder = imageCount;
        let nextVideoOrder = videoCount;
        const sourceUrl = (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(form.get("sourceUrl"), "URL nguồn");
        const licenseUrl = (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(form.get("licenseUrl"), "URL giấy phép");
        const sourceName = String(form.get("sourceName") ?? "Nội dung do phòng gym cung cấp").trim().slice(0, 255) || "Nội dung do phòng gym cung cấp";
        const licenseName = String(form.get("licenseName") ?? "").trim().slice(0, 255) || null;
        const attribution = String(form.get("attribution") ?? "").trim().slice(0, 2000) || null;
        for (const file of files) {
            const stored = await (0, exercise_media_storage_1.storeExerciseMedia)(file);
            storedKeys.push(stored.storageKey);
            const sortOrder = stored.type === "IMAGE" ? nextImageOrder++ : nextVideoOrder++;
            records.push({
                exerciseId,
                type: stored.type,
                url: `/api/exercises/media/${stored.storageKey}`,
                storageKey: stored.storageKey,
                originalName: file.name.slice(0, 255),
                mimeType: stored.mimeType,
                fileSize: stored.fileSize,
                sortOrder,
                sourceType: "UPLOAD",
                rightsStatus: "DECLARED",
                sourceName,
                sourceUrl,
                licenseName,
                licenseUrl,
                attribution,
                uploadedById: typeof uploader.id === "string" ? uploader.id : null,
            });
        }
        await prisma_1.prisma.exerciseMedia.createMany({ data: records });
        databaseInsertSucceeded = true;
        const media = await prisma_1.prisma.exerciseMedia.findMany({
            where: { exerciseId },
            orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã tải ảnh/video hướng dẫn bài tập", entity: "exercise", entityId: exerciseId, targetName: exercise.name });
        return res.status(201).json({ data: media.map(mediaOut) });
    }
    catch (error) {
        if (!databaseInsertSucceeded)
            await Promise.all(storedKeys.map((key) => (0, exercise_media_storage_1.removeExerciseMediaFile)(key).catch(() => undefined)));
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(400).json({ message: error instanceof Error ? error.message : "Không thể tải ảnh/video." });
    }
});
exports.exercisesRoutes.post("/:id/media/external", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.update");
        const exerciseId = String(req.params.id);
        const exercise = await prisma_1.prisma.exercise.findFirst({ where: { id: exerciseId, isActive: true } });
        if (!exercise)
            return res.status(404).json({ message: "Không tìm thấy bài tập." });
        const type = req.body?.type;
        if (type !== "IMAGE" && type !== "VIDEO")
            return res.status(400).json({ message: "Loại media phải là IMAGE hoặc VIDEO." });
        const url = (0, exercise_media_storage_1.validateExternalExerciseMediaUrl)(req.body?.url, type);
        const sourceName = String(req.body?.sourceName ?? "").trim().slice(0, 255);
        const licenseName = String(req.body?.licenseName ?? "").trim().slice(0, 255);
        const licenseUrl = (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(req.body?.licenseUrl, "URL giấy phép");
        if (!sourceName || !licenseName || !licenseUrl) {
            return res.status(400).json({ message: "Media bên ngoài bắt buộc có tên nguồn, tên giấy phép và URL giấy phép." });
        }
        const [imageCount, videoCount] = await Promise.all([
            prisma_1.prisma.exerciseMedia.count({ where: { exerciseId, type: "IMAGE" } }),
            prisma_1.prisma.exerciseMedia.count({ where: { exerciseId, type: "VIDEO" } }),
        ]);
        if (type === "IMAGE" && imageCount >= 8)
            return res.status(400).json({ message: "Mỗi bài tập được đính kèm tối đa 8 ảnh." });
        if (type === "VIDEO" && videoCount >= 2)
            return res.status(400).json({ message: "Mỗi bài tập được đính kèm tối đa 2 video." });
        const row = await prisma_1.prisma.exerciseMedia.create({
            data: {
                exerciseId,
                type,
                url,
                sourceType: "EXTERNAL",
                rightsStatus: "UNVERIFIED",
                sourceName,
                sourceUrl: (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(req.body?.sourceUrl, "URL nguồn"),
                licenseName,
                licenseUrl,
                attribution: String(req.body?.attribution ?? "").trim().slice(0, 2000) || null,
                sortOrder: type === "IMAGE" ? imageCount : videoCount,
            },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã thêm media ngoài cho bài tập", entity: "exercise", entityId: exerciseId, targetName: exercise.name });
        return res.status(201).json({ data: mediaOut(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(400).json({ message: error instanceof Error ? error.message : "Không thể thêm media bên ngoài." });
    }
});
exports.exercisesRoutes.patch("/:id/media/:mediaId/verification", async (req, res) => {
    try {
        // settings.update is SUPER_ADMIN-only in the current permission matrix.
        await (0, authorization_1.requirePermission)(req, "settings.update");
        const status = req.body?.rightsStatus;
        if (status !== "VERIFIED" && status !== "REJECTED") {
            return res.status(400).json({ message: "Trạng thái xác minh phải là VERIFIED hoặc REJECTED." });
        }
        const existing = await prisma_1.prisma.exerciseMedia.findFirst({
            where: { id: String(req.params.mediaId), exerciseId: String(req.params.id), sourceType: "EXTERNAL" },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy media bên ngoài." });
        const row = await prisma_1.prisma.exerciseMedia.update({
            where: { id: existing.id },
            data: { rightsStatus: status, verifiedAt: status === "VERIFIED" ? new Date() : null },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: status === "VERIFIED" ? "đã xác minh quyền media" : "đã từ chối media", entity: "exercise", entityId: existing.exerciseId, targetName: existing.sourceName ?? existing.url });
        return res.json({ data: mediaOut(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể cập nhật trạng thái xác minh media." });
    }
});
exports.exercisesRoutes.patch("/:id/media/:mediaId", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.update");
        const existing = await prisma_1.prisma.exerciseMedia.findFirst({
            where: { id: String(req.params.mediaId), exerciseId: String(req.params.id) },
        });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy tệp đính kèm." });
        const sourceName = String(req.body?.sourceName ?? "").trim().slice(0, 255);
        const sourceUrl = (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(req.body?.sourceUrl, "URL nguồn");
        const licenseName = String(req.body?.licenseName ?? "").trim().slice(0, 255) || null;
        const licenseUrl = (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)(req.body?.licenseUrl, "URL giấy phép");
        const attribution = String(req.body?.attribution ?? "").trim().slice(0, 2000) || null;
        if (existing.sourceType === "EXTERNAL" && (!sourceName || !licenseName || !licenseUrl)) {
            return res.status(400).json({ message: "Media bên ngoài bắt buộc có tên nguồn, tên giấy phép và URL giấy phép." });
        }
        const rightsMetadataChanged = existing.sourceType === "EXTERNAL" && (existing.sourceName !== sourceName || existing.sourceUrl !== sourceUrl ||
            existing.licenseName !== licenseName || existing.licenseUrl !== licenseUrl ||
            existing.attribution !== attribution);
        const row = await prisma_1.prisma.exerciseMedia.update({
            where: { id: existing.id },
            data: {
                sourceName: sourceName || existing.sourceName,
                sourceUrl,
                licenseName,
                licenseUrl,
                attribution,
                ...(rightsMetadataChanged ? { rightsStatus: "UNVERIFIED", verifiedAt: null } : {}),
            },
        });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã cập nhật nguồn và giấy phép media", entity: "exercise", entityId: existing.exerciseId, targetName: row.sourceName ?? row.url });
        return res.json({ data: mediaOut(row) });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể cập nhật thông tin nguồn/giấy phép media." });
    }
});
exports.exercisesRoutes.delete("/:id/media/:mediaId", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.update");
        const media = await prisma_1.prisma.exerciseMedia.findFirst({
            where: { id: String(req.params.mediaId), exerciseId: String(req.params.id) },
        });
        if (!media)
            return res.status(404).json({ message: "Không tìm thấy tệp đính kèm." });
        await prisma_1.prisma.exerciseMedia.delete({ where: { id: media.id } });
        if (media.sourceType === "UPLOAD" && media.storageKey)
            await (0, exercise_media_storage_1.removeExerciseMediaFile)(media.storageKey);
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        return res.json({ message: "Đã xóa tệp đính kèm." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể xóa tệp đính kèm." });
    }
});
exports.exercisesRoutes.delete("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "exercise.delete");
        const id = String(req.body?.id ?? "").trim();
        const existing = await prisma_1.prisma.exercise.findUnique({ where: { id } });
        if (!existing)
            return res.status(404).json({ message: "Không tìm thấy bài tập." });
        await prisma_1.prisma.exercise.update({ where: { id }, data: { isActive: false } });
        await (0, valkey_1.cacheDelete)(keys_1.cacheKeys.exercises());
        await (0, activity_1.recordActivity)({ req, action: "đã ngừng bài tập", entity: "exercise", entityId: existing.id, targetName: existing.name });
        return res.json({ message: "Đã ngừng bài tập." });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể xóa bài tập." });
    }
});
