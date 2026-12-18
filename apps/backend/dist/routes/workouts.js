"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workoutsRoutes = void 0;
const express_1 = require("express");
const prisma_1 = require("../db/prisma");
const authorization_1 = require("../auth/authorization");
const workout_rules_1 = require("../services/workout-rules");
const activity_1 = require("../services/activity");
const workout_vector_search_1 = require("../services/workout-vector-search");
const workout_fallback_1 = require("../services/workout-fallback");
exports.workoutsRoutes = (0, express_1.Router)();
const AI_PROVIDER = (process.env.WORKOUT_AI_PROVIDER ?? "ollama").trim().toLowerCase();
const OLLAMA_API_KEY = process.env.OLLAMA_API_KEY?.trim() ?? "";
const OLLAMA_HOST = (process.env.OLLAMA_HOST ?? "https://ollama.com").replace(/\/$/, "");
const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const MODEL = process.env.WORKOUT_AI_MODEL ?? (AI_PROVIDER === "ollama" ? "gpt-oss:120b" : "gemini-3.8-flash");
let vectorRetryAfter = 0;
let aiRetryAfter = 0;
let activeAiRequests = 0;
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const configuredAiTimeout = Number(process.env.WORKOUT_AI_TIMEOUT_MS ?? 30000);
const AI_REQUEST_TIMEOUT_MS = Number.isFinite(configuredAiTimeout) ? Math.max(5000, configuredAiTimeout) : 30000;
const text = (value, fallback = "") => String(value ?? fallback).trim();
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback);
const positiveInt = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const WORKOUT_SCHEMA = {
    type: "object",
    required: ["summary", "rationale", "safetyNote", "days"],
    properties: {
        summary: { type: "string" },
        rationale: { type: "string" },
        safetyNote: { type: "string" },
        days: {
            type: "array",
            items: {
                type: "object",
                required: ["title", "focus", "exercises"],
                properties: {
                    title: { type: "string" },
                    focus: { type: "string" },
                    exercises: {
                        type: "array",
                        minItems: 2,
                        maxItems: 6,
                        items: {
                            type: "object",
                            required: ["exerciseId", "sets", "reps", "durationMinutes", "restSeconds", "note"],
                            properties: {
                                exerciseId: { type: "string" },
                                sets: { type: "integer", minimum: 1, maximum: 6 },
                                reps: { type: "integer", minimum: 0, maximum: 100 },
                                durationMinutes: { type: "integer", minimum: 0, maximum: 60 },
                                restSeconds: { type: "integer", minimum: 0, maximum: 300 },
                                note: { type: "string" },
                            },
                        },
                    },
                },
            },
        },
    },
};
const scope = async (req) => {
    const ids = await (0, authorization_1.getAccessibleBranchIds)(req);
    return ids === null ? {} : { branchId: { in: ids } };
};
function normalizePlan(raw) {
    if (!raw || typeof raw !== "object")
        throw new Error("AI_INVALID_JSON");
    return raw;
}
function validatePlan(data, sessions, catalogIds) {
    if (!Array.isArray(data.days) || data.days.length !== sessions) {
        return "Số ngày trong kế hoạch không đúng yêu cầu.";
    }
    for (const [dayIndex, day] of data.days.entries()) {
        if (!day || typeof day !== "object" || !Array.isArray(day.exercises)) {
            return `Ngày ${dayIndex + 1} không có danh sách bài tập hợp lệ.`;
        }
        const exercises = day.exercises;
        if (exercises.length < 2 || exercises.length > 6) {
            return `Ngày ${dayIndex + 1} phải có từ 2 đến 6 bài tập.`;
        }
        const seen = new Set();
        for (const exercise of exercises) {
            if (!catalogIds.has(exercise?.exerciseId)) {
                return "AI chọn exerciseId không nằm trong danh sách backend đã cung cấp.";
            }
            if (seen.has(exercise.exerciseId)) {
                return "Một ngày không được lặp cùng một bài tập.";
            }
            seen.add(exercise.exerciseId);
            if (!positiveInt(exercise.sets) || Number(exercise.sets) > 6)
                return "Số set không hợp lệ.";
            const reps = Number(exercise.reps ?? 0);
            const duration = Number(exercise.durationMinutes ?? 0);
            const rest = Number(exercise.restSeconds ?? 60);
            if (!Number.isInteger(reps) || reps < 0 || reps > 100)
                return "Số reps không hợp lệ.";
            if (!Number.isInteger(duration) || duration < 0 || duration > 60)
                return "Thời lượng bài không hợp lệ.";
            if ((reps > 0 && duration > 0) || (reps === 0 && duration === 0))
                return "Mỗi bài phải dùng reps hoặc durationMinutes, không dùng cả hai.";
            if (!Number.isInteger(rest) || rest < 0 || rest > 300)
                return "Thời gian nghỉ không hợp lệ.";
        }
    }
    return null;
}
function buildPrompt(input) {
    const repair = input.repairReason
        ? `LẦN TRƯỚC KHÔNG HỢP LỆ. Lỗi: ${input.repairReason}. Hãy sửa đúng lỗi và chỉ trả JSON theo schema.`
        : "";
    return [
        "Bạn là AI Workout Planner cho hệ thống quản lý phòng gym.",
        "Không chẩn đoán bệnh và không tự suy đoán chấn thương. Rule Engine của backend đã loại các bài cần tránh.",
        "CHỈ được chọn exerciseId có trong catalog. Không tự tạo, sửa, viết tắt hoặc đoán exerciseId.",
        `Tạo đúng ${input.sessions} ngày. Mỗi ngày từ 2 đến 6 bài và không lặp cùng một exerciseId trong cùng ngày.`,
        "Mỗi bài phải có sets từ 1 đến 6. Bài theo reps: reps > 0 và durationMinutes = 0. Bài theo thời gian: durationMinutes > 0 và reps = 0.",
        "restSeconds phải từ 0 đến 300.",
        repair,
        `Mục tiêu=${input.goal}`,
        `Trình độ=${input.level}`,
        `Thời lượng mỗi buổi=${input.duration} phút`,
        `Thiết bị=${input.equipment}`,
        `Sở thích=${input.preferences || "Không có"}`,
        `Hạn chế của hội viên=${input.limitations || "Không có"}`,
        `Rule Engine=${JSON.stringify(input.rules)}`,
        `Danh sách bài tập đã được backend xếp hạng=${JSON.stringify(input.catalog)}`,
        "Nếu catalog có similarity thì ưu tiên điểm cosine cao hơn; nếu chỉ có ruleRank thì dùng thứ tự Rule Engine. Luôn tuân thủ mục tiêu, trình độ, thiết bị và safetyNote.",
        "Chỉ trả JSON theo schema đã cung cấp, không markdown.",
    ].filter(Boolean).join("\n");
}
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function requestAi(url, init) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...init, signal: controller.signal });
            if (response.ok)
                return response;
            const detail = await response.text().catch(() => "");
            // 503/504 thường là tình trạng quá tải phía nhà cung cấp; retry ngay chỉ kéo dài
            // thời gian chờ mà không cải thiện xác suất thành công đáng kể.
            const retryable = [429, 500, 502].includes(response.status);
            console.error("Workout AI API error:", AI_PROVIDER, response.status, detail.slice(0, 1000));
            if (retryable && attempt === 0) {
                const retryAfter = Number(response.headers.get("retry-after"));
                await wait(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(1000, retryAfter * 1000) : 350);
                continue;
            }
            throw new Error(response.status === 503 || response.status === 429 ? "AI_TEMPORARILY_UNAVAILABLE" : "AI_UNAVAILABLE");
        }
        catch (error) {
            if (error instanceof Error && ["AI_TEMPORARILY_UNAVAILABLE", "AI_UNAVAILABLE"].includes(error.message))
                throw error;
            if (error instanceof Error && error.name === "AbortError")
                throw new Error("AI_TIMEOUT");
            if (attempt === 0) {
                await wait(700);
                continue;
            }
            throw new Error("AI_UNAVAILABLE");
        }
        finally {
            clearTimeout(timeout);
        }
    }
    throw new Error("AI_UNAVAILABLE");
}
async function generatePlan(prompt) {
    try {
        if (Date.now() < aiRetryAfter)
            throw new Error("AI_TEMPORARILY_UNAVAILABLE");
        let response;
        let content = "";
        if (AI_PROVIDER === "ollama") {
            if (!OLLAMA_API_KEY)
                throw new Error("AI_CONFIG_MISSING");
            response = await requestAi(`${OLLAMA_HOST}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${OLLAMA_API_KEY}`,
                },
                body: JSON.stringify({
                    model: MODEL,
                    stream: false,
                    format: WORKOUT_SCHEMA,
                    messages: [
                        { role: "system", content: "Trả về đúng JSON schema, không markdown và không thêm văn bản bên ngoài JSON." },
                        { role: "user", content: prompt },
                    ],
                    options: { temperature: 0.2 },
                }),
            });
        }
        else if (AI_PROVIDER === "gemini") {
            if (!GEMINI_API_KEY)
                throw new Error("AI_CONFIG_MISSING");
            response = await requestAi(`${GEMINI_API_URL}/${MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: "Trả về đúng JSON schema, không markdown và không thêm văn bản bên ngoài JSON." }],
                    },
                    contents: [{ role: "user", parts: [{ text: prompt }] }],
                    generationConfig: {
                        thinkingConfig: { thinkingLevel: "LOW" },
                        responseMimeType: "application/json",
                        responseSchema: WORKOUT_SCHEMA,
                    },
                }),
            });
        }
        else {
            throw new Error("AI_PROVIDER_UNSUPPORTED");
        }
        if (AI_PROVIDER === "ollama") {
            const payload = await response.json();
            content = payload.message?.content ?? "";
        }
        else {
            const payload = await response.json();
            content = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
        }
        if (!content)
            throw new Error("AI_INVALID_JSON");
        return normalizePlan(JSON.parse(content));
    }
    catch (error) {
        if (error instanceof SyntaxError)
            throw new Error("AI_INVALID_JSON");
        if (error instanceof Error && ["AI_CONFIG_MISSING", "AI_PROVIDER_UNSUPPORTED", "AI_UNAVAILABLE", "AI_TEMPORARILY_UNAVAILABLE", "AI_TIMEOUT"].includes(error.message))
            throw error;
        throw new Error("AI_UNAVAILABLE");
    }
}
exports.workoutsRoutes.get("/", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "workout.read");
        const memberFilter = req.query.memberId ? String(req.query.memberId) : undefined;
        const ownMemberId = user.role === "MEMBER" ? user.memberId : undefined;
        if (user.role === "MEMBER" && !ownMemberId) {
            return res.status(403).json({ message: "Tài khoản Hội viên chưa được liên kết với hồ sơ hội viên." });
        }
        if (user.role === "MEMBER" && memberFilter && memberFilter !== ownMemberId) {
            return res.status(403).json({ message: "Hội viên chỉ được xem giáo án của chính mình." });
        }
        const effectiveMemberId = memberFilter ?? ownMemberId ?? undefined;
        const plans = await prisma_1.prisma.workoutPlan.findMany({
            where: { ...(await scope(req)), ...(effectiveMemberId ? { memberId: effectiveMemberId } : {}) },
            orderBy: { createdAt: "desc" },
            take: 20,
            include: {
                member: { select: { id: true, fullName: true } },
                days: {
                    orderBy: { dayNumber: "asc" },
                    include: {
                        exercises: {
                            orderBy: { sortOrder: "asc" },
                            include: { exercise: { include: { media: { orderBy: [{ type: "asc" }, { sortOrder: "asc" }] } } } },
                        },
                    },
                },
            },
        });
        return res.json({ data: plans });
    }
    catch (error) {
        const status = error?.status;
        if (status)
            return res.status(status).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lấy lịch sử workout." });
    }
});
exports.workoutsRoutes.post("/", async (req, res) => {
    try {
        const user = await (0, authorization_1.requirePermission)(req, "workout.generate");
        const body = req.body ?? {};
        const memberId = text(body.memberId);
        const goal = text(body.goal);
        const sessions = num(body.sessionsPerWeek, 3);
        const duration = num(body.durationMinutes, 60);
        const level = text(body.level, "Beginner");
        const equipment = text(body.equipment, "Gym đầy đủ thiết bị");
        const preferences = text(body.preferences);
        const limitations = (0, workout_rules_1.parseLimitations)(body.limitations).join("; ");
        if (!memberId || !goal)
            return res.status(400).json({ message: "Hội viên và mục tiêu là bắt buộc." });
        if (user.role === "MEMBER" && memberId !== user.memberId) {
            return res.status(403).json({ message: "Hội viên chỉ được tạo giáo án cho chính mình." });
        }
        if (sessions < 1 || sessions > 7)
            return res.status(400).json({ message: "Số buổi/tuần phải từ 1 đến 7." });
        if (duration < 20 || duration > 180)
            return res.status(400).json({ message: "Thời lượng mỗi buổi phải từ 20 đến 180 phút." });
        const member = await prisma_1.prisma.member.findFirst({
            where: { id: memberId, ...(await scope(req)) },
            select: { id: true, branchId: true, fullName: true, status: true, dateOfBirth: true },
        });
        if (!member)
            return res.status(404).json({ message: "Không tìm thấy hội viên trong phạm vi chi nhánh." });
        const exercises = await prisma_1.prisma.exercise.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
        const usable = (0, workout_rules_1.filterWorkoutExercises)(exercises, { goal, level, equipment, limitations, preferences });
        const rules = (0, workout_rules_1.buildRuleSummary)({ goal, level, equipment, limitations, preferences }, usable.length);
        if (usable.length < 4) {
            return res.status(422).json({
                message: `Rule Engine chỉ tìm được ${usable.length} bài tập phù hợp. Hãy giảm bớt hạn chế hoặc bổ sung thiết bị nếu phù hợp.`,
                data: { activeLimitations: rules.activeLimitations },
            });
        }
        // Rule Engine lọc an toàn trước; pgvector chỉ xếp hạng trong tập bài đã qua lọc.
        // Nếu Ollama/pgvector chưa sẵn sàng, vẫn tạo kế hoạch bằng thứ tự Rule Engine.
        let vectorSearch = false;
        let ranking = usable.map((exercise, index) => ({ id: exercise.id, score: usable.length - index }));
        if (Date.now() >= vectorRetryAfter) {
            try {
                // Chỉ xếp hạng một tập ứng viên nhỏ; Rule Engine vẫn lọc an toàn toàn bộ kho bài tập.
                const vectorCandidates = usable.slice(0, 64);
                const vectorHits = await (0, workout_vector_search_1.rankExercisesByVector)(vectorCandidates, (0, workout_vector_search_1.buildWorkoutSemanticQuery)({ goal, level, equipment, preferences, limitations }), Math.min(32, vectorCandidates.length));
                if (vectorHits.length) {
                    const scores = new Map(vectorHits.map((hit) => [hit.id, hit.similarity]));
                    ranking = usable
                        .filter((exercise) => scores.has(exercise.id))
                        .sort((a, b) => (scores.get(b.id) ?? -1) - (scores.get(a.id) ?? -1))
                        .map((exercise) => ({ id: exercise.id, score: scores.get(exercise.id) ?? 0 }));
                    vectorSearch = true;
                }
            }
            catch (error) {
                // Tránh mỗi lần gọi AI đều chờ timeout khi Ollama/pgvector đang ngừng hoạt động.
                vectorRetryAfter = Date.now() + 5 * 60_000;
                console.warn("Workout vector search unavailable; using filtered Rule Engine ranking:", error instanceof Error ? error.message : error);
            }
        }
        const selectedIds = new Set(ranking.slice(0, Math.min(32, ranking.length)).map((item) => item.id));
        const catalog = usable
            .filter((exercise) => selectedIds.has(exercise.id))
            .map((exercise) => ({
            id: exercise.id,
            name: exercise.name,
            muscle: exercise.muscle,
            equipment: exercise.equipment,
            level: exercise.level,
            description: exercise.description,
            ...(vectorSearch
                ? { similarity: Number(ranking.find((item) => item.id === exercise.id)?.score ?? 0).toFixed(4) }
                : { ruleRank: Math.round(ranking.find((item) => item.id === exercise.id)?.score ?? 0) }),
        }))
            .sort((a, b) => (ranking.find((item) => item.id === b.id)?.score ?? 0) - (ranking.find((item) => item.id === a.id)?.score ?? 0));
        const baseInput = { sessions, goal, level, duration, equipment, preferences, limitations, catalog, rules };
        let data = null;
        let validationError = "";
        let fallbackReason = "";
        let generationMode = "ai";
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const prompt = buildPrompt({ ...baseInput, repairReason: validationError || undefined });
            try {
                if (activeAiRequests >= 1)
                    throw new Error("AI_TEMPORARILY_UNAVAILABLE");
                activeAiRequests += 1;
                try {
                    data = await generatePlan(prompt);
                }
                finally {
                    activeAiRequests -= 1;
                }
            }
            catch (error) {
                const reason = error instanceof Error ? error.message : "AI_UNAVAILABLE";
                if (["AI_TEMPORARILY_UNAVAILABLE", "AI_TIMEOUT", "AI_UNAVAILABLE"].includes(reason)) {
                    aiRetryAfter = Date.now() + 2 * 60_000;
                }
                validationError = reason === "AI_CONFIG_MISSING"
                    ? "Chưa cấu hình API key cho nhà cung cấp AI."
                    : reason === "AI_PROVIDER_UNSUPPORTED"
                        ? `Nhà cung cấp AI '${AI_PROVIDER}' không được hỗ trợ.`
                        : reason === "AI_TIMEOUT"
                            ? "Nhà cung cấp AI phản hồi quá thời gian cho phép."
                            : reason === "AI_TEMPORARILY_UNAVAILABLE"
                                ? "Nhà cung cấp AI đang quá tải hoặc tạm thời không khả dụng."
                                : "Nhà cung cấp AI chưa sẵn sàng hoặc không trả về dữ liệu hợp lệ.";
                fallbackReason = validationError;
                break;
            }
            validationError = validatePlan(data, sessions, new Set(catalog.map((item) => item.id))) ?? "";
            if (!validationError)
                break;
        }
        if (!data || validationError) {
            generationMode = "rule-engine-fallback";
            fallbackReason = fallbackReason || validationError || "AI không trả về giáo án hợp lệ.";
            data = (0, workout_fallback_1.buildRuleEngineFallback)({ sessions, goal, catalog, limitations });
            validationError = validatePlan(data, sessions, new Set(catalog.map((item) => item.id))) ?? "";
            if (validationError) {
                return res.status(422).json({ message: `Rule Engine không thể tạo giáo án hợp lệ. ${validationError}` });
            }
        }
        const names = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
        const plan = await prisma_1.prisma.$transaction(async (tx) => {
            const created = await tx.workoutPlan.create({
                data: {
                    branchId: member.branchId,
                    memberId: member.id,
                    createdById: user.id,
                    goal,
                    level,
                    sessionsPerWeek: sessions,
                    durationMinutes: duration,
                    equipment,
                    preferences: preferences || null,
                    notes: text(data?.safetyNote) || null,
                    aiModel: generationMode === "ai" ? MODEL : "Rule Engine (dự phòng)",
                },
            });
            for (let index = 0; index < data.days.length; index += 1) {
                const dayData = data.days[index];
                const day = await tx.workoutDay.create({
                    data: {
                        workoutPlanId: created.id,
                        dayNumber: index + 1,
                        dayName: names[index],
                        title: text(dayData.title),
                        focus: text(dayData.focus),
                    },
                });
                await tx.workoutExercise.createMany({
                    data: dayData.exercises.map((exercise, sortOrder) => ({
                        workoutDayId: day.id,
                        exerciseId: exercise.exerciseId,
                        sortOrder: sortOrder + 1,
                        sets: num(exercise.sets),
                        reps: num(exercise.reps),
                        durationMinutes: num(exercise.durationMinutes),
                        restSeconds: num(exercise.restSeconds, 60),
                        note: text(exercise.note) || null,
                    })),
                });
            }
            return tx.workoutPlan.findUniqueOrThrow({
                where: { id: created.id },
                include: {
                    member: { select: { id: true, fullName: true } },
                    days: {
                        orderBy: { dayNumber: "asc" },
                        include: {
                            exercises: {
                                orderBy: { sortOrder: "asc" },
                                include: { exercise: { include: { media: { orderBy: [{ type: "asc" }, { sortOrder: "asc" }] } } } },
                            },
                        },
                    },
                },
            });
        });
        await (0, activity_1.recordActivity)({
            req,
            action: "đã tạo kế hoạch tập luyện AI cho hội viên",
            entity: "workout",
            entityId: plan.id,
            targetName: member.fullName,
            branchId: member.branchId,
            details: "Mục tiêu: " + goal + "; " + sessions + " buổi/tuần; " + duration + " phút/buổi.",
        });
        return res.status(201).json({
            data: {
                plan,
                summary: text(data.summary),
                rationale: text(data.rationale),
                safetyNote: text(data.safetyNote),
                generationMode,
                fallbackReason: generationMode === "rule-engine-fallback" ? fallbackReason : null,
                exerciseCount: plan.days.reduce((total, day) => total + day.exercises.length, 0),
                retrieval: {
                    vectorSearch,
                    ranking: vectorSearch ? "pgvector-cosine" : "rule-engine",
                    candidateCount: usable.length,
                    catalogCount: catalog.length,
                    activeLimitations: rules.activeLimitations,
                },
            },
        });
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "";
        const status = error?.status;
        if (status)
            return res.status(status).json({ message });
        console.error("Workout generation error:", error);
        return res.status(500).json({ message: "Không thể tạo giáo án AI." });
    }
});
