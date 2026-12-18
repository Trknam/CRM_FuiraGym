"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const renewal_expiry_1 = require("./renewal-expiry");
(0, node_test_1.default)("tác vụ hết hạn chỉ hủy hóa đơn gia hạn chưa được hội viên báo chuyển khoản", () => {
    const now = new Date("2026-12-17T10:00:00.000Z");
    strict_1.default.deepEqual((0, renewal_expiry_1.getExpiredRenewalPaymentFilter)(now), {
        status: "PENDING",
        expiresAt: { lt: now },
        note: {
            startsWith: "RENEWAL:",
            not: { contains: "|MEMBER_REPORTED_PAID:" },
        },
    });
});
