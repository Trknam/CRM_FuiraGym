import assert from "node:assert/strict";
import testCase from "node:test";
import { buildRuleEngineFallback } from "./workout-fallback";

const catalog = [
  { id: "ex-1", name: "Squat" },
  { id: "ex-2", name: "Push up" },
  { id: "ex-3", name: "Row" },
  { id: "ex-4", name: "Plank" },
  { id: "ex-5", name: "Lunge" },
];

testCase("tạo đúng số buổi, chỉ dùng bài trong catalog và không lặp bài trong cùng buổi", () => {
  const plan = buildRuleEngineFallback({ sessions: 3, goal: "Tăng sức mạnh", catalog, limitations: "đau vai" });
  assert.equal(plan.days.length, 3);
  for (const day of plan.days) {
    assert.equal(day.exercises.length, 4);
    assert.equal(new Set(day.exercises.map((exercise) => exercise.exerciseId)).size, 4);
    assert.ok(day.exercises.every((exercise) => catalog.some((item) => item.id === exercise.exerciseId)));
    assert.ok(day.exercises.every((exercise) => exercise.sets === 3 && exercise.reps === 10 && exercise.durationMinutes === 0));
  }
  assert.match(plan.safetyNote, /đau vai/);
});

testCase("từ chối catalog quá nhỏ để tạo buổi tập hợp lệ", () => {
  assert.throws(
    () => buildRuleEngineFallback({ sessions: 2, goal: "Sức mạnh", catalog: catalog.slice(0, 1), limitations: "" }),
    /WORKOUT_FALLBACK_CATALOG_TOO_SMALL/,
  );
});