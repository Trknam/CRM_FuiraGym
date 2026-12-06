"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_2 = require("node:test");
const promises_1 = require("node:fs/promises");
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
let mediaDirectory = "";
let mediaStorage;
(0, node_test_2.before)(async () => {
    mediaDirectory = await (0, promises_1.mkdtemp)(node_path_1.default.join(node_os_1.default.tmpdir(), "gym-crm-exercise-media-test-"));
    process.env.EXERCISE_MEDIA_DIR = mediaDirectory;
    mediaStorage = await Promise.resolve().then(() => __importStar(require("./exercise-media-storage")));
});
(0, node_test_2.after)(async () => {
    if (mediaDirectory)
        await (0, promises_1.rm)(mediaDirectory, { recursive: true, force: true });
});
(0, node_test_1.default)("exercise media access requires exercise.read, an active exercise and accepted rights status", () => {
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("MEMBER", "VERIFIED", true), true);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("STAFF", "DECLARED", true), true);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("SUPER_ADMIN", "VERIFIED", true), true);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("MEMBER", "UNVERIFIED", true), false);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("MEMBER", "REJECTED", true), false);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("MEMBER", "VERIFIED", false), false);
    strict_1.default.equal(mediaStorage.canReadExerciseMedia("UNKNOWN", "VERIFIED", true), false);
});
(0, node_test_1.default)("external media URL accepts HTTPS hosts from the default allowlist", () => {
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123"), "https://www.youtube.com/watch?v=abc123");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg", "IMAGE"), "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/Special:FilePath/Barbell_back_squat.webm"), "https://commons.wikimedia.org/wiki/Special:FilePath/Barbell_back_squat.webm");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/File:Barbell_back_squat.webm"), "https://commons.wikimedia.org/wiki/File:Barbell_back_squat.webm");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/Special:Redirect/file/Barbell_back_squat.webm"), "https://commons.wikimedia.org/wiki/Special:Redirect/file/Barbell_back_squat.webm");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://upload.wikimedia.org/wikipedia/commons/example.jpg", "IMAGE"), "https://upload.wikimedia.org/wikipedia/commons/example.jpg");
    strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://upload.wikimedia.org/wikipedia/commons/example.webm"), "https://upload.wikimedia.org/wikipedia/commons/example.webm");
});
(0, node_test_1.default)("external media URL rejects non-HTTPS, credentials, private hosts and unapproved domains", () => {
    for (const value of [
        "http://www.youtube.com/watch?v=abc123",
        "https://user:password@www.youtube.com/watch?v=abc123",
        "https://localhost/video.mp4",
        "https://127.0.0.1/video.mp4",
        "https://192.168.1.10/video.mp4",
        "https://media.example.invalid/video.mp4",
        "https://www.youtube.com:8443/watch?v=abc123",
    ]) {
        strict_1.default.throws(() => mediaStorage.validateExternalExerciseMediaUrl(value));
    }
    strict_1.default.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123", "IMAGE"));
    strict_1.default.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/repo/image.jpg", "VIDEO"));
});
(0, node_test_1.default)("external media URL supports an explicit exact-host allowlist", () => {
    const previous = process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
    process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = "media.example.com";
    try {
        strict_1.default.equal(mediaStorage.validateExternalExerciseMediaUrl("https://media.example.com/gym/exercise.mp4"), "https://media.example.com/gym/exercise.mp4");
        strict_1.default.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://sub.media.example.com/gym/exercise.mp4"));
    }
    finally {
        if (previous === undefined)
            delete process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
        else
            process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = previous;
    }
});
(0, node_test_1.default)("metadata URLs accept public HTTPS and reject unsafe URLs", () => {
    strict_1.default.equal(mediaStorage.validateExerciseMediaMetadataUrl("https://creativecommons.org/licenses/by/4.0/", "URL giấy phép"), "https://creativecommons.org/licenses/by/4.0/");
    strict_1.default.equal(mediaStorage.validateExerciseMediaMetadataUrl("", "URL nguồn"), null);
    strict_1.default.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("http://creativecommons.org/license", "URL giấy phép"));
    strict_1.default.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("https://127.0.0.1/license", "URL giấy phép"));
    strict_1.default.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("https://user:pass@example.com/license", "URL giấy phép"));
});
(0, node_test_1.default)("uploaded image is stored with a generated key and can be removed", async () => {
    const file = new File([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], "exercise.jpg", { type: "image/jpeg" });
    const stored = await mediaStorage.storeExerciseMedia(file);
    strict_1.default.equal(stored.type, "IMAGE");
    strict_1.default.equal(stored.mimeType, "image/jpeg");
    strict_1.default.equal(stored.fileSize, 4);
    strict_1.default.match(stored.storageKey, /^[a-f0-9-]+\.jpg$/i);
    strict_1.default.ok((await (0, promises_1.readdir)(mediaDirectory)).includes(stored.storageKey));
    await mediaStorage.removeExerciseMediaFile(stored.storageKey);
    strict_1.default.equal((await (0, promises_1.readdir)(mediaDirectory)).includes(stored.storageKey), false);
});
(0, node_test_1.default)("uploaded video checks its file signature before storing", async () => {
    const validWebm = new File([Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3])], "exercise.webm", { type: "video/webm" });
    const stored = await mediaStorage.storeExerciseMedia(validWebm);
    strict_1.default.equal(stored.type, "VIDEO");
    strict_1.default.equal(stored.mimeType, "video/webm");
    await mediaStorage.removeExerciseMediaFile(stored.storageKey);
    const mismatchedPng = new File([Uint8Array.from([0xff, 0xd8, 0xff])], "fake.png", { type: "image/png" });
    await strict_1.default.rejects(mediaStorage.storeExerciseMedia(mismatchedPng), /Nội dung tệp không khớp/);
});
(0, node_test_1.default)("uploaded image enforces the 10 MB per-file limit", async () => {
    const bytes = new Uint8Array(10 * 1024 * 1024 + 1);
    bytes.set([0xff, 0xd8, 0xff]);
    const oversized = new File([bytes], "oversized.jpg", { type: "image/jpeg" });
    await strict_1.default.rejects(mediaStorage.storeExerciseMedia(oversized), /tối đa 10 MB/);
});
