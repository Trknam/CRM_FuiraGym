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
const member_portal_1 = require("./member-portal");
const hash = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
const branchId = "consultation-test-branch";
function stub(t, target, method, implementation) {
    const original = target[method];
    target[method] = implementation;
    t.after(() => { target[method] = original; });
}
async function requestApp(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/member-portal", member_portal_1.memberPortalRoutes);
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
function mockMember(t) {
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => where.tokenHash === hash("member-consultation") ? {
        id: "member-session", expiresAt: new Date(Date.now() + 60_000),
        user: { id: "member-user", role: "MEMBER", isActive: true, fullName: "Hội viên thử nghiệm" },
    } : null);
    stub(t, prisma_1.prisma.user, "findUnique", async () => ({ memberId: "member-1" }));
    stub(t, prisma_1.prisma.member, "findUnique", async () => ({ id: "member-1", branchId, fullName: "Hội viên thử nghiệm", phone: "0900000000" }));
    stub(t, prisma_1.prisma.user, "findMany", async () => [{ id: "staff-1", fullName: "Nhân viên thử nghiệm" }]);
    stub(t, prisma_1.prisma.notification, "create", async () => ({}));
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
}
(0, node_test_1.default)("Member package consultation creates an assigned CRM activity and notifies Staff", async (t) => {
    mockMember(t);
    stub(t, prisma_1.prisma.gymPackage, "findFirst", async () => ({ id: "package-1", name: "Gói 3 tháng" }));
    stub(t, prisma_1.prisma.crmActivity, "findFirst", async () => null);
    let activityArgs;
    let conversationArgs;
    let notificationArgs;
    stub(t, prisma_1.prisma, "$transaction", async (callback) => callback({
        crmActivity: { create: async (args) => { activityArgs = args; return { id: "consultation-1", createdAt: new Date("2026-12-18T03:00:00.000Z") }; } },
        supportConversation: { create: async (args) => { conversationArgs = args; return { id: "conversation-1" }; } },
    }));
    stub(t, prisma_1.prisma.notification, "create", async (args) => { notificationArgs = args; return {}; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/member-portal/consultations`, {
            method: "POST",
            headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
            body: JSON.stringify({ packageId: "package-1", message: "Muốn tập buổi tối" }),
        });
        strict_1.default.equal(response.status, 201);
        const body = await response.json();
        strict_1.default.equal(body.data.id, "consultation-1");
        strict_1.default.equal(body.data.conversationId, "conversation-1");
        strict_1.default.match(body.message, /Đã gửi yêu cầu/);
    });
    strict_1.default.equal(activityArgs.data.memberId, "member-1");
    strict_1.default.equal(activityArgs.data.createdById, "member-user");
    strict_1.default.equal(activityArgs.data.assignedToId, "staff-1");
    strict_1.default.equal(activityArgs.data.type, "CONSULTATION");
    strict_1.default.equal(activityArgs.data.status, "PENDING");
    strict_1.default.match(activityArgs.data.note, /Gói 3 tháng/);
    strict_1.default.match(activityArgs.data.note, /Muốn tập buổi tối/);
    strict_1.default.equal(notificationArgs.data.userId, "staff-1");
    strict_1.default.equal(conversationArgs.data.memberId, "member-1");
    strict_1.default.equal(conversationArgs.data.assignedToId, "staff-1");
    strict_1.default.equal(conversationArgs.data.crmActivityId, "consultation-1");
    strict_1.default.equal(conversationArgs.data.messages.create.senderId, "member-user");
    strict_1.default.equal(notificationArgs.data.entity, "support");
    strict_1.default.equal(notificationArgs.data.entityId, "conversation-1");
});
(0, node_test_1.default)("Member package consultation rejects a duplicate pending request", async (t) => {
    mockMember(t);
    stub(t, prisma_1.prisma.gymPackage, "findFirst", async () => ({ id: "package-1", name: "Gói 3 tháng" }));
    stub(t, prisma_1.prisma.crmActivity, "findFirst", async () => ({ id: "existing-request" }));
    let created = false;
    stub(t, prisma_1.prisma.crmActivity, "create", async () => { created = true; return {}; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/member-portal/consultations`, {
            method: "POST",
            headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
            body: JSON.stringify({ packageId: "package-1" }),
        });
        strict_1.default.equal(response.status, 409);
        strict_1.default.match((await response.json()).message, /đang chờ Staff/);
    });
    strict_1.default.equal(created, false);
});
(0, node_test_1.default)("Member package consultation rejects inactive or foreign packages", async (t) => {
    mockMember(t);
    stub(t, prisma_1.prisma.gymPackage, "findFirst", async () => null);
    let created = false;
    stub(t, prisma_1.prisma.crmActivity, "create", async () => { created = true; return {}; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/member-portal/consultations`, {
            method: "POST",
            headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
            body: JSON.stringify({ packageId: "inactive-package" }),
        });
        strict_1.default.equal(response.status, 404);
    });
    strict_1.default.equal(created, false);
});
