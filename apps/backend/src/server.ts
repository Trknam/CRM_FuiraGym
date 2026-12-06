import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { env } from "./config/env";
import { registerApiRoutes } from "./routes";
import { AuthError } from "./auth/authorization";
import { sendRenewalReminders, cancelExpiredRenewalPayments } from "./services/renewal-reminders";
import { recordActivity } from "./services/activity";
import { getCurrentUser } from "./auth/session";
import { syncMemberLifecycle } from "./services/member-lifecycle";
import { prisma } from "./db/prisma";
import { canReadExerciseMedia } from "./services/exercise-media-storage";

export const app = express();

const exerciseMediaDirectory = path.resolve(
  process.env.EXERCISE_MEDIA_DIR ?? path.join(process.cwd(), "uploads", "exercises"),
);
mkdirSync(exerciseMediaDirectory, { recursive: true });

app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:3000", credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.set("trust proxy", 1);

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gym-crm-backend" }));
// Không để URL tệp upload trở thành public: phải có session, quyền exercise.read,
// bài tập còn hoạt động và media đã khai báo/xác minh quyền sử dụng.
app.use("/api/exercises/media", async (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Cookie");
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(401).json({ message: "Vui lòng đăng nhập để xem media bài tập." });
    const storageKey = req.path.startsWith("/") ? req.path.slice(1) : req.path;
    if (storageKey.includes("/") || !/^[a-f0-9-]+[.](jpg|png|webp|gif|mp4|webm|mov)$/i.test(storageKey)) {
      return res.status(404).json({ message: "Không tìm thấy media bài tập." });
    }
    const media = await prisma.exerciseMedia.findFirst({
      where: { storageKey, sourceType: "UPLOAD" },
      select: { rightsStatus: true, exercise: { select: { isActive: true } } },
    });
    // Exercise relation can be null for orphaned media rows; fail closed instead of throwing.
    if (!media || !media.exercise || !canReadExerciseMedia(user.role, media.rightsStatus, media.exercise.isActive)) {
      return res.status(404).json({ message: "Không tìm thấy media bài tập." });
    }
    return next();
  } catch (error) {
    return next(error);
  }
});
app.use("/api/exercises/media", express.static(exerciseMediaDirectory, {
  fallthrough: true,
  index: false,
  dotfiles: "deny",
  setHeaders: (res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.vary("Cookie");
  },
}));

app.use((req, res, next) => {
  const method = req.method.toUpperCase();
  if (!["POST", "PATCH", "PUT", "DELETE"].includes(method)) return next();
  if (
    req.path.startsWith("/api/auth") ||
    req.path.startsWith("/api/notifications") ||
    req.path.startsWith("/api/audit") ||
    req.path.startsWith("/api/members") ||
    req.path.startsWith("/api/checkins") ||
    req.path.startsWith("/api/users")
  ) return next();

  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    void (async () => {
      const user = await getCurrentUser(req);
      if (!user) return;
      const parts = req.path.split("/").filter(Boolean);
      const entity = parts[1] ?? "system";
      const actionMap: Record<string, string> = {
        POST: "đã tạo",
        PATCH: "đã cập nhật",
        PUT: "đã cập nhật",
        DELETE: "đã xóa",
      };
      await recordActivity({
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

registerApiRoutes(app);

if (process.env.RUN_BACKGROUND_JOBS !== "false") {
  setInterval(() => {
    void sendRenewalReminders().catch((error) => console.error("[renewal] job failed", error));
  }, 24 * 60 * 60 * 1000);
  void sendRenewalReminders().catch((error) => console.error("[renewal] startup job failed", error));

  setInterval(() => {
    void cancelExpiredRenewalPayments().catch((error) =>
      console.error("[renewal-payment] cleanup failed", error),
    );
  }, 30 * 1000);
  void cancelExpiredRenewalPayments().catch((error) =>
    console.error("[renewal-payment] startup cleanup failed", error),
  );

  setInterval(() => {
    void syncMemberLifecycle().catch((error) =>
      console.error("[member-lifecycle] job failed", error),
    );
  }, 60 * 60 * 1000);
  void syncMemberLifecycle().catch((error) =>
    console.error("[member-lifecycle] startup job failed", error),
  );
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof AuthError) {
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

app.use((_req, res) => res.status(404).json({ message: "API endpoint not found." }));

if (process.env.CLOUDFLARE_WORKER !== "true") {
  app.listen(env.port, () => {
    console.log(`Gym CRM backend listening on :${env.port}`);
  });
}
