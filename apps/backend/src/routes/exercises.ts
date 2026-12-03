import { Router } from "express";
import { Readable } from "node:stream";
import { prisma } from "../db/prisma";
import { requirePermission } from "../auth/authorization";
import { cacheDelete, cacheGet, cacheSet } from "../cache/valkey";
import { cacheKeys } from "../cache/keys";
import { recordActivity } from "../services/activity";
import { removeExerciseMediaFile, storeExerciseMedia } from "../services/exercise-media-storage";

const out = (x: any) => ({
  id: x.id,
  name: x.name,
  muscle: x.muscle,
  equipment: x.equipment ?? "",
  level: x.level,
  description: x.description ?? "",
  instructions: x.instructions ?? "",
  safetyNotes: x.safetyNotes ?? "",
  media: (x.media ?? []).map((item: any) => ({
    id: item.id,
    type: item.type,
    url: item.url,
    originalName: item.originalName,
    mimeType: item.mimeType,
    fileSize: item.fileSize,
    sortOrder: item.sortOrder,
  })),
});

const mediaInclude = { media: { orderBy: [{ type: "asc" as const }, { sortOrder: "asc" as const }] } };
export const exercisesRoutes = Router();

async function parseUploadedFiles(req: import("express").Request) {
  const contentLength = Number(req.headers["content-length"] ?? 0);
  if (!contentLength || contentLength > 120 * 1024 * 1024) {
    throw new Error("Tổng dung lượng tải lên phải nhỏ hơn 120 MB.");
  }

  const headers = new Headers({ "content-type": String(req.headers["content-type"] ?? "") });
  const body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
  const request = new Request("http://localhost/exercise-media", {
    method: "POST",
    headers,
    body,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
  const form = await request.formData();
  const files = form.getAll("files").filter((value): value is File => typeof value !== "string");
  if (!files.length) throw new Error("Hãy chọn ít nhất một ảnh hoặc video.");
  if (files.length > 10) throw new Error("Mỗi lần chỉ được tải tối đa 10 tệp.");
  return files;
}

exercisesRoutes.get("/", async (req, res) => {
  try {
    await requirePermission(req, "exercise.read");
    const key = cacheKeys.exercises();
    const cached = await cacheGet<any[]>(key);
    if (cached) return res.json({ data: cached, cached: true });
    const rows = await prisma.exercise.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: mediaInclude,
    });
    const data = rows.map(out);
    await cacheSet(key, data, 300);
    return res.json({ data, cached: false });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể lấy kho bài tập." });
  }
});

exercisesRoutes.get("/:id", async (req, res) => {
  try {
    await requirePermission(req, "exercise.read");
    const row = await prisma.exercise.findFirst({
      where: { id: String(req.params.id), isActive: true },
      include: mediaInclude,
    });
    if (!row) return res.status(404).json({ message: "Không tìm thấy bài tập." });
    return res.json({ data: out(row) });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể lấy chi tiết bài tập." });
  }
});

exercisesRoutes.post("/", async (req, res) => {
  try {
    await requirePermission(req, "exercise.create");
    const b = req.body ?? {};
    const name = String(b.name ?? "").trim();
    const muscle = String(b.muscle ?? "").trim();
    if (!name || !muscle) return res.status(400).json({ message: "Tên bài tập và nhóm cơ là bắt buộc." });
    const row = await prisma.exercise.create({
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
    await cacheDelete(cacheKeys.exercises());
    await recordActivity({ req, action: "đã tạo bài tập", entity: "exercise", entityId: row.id, targetName: row.name });
    return res.status(201).json({ data: out(row) });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể tạo bài tập." });
  }
});

exercisesRoutes.patch("/", async (req, res) => {
  try {
    await requirePermission(req, "exercise.update");
    const b = req.body ?? {};
    const id = String(b.id ?? "");
    const name = String(b.name ?? "").trim();
    const muscle = String(b.muscle ?? "").trim();
    if (!id || !name || !muscle) return res.status(400).json({ message: "Tên bài tập và nhóm cơ là bắt buộc." });
    const row = await prisma.exercise.update({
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
    await cacheDelete(cacheKeys.exercises());
    await recordActivity({ req, action: "đã cập nhật bài tập", entity: "exercise", entityId: row.id, targetName: row.name });
    return res.json({ data: out(row) });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể cập nhật bài tập." });
  }
});

exercisesRoutes.post("/:id/media", async (req, res) => {
  const storedKeys: string[] = [];
  try {
    await requirePermission(req, "exercise.update");
    const exerciseId = String(req.params.id);
    const exercise = await prisma.exercise.findFirst({ where: { id: exerciseId, isActive: true } });
    if (!exercise) return res.status(404).json({ message: "Không tìm thấy bài tập." });

    const files = await parseUploadedFiles(req);
    const [imageCount, videoCount] = await Promise.all([
      prisma.exerciseMedia.count({ where: { exerciseId, type: "IMAGE" } }),
      prisma.exerciseMedia.count({ where: { exerciseId, type: "VIDEO" } }),
    ]);
    const incomingImages = files.filter((file) => file.type.startsWith("image/")).length;
    const incomingVideos = files.length - incomingImages;
    if (imageCount + incomingImages > 8) throw new Error("Mỗi bài tập được đính kèm tối đa 8 ảnh.");
    if (videoCount + incomingVideos > 2) throw new Error("Mỗi bài tập được đính kèm tối đa 2 video.");

    const records = [];
    for (const [index, file] of files.entries()) {
      const stored = await storeExerciseMedia(file);
      storedKeys.push(stored.storageKey);
      records.push({
        exerciseId,
        type: stored.type,
        url: `/api/exercises/media/${stored.storageKey}`,
        storageKey: stored.storageKey,
        originalName: file.name.slice(0, 255),
        mimeType: stored.mimeType,
        fileSize: stored.fileSize,
        sortOrder: stored.type === "IMAGE" ? imageCount + index : videoCount + index,
      });
    }

    await prisma.exerciseMedia.createMany({ data: records });
    const media = await prisma.exerciseMedia.findMany({
      where: { exerciseId },
      orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
    });
    await cacheDelete(cacheKeys.exercises());
    await recordActivity({ req, action: "đã tải ảnh/video hướng dẫn bài tập", entity: "exercise", entityId: exerciseId, targetName: exercise.name });
    return res.status(201).json({ data: media.map((item) => ({ id: item.id, type: item.type, url: item.url, originalName: item.originalName, mimeType: item.mimeType, fileSize: item.fileSize, sortOrder: item.sortOrder })) });
  } catch (error) {
    await Promise.all(storedKeys.map((key) => removeExerciseMediaFile(key).catch(() => undefined)));
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(400).json({ message: error instanceof Error ? error.message : "Không thể tải ảnh/video." });
  }
});

exercisesRoutes.delete("/:id/media/:mediaId", async (req, res) => {
  try {
    await requirePermission(req, "exercise.update");
    const media = await prisma.exerciseMedia.findFirst({
      where: { id: String(req.params.mediaId), exerciseId: String(req.params.id) },
    });
    if (!media) return res.status(404).json({ message: "Không tìm thấy tệp đính kèm." });
    await prisma.exerciseMedia.delete({ where: { id: media.id } });
    await removeExerciseMediaFile(media.storageKey);
    await cacheDelete(cacheKeys.exercises());
    return res.json({ message: "Đã xóa tệp đính kèm." });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể xóa tệp đính kèm." });
  }
});

exercisesRoutes.delete("/", async (req, res) => {
  try {
    await requirePermission(req, "exercise.delete");
    const id = String(req.body?.id ?? "").trim();
    const existing = await prisma.exercise.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ message: "Không tìm thấy bài tập." });
    await prisma.exercise.update({ where: { id }, data: { isActive: false } });
    await cacheDelete(cacheKeys.exercises());
    await recordActivity({ req, action: "đã ngừng bài tập", entity: "exercise", entityId: existing.id, targetName: existing.name });
    return res.json({ message: "Đã ngừng bài tập." });
  } catch (error) {
    const status = (error as any)?.status;
    if (status) return res.status(status).json({ message: (error as any).message });
    return res.status(500).json({ message: "Không thể xóa bài tập." });
  }
});