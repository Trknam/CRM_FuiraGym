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
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
    twilioFromNumber: process.env.TWILIO_FROM_NUMBER?.trim() ?? "",
    sepayApiToken: process.env.SEPAY_API_TOKEN?.trim() ?? "",
    sepayApiBaseUrl: (process.env.SEPAY_API_BASE_URL ?? "https://userapi.sepay.vn/v2").replace(/\/$/, ""),
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    workoutAiModel: process.env.WORKOUT_AI_MODEL ?? "gemini-3.8-flash",
};
