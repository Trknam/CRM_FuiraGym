import test from "node:test";
import assert from "node:assert/strict";
import { after, before } from "node:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let mediaDirectory = "";
let mediaStorage: typeof import("./exercise-media-storage");

before(async () => {
  mediaDirectory = await mkdtemp(path.join(os.tmpdir(), "gym-crm-exercise-media-test-"));
  process.env.EXERCISE_MEDIA_DIR = mediaDirectory;
  mediaStorage = await import("./exercise-media-storage");
});

after(async () => {
  if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true });
});

test("exercise media access requires exercise.read, an active exercise and accepted rights status", () => {
  assert.equal(mediaStorage.canReadExerciseMedia("MEMBER", "VERIFIED", true), true);
  assert.equal(mediaStorage.canReadExerciseMedia("STAFF", "DECLARED", true), true);
  assert.equal(mediaStorage.canReadExerciseMedia("SUPER_ADMIN", "VERIFIED", true), true);
  assert.equal(mediaStorage.canReadExerciseMedia("MEMBER", "UNVERIFIED", true), false);
  assert.equal(mediaStorage.canReadExerciseMedia("MEMBER", "REJECTED", true), false);
  assert.equal(mediaStorage.canReadExerciseMedia("MEMBER", "VERIFIED", false), false);
  assert.equal(mediaStorage.canReadExerciseMedia("UNKNOWN", "VERIFIED", true), false);
});

test("external media URL accepts HTTPS hosts from the default allowlist", () => {
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123"),
    "https://www.youtube.com/watch?v=abc123",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg", "IMAGE"),
    "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/Special:FilePath/Barbell_back_squat.webm"),
    "https://commons.wikimedia.org/wiki/Special:FilePath/Barbell_back_squat.webm",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/File:Barbell_back_squat.webm"),
    "https://commons.wikimedia.org/wiki/File:Barbell_back_squat.webm",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://commons.wikimedia.org/wiki/Special:Redirect/file/Barbell_back_squat.webm"),
    "https://commons.wikimedia.org/wiki/Special:Redirect/file/Barbell_back_squat.webm",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://upload.wikimedia.org/wikipedia/commons/example.jpg", "IMAGE"),
    "https://upload.wikimedia.org/wikipedia/commons/example.jpg",
  );
  assert.equal(
    mediaStorage.validateExternalExerciseMediaUrl("https://upload.wikimedia.org/wikipedia/commons/example.webm"),
    "https://upload.wikimedia.org/wikipedia/commons/example.webm",
  );
});

test("external media URL rejects non-HTTPS, credentials, private hosts and unapproved domains", () => {
  for (const value of [
    "http://www.youtube.com/watch?v=abc123",
    "https://user:password@www.youtube.com/watch?v=abc123",
    "https://localhost/video.mp4",
    "https://127.0.0.1/video.mp4",
    "https://192.168.1.10/video.mp4",
    "https://media.example.invalid/video.mp4",
    "https://www.youtube.com:8443/watch?v=abc123",
  ]) {
    assert.throws(() => mediaStorage.validateExternalExerciseMediaUrl(value));
  }
  assert.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123", "IMAGE"));
  assert.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/repo/image.jpg", "VIDEO"));
});

test("external media URL supports an explicit exact-host allowlist", () => {
  const previous = process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
  process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = "media.example.com";
  try {
    assert.equal(
      mediaStorage.validateExternalExerciseMediaUrl("https://media.example.com/gym/exercise.mp4"),
      "https://media.example.com/gym/exercise.mp4",
    );
    assert.throws(() => mediaStorage.validateExternalExerciseMediaUrl("https://sub.media.example.com/gym/exercise.mp4"));
  } finally {
    if (previous === undefined) delete process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
    else process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = previous;
  }
});

test("metadata URLs accept public HTTPS and reject unsafe URLs", () => {
  assert.equal(
    mediaStorage.validateExerciseMediaMetadataUrl("https://creativecommons.org/licenses/by/4.0/", "URL giấy phép"),
    "https://creativecommons.org/licenses/by/4.0/",
  );
  assert.equal(mediaStorage.validateExerciseMediaMetadataUrl("", "URL nguồn"), null);
  assert.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("http://creativecommons.org/license", "URL giấy phép"));
  assert.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("https://127.0.0.1/license", "URL giấy phép"));
  assert.throws(() => mediaStorage.validateExerciseMediaMetadataUrl("https://user:pass@example.com/license", "URL giấy phép"));
});

test("uploaded image is stored with a generated key and can be removed", async () => {
  const file = new File([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], "exercise.jpg", { type: "image/jpeg" });
  const stored = await mediaStorage.storeExerciseMedia(file);

  assert.equal(stored.type, "IMAGE");
  assert.equal(stored.mimeType, "image/jpeg");
  assert.equal(stored.fileSize, 4);
  assert.match(stored.storageKey, /^[a-f0-9-]+\.jpg$/i);
  assert.ok((await readdir(mediaDirectory)).includes(stored.storageKey));

  await mediaStorage.removeExerciseMediaFile(stored.storageKey);
  assert.equal((await readdir(mediaDirectory)).includes(stored.storageKey), false);
});

test("uploaded video checks its file signature before storing", async () => {
  const validWebm = new File([Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3])], "exercise.webm", { type: "video/webm" });
  const stored = await mediaStorage.storeExerciseMedia(validWebm);
  assert.equal(stored.type, "VIDEO");
  assert.equal(stored.mimeType, "video/webm");
  await mediaStorage.removeExerciseMediaFile(stored.storageKey);

  const mismatchedPng = new File([Uint8Array.from([0xff, 0xd8, 0xff])], "fake.png", { type: "image/png" });
  await assert.rejects(mediaStorage.storeExerciseMedia(mismatchedPng), /Nội dung tệp không khớp/);
});

test("uploaded image enforces the 10 MB per-file limit", async () => {
  const bytes = new Uint8Array(10 * 1024 * 1024 + 1);
  bytes.set([0xff, 0xd8, 0xff]);
  const oversized = new File([bytes], "oversized.jpg", { type: "image/jpeg" });
  await assert.rejects(mediaStorage.storeExerciseMedia(oversized), /tối đa 10 MB/);
});
