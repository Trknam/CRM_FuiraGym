import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { hasPermission, type AppRole } from "../auth/permissions";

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

/** Chỉ người dùng có quyền đọc kho bài tập mới được truy cập media đã khai báo/xác minh. */
export function canReadExerciseMedia(role: string, rightsStatus: string, exerciseIsActive: boolean) {
  const knownRole = ["SUPER_ADMIN", "BRANCH_MANAGER", "STAFF", "MEMBER"].includes(role);
  return knownRole && exerciseIsActive && (rightsStatus === "DECLARED" || rightsStatus === "VERIFIED") &&
    hasPermission(role as AppRole, "exercise.read");
}

const DEFAULT_VIDEO_MEDIA_HOSTS = [
  "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be",
  "youtube-nocookie.com", "www.youtube-nocookie.com",
  "vimeo.com", "www.vimeo.com", "player.vimeo.com",
  "commons.wikimedia.org", "upload.wikimedia.org",
];
// Free Exercise DB static images use GitHub raw; Wikimedia Commons serves file pages and media files.
const DEFAULT_IMAGE_MEDIA_HOSTS = ["raw.githubusercontent.com", "commons.wikimedia.org", "upload.wikimedia.org"];

function isPrivateOrLocalHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (isIP(host)) return true; // External media must use a public, allowlisted DNS hostname.
  return false;
}

function configuredExternalMediaHosts(type: "IMAGE" | "VIDEO") {
  const configured = (process.env.EXERCISE_MEDIA_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, ""))
    .filter(Boolean);
  const defaults = type === "IMAGE" ? DEFAULT_IMAGE_MEDIA_HOSTS : DEFAULT_VIDEO_MEDIA_HOSTS;
  return new Set([...defaults, ...configured]);
}

/** Validates an external media URL without resolving, fetching, or redirecting to it. */
export function validateExternalExerciseMediaUrl(value: unknown, type: "IMAGE" | "VIDEO" = "VIDEO"): string {
  if (typeof value !== "string" || value.length > 2048) throw new Error("URL media bên ngoài không hợp lệ.");
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error("URL media bên ngoài không hợp lệ."); }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("Chỉ chấp nhận URL HTTPS không chứa thông tin đăng nhập.");
  }
  if (parsed.port && parsed.port !== "443") throw new Error("URL không được sử dụng cổng mạng tùy chỉnh.");
  if (isPrivateOrLocalHost(hostname)) throw new Error("Không chấp nhận địa chỉ localhost hoặc IP nội bộ.");
  if (!configuredExternalMediaHosts(type).has(hostname)) throw new Error("Tên miền media chưa được cho phép cho loại tệp này.");
  return parsed.toString();
}

/** Metadata links are never fetched; require a credential-free public HTTPS URL. */
export function validateExerciseMediaMetadataUrl(value: unknown, fieldLabel: string): string | null {
  if (value == null || String(value).trim() === "") return null;
  let parsed: URL;
  try { parsed = new URL(String(value).trim()); } catch { throw new Error(`${fieldLabel} không hợp lệ.`); }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || (parsed.port && parsed.port !== "443") || isPrivateOrLocalHost(hostname)) {
    throw new Error(`${fieldLabel} phải là URL HTTPS công khai.`);
  }
  return parsed.toString();
}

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