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
const support_1 = require("./support");
const token = "support-test-session";
const hash = (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
const branchId = "support-branch";
function stub(t, target, method, implementation) {
    const original = target[method];
    target[method] = implementation;
    t.after(() => { target[method] = original; });
}
async function withServer(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/support", support_1.supportRoutes);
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
function memberSession(t) {
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => where.tokenHash === hash ? {
        id: "session", expiresAt: new Date(Date.now() + 60_000),
        user: { id: "member-user", role: "MEMBER", isActive: true, fullName: "Hội viên test" },
    } : null);
    stub(t, prisma_1.prisma.user, "findUnique", async () => ({ memberId: "member-1" }));
}
(0, node_test_1.default)("Support contact returns the hotline configured in center information", async (t) => {
    memberSession(t);
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
    stub(t, prisma_1.prisma.branch, "findUnique", async () => ({ name: "FuiraGym", phone: "0901234567", email: "hello@fuiragym.site" }));
    await withServer(async (url) => {
        const response = await fetch(`${url}/api/support/contact`, { headers: { cookie: `gymcrm_session=${token}` } });
        strict_1.default.equal(response.status, 200);
        strict_1.default.deepEqual((await response.json()).data, { name: "FuiraGym", phone: "0901234567", email: "hello@fuiragym.site" });
    });
});
(0, node_test_1.default)("Member creates a persisted support conversation and notifies an active Staff", async (t) => {
    memberSession(t);
    stub(t, prisma_1.prisma.member, "findUnique", async () => ({ id: "member-1", branchId, fullName: "Hội viên test" }));
    stub(t, prisma_1.prisma.user, "findMany", async () => [{ id: "staff-1" }]);
    let createArgs;
    let notificationArgs;
    stub(t, prisma_1.prisma.supportConversation, "create", async (args) => { createArgs = args; return { id: "conversation-1", subject: "Tư vấn gói tập", status: "OPEN", createdAt: new Date() }; });
    stub(t, prisma_1.prisma.notification, "create", async (args) => { notificationArgs = args; return {}; });
    await withServer(async (url) => {
        const response = await fetch(`${url}/api/support/conversations`, { method: "POST", headers: { cookie: `gymcrm_session=${token}`, "content-type": "application/json" }, body: JSON.stringify({ subject: "Tư vấn gói tập", category: "PACKAGE", message: "Tôi muốn tìm hiểu gói 3 tháng" }) });
        strict_1.default.equal(response.status, 201);
        strict_1.default.equal((await response.json()).data.id, "conversation-1");
    });
    strict_1.default.equal(createArgs.data.memberId, "member-1");
    strict_1.default.equal(createArgs.data.assignedToId, "staff-1");
    strict_1.default.equal(createArgs.data.messages.create.senderId, "member-user");
    strict_1.default.match(createArgs.data.messages.create.body, /gói 3 tháng/);
    strict_1.default.equal(notificationArgs.data.userId, "staff-1");
    strict_1.default.equal(notificationArgs.data.entityId, "conversation-1");
});
(0, node_test_1.default)("Member cannot read a conversation belonging to another member", async (t) => {
    memberSession(t);
    stub(t, prisma_1.prisma.supportConversation, "findFirst", async () => null);
    await withServer(async (url) => {
        const response = await fetch(`${url}/api/support/conversations/not-owned/messages`, { headers: { cookie: `gymcrm_session=${token}` } });
        strict_1.default.equal(response.status, 404);
    });
});
(0, node_test_1.default)("Member replies notify the conversation's assigned Staff instead of routing to Admin", async (t) => {
    memberSession(t);
    stub(t, prisma_1.prisma.supportConversation, "findFirst", async () => ({
        id: "conversation-1", memberId: "member-1", assignedToId: "staff-1", status: "OPEN",
    }));
    let notificationArgs;
    stub(t, prisma_1.prisma, "$transaction", async (callback) => callback({
        supportMessage: { create: async () => ({ id: "message-1", body: "Tôi muốn hỏi thêm", sender: { id: "member-user", fullName: "Hội viên test", role: "MEMBER" } }) },
        supportConversation: { update: async () => ({}) },
        notification: { create: async (args) => { notificationArgs = args; return {}; } },
    }));
    await withServer(async (url) => {
        const response = await fetch(`${url}/api/support/conversations/conversation-1/messages`, {
            method: "POST",
            headers: { cookie: `gymcrm_session=${token}`, "content-type": "application/json" },
            body: JSON.stringify({ body: "Tôi muốn hỏi thêm" }),
        });
        strict_1.default.equal(response.status, 201);
    });
    strict_1.default.equal(notificationArgs.data.userId, "staff-1");
    strict_1.default.equal(notificationArgs.data.entity, "support");
    strict_1.default.equal(notificationArgs.data.entityId, "conversation-1");
});
(0, node_test_1.default)("Support chat rejects unauthenticated requests", async () => {
    await withServer(async (url) => {
        const response = await fetch(`${url}/api/support/conversations`);
        strict_1.default.equal(response.status, 401);
    });
});
