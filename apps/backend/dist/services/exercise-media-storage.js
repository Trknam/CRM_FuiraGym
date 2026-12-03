"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXERCISE_MEDIA_DIRECTORY = void 0;
exports.storeExerciseMedia = storeExerciseMedia;
exports.removeExerciseMediaFile = removeExerciseMediaFile;
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = require("node:crypto");
exports.EXERCISE_MEDIA_DIRECTORY = node_path_1.default.resolve(process.env.EXERCISE_MEDIA_DIR ?? node_path_1.default.join(process.cwd(), "uploads", "exercises"));
const MIME_EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
};
function hasValidSignature(buffer, mimeType) {
    if (mimeType === "image/jpeg")
        return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mimeType === "image/png")
        return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimeType === "image/webp")
        return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
    if (mimeType === "image/gif")
        return ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6));
    if (mimeType === "video/mp4" || mimeType === "video/quicktime")
        return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
    if (mimeType === "video/webm")
        return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    return false;
}
async function storeExerciseMedia(file) {
    const mimeType = file.type.toLowerCase();
    const extension = MIME_EXTENSIONS[mimeType];
    if (!extension)
        throw new Error("Định dạng ảnh/video không được hỗ trợ.");
    const type = mimeType.startsWith("image/") ? "IMAGE" : "VIDEO";
    const maxBytes = type === "IMAGE" ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
        throw new Error(type === "IMAGE" ? "Mỗi ảnh phải có dung lượng tối đa 10 MB." : "Mỗi video phải có dung lượng tối đa 100 MB.");
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasValidSignature(buffer, mimeType))
        throw new Error("Nội dung tệp không khớp với định dạng đã chọn.");
    await (0, promises_1.mkdir)(exports.EXERCISE_MEDIA_DIRECTORY, { recursive: true });
    const storageKey = `${(0, node_crypto_1.randomUUID)()}${extension}`;
    await (0, promises_1.writeFile)(node_path_1.default.join(exports.EXERCISE_MEDIA_DIRECTORY, storageKey), buffer, { flag: "wx" });
    return { storageKey, mimeType, fileSize: buffer.length, type };
}
async function removeExerciseMediaFile(storageKey) {
    if (!/^[a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm|mov)$/i.test(storageKey))
        return;
    await (0, promises_1.unlink)(node_path_1.default.join(exports.EXERCISE_MEDIA_DIRECTORY, storageKey)).catch((error) => {
        if (error.code !== "ENOENT")
            throw error;
    });
}
