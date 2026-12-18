"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const workout_fallback_1 = require("./workout-fallback");
const catalog = [
    { id: "ex-1", name: "Squat" },
    { id: "ex-2", name: "Push up" },
    { id: "ex-3", name: "Row" },
    { id: "ex-4", name: "Plank" },
    { id: "ex-5", name: "Lunge" },
];
(0, node_test_1.default)("tạo đúng số buổi, chỉ dùng bài trong catalog và không lặp bài trong cùng buổi", () => {
    const plan = (0, workout_fallback_1.buildRuleEngineFallback)({ sessions: 3, goal: "Tăng sức mạnh", catalog, limitations: "đau vai" });
    strict_1.default.equal(plan.days.length, 3);
    for (const day of plan.days) {
        strict_1.default.equal(day.exercises.length, 4);
        strict_1.default.equal(new Set(day.exercises.map((exercise) => exercise.exerciseId)).size, 4);
        strict_1.default.ok(day.exercises.every((exercise) => catalog.some((item) => item.id === exercise.exerciseId)));
        strict_1.default.ok(day.exercises.every((exercise) => exercise.sets === 3 && exercise.reps === 10 && exercise.durationMinutes === 0));
    }
    strict_1.default.match(plan.safetyNote, /đau vai/);
});
(0, node_test_1.default)("từ chối catalog quá nhỏ để tạo buổi tập hợp lệ", () => {
    strict_1.default.throws(() => (0, workout_fallback_1.buildRuleEngineFallback)({ sessions: 2, goal: "Sức mạnh", catalog: catalog.slice(0, 1), limitations: "" }), /WORKOUT_FALLBACK_CATALOG_TOO_SMALL/);
});
