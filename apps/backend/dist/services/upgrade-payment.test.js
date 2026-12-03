"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const upgrade_payment_1 = require("./upgrade-payment");
(0, node_test_1.default)("đọc đúng hai membership ID từ giao dịch nâng cấp", () => {
    strict_1.default.deepEqual((0, upgrade_payment_1.parseUpgradePaymentNote)("UPGRADE_PENDING:old-membership|TARGET_MEMBERSHIP:new-membership", "new-membership"), { previousMembershipId: "old-membership", targetMembershipId: "new-membership" });
});
(0, node_test_1.default)("từ chối ghi nhận giao dịch nâng cấp nếu ID membership không khớp", () => {
    strict_1.default.equal((0, upgrade_payment_1.parseUpgradePaymentNote)("UPGRADE_PENDING:old-membership|TARGET_MEMBERSHIP:new-membership", "another-membership"), null);
    strict_1.default.equal((0, upgrade_payment_1.parseUpgradePaymentNote)("UPGRADE_PENDING:old-membership", "new-membership"), null);
});
(0, node_test_1.default)("chỉ chấp nhận đúng số tiền chênh lệch đến đơn vị đồng", () => {
    strict_1.default.equal((0, upgrade_payment_1.matchesUpgradeAmount)(300000, 500000, 800000), true);
    strict_1.default.equal((0, upgrade_payment_1.matchesUpgradeAmount)(299999, 500000, 800000), false);
    strict_1.default.equal((0, upgrade_payment_1.matchesUpgradeAmount)(0, 500000, 800000), false);
    strict_1.default.equal((0, upgrade_payment_1.matchesUpgradeAmount)(100000, 500000, 400000), false);
});
