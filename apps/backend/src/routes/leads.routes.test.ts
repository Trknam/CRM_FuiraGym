import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import testCase from "node:test";
import { prisma } from "../db/prisma";
import { leadsRoutes } from "./leads";

const branchId = "lead-test-branch";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function requestApp(run: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/leads", leadsRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try { await run("http://127.0.0.1:" + address.port); }
  finally { server.close(); await once(server, "close"); }
}

function stub(t: any, target: any, method: string, implementation: (...args: any[]) => any) {
  const original = target[method];
  target[method] = implementation;
  t.after(() => { target[method] = original; });
}

function mockAdmin(t: any) {
  stub(t, prisma.session, "findUnique", async ({ where }: any) => where.tokenHash === hash("lead-admin") ? {
    id: "lead-admin-session", expiresAt: new Date(Date.now() + 60_000),
    user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin Lead" },
  } : null);
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
  stub(t, prisma.auditLog, "create", async () => ({}));
  stub(t, prisma.user, "findMany", async () => []);
  stub(t, prisma.notification, "createMany", async () => ({ count: 0 }));
}

testCase("Lead POST bắt buộc nguồn, chuẩn hóa số điện thoại và lưu chi tiết chiến dịch", async (t) => {
  mockAdmin(t);
  let createArgs: any;
  stub(t, prisma.lead, "findMany", async () => []);
  stub(t, prisma.member, "findMany", async () => []);
  stub(t, prisma.lead, "create", async (args: any) => {
    createArgs = args;
    return { id: "lead-1", ...args.data, createdAt: new Date(), updatedAt: new Date() };
  });
  await requestApp(async (url) => {
    const response = await fetch(url + "/api/leads", {
      method: "POST", headers: { cookie: "gymcrm_session=lead-admin", "content-type": "application/json" },
      body: JSON.stringify({ name: "Nguyễn An", phone: "+84 912 345 678", source: "Facebook", sourceDetail: "Inbox Fanpage", sourceCampaign: "Khuyến mãi tháng 12" }),
    });
    assert.equal(response.status, 201);
    const body: any = await response.json();
    assert.equal(body.data.phone, "0912345678");
    assert.equal(body.data.source, "Facebook");
    assert.equal(body.data.sourceCampaign, "Khuyến mãi tháng 12");
  });
  assert.equal(createArgs.data.phone, "0912345678");
  assert.equal(createArgs.data.sourceDetail, "Inbox Fanpage");
  assert.equal(createArgs.data.sourceCampaign, "Khuyến mãi tháng 12");
});

testCase("Lead conversion creates a linked Member and CRM history atomically while preserving source", async (t) => {
  mockAdmin(t);
  const lead = { id: "lead-2", branchId, fullName: "Trần An", phone: "0912345678", email: "an@example.com", source: "Facebook", sourceDetail: "Inbox Fanpage", sourceCampaign: "Campaign 12", status: "POTENTIAL", convertedMemberId: null };
  const member = { id: "member-4", branchId, memberCode: "MB-00004", fullName: lead.fullName, phone: lead.phone, email: lead.email, status: "ACTIVE" };
  let txArgs: any;
  let activityArgs: any;
  const tx: any = {
    lead: {
      findFirst: async () => lead,
      update: async (args: any) => ({ ...lead, ...args.data, convertedMember: { id: member.id, memberCode: member.memberCode, fullName: member.fullName } }),
    },
    member: { findMany: async () => [], count: async () => 3, findUnique: async () => null, create: async () => member },
    crmActivity: { create: async (args: any) => { activityArgs = args; return {}; } },
  };
  stub(t, prisma, "$transaction", async (callback: any, options: any) => { txArgs = options; return callback(tx); });
  await requestApp(async (url) => {
    const response = await fetch(url + "/api/leads/lead-2/convert", {
      method: "POST", headers: { cookie: "gymcrm_session=lead-admin", "content-type": "application/json" },
    });
    assert.equal(response.status, 201);
    const body: any = await response.json();
    assert.equal(body.data.id, lead.id);
    assert.equal(body.data.status, "Đã chuyển đổi");
    assert.equal(body.data.convertedMemberCode, member.memberCode);
    assert.equal(body.member.id, member.id);
    assert.match(body.message, /giữ lại/);
  });
  assert.deepEqual(txArgs, { isolationLevel: "Serializable" });
  assert.equal(activityArgs.data.leadId, lead.id);
  assert.equal(activityArgs.data.memberId, member.id);
  assert.equal(activityArgs.data.status, "DONE");
});

testCase("Lead không phù hợp hoặc đã chuyển đổi không thể chuyển đổi lần nữa", async (t) => {
  mockAdmin(t);
  const lead = { id: "lead-3", branchId, fullName: "Lead không phù hợp", phone: "0900000003", email: null, source: "Website", status: "UNQUALIFIED", convertedMemberId: null };
  let memberCreated = false;
  const tx: any = {
    lead: { findFirst: async () => lead },
    member: { findMany: async () => [], count: async () => 0, findUnique: async () => null, create: async () => { memberCreated = true; return {}; } },
    crmActivity: { create: async () => ({}) },
  };
  stub(t, prisma, "$transaction", async (callback: any) => callback(tx));
  await requestApp(async (url) => {
    const response = await fetch(url + "/api/leads/lead-3/convert", { method: "POST", headers: { cookie: "gymcrm_session=lead-admin" } });
    assert.equal(response.status, 409);
    const body: any = await response.json();
    assert.match(body.message, /Không phù hợp/);
  });
  assert.equal(memberCreated, false);
});