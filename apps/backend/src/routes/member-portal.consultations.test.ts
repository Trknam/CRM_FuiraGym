import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import testCase from "node:test";
import { prisma } from "../db/prisma";
import { memberPortalRoutes } from "./member-portal";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const branchId = "consultation-test-branch";

function stub(t: any, target: any, method: string, implementation: (...args: any[]) => any) {
  const original = target[method];
  target[method] = implementation;
  t.after(() => { target[method] = original; });
}

async function requestApp(run: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/member-portal", memberPortalRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { server.close(); await once(server, "close"); }
}

function mockMember(t: any) {
  stub(t, prisma.session, "findUnique", async ({ where }: any) => where.tokenHash === hash("member-consultation") ? {
    id: "member-session", expiresAt: new Date(Date.now() + 60_000),
    user: { id: "member-user", role: "MEMBER", isActive: true, fullName: "Hội viên thử nghiệm" },
  } : null);
  stub(t, prisma.user, "findUnique", async () => ({ memberId: "member-1" }));
  stub(t, prisma.member, "findUnique", async () => ({ id: "member-1", branchId, fullName: "Hội viên thử nghiệm", phone: "0900000000" }));
  stub(t, prisma.user, "findMany", async () => [{ id: "staff-1", fullName: "Nhân viên thử nghiệm" }]);
  stub(t, prisma.notification, "create", async () => ({}));
  stub(t, prisma.auditLog, "create", async () => ({}));
}

testCase("Member package consultation creates an assigned CRM activity and notifies Staff", async (t) => {
  mockMember(t);
  stub(t, prisma.gymPackage, "findFirst", async () => ({ id: "package-1", name: "Gói 3 tháng" }));
  stub(t, prisma.crmActivity, "findFirst", async () => null);
  let activityArgs: any;
  let conversationArgs: any;
  let notificationArgs: any;
  stub(t, prisma, "$transaction", async (callback: any) => callback({
    crmActivity: { create: async (args: any) => { activityArgs = args; return { id: "consultation-1", createdAt: new Date("2026-12-18T03:00:00.000Z") }; } },
    supportConversation: { create: async (args: any) => { conversationArgs = args; return { id: "conversation-1" }; } },
  }));
  stub(t, prisma.notification, "create", async (args: any) => { notificationArgs = args; return {}; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/member-portal/consultations`, {
      method: "POST",
      headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
      body: JSON.stringify({ packageId: "package-1", message: "Muốn tập buổi tối" }),
    });
    assert.equal(response.status, 201);
    const body: any = await response.json();
    assert.equal(body.data.id, "consultation-1");
    assert.equal(body.data.conversationId, "conversation-1");
    assert.match(body.message, /Đã gửi yêu cầu/);
  });

  assert.equal(activityArgs.data.memberId, "member-1");
  assert.equal(activityArgs.data.createdById, "member-user");
  assert.equal(activityArgs.data.assignedToId, "staff-1");
  assert.equal(activityArgs.data.type, "CONSULTATION");
  assert.equal(activityArgs.data.status, "PENDING");
  assert.match(activityArgs.data.note, /Gói 3 tháng/);
  assert.match(activityArgs.data.note, /Muốn tập buổi tối/);
  assert.equal(notificationArgs.data.userId, "staff-1");
  assert.equal(conversationArgs.data.memberId, "member-1");
  assert.equal(conversationArgs.data.assignedToId, "staff-1");
  assert.equal(conversationArgs.data.crmActivityId, "consultation-1");
  assert.equal(conversationArgs.data.messages.create.senderId, "member-user");
  assert.equal(notificationArgs.data.entity, "support");
  assert.equal(notificationArgs.data.entityId, "conversation-1");
});

testCase("Member package consultation rejects a duplicate pending request", async (t) => {
  mockMember(t);
  stub(t, prisma.gymPackage, "findFirst", async () => ({ id: "package-1", name: "Gói 3 tháng" }));
  stub(t, prisma.crmActivity, "findFirst", async () => ({ id: "existing-request" }));
  let created = false;
  stub(t, prisma.crmActivity, "create", async () => { created = true; return {}; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/member-portal/consultations`, {
      method: "POST",
      headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
      body: JSON.stringify({ packageId: "package-1" }),
    });
    assert.equal(response.status, 409);
    assert.match((await response.json() as any).message, /đang chờ Staff/);
  });
  assert.equal(created, false);
});

testCase("Member package consultation rejects inactive or foreign packages", async (t) => {
  mockMember(t);
  stub(t, prisma.gymPackage, "findFirst", async () => null);
  let created = false;
  stub(t, prisma.crmActivity, "create", async () => { created = true; return {}; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/member-portal/consultations`, {
      method: "POST",
      headers: { cookie: "gymcrm_session=member-consultation", "content-type": "application/json" },
      body: JSON.stringify({ packageId: "inactive-package" }),
    });
    assert.equal(response.status, 404);
  });
  assert.equal(created, false);
});