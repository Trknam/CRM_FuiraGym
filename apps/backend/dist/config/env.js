"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
exports.env = {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl: process.env.DATABASE_URL ?? "",
    valkeyUrl: process.env.VALKEY_URL ?? "redis://valkey:6379",
    nodeEnv: process.env.NODE_ENV ?? "development",
    publicAppUrl: process.env.PUBLIC_APP_URL ?? "http://localhost:3000",
    renewalSecret: process.env.RENEWAL_SECRET?.trim() ?? "",
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    workoutAiModel: process.env.WORKOUT_AI_MODEL ?? "gemini-3.8-flash",
};
