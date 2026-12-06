"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const exercise_media_storage_1 = require("./exercise-media-storage");
(0, node_test_1.default)("exercise media access requires exercise.read, an active exercise and accepted rights status", () => {
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("MEMBER", "VERIFIED", true), true);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("STAFF", "DECLARED", true), true);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("SUPER_ADMIN", "VERIFIED", true), true);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("MEMBER", "UNVERIFIED", true), false);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("MEMBER", "REJECTED", true), false);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("MEMBER", "VERIFIED", false), false);
    strict_1.default.equal((0, exercise_media_storage_1.canReadExerciseMedia)("UNKNOWN", "VERIFIED", true), false);
});
(0, node_test_1.default)("external media URL accepts HTTPS hosts from the default allowlist", () => {
    strict_1.default.equal((0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://www.youtube.com/watch?v=abc123"), "https://www.youtube.com/watch?v=abc123");
    strict_1.default.equal((0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg", "IMAGE"), "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg");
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
        strict_1.default.throws(() => (0, exercise_media_storage_1.validateExternalExerciseMediaUrl)(value));
    }
    strict_1.default.throws(() => (0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://www.youtube.com/watch?v=abc123", "IMAGE"));
    strict_1.default.throws(() => (0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://raw.githubusercontent.com/repo/image.jpg", "VIDEO"));
});
(0, node_test_1.default)("external media URL supports an explicit exact-host allowlist", () => {
    const previous = process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
    process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = "media.example.com";
    try {
        strict_1.default.equal((0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://media.example.com/gym/exercise.mp4"), "https://media.example.com/gym/exercise.mp4");
        strict_1.default.throws(() => (0, exercise_media_storage_1.validateExternalExerciseMediaUrl)("https://sub.media.example.com/gym/exercise.mp4"));
    }
    finally {
        if (previous === undefined)
            delete process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
        else
            process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = previous;
    }
});
(0, node_test_1.default)("metadata URLs accept public HTTPS and reject unsafe URLs", () => {
    strict_1.default.equal((0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)("https://creativecommons.org/licenses/by/4.0/", "URL giấy phép"), "https://creativecommons.org/licenses/by/4.0/");
    strict_1.default.equal((0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)("", "URL nguồn"), null);
    strict_1.default.throws(() => (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)("http://creativecommons.org/license", "URL giấy phép"));
    strict_1.default.throws(() => (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)("https://127.0.0.1/license", "URL giấy phép"));
    strict_1.default.throws(() => (0, exercise_media_storage_1.validateExerciseMediaMetadataUrl)("https://user:pass@example.com/license", "URL giấy phép"));
});
