import test from "node:test";
import assert from "node:assert/strict";
import {
  canReadExerciseMedia,
  validateExerciseMediaMetadataUrl,
  validateExternalExerciseMediaUrl,
} from "./exercise-media-storage";

test("exercise media access requires exercise.read, an active exercise and accepted rights status", () => {
  assert.equal(canReadExerciseMedia("MEMBER", "VERIFIED", true), true);
  assert.equal(canReadExerciseMedia("STAFF", "DECLARED", true), true);
  assert.equal(canReadExerciseMedia("SUPER_ADMIN", "VERIFIED", true), true);
  assert.equal(canReadExerciseMedia("MEMBER", "UNVERIFIED", true), false);
  assert.equal(canReadExerciseMedia("MEMBER", "REJECTED", true), false);
  assert.equal(canReadExerciseMedia("MEMBER", "VERIFIED", false), false);
  assert.equal(canReadExerciseMedia("UNKNOWN", "VERIFIED", true), false);
});

test("external media URL accepts HTTPS hosts from the default allowlist", () => {
  assert.equal(
    validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123"),
    "https://www.youtube.com/watch?v=abc123",
  );
  assert.equal(
    validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg", "IMAGE"),
    "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/example/0.jpg",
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
    assert.throws(() => validateExternalExerciseMediaUrl(value));
  }
  assert.throws(() => validateExternalExerciseMediaUrl("https://www.youtube.com/watch?v=abc123", "IMAGE"));
  assert.throws(() => validateExternalExerciseMediaUrl("https://raw.githubusercontent.com/repo/image.jpg", "VIDEO"));
});

test("external media URL supports an explicit exact-host allowlist", () => {
  const previous = process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
  process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = "media.example.com";
  try {
    assert.equal(
      validateExternalExerciseMediaUrl("https://media.example.com/gym/exercise.mp4"),
      "https://media.example.com/gym/exercise.mp4",
    );
    assert.throws(() => validateExternalExerciseMediaUrl("https://sub.media.example.com/gym/exercise.mp4"));
  } finally {
    if (previous === undefined) delete process.env.EXERCISE_MEDIA_ALLOWED_HOSTS;
    else process.env.EXERCISE_MEDIA_ALLOWED_HOSTS = previous;
  }
});

test("metadata URLs accept public HTTPS and reject unsafe URLs", () => {
  assert.equal(
    validateExerciseMediaMetadataUrl("https://creativecommons.org/licenses/by/4.0/", "URL giấy phép"),
    "https://creativecommons.org/licenses/by/4.0/",
  );
  assert.equal(validateExerciseMediaMetadataUrl("", "URL nguồn"), null);
  assert.throws(() => validateExerciseMediaMetadataUrl("http://creativecommons.org/license", "URL giấy phép"));
  assert.throws(() => validateExerciseMediaMetadataUrl("https://127.0.0.1/license", "URL giấy phép"));
  assert.throws(() => validateExerciseMediaMetadataUrl("https://user:pass@example.com/license", "URL giấy phép"));
});
