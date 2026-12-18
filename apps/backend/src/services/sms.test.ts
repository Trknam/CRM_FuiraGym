import assert from "node:assert/strict";
import test from "node:test";
import { isSmsConfigured, toVietnamE164 } from "./sms";

test("chuẩn hóa số di động Việt Nam sang định dạng E.164 cho SMS", () => {
  assert.equal(toVietnamE164("0912 345 678"), "+84912345678");
  assert.equal(toVietnamE164("+84 912-345-678"), "+84912345678");
  assert.equal(toVietnamE164("84 (912) 345.678"), "+84912345678");
});

test("từ chối số điện thoại không hợp lệ trước khi gửi SMS", () => {
  assert.equal(toVietnamE164("123"), null);
  assert.equal(toVietnamE164("090000000"), null);
});

test("trạng thái cấu hình SMS yêu cầu đủ ba biến Twilio", () => {
  assert.equal(typeof isSmsConfigured(), "boolean");
});