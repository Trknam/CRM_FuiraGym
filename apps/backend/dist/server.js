"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = require("node:fs");
const env_1 = require("./config/env");
const routes_1 = require("./routes");
const authorization_1 = require("./auth/authorization");
const renewal_reminders_1 = require("./services/renewal-reminders");
const activity_1 = require("./services/activity");
const session_1 = require("./auth/session");
const member_lifecycle_1 = require("./services/member-lifecycle");
const prisma_1 = require("./db/prisma");
const exercise_media_storage_1 = require("./services/exercise-media-storage");
exports.app = (0, express_1.default)();
const exerciseMediaDirectory = node_path_1.default.resolve(process.env.EXERCISE_MEDIA_DIR ?? node_path_1.default.join(process.cwd(), "uploads", "exercises"));
(0, node_fs_1.mkdirSync)(exerciseMediaDirectory, { recursive: true });
exports.app.use((0, cors_1.default)({ origin: process.env.FRONTEND_URL ?? "http://localhost:3000", credentials: true }));
exports.app.use(express_1.default.json({ limit: "2mb" }));
exports.app.use((0, cookie_parser_1.default)());
exports.app.set("trust proxy", 1);
exports.app.get("/health", (_req, res) => res.json({ status: "ok", service: "gym-crm-backend" }));
// Không để URL tệp upload trở thành public: phải có session, quyền exercise.read,
// bài tập còn hoạt động và media đã khai báo/xác minh quyền sử dụng.
exports.app.use("/api/exercises/media", async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.vary("Cookie");
    try {
        const user = await (0, session_1.getCurrentUser)(req);
        if (!user)
            return res.status(401).json({ message: "Vui lòng đăng nhập để xem media bài tập." });
        const storageKey = req.path.startsWith("/") ? req.path.slice(1) : req.path;
        if (storageKey.includes("/") || !/^[a-f0-9-]+[.](jpg|png|webp|gif|mp4|webm|mov)$/i.test(storageKey)) {
            return res.status(404).json({ message: "Không tìm thấy media bài tập." });
        }
        const media = await prisma_1.prisma.exerciseMedia.findFirst({
            where: { storageKey, sourceType: "UPLOAD" },
            select: { rightsStatus: true, exercise: { select: { isActive: true } } },
        });
        // Exercise relation can be null for orphaned media rows; fail closed instead of throwing.
        if (!media || !media.exercise || !(0, exercise_media_storage_1.canReadExerciseMedia)(user.role, media.rightsStatus, media.exercise.isActive)) {
            return res.status(404).json({ message: "Không tìm thấy media bài tập." });
        }
        return next();
    }
    catch (error) {
        return next(error);
    }
});
exports.app.use("/api/exercises/media", express_1.default.static(exerciseMediaDirectory, {
    fallthrough: true,
    index: false,
    dotfiles: "deny",
    setHeaders: (res) => {
        res.setHeader("Cache-Control", "private, no-store");
        res.vary("Cookie");
    },
}));
exports.app.use((req, res, next) => {
    const method = req.method.toUpperCase();
    if (!["POST", "PATCH", "PUT", "DELETE"].includes(method))
        return next();
    if (req.path.startsWith("/api/auth") ||
        req.path.startsWith("/api/notifications") ||
        req.path.startsWith("/api/audit") ||
        req.path.startsWith("/api/members") ||
        req.path.startsWith("/api/checkins") ||
        req.path.startsWith("/api/users"))
        return next();
    res.on("finish", () => {
        if (res.statusCode >= 400)
            return;
        void (async () => {
            const user = await (0, session_1.getCurrentUser)(req);
            if (!user)
                return;
            const parts = req.path.split("/").filter(Boolean);
            const entity = parts[1] ?? "system";
            const actionMap = {
                POST: "đã tạo",
                PATCH: "đã cập nhật",
                PUT: "đã cập nhật",
                DELETE: "đã xóa",
            };
            await (0, activity_1.recordActivity)({
                req,
                action: actionMap[method] + " " + entity,
                entity,
                entityId: String(req.body?.id ?? "").trim() || null,
                targetName: String(req.body?.name ?? req.body?.fullName ?? "").trim() || null,
            });
        })();
    });
    next();
});
(0, routes_1.registerApiRoutes)(exports.app);
if (process.env.RUN_BACKGROUND_JOBS !== "false") {
    setInterval(() => {
        void (0, renewal_reminders_1.sendRenewalReminders)().catch((error) => console.error("[renewal] job failed", error));
    }, 24 * 60 * 60 * 1000);
    void (0, renewal_reminders_1.sendRenewalReminders)().catch((error) => console.error("[renewal] startup job failed", error));
    setInterval(() => {
        void (0, renewal_reminders_1.cancelExpiredRenewalPayments)().catch((error) => console.error("[renewal-payment] cleanup failed", error));
    }, 30 * 1000);
    void (0, renewal_reminders_1.cancelExpiredRenewalPayments)().catch((error) => console.error("[renewal-payment] startup cleanup failed", error));
    setInterval(() => {
        void (0, member_lifecycle_1.syncMemberLifecycle)().catch((error) => console.error("[member-lifecycle] job failed", error));
    }, 60 * 60 * 1000);
    void (0, member_lifecycle_1.syncMemberLifecycle)().catch((error) => console.error("[member-lifecycle] startup job failed", error));
}
exports.app.use((err, _req, res, _next) => {
    if (err instanceof authorization_1.AuthError) {
        if (err.status === 401) {
            res.clearCookie("gymcrm_session", {
                httpOnly: true,
                secure: process.env.COOKIE_SECURE === "true",
                sameSite: "lax",
                path: "/",
            });
        }
        return res.status(err.status).json({ message: err.message });
    }
    console.error("Unhandled API error:", err);
    return res.status(500).json({ message: "Internal server error." });
});
exports.app.use((_req, res) => res.status(404).json({ message: "API endpoint not found." }));
if (process.env.CLOUDFLARE_WORKER !== "true") {
    exports.app.listen(env_1.env.port, () => {
        console.log(`Gym CRM backend listening on :${env_1.env.port}`);
    });
}
