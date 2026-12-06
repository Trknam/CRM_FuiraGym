"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const member_payment_history_1 = require("./member-payment-history");
const startDate = new Date("2026-01-01T00:00:00.000Z");
const endDate = new Date("2026-12-31T23:59:59.000Z");
const paymentTime = new Date("2026-06-01T12:00:00.000Z");
(0, node_test_1.default)("uses the explicitly linked package name first", () => {
    strict_1.default.equal((0, member_payment_history_1.resolvePaymentPackageName)({
        amount: 30000,
        createdAt: paymentTime,
        membership: { package: { name: "Gói 3 ngày" } },
    }, []), "Gói 3 ngày");
});
(0, node_test_1.default)("infers package name only when amount and payment time match one membership", () => {
    strict_1.default.equal((0, member_payment_history_1.resolvePaymentPackageName)({ amount: "30000", createdAt: paymentTime }, [{
            price: 30000,
            startDate,
            endDate,
            package: { name: "Gói 3 ngày" },
        }]), "Gói 3 ngày");
});
(0, node_test_1.default)("does not guess a package when no membership or multiple memberships match", () => {
    const memberships = [
        { price: 30000, startDate, endDate, package: { name: "Gói A" } },
        { price: 30000, startDate, endDate, package: { name: "Gói B" } },
    ];
    strict_1.default.equal((0, member_payment_history_1.resolvePaymentPackageName)({ amount: 30000, createdAt: paymentTime }, memberships), null);
    strict_1.default.equal((0, member_payment_history_1.resolvePaymentPackageName)({ amount: 50000, createdAt: paymentTime }, memberships), null);
});
(0, node_test_1.default)("extracts SePay code from payment note without exposing other note metadata", () => {
    strict_1.default.equal((0, member_payment_history_1.extractPaymentCode)("RENEWAL:membership-1|SEPAY_CODE:GYMABC123|SEPAY_PREFIX:SEVQR"), "GYMABC123");
    strict_1.default.equal((0, member_payment_history_1.extractPaymentCode)("sepay_code:gymxyz789"), "GYMXYZ789");
    strict_1.default.equal((0, member_payment_history_1.extractPaymentCode)("cash payment"), null);
    strict_1.default.equal((0, member_payment_history_1.extractPaymentCode)(null), null);
});
