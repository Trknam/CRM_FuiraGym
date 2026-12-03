"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const workout_rules_1 = require("./workout-rules");
const input = {
    goal: "Tăng cơ",
    level: "Beginner",
    equipment: "Gym đầy đủ thiết bị",
    limitations: "",
    preferences: "",
};
const exercise = (overrides = {}) => ({
    id: "exercise-1",
    name: "Lat Pulldown",
    muscle: "Back",
    equipment: "Cable machine",
    level: "Beginner",
    description: "Bài tập lưng",
    isActive: true,
    ...overrides,
});
(0, node_test_1.default)("tách được nhiều hạn chế từ chuỗi hoặc danh sách", () => {
    strict_1.default.deepEqual((0, workout_rules_1.parseLimitations)("đau gối; đau vai|cổ tay"), ["đau gối", "đau vai", "cổ tay"]);
    strict_1.default.deepEqual((0, workout_rules_1.parseLimitations)(["đau lưng", "đau gối"]), ["đau lưng", "đau gối"]);
});
(0, node_test_1.default)("nhận diện các nhóm hạn chế bằng tiếng Việt không dấu và có dấu", () => {
    strict_1.default.deepEqual((0, workout_rules_1.getActiveLimitationRules)("đau đầu gối; đau vai").map((rule) => rule.id), ["knee", "shoulder"]);
});
(0, node_test_1.default)("loại bài tập rủi ro khi hội viên báo đau gối kể cả tên bài tiếng Việt", () => {
    const candidates = [
        exercise({ id: "safe", name: "Lat Pulldown" }),
        exercise({ id: "unsafe-en", name: "Leg Extension", muscle: "Quadriceps" }),
        exercise({ id: "unsafe-vi", name: "Duỗi gối", muscle: "Đùi trước" }),
    ];
    const result = (0, workout_rules_1.filterWorkoutExercises)(candidates, { ...input, limitations: "đau gối" });
    strict_1.default.deepEqual(result.map((item) => item.id), ["safe"]);
});
(0, node_test_1.default)("áp dụng đồng thời nhiều hạn chế và loại bài không hoạt động", () => {
    const candidates = [
        exercise({ id: "safe", name: "Seated Cable Row" }),
        exercise({ id: "knee-risk", name: "Squat" }),
        exercise({ id: "shoulder-risk", name: "Overhead Press" }),
        exercise({ id: "inactive", name: "Lat Pulldown", isActive: false }),
    ];
    const result = (0, workout_rules_1.filterWorkoutExercises)(candidates, { ...input, limitations: "đau gối; đau vai" });
    strict_1.default.deepEqual(result.map((item) => item.id), ["safe"]);
});
(0, node_test_1.default)("lọc theo trình độ và thiết bị trước khi trả danh sách", () => {
    const candidates = [
        exercise({ id: "beginner", level: "Beginner", equipment: "Dumbbell" }),
        exercise({ id: "advanced", level: "Advanced", equipment: "Dumbbell" }),
        exercise({ id: "wrong-equipment", level: "Beginner", equipment: "Treadmill" }),
    ];
    const result = (0, workout_rules_1.filterWorkoutExercises)(candidates, { ...input, equipment: "Dumbbell" });
    strict_1.default.deepEqual(result.map((item) => item.id), ["beginner"]);
});
