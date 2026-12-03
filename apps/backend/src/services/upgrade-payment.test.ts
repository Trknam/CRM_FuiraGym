import assert from "node:assert/strict";
import test from "node:test";
import { matchesUpgradeAmount, parseUpgradePaymentNote } from "./upgrade-payment";

test("đọc đúng hai membership ID từ giao dịch nâng cấp", () => {
  assert.deepEqual(
    parseUpgradePaymentNote("UPGRADE_PENDING:old-membership|TARGET_MEMBERSHIP:new-membership", "new-membership"),
    { previousMembershipId: "old-membership", targetMembershipId: "new-membership" },
  );
});

test("từ chối ghi nhận giao dịch nâng cấp nếu ID membership không khớp", () => {
  assert.equal(
    parseUpgradePaymentNote("UPGRADE_PENDING:old-membership|TARGET_MEMBERSHIP:new-membership", "another-membership"),
    null,
  );
  assert.equal(parseUpgradePaymentNote("UPGRADE_PENDING:old-membership", "new-membership"), null);
});

test("chỉ chấp nhận đúng số tiền chênh lệch đến đơn vị đồng", () => {
  assert.equal(matchesUpgradeAmount(300000, 500000, 800000), true);
  assert.equal(matchesUpgradeAmount(299999, 500000, 800000), false);
  assert.equal(matchesUpgradeAmount(0, 500000, 800000), false);
  assert.equal(matchesUpgradeAmount(100000, 500000, 400000), false);
});