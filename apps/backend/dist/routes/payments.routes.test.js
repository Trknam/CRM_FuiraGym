"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_events_1 = require("node:events");
const node_crypto_1 = require("node:crypto");
const express_1 = __importDefault(require("express"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const node_test_1 = __importDefault(require("node:test"));
const prisma_1 = require("../db/prisma");
const payments_1 = require("./payments");
const branchId = "test-main-branch";
const paymentId = "renewal-payment-1";
const originalNote = "RENEWAL:membership-1|SEPAY_CODE:TEST123|SEPAY_PREFIX:SEVQR";
const hash = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
const adminCookie = "gymcrm_session=admin";
async function requestApp(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/payments", payments_1.paymentsRoutes);
    const server = app.listen(0, "127.0.0.1");
    await (0, node_events_1.once)(server, "listening");
    const address = server.address();
    strict_1.default.ok(address && typeof address === "object");
    try {
        await run(`http://127.0.0.1:${address.port}`);
    }
    finally {
        server.close();
        await (0, node_events_1.once)(server, "close");
    }
}
function stub(t, target, method, implementation) {
    const original = target[method];
    target[method] = implementation;
    t.after(() => { target[method] = original; });
}
function mockAdmin(t) {
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => where.tokenHash === hash("admin")
        ? {
            id: "admin-session",
            expiresAt: new Date(Date.now() + 60_000),
            user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin Test" },
        }
        : null);
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
    stub(t, prisma_1.prisma.user, "findMany", async () => []);
    stub(t, prisma_1.prisma.notification, "createMany", async () => ({ count: 0 }));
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
(0, node_test_1.default)("payments PATCH cancels a pending renewal while preserving its audit note", async (t) => {
    mockAdmin(t);
    const existing = makeRenewalPayment();
    let updateArgs;
    let transactionCount = 0;
    const cancelled = {
        ...existing,
        status: "CANCELLED",
        note: `${originalNote}|CANCELLED_BY_STAFF:2026-12-17T12:00:00.000Z`,
    };
    stub(t, prisma_1.prisma.payment, "findFirst", async () => existing);
    stub(t, prisma_1.prisma, "$transaction", async (callback) => {
        transactionCount += 1;
        return callback({
            payment: {
                updateMany: async (args) => { updateArgs = args; return { count: 1 }; },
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
        strict_1.default.equal(response.status, 200);
        const body = await response.json();
        strict_1.default.equal(body.data.status, "Đã hủy");
        strict_1.default.match(body.data.note, /CANCELLED_BY_STAFF:/);
        strict_1.default.match(body.message, /Lịch sử được giữ lại/);
    });
    strict_1.default.equal(transactionCount, 1);
    strict_1.default.deepEqual(updateArgs.where, { id: paymentId, status: "PENDING", note: originalNote });
    strict_1.default.equal(updateArgs.data.status, "CANCELLED");
    strict_1.default.match(updateArgs.data.note, /^RENEWAL:membership-1\|/);
    strict_1.default.match(updateArgs.data.note, /CANCELLED_BY_STAFF:/);
});
(0, node_test_1.default)("payments PATCH refuses to cancel a renewal after the member reported a transfer", async (t) => {
    mockAdmin(t);
    const existing = makeRenewalPayment(`${originalNote}|MEMBER_REPORTED_PAID:2026-12-17T11:00:00.000Z`);
    let transactions = 0;
    stub(t, prisma_1.prisma.payment, "findFirst", async () => existing);
    stub(t, prisma_1.prisma, "$transaction", async () => { transactions += 1; return null; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/payments`, {
            method: "PATCH",
            headers: { cookie: adminCookie, "content-type": "application/json" },
            body: JSON.stringify({ id: paymentId, status: "Đã hủy" }),
        });
        strict_1.default.equal(response.status, 409);
        const body = await response.json();
        strict_1.default.match(body.message, /đã báo chuyển khoản/);
    });
    strict_1.default.equal(transactions, 0);
});
(0, node_test_1.default)("payments DELETE refuses to physically remove renewal invoices", async (t) => {
    mockAdmin(t);
    let transactions = 0;
    stub(t, prisma_1.prisma.payment, "findMany", async () => [makeRenewalPayment()]);
    stub(t, prisma_1.prisma, "$transaction", async () => { transactions += 1; return null; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/payments`, {
            method: "DELETE",
            headers: { cookie: adminCookie, "content-type": "application/json" },
            body: JSON.stringify({ id: paymentId }),
        });
        strict_1.default.equal(response.status, 409);
        const body = await response.json();
        strict_1.default.match(body.message, /Không xóa hóa đơn gia hạn/);
    });
    strict_1.default.equal(transactions, 0);
});
