import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import testCase from "node:test";
import { prisma } from "../db/prisma";
import { crmRoutes } from "./crm";

const branchId = "crm-test-branch";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function requestApp(run: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/crm", crmRoutes);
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
  stub(t, prisma.session, "findUnique", async ({ where }: any) => where.tokenHash === hash("crm-admin") ? {
    id: "crm-admin-session",
    expiresAt: new Date(Date.now() + 60_000),
    user: { id: "admin-user", role: "SUPER_ADMIN", isActive: true, fullName: "Admin CRM" },
  } : null);
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
  stub(t, prisma.auditLog, "create", async () => ({}));
  stub(t, prisma.user, "findMany", async () => []);
  stub(t, prisma.notification, "createMany", async () => ({ count: 0 }));
}

testCase("CRM POST saves assignee, priority, outcome and next action", async (t) => {
  mockAdmin(t);
  let createArgs: any;
  const member = { id: "member-1", branchId, fullName: "Hội viên thử nghiệm" };
  const staff = { id: "staff-1" };
  const now = new Date();
  stub(t, prisma.member, "findFirst", async () => member);
  stub(t, prisma.lead, "findFirst", async () => null);
  stub(t, prisma.user, "findFirst", async () => staff);
  stub(t, prisma.crmActivity, "create", async (args: any) => {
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
    assert.equal(response.status, 201);
    const body: any = await response.json();
    assert.equal(body.data.priority, "Cao");
    assert.equal(body.data.assignedTo, "Nhân viên 1");
    assert.equal(body.data.outcome, "Hội viên quan tâm gói 6 tháng");
    assert.equal(body.data.nextAction, "Gọi lại vào tuần tới");
  });

  assert.equal(createArgs.data.assignedToId, "staff-1");
  assert.equal(createArgs.data.priority, "HIGH");
  assert.equal(createArgs.data.outcome, "Hội viên quan tâm gói 6 tháng");
  assert.equal(createArgs.data.nextAction, "Gọi lại vào tuần tới");
});

testCase("CRM PATCH status-only preserves note, follow-up and assignee", async (t) => {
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
  let updateArgs: any;
  stub(t, prisma.crmActivity, "findFirst", async () => existing);
  stub(t, prisma.crmActivity, "update", async (args: any) => {
    updateArgs = args;
    return { ...existing, ...args.data, status: "DONE" };
  });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/crm`, {
      method: "PATCH",
      headers: { cookie: "gymcrm_session=crm-admin", "content-type": "application/json" },
      body: JSON.stringify({ id: existing.id, status: "Đã xử lý" }),
    });
    assert.equal(response.status, 200);
    const body: any = await response.json();
    assert.equal(body.data.note, existing.note);
    assert.equal(body.data.date, existing.scheduledAt.toISOString());
    assert.equal(body.data.assignedToId, existing.assignedToId);
  });

  assert.deepEqual(updateArgs.data, { status: "DONE" });
});