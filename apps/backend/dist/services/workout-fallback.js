"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRuleEngineFallback = buildRuleEngineFallback;
function buildRuleEngineFallback(input) {
    if (input.catalog.length < 2)
        throw new Error("WORKOUT_FALLBACK_CATALOG_TOO_SMALL");
    const days = Array.from({ length: input.sessions }, (_, dayIndex) => {
        const exercises = Array.from({ length: Math.min(4, input.catalog.length) }, (_, offset) => {
            const exercise = input.catalog[(dayIndex * 3 + offset) % input.catalog.length];
            return {
                exerciseId: exercise.id,
                sets: 3,
                reps: 10,
                durationMinutes: 0,
                restSeconds: 60,
                note: `Thực hiện có kiểm soát; điều chỉnh mức tạ phù hợp. ${exercise.name}`,
            };
        });
        return {
            title: `Buổi ${dayIndex + 1} – ${dayIndex % 2 === 0 ? "Bài tập nền tảng" : "Bài tập bổ trợ"}`,
            focus: input.goal,
            exercises,
        };
    });
    return {
        summary: "Giáo án dự phòng được tạo bởi Rule Engine do dịch vụ AI bên ngoài đang không khả dụng.",
        rationale: "Danh sách bài tập đã được lọc theo mục tiêu, trình độ, thiết bị và xếp hạng phù hợp trước khi phân bổ vào từng buổi.",
        safetyNote: input.limitations
            ? `Đã áp dụng các hạn chế được khai báo: ${input.limitations}. Dừng tập nếu xuất hiện đau hoặc khó chịu bất thường.`
            : "Khởi động trước buổi tập, chọn mức tạ phù hợp và dừng tập nếu xuất hiện đau hoặc khó chịu bất thường.",
        days,
    };
}
