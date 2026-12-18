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
const crm_1 = require("./crm");
const branchId = "crm-test-branch";
const hash = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
async function requestApp(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/crm", crm_1.crmRoutes);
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
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => where.tokenHash === hash("crm-admin") ? {
        id: "crm-admin-session",
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin CRM" },
    } : null);
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
    stub(t, prisma_1.prisma.user, "findMany", async () => []);
    stub(t, prisma_1.prisma.notification, "createMany", async () => ({ count: 0 }));
}
(0, node_test_1.default)("CRM POST saves assignee, priority, outcome and next action", async (t) => {
    mockAdmin(t);
    let createArgs;
    const member = { id: "member-1", branchId, fullName: "Hội viên thử nghiệm" };
    const staff = { id: "staff-1" };
    const now = new Date();
    stub(t, prisma_1.prisma.member, "findFirst", async () => member);
    stub(t, prisma_1.prisma.lead, "findFirst", async () => null);
    stub(t, prisma_1.prisma.user, "findFirst", async () => staff);
    stub(t, prisma_1.prisma.crmActivity, "create", async (args) => {
        createArgs = args;
        return {
            id: "crm-activity-1", ...args.data, createdAt: now, updatedAt: now,
            member, lead: null,
            createdBy: { id: "admin-user", fullName: "Admin CRM", email: null },
            assignedTo: { id: "staff-1", fullName: "Nhân viên 1", role: "STAFF" },
        };
    });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/crm`, {
            method: "POST",
            headers: { cookie: "gymcrm_session=crm-admin", "content-type": "application/json" },
            body: JSON.stringify({
                memberId: member.id,
                type: "Gọi điện",
                note: "Tư vấn gia hạn gói tập",
                priority: "Cao",
                assignedToId: staff.id,
                outcome: "Hội viên quan tâm gói 6 tháng",
                nextAction: "Gọi lại vào tuần tới",
            }),
        });
        strict_1.default.equal(response.status, 201);
        const body = await response.json();
        strict_1.default.equal(body.data.priority, "Cao");
        strict_1.default.equal(body.data.assignedTo, "Nhân viên 1");
        strict_1.default.equal(body.data.outcome, "Hội viên quan tâm gói 6 tháng");
        strict_1.default.equal(body.data.nextAction, "Gọi lại vào tuần tới");
    });
    strict_1.default.equal(createArgs.data.assignedToId, "staff-1");
    strict_1.default.equal(createArgs.data.priority, "HIGH");
    strict_1.default.equal(createArgs.data.outcome, "Hội viên quan tâm gói 6 tháng");
    strict_1.default.equal(createArgs.data.nextAction, "Gọi lại vào tuần tới");
});
(0, node_test_1.default)("CRM PATCH status-only preserves note, follow-up and assignee", async (t) => {
    mockAdmin(t);
    const existing = {
        id: "crm-activity-2", branchId, memberId: "member-1", leadId: null,
        createdById: "admin-user", assignedToId: "staff-1", type: "CALL",
        note: "Nội dung đã ghi", priority: "HIGH", outcome: "Đã tư vấn",
        nextAction: "Gọi lại", status: "PENDING", scheduledAt: new Date("2026-12-20T03:00:00.000Z"),
        member: { fullName: "Hội viên thử nghiệm" }, lead: null,
        createdBy: { id: "admin-user", fullName: "Admin CRM", email: null },
        assignedTo: { id: "staff-1", fullName: "Nhân viên 1", role: "STAFF" },
    };
    let updateArgs;
    stub(t, prisma_1.prisma.crmActivity, "findFirst", async () => existing);
    stub(t, prisma_1.prisma.crmActivity, "update", async (args) => {
        updateArgs = args;
        return { ...existing, ...args.data, status: "DONE" };
    });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/crm`, {
            method: "PATCH",
            headers: { cookie: "gymcrm_session=crm-admin", "content-type": "application/json" },
            body: JSON.stringify({ id: existing.id, status: "Đã xử lý" }),
        });
        strict_1.default.equal(response.status, 200);
        const body = await response.json();
        strict_1.default.equal(body.data.note, existing.note);
        strict_1.default.equal(body.data.date, existing.scheduledAt.toISOString());
        strict_1.default.equal(body.data.assignedToId, existing.assignedToId);
    });
    strict_1.default.deepEqual(updateArgs.data, { status: "DONE" });
});
