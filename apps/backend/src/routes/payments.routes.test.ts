import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import testCase from "node:test";
import { prisma } from "../db/prisma";
import { paymentsRoutes } from "./payments";

const branchId = "test-main-branch";
const paymentId = "renewal-payment-1";
const originalNote = "RENEWAL:membership-1|SEPAY_CODE:TEST123|SEPAY_PREFIX:SEVQR";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const adminCookie = "gymcrm_session=admin";

async function requestApp(run: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/payments", paymentsRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { server.close(); await once(server, "close"); }
}

function stub(t: any, target: any, method: string, implementation: (...args: any[]) => any) {
  const original = target[method];
  target[method] = implementation;
  t.after(() => { target[method] = original; });
}

function mockAdmin(t: any) {
  stub(t, prisma.session, "findUnique", async ({ where }: any) => where.tokenHash === hash("admin")
    ? {
        id: "admin-session",
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin Test" },
      }
    : null);
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
  stub(t, prisma.auditLog, "create", async () => ({}));
  stub(t, prisma.user, "findMany", async () => []);
  stub(t, prisma.notification, "createMany", async () => ({ count: 0 }));
}

function makeRenewalPayment(note = originalNote) {
  return {
    id: paymentId,
    branchId,
    memberId: "member-1",
    membershipId: "membership-1",
    amount: 300000,
    method: "BANK_TRANSFER",
    status: "PENDING",
    paidAt: null,
    note,
    member: { fullName: "Member Test" },
    membership: { package: { name: "Gói tháng" } },
  };
}

testCase("payments PATCH cancels a pending renewal while preserving its audit note", async (t) => {
  mockAdmin(t);
  const existing = makeRenewalPayment();
  let updateArgs: any;
  let transactionCount = 0;
  const cancelled = {
    ...existing,
    status: "CANCELLED",
    note: `${originalNote}|CANCELLED_BY_STAFF:2026-12-17T12:00:00.000Z`,
  };
  stub(t, prisma.payment, "findFirst", async () => existing);
  stub(t, prisma, "$transaction", async (callback: any) => {
    transactionCount += 1;
    return callback({
      payment: {
        updateMany: async (args: any) => { updateArgs = args; return { count: 1 }; },
        findUniqueOrThrow: async () => cancelled,
      },
    });
  });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/payments`, {
      method: "PATCH",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ id: paymentId, status: "Đã hủy" }),
    });
    assert.equal(response.status, 200);
    const body: any = await response.json();
    assert.equal(body.data.status, "Đã hủy");
    assert.match(body.data.note, /CANCELLED_BY_STAFF:/);
    assert.match(body.message, /Lịch sử được giữ lại/);
  });

  assert.equal(transactionCount, 1);
  assert.deepEqual(updateArgs.where, { id: paymentId, status: "PENDING", note: originalNote });
  assert.equal(updateArgs.data.status, "CANCELLED");
  assert.match(updateArgs.data.note, /^RENEWAL:membership-1\|/);
  assert.match(updateArgs.data.note, /CANCELLED_BY_STAFF:/);
});

testCase("payments PATCH refuses to cancel a renewal after the member reported a transfer", async (t) => {
  mockAdmin(t);
  const existing = makeRenewalPayment(`${originalNote}|MEMBER_REPORTED_PAID:2026-12-17T11:00:00.000Z`);
  let transactions = 0;
  stub(t, prisma.payment, "findFirst", async () => existing);
  stub(t, prisma, "$transaction", async () => { transactions += 1; return null; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/payments`, {
      method: "PATCH",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ id: paymentId, status: "Đã hủy" }),
    });
    assert.equal(response.status, 409);
    const body: any = await response.json();
    assert.match(body.message, /đã báo chuyển khoản/);
  });
  assert.equal(transactions, 0);
});

testCase("payments DELETE refuses to physically remove renewal invoices", async (t) => {
  mockAdmin(t);
  let transactions = 0;
  stub(t, prisma.payment, "findMany", async () => [makeRenewalPayment()]);
  stub(t, prisma, "$transaction", async () => { transactions += 1; return null; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/payments`, {
      method: "DELETE",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ id: paymentId }),
    });
    assert.equal(response.status, 409);
    const body: any = await response.json();
    assert.match(body.message, /Không xóa hóa đơn gia hạn/);
  });
  assert.equal(transactions, 0);
});