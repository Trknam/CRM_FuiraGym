import assert from "node:assert/strict";
import testCase from "node:test";
import { extractPaymentCode, resolvePaymentPackageName } from "./member-payment-history";

const startDate = new Date("2026-01-01T00:00:00.000Z");
const endDate = new Date("2026-12-31T23:59:59.000Z");
const paymentTime = new Date("2026-06-01T12:00:00.000Z");

testCase("uses the explicitly linked package name first", () => {
  assert.equal(resolvePaymentPackageName({
    amount: 30000,
    createdAt: paymentTime,
    membership: { package: { name: "Gói 3 ngày" } },
  }, []), "Gói 3 ngày");
});

testCase("infers package name only when amount and payment time match one membership", () => {
  assert.equal(resolvePaymentPackageName({ amount: "30000", createdAt: paymentTime }, [{
    price: 30000,
    startDate,
    endDate,
    package: { name: "Gói 3 ngày" },
  }]), "Gói 3 ngày");
});

testCase("does not guess a package when no membership or multiple memberships match", () => {
  const memberships = [
    { price: 30000, startDate, endDate, package: { name: "Gói A" } },
    { price: 30000, startDate, endDate, package: { name: "Gói B" } },
  ];
  assert.equal(resolvePaymentPackageName({ amount: 30000, createdAt: paymentTime }, memberships), null);
  assert.equal(resolvePaymentPackageName({ amount: 50000, createdAt: paymentTime }, memberships), null);
});

testCase("extracts SePay code from payment note without exposing other note metadata", () => {
  assert.equal(extractPaymentCode("RENEWAL:membership-1|SEPAY_CODE:GYMABC123|SEPAY_PREFIX:SEVQR"), "GYMABC123");
  assert.equal(extractPaymentCode("sepay_code:gymxyz789"), "GYMXYZ789");
  assert.equal(extractPaymentCode("cash payment"), null);
  assert.equal(extractPaymentCode(null), null);
});