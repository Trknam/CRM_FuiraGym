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
const leads_1 = require("./leads");
const branchId = "lead-test-branch";
const hash = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
async function requestApp(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/leads", leads_1.leadsRoutes);
    const server = app.listen(0, "127.0.0.1");
    await (0, node_events_1.once)(server, "listening");
    const address = server.address();
    strict_1.default.ok(address && typeof address === "object");
    try {
        await run("http://127.0.0.1:" + address.port);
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
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => where.tokenHash === hash("lead-admin") ? {
        id: "lead-admin-session", expiresAt: new Date(Date.now() + 60_000),
        user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin Lead" },
    } : null);
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
    stub(t, prisma_1.prisma.user, "findMany", async () => []);
    stub(t, prisma_1.prisma.notification, "createMany", async () => ({ count: 0 }));
}
(0, node_test_1.default)("Lead POST bắt buộc nguồn, chuẩn hóa số điện thoại và lưu chi tiết chiến dịch", async (t) => {
    mockAdmin(t);
    let createArgs;
    stub(t, prisma_1.prisma.lead, "findMany", async () => []);
    stub(t, prisma_1.prisma.member, "findMany", async () => []);
    stub(t, prisma_1.prisma.lead, "create", async (args) => {
        createArgs = args;
        return { id: "lead-1", ...args.data, createdAt: new Date(), updatedAt: new Date() };
    });
    await requestApp(async (url) => {
        const response = await fetch(url + "/api/leads", {
            method: "POST", headers: { cookie: "gymcrm_session=lead-admin", "content-type": "application/json" },
            body: JSON.stringify({ name: "Nguyễn An", phone: "+84 912 345 678", source: "Facebook", sourceDetail: "Inbox Fanpage", sourceCampaign: "Khuyến mãi tháng 12" }),
        });
        strict_1.default.equal(response.status, 201);
        const body = await response.json();
        strict_1.default.equal(body.data.phone, "0912345678");
        strict_1.default.equal(body.data.source, "Facebook");
        strict_1.default.equal(body.data.sourceCampaign, "Khuyến mãi tháng 12");
    });
    strict_1.default.equal(createArgs.data.phone, "0912345678");
    strict_1.default.equal(createArgs.data.sourceDetail, "Inbox Fanpage");
    strict_1.default.equal(createArgs.data.sourceCampaign, "Khuyến mãi tháng 12");
});
(0, node_test_1.default)("Lead conversion creates a linked Member and CRM history atomically while preserving source", async (t) => {
    mockAdmin(t);
    const lead = { id: "lead-2", branchId, fullName: "Trần An", phone: "0912345678", email: "an@example.com", source: "Facebook", sourceDetail: "Inbox Fanpage", sourceCampaign: "Campaign 12", status: "POTENTIAL", convertedMemberId: null };
    const member = { id: "member-4", branchId, memberCode: "MB-00004", fullName: lead.fullName, phone: lead.phone, email: lead.email, status: "ACTIVE" };
    let txArgs;
    let activityArgs;
    const tx = {
        lead: {
            findFirst: async () => lead,
            update: async (args) => ({ ...lead, ...args.data, convertedMember: { id: member.id, memberCode: member.memberCode, fullName: member.fullName } }),
        },
        member: { findMany: async () => [], count: async () => 3, findUnique: async () => null, create: async () => member },
        crmActivity: { create: async (args) => { activityArgs = args; return {}; } },
    };
    stub(t, prisma_1.prisma, "$transaction", async (callback, options) => { txArgs = options; return callback(tx); });
    await requestApp(async (url) => {
        const response = await fetch(url + "/api/leads/lead-2/convert", {
            method: "POST", headers: { cookie: "gymcrm_session=lead-admin", "content-type": "application/json" },
        });
        strict_1.default.equal(response.status, 201);
        const body = await response.json();
        strict_1.default.equal(body.data.id, lead.id);
        strict_1.default.equal(body.data.status, "Đã chuyển đổi");
        strict_1.default.equal(body.data.convertedMemberCode, member.memberCode);
        strict_1.default.equal(body.member.id, member.id);
        strict_1.default.match(body.message, /giữ lại/);
    });
    strict_1.default.deepEqual(txArgs, { isolationLevel: "Serializable" });
    strict_1.default.equal(activityArgs.data.leadId, lead.id);
    strict_1.default.equal(activityArgs.data.memberId, member.id);
    strict_1.default.equal(activityArgs.data.status, "DONE");
});
(0, node_test_1.default)("Lead không phù hợp hoặc đã chuyển đổi không thể chuyển đổi lần nữa", async (t) => {
    mockAdmin(t);
    const lead = { id: "lead-3", branchId, fullName: "Lead không phù hợp", phone: "0900000003", email: null, source: "Website", status: "UNQUALIFIED", convertedMemberId: null };
    let memberCreated = false;
    const tx = {
        lead: { findFirst: async () => lead },
        member: { findMany: async () => [], count: async () => 0, findUnique: async () => null, create: async () => { memberCreated = true; return {}; } },
        crmActivity: { create: async () => ({}) },
    };
    stub(t, prisma_1.prisma, "$transaction", async (callback) => callback(tx));
    await requestApp(async (url) => {
        const response = await fetch(url + "/api/leads/lead-3/convert", { method: "POST", headers: { cookie: "gymcrm_session=lead-admin" } });
        strict_1.default.equal(response.status, 409);
        const body = await response.json();
        strict_1.default.match(body.message, /Không phù hợp/);
    });
    strict_1.default.equal(memberCreated, false);
});
