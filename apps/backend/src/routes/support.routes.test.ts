import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import test from "node:test";
import { prisma } from "../db/prisma";
import { supportRoutes } from "./support";

const token = "support-test-session";
const hash = createHash("sha256").update(token).digest("hex");
const branchId = "support-branch";

function stub(t: any, target: any, method: string, implementation: (...args: any[]) => any) {
  const original = target[method]; target[method] = implementation;
  t.after(() => { target[method] = original; });
}

async function withServer(run: (url: string) => Promise<void>) {
  const app = express(); app.use(express.json()); app.use(cookieParser()); app.use("/api/support", supportRoutes);
  const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address === "object");
  try { await run(`http://127.0.0.1:${address.port}`); } finally { server.close(); await once(server, "close"); }
}

function memberSession(t: any) {
  stub(t, prisma.session, "findUnique", async ({ where }: any) => where.tokenHash === hash ? {
    id: "session", expiresAt: new Date(Date.now() + 60_000),
    user: { id: "member-user", role: "MEMBER", isActive: true, fullName: "Hội viên test" },
  } : null);
  stub(t, prisma.user, "findUnique", async () => ({ memberId: "member-1" }));
}

test("Support contact returns the hotline configured in center information", async (t) => {
  memberSession(t);
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
  stub(t, prisma.branch, "findUnique", async () => ({ name: "FuiraGym", phone: "0901234567", email: "hello@fuiragym.site" }));
  await withServer(async (url) => {
    const response = await fetch(`${url}/api/support/contact`, { headers: { cookie: `gymcrm_session=${token}` } });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json() as any).data, { name: "FuiraGym", phone: "0901234567", email: "hello@fuiragym.site" });
  });
});

test("Member creates a persisted support conversation and notifies an active Staff", async (t) => {
  memberSession(t);
  stub(t, prisma.member, "findUnique", async () => ({ id: "member-1", branchId, fullName: "Hội viên test" }));
  stub(t, prisma.user, "findMany", async () => [{ id: "staff-1" }]);
  let createArgs: any; let notificationArgs: any;
  stub(t, prisma.supportConversation, "create", async (args: any) => { createArgs = args; return { id: "conversation-1", subject: "Tư vấn gói tập", status: "OPEN", createdAt: new Date() }; });
  stub(t, prisma.notification, "create", async (args: any) => { notificationArgs = args; return {}; });

  await withServer(async (url) => {
    const response = await fetch(`${url}/api/support/conversations`, { method: "POST", headers: { cookie: `gymcrm_session=${token}`, "content-type": "application/json" }, body: JSON.stringify({ subject: "Tư vấn gói tập", category: "PACKAGE", message: "Tôi muốn tìm hiểu gói 3 tháng" }) });
    assert.equal(response.status, 201);
    assert.equal((await response.json() as any).data.id, "conversation-1");
  });
  assert.equal(createArgs.data.memberId, "member-1");
  assert.equal(createArgs.data.assignedToId, "staff-1");
  assert.equal(createArgs.data.messages.create.senderId, "member-user");
  assert.match(createArgs.data.messages.create.body, /gói 3 tháng/);
  assert.equal(notificationArgs.data.userId, "staff-1");
  assert.equal(notificationArgs.data.entityId, "conversation-1");
});

test("Member cannot read a conversation belonging to another member", async (t) => {
  memberSession(t);
  stub(t, prisma.supportConversation, "findFirst", async () => null);
  await withServer(async (url) => {
    const response = await fetch(`${url}/api/support/conversations/not-owned/messages`, { headers: { cookie: `gymcrm_session=${token}` } });
    assert.equal(response.status, 404);
  });
});

test("Member replies notify the conversation's assigned Staff instead of routing to Admin", async (t) => {
  memberSession(t);
  stub(t, prisma.supportConversation, "findFirst", async () => ({
    id: "conversation-1", memberId: "member-1", assignedToId: "staff-1", status: "OPEN",
  }));
  let notificationArgs: any;
  stub(t, prisma, "$transaction", async (callback: any) => callback({
    supportMessage: { create: async () => ({ id: "message-1", body: "Tôi muốn hỏi thêm", sender: { id: "member-user", fullName: "Hội viên test", role: "MEMBER" } }) },
    supportConversation: { update: async () => ({}) },
    notification: { create: async (args: any) => { notificationArgs = args; return {}; } },
  }));

  await withServer(async (url) => {
    const response = await fetch(`${url}/api/support/conversations/conversation-1/messages`, {
      method: "POST",
      headers: { cookie: `gymcrm_session=${token}`, "content-type": "application/json" },
      body: JSON.stringify({ body: "Tôi muốn hỏi thêm" }),
    });
    assert.equal(response.status, 201);
  });
  assert.equal(notificationArgs.data.userId, "staff-1");
  assert.equal(notificationArgs.data.entity, "support");
  assert.equal(notificationArgs.data.entityId, "conversation-1");
});

test("Support chat rejects unauthenticated requests", async () => {
  await withServer(async (url) => {
    const response = await fetch(`${url}/api/support/conversations`);
    assert.equal(response.status, 401);
  });
});