"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const auth_1 = require("./auth");
(0, node_test_1.default)("normalizePhone chuẩn hóa số Việt Nam về đầu 0", () => {
    strict_1.default.equal((0, auth_1.normalizePhone)("0912 345 678"), "0912345678");
    strict_1.default.equal((0, auth_1.normalizePhone)("+84 912-345-678"), "0912345678");
    strict_1.default.equal((0, auth_1.normalizePhone)("84 (912) 345.678"), "0912345678");
});
(0, node_test_1.default)("isVietnamPhone chấp nhận số di động hợp lệ sau chuẩn hóa", () => {
    strict_1.default.equal((0, auth_1.isVietnamPhone)("0912345678"), true);
    strict_1.default.equal((0, auth_1.isVietnamPhone)("+84912345678"), true);
    strict_1.default.equal((0, auth_1.isVietnamPhone)("84912345678"), true);
});
(0, node_test_1.default)("isVietnamPhone từ chối số sai độ dài hoặc đầu số không hợp lệ", () => {
    strict_1.default.equal((0, auth_1.isVietnamPhone)("091234567"), false);
    strict_1.default.equal((0, auth_1.isVietnamPhone)("0212345678"), false);
    strict_1.default.equal((0, auth_1.isVietnamPhone)("phone-number"), false);
});
(0, node_test_1.default)("phoneSearchVariants hỗ trợ tìm cùng một số theo đầu 0 và +84", () => {
    const variants = (0, auth_1.phoneSearchVariants)("+84 912-345-678");
    strict_1.default.ok(variants.includes("0912345678"));
    strict_1.default.ok(variants.includes("84912345678"));
    strict_1.default.ok(variants.includes("+84912345678"));
});
(0, node_test_1.default)("parseDateOnly từ chối ngày không tồn tại thay vì tự điều chỉnh", () => {
    strict_1.default.equal((0, auth_1.parseDateOnly)("2026-02-28")?.toISOString(), "2026-02-28T00:00:00.000Z");
    strict_1.default.equal((0, auth_1.parseDateOnly)("2026-02-30"), null);
    strict_1.default.equal((0, auth_1.parseDateOnly)("2026-13-01"), null);
    strict_1.default.equal((0, auth_1.parseDateOnly)("19/11/2026"), null);
    strict_1.default.equal((0, auth_1.parseDateOnly)("2026-11-19T00:00:00.000Z"), null);
    strict_1.default.equal((0, auth_1.parseDateOnly)(""), null);
});
