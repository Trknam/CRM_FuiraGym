import assert from "node:assert/strict";
import test from "node:test";
import { getExpiredRenewalPaymentFilter } from "./renewal-expiry";

test("tác vụ hết hạn chỉ hủy hóa đơn gia hạn chưa được hội viên báo chuyển khoản", () => {
  const now = new Date("2026-12-17T10:00:00.000Z");
  assert.deepEqual(getExpiredRenewalPaymentFilter(now), {
    status: "PENDING",
    expiresAt: { lt: now },
    note: {
      startsWith: "RENEWAL:",
      not: { contains: "|MEMBER_REPORTED_PAID:" },
    },
  });
});
