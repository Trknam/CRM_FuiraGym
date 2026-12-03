import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const EXERCISE_MEDIA_DIRECTORY = path.resolve(
  process.env.EXERCISE_MEDIA_DIR ?? path.join(process.cwd(), "uploads", "exercises"),
);

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};

export type StoredExerciseMedia = {
  storageKey: string;
  mimeType: string;
  fileSize: number;
  type: "IMAGE" | "VIDEO";
};

function hasValidSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (mimeType === "image/gif") return ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6));
  if (mimeType === "video/mp4" || mimeType === "video/quicktime") return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
  if (mimeType === "video/webm") return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

export async function storeExerciseMedia(file: File): Promise<StoredExerciseMedia> {
  const mimeType = file.type.toLowerCase();
  const extension = MIME_EXTENSIONS[mimeType];
  if (!extension) throw new Error("Định dạng ảnh/video không được hỗ trợ.");

  const type = mimeType.startsWith("image/") ? "IMAGE" : "VIDEO";
  const maxBytes = type === "IMAGE" ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(type === "IMAGE" ? "Mỗi ảnh phải có dung lượng tối đa 10 MB." : "Mỗi video phải có dung lượng tối đa 100 MB.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidSignature(buffer, mimeType)) throw new Error("Nội dung tệp không khớp với định dạng đã chọn.");

  await mkdir(EXERCISE_MEDIA_DIRECTORY, { recursive: true });
  const storageKey = `${randomUUID()}${extension}`;
  await writeFile(path.join(EXERCISE_MEDIA_DIRECTORY, storageKey), buffer, { flag: "wx" });
  return { storageKey, mimeType, fileSize: buffer.length, type };
}

export async function removeExerciseMediaFile(storageKey: string) {
  if (!/^[a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm|mov)$/i.test(storageKey)) return;
  await unlink(path.join(EXERCISE_MEDIA_DIRECTORY, storageKey)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}