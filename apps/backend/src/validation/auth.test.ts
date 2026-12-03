import assert from "node:assert/strict";
import testCase from "node:test";
import { isVietnamPhone, normalizePhone, parseDateOnly, phoneSearchVariants } from "./auth";

testCase("normalizePhone chuẩn hóa số Việt Nam về đầu 0", () => {
  assert.equal(normalizePhone("0912 345 678"), "0912345678");
  assert.equal(normalizePhone("+84 912-345-678"), "0912345678");
  assert.equal(normalizePhone("84 (912) 345.678"), "0912345678");
});

testCase("isVietnamPhone chấp nhận số di động hợp lệ sau chuẩn hóa", () => {
  assert.equal(isVietnamPhone("0912345678"), true);
  assert.equal(isVietnamPhone("+84912345678"), true);
  assert.equal(isVietnamPhone("84912345678"), true);
});

testCase("isVietnamPhone từ chối số sai độ dài hoặc đầu số không hợp lệ", () => {
  assert.equal(isVietnamPhone("091234567"), false);
  assert.equal(isVietnamPhone("0212345678"), false);
  assert.equal(isVietnamPhone("phone-number"), false);
});

testCase("phoneSearchVariants hỗ trợ tìm cùng một số theo đầu 0 và +84", () => {
  const variants = phoneSearchVariants("+84 912-345-678");
  assert.ok(variants.includes("0912345678"));
  assert.ok(variants.includes("84912345678"));
  assert.ok(variants.includes("+84912345678"));
});

testCase("parseDateOnly từ chối ngày không tồn tại thay vì tự điều chỉnh", () => {
  assert.equal(parseDateOnly("2026-02-28")?.toISOString(), "2026-02-28T00:00:00.000Z");
  assert.equal(parseDateOnly("2026-02-30"), null);
  assert.equal(parseDateOnly("2026-13-01"), null);
  assert.equal(parseDateOnly("19/11/2026"), null);
  assert.equal(parseDateOnly("2026-11-19T00:00:00.000Z"), null);
  assert.equal(parseDateOnly(""), null);
});
