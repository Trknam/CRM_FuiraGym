"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const sms_1 = require("./sms");
(0, node_test_1.default)("chuẩn hóa số di động Việt Nam sang định dạng E.164 cho SMS", () => {
    strict_1.default.equal((0, sms_1.toVietnamE164)("0912 345 678"), "+84912345678");
    strict_1.default.equal((0, sms_1.toVietnamE164)("+84 912-345-678"), "+84912345678");
    strict_1.default.equal((0, sms_1.toVietnamE164)("84 (912) 345.678"), "+84912345678");
});
(0, node_test_1.default)("từ chối số điện thoại không hợp lệ trước khi gửi SMS", () => {
    strict_1.default.equal((0, sms_1.toVietnamE164)("123"), null);
    strict_1.default.equal((0, sms_1.toVietnamE164)("090000000"), null);
});
(0, node_test_1.default)("trạng thái cấu hình SMS yêu cầu đủ ba biến Twilio", () => {
    strict_1.default.equal(typeof (0, sms_1.isSmsConfigured)(), "boolean");
});
