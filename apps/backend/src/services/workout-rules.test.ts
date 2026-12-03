import assert from "node:assert/strict";
import testCase from "node:test";
import {
  filterWorkoutExercises,
  getActiveLimitationRules,
  parseLimitations,
  type WorkoutRuleInput,
} from "./workout-rules";

const input: WorkoutRuleInput = {
  goal: "Tăng cơ",
  level: "Beginner",
  equipment: "Gym đầy đủ thiết bị",
  limitations: "",
  preferences: "",
};

const exercise = (overrides: Partial<{
  id: string; name: string; muscle: string; equipment: string | null;
  level: string; description: string | null; isActive: boolean;
}> = {}) => ({
  id: "exercise-1",
  name: "Lat Pulldown",
  muscle: "Back",
  equipment: "Cable machine",
  level: "Beginner",
  description: "Bài tập lưng",
  isActive: true,
  ...overrides,
});

testCase("tách được nhiều hạn chế từ chuỗi hoặc danh sách", () => {
  assert.deepEqual(parseLimitations("đau gối; đau vai|cổ tay"), ["đau gối", "đau vai", "cổ tay"]);
  assert.deepEqual(parseLimitations(["đau lưng", "đau gối"]), ["đau lưng", "đau gối"]);
});

testCase("nhận diện các nhóm hạn chế bằng tiếng Việt không dấu và có dấu", () => {
  assert.deepEqual(
    getActiveLimitationRules("đau đầu gối; đau vai").map((rule) => rule.id),
    ["knee", "shoulder"],
  );
});

testCase("loại bài tập rủi ro khi hội viên báo đau gối kể cả tên bài tiếng Việt", () => {
  const candidates = [
    exercise({ id: "safe", name: "Lat Pulldown" }),
    exercise({ id: "unsafe-en", name: "Leg Extension", muscle: "Quadriceps" }),
    exercise({ id: "unsafe-vi", name: "Duỗi gối", muscle: "Đùi trước" }),
  ];
  const result = filterWorkoutExercises(candidates, { ...input, limitations: "đau gối" });
  assert.deepEqual(result.map((item) => item.id), ["safe"]);
});

testCase("áp dụng đồng thời nhiều hạn chế và loại bài không hoạt động", () => {
  const candidates = [
    exercise({ id: "safe", name: "Seated Cable Row" }),
    exercise({ id: "knee-risk", name: "Squat" }),
    exercise({ id: "shoulder-risk", name: "Overhead Press" }),
    exercise({ id: "inactive", name: "Lat Pulldown", isActive: false }),
  ];
  const result = filterWorkoutExercises(candidates, { ...input, limitations: "đau gối; đau vai" });
  assert.deepEqual(result.map((item) => item.id), ["safe"]);
});

testCase("lọc theo trình độ và thiết bị trước khi trả danh sách", () => {
  const candidates = [
    exercise({ id: "beginner", level: "Beginner", equipment: "Dumbbell" }),
    exercise({ id: "advanced", level: "Advanced", equipment: "Dumbbell" }),
    exercise({ id: "wrong-equipment", level: "Beginner", equipment: "Treadmill" }),
  ];
  const result = filterWorkoutExercises(candidates, { ...input, equipment: "Dumbbell" });
  assert.deepEqual(result.map((item) => item.id), ["beginner"]);
});
