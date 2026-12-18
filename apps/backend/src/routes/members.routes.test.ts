import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import testCase from "node:test";
import { prisma } from "../db/prisma";
import { membersRoutes } from "./members";
import { memberPortalRoutes } from "./member-portal";

const branchId = "test-main-branch";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function requestApp(run: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/members", membersRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { server.close(); await once(server, "close"); }
}

async function requestPortalApp(run: (url: string) => Promise<void>) {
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

function stub(t: any, target: any, method: string, implementation: (...args: any[]) => any) {
  const original = target[method];
  target[method] = implementation;
  t.after(() => { target[method] = original; });
}

function mockAuth(t: any) {
  stub(t, prisma.session, "findUnique", async ({ where }: any) => {
    const roles: Record<string, string> = {
      [hash("admin")]: "SUPER_ADMIN",
      [hash("staff")]: "STAFF",
      [hash("member")]: "MEMBER",
    };
    const role = roles[where.tokenHash];
    return role ? { id: "test-session", expiresAt: new Date(Date.now() + 60_000), user: { id: role, role, isActive: true } } : null;
  });
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
}

function mockTwoMemberAccounts(t: any) {
  const users: Record<string, { id: string; role: string; isActive: boolean; memberId: string }> = {
    [hash("member-a")]: { id: "user-a", role: "MEMBER", isActive: true, memberId: "member-a" },
    [hash("member-b")]: { id: "user-b", role: "MEMBER", isActive: true, memberId: "member-b" },
  };
  stub(t, prisma.session, "findUnique", async ({ where }: any) => {
    const user = users[where.tokenHash];
    return user ? { id: `session-${user.id}`, expiresAt: new Date(Date.now() + 60_000), user: { id: user.id, role: user.role, isActive: user.isActive } } : null;
  });
  stub(t, prisma.user, "findUnique", async ({ where }: any) => {
    const user = Object.values(users).find((item) => item.id === where.id);
    return user ? { memberId: user.memberId } : null;
  });
  stub(t, prisma.branch, "findFirst", async () => ({ id: branchId }));
}

const cookie = (role: "admin" | "staff" | "member") => `gymcrm_session=${role}`;
const memberCookie = (member: "a" | "b") => `gymcrm_session=member-${member}`;

testCase("members search permits Admin and Staff and keeps branch scope", async (t) => {
  mockAuth(t);
  const queries: any[] = [];
  stub(t, prisma.member, "findMany", async (args: any) => { queries.push(args); return []; });
  await requestApp(async (url) => {
    for (const role of ["admin", "staff"] as const) {
      const response = await fetch(`${url}/api/members/search?q=%2B84912345678`, { headers: { cookie: cookie(role) } });
      assert.equal(response.status, 200);
      const body: any = await response.json();
      assert.deepEqual(body.data, []);
    }
  });
  assert.equal(queries.length, 2);
  for (const query of queries) {
    assert.equal(query.where.branchId, branchId);
    assert.ok(query.where.OR.some((item: any) => item.memberCode));
    assert.ok(query.where.OR.some((item: any) => item.fullName));
    assert.ok(query.where.OR.some((item: any) => item.phone?.contains === "0912345678"));
  }
});

testCase("members search rejects unauthenticated and Member requests before querying", async (t) => {
  mockAuth(t);
  let queries = 0;
  stub(t, prisma.member, "findMany", async () => { queries += 1; return []; });
  await requestApp(async (url) => {
    assert.equal((await fetch(`${url}/api/members/search?q=0912`)).status, 401);
    assert.equal((await fetch(`${url}/api/members/search?q=0912`, { headers: { cookie: cookie("member") } })).status, 403);
  });
  assert.equal(queries, 0);
});

testCase("members search trims short queries and avoids a database lookup", async (t) => {
  mockAuth(t);
  let queries = 0;
  stub(t, prisma.member, "findMany", async () => { queries += 1; return []; });
  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/members/search?q=%20a%20`, { headers: { cookie: cookie("staff") } });
    assert.equal(response.status, 200);
    const body: any = await response.json();
    assert.deepEqual(body.data, []);
  });
  assert.equal(queries, 0);
});

testCase("members PATCH rejects Member before touching the requested record", async (t) => {
  mockAuth(t);
  let reads = 0;
  let writes = 0;
  stub(t, prisma.member, "findFirst", async () => { reads += 1; return null; });
  stub(t, prisma.member, "updateMany", async () => { writes += 1; return { count: 1 }; });
  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/members`, {
      method: "PATCH",
      headers: { cookie: cookie("member"), "content-type": "application/json" },
      body: JSON.stringify({ id: "other-member", status: "BLOCKED", branchId: "forged-branch" }),
    });
    assert.equal(response.status, 403);
  });
  assert.equal(reads, 0);
  assert.equal(writes, 0);
});

testCase("member detail lookup is restricted to the authenticated main branch", async (t) => {
  mockAuth(t);
  let lookup: any;
  stub(t, prisma.membership, "updateMany", async () => ({ count: 0 }));
  stub(t, prisma.member, "findFirst", async (args: any) => { lookup = args; return null; });
  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/members/foreign-member-id`, {
      headers: { cookie: cookie("admin") },
    });
    assert.equal(response.status, 404);
  });
  assert.equal(lookup.where.id, "foreign-member-id");
  assert.equal(lookup.where.branchId, branchId);
});

testCase("member detail returns complete membership, payment and check-in histories without query limits", async (t) => {
  mockAuth(t);
  const memberships = Array.from({ length: 6 }, (_, index) => ({
    id: `membership-${index + 1}`,
    packageId: `package-${index + 1}`,
    startDate: new Date("2026-01-01T00:00:00.000Z"),
    endDate: new Date("2026-12-01T00:00:00.000Z"),
    status: "EXPIRED",
    price: 30000,
    package: { id: `package-${index + 1}`, name: `Package ${index + 1}` },
  }));
  const payments = Array.from({ length: 7 }, (_, index) => ({
    id: `payment-${index + 1}`,
    membershipId: memberships[index % memberships.length].id,
    amount: 30000,
    method: "BANK_TRANSFER",
    status: index === 0 ? "PAID" : "PENDING",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    paidAt: null,
    note: `SEPAY_CODE:CODE${index + 1}`,
    membership: { package: { name: memberships[index % memberships.length].package.name } },
  }));
  const checkIns = Array.from({ length: 8 }, (_, index) => ({
    id: `checkin-${index + 1}`,
    checkedInAt: new Date("2026-02-01T00:00:00.000Z"),
    method: "QR",
    status: "VALID",
  }));
  const member = {
    id: "member-a", memberCode: "MBR-001", fullName: "Member A", phone: "0900000001", email: null,
    dateOfBirth: null, address: null, status: "ACTIVE", joinedAt: new Date("2026-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"), updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    memberships, payments, checkIns, user: null,
  };
  let detailQuery: any;
  stub(t, prisma.membership, "updateMany", async () => ({ count: 0 }));
  stub(t, prisma.member, "findFirst", async (args: any) => { detailQuery = args; return member; });

  await requestApp(async (url) => {
    const response = await fetch(`${url}/api/members/member-a`, { headers: { cookie: cookie("admin") } });
    assert.equal(response.status, 200);
    const body: any = await response.json();
    assert.equal(body.data.memberships.length, 6);
    assert.equal(body.data.payments.length, 7);
    assert.equal(body.data.checkIns.length, 8);
    assert.equal(body.data.payments[0].paymentCode, "CODE1");
    assert.equal(body.data.payments[0].packageName, "Package 1");
  });

  assert.deepEqual(detailQuery.where, { id: "member-a", branchId });
  assert.equal(detailQuery.include.memberships.take, undefined);
  assert.equal(detailQuery.include.payments.take, undefined);
  assert.equal(detailQuery.include.checkIns.take, undefined);
});

testCase("Admin and Staff can update only allowlisted member fields and keep branch scope", async (t) => {
  mockAuth(t);
  const existing = {
    id: "member-a",
    branchId,
    fullName: "Old Name",
    phone: "0900000000",
    email: "old@example.com",
    dateOfBirth: null,
    address: "Old address",
    status: "ACTIVE",
    memberships: [],
    user: { id: "linked-user-a" },
  };
  const updated = {
    ...existing,
    fullName: "Updated Name",
    phone: "0912345678",
    email: "new@example.com",
    dateOfBirth: new Date("1995-01-02T00:00:00.000Z"),
    address: "New address",
    memberships: [],
  };
  const memberReads: any[] = [];
  const memberWrites: any[] = [];
  const userWrites: any[] = [];
  stub(t, prisma.member, "findFirst", async (args: any) => { memberReads.push(args); return existing; });
  stub(t, prisma.member, "findMany", async () => []);
  stub(t, prisma.user, "findMany", async () => []);
  stub(t, prisma.auditLog, "create", async () => ({}));
  stub(t, prisma.notification, "createMany", async () => ({ count: 0 }));
  const tx = {
    member: {
      findMany: async () => [],
      updateMany: async (args: any) => { memberWrites.push(args); return { count: 1 }; },
      findFirstOrThrow: async (args: any) => { memberReads.push(args); return updated; },
    },
    user: {
      findMany: async () => [],
      update: async (args: any) => { userWrites.push(args); return {}; },
    },
    membership: { updateMany: async () => ({ count: 1 }) },
  };
  stub(t, prisma, "$transaction", async (callback: any) => callback(tx));

  await requestApp(async (url) => {
    for (const role of ["admin", "staff"] as const) {
      const response = await fetch(`${url}/api/members`, {
        method: "PATCH",
        headers: { cookie: cookie(role), "content-type": "application/json" },
        body: JSON.stringify({
          id: "member-a",
          name: "Updated Name",
          phone: "0912345678",
          email: " NEW@example.com ",
          dateOfBirth: "1995-01-02",
          address: "New address",
          memberStatus: "ACTIVE",
          branchId: "forged-branch",
          role: "SUPER_ADMIN",
          isActive: false,
          memberCode: "FORGED-CODE",
          createdAt: "2000-01-01T00:00:00.000Z",
        }),
      });
      assert.equal(response.status, 200);
      const body: any = await response.json();
      assert.equal(body.data.name, "Updated Name");
    }
  });

  assert.equal(memberReads.length, 4);
  for (const read of memberReads) assert.deepEqual(read.where, { id: "member-a", branchId });
  assert.equal(memberWrites.length, 2);
  for (const write of memberWrites) {
    assert.deepEqual(write.where, { id: "member-a", branchId });
    assert.deepEqual(Object.keys(write.data).sort(), ["address", "dateOfBirth", "email", "fullName", "phone", "status"]);
    assert.equal(write.data.fullName, "Updated Name");
    assert.equal(write.data.phone, "0912345678");
    assert.equal(write.data.email, "new@example.com");
    assert.equal(write.data.status, "ACTIVE");
  }
  assert.equal(userWrites.length, 2);
  for (const write of userWrites) {
    assert.deepEqual(Object.keys(write.data).sort(), ["email", "fullName", "phone"]);
    assert.equal(write.data.phone, "0912345678");
  }
});

testCase("members PATCH rejects invalid phone and duplicate phone before transaction", async (t) => {
  mockAuth(t);
  const existing = {
    id: "member-a", branchId, fullName: "Member A", phone: "0900000000", email: null,
    dateOfBirth: null, address: null, status: "ACTIVE", memberships: [], user: null,
  };
  let transactions = 0;
  stub(t, prisma.member, "findFirst", async () => existing);
  stub(t, prisma.member, "findMany", async ({ where }: any) =>
    where?.id?.not ? [{ id: "member-b", phone: "0912345678" }] : [],
  );
  stub(t, prisma.user, "findMany", async () => []);
  stub(t, prisma, "$transaction", async () => { transactions += 1; throw new Error("transaction should not run"); });

  await requestApp(async (url) => {
    const invalid = await fetch(`${url}/api/members`, {
      method: "PATCH",
      headers: { cookie: cookie("admin"), "content-type": "application/json" },
      body: JSON.stringify({ id: "member-a", phone: "not-a-phone" }),
    });
    assert.equal(invalid.status, 400);

    const duplicate = await fetch(`${url}/api/members`, {
      method: "PATCH",
      headers: { cookie: cookie("staff"), "content-type": "application/json" },
      body: JSON.stringify({ id: "member-a", phone: "0912345678" }),
    });
    assert.equal(duplicate.status, 409);
  });
  assert.equal(transactions, 0);
});

testCase("Member Portal GET resolves each account only to its own linked member despite forged query ids", async (t) => {
  mockTwoMemberAccounts(t);
  const lookups: string[] = [];
  const makeMember = (id: string) => ({
    id,
    memberCode: id.toUpperCase(),
    fullName: id === "member-a" ? "Member A" : "Member B",
    phone: id === "member-a" ? "0900000001" : "0900000002",
    email: `${id}@example.com`,
    dateOfBirth: null,
    address: null,
    status: "ACTIVE",
    joinedAt: new Date("2026-01-01T00:00:00.000Z"),
    branchId,
    branch: { id: branchId, name: "Main", phone: null, email: null, address: null },
    memberships: [],
    checkIns: [],
    payments: [],
    workoutPlans: [],
  });
  stub(t, prisma.member, "findUnique", async ({ where }: any) => {
    lookups.push(where.id);
    return makeMember(where.id);
  });
  stub(t, prisma.trainer, "findMany", async () => []);
  stub(t, prisma.trainerAssignment, "findFirst", async () => null);
  stub(t, prisma.trainerSession, "findMany", async () => []);
  stub(t, prisma.exercise, "findMany", async () => []);
  stub(t, prisma.gymPackage, "findMany", async () => []);
  stub(t, prisma.crmActivity, "findMany", async () => []);
  stub(t, prisma.notification, "findMany", async () => []);

  await requestPortalApp(async (url) => {
    for (const [account, expectedId, expectedName] of [["a", "member-a", "Member A"], ["b", "member-b", "Member B"]] as const) {
      const response = await fetch(`${url}/api/member-portal?memberId=member-${account === "a" ? "b" : "a"}`, {
        headers: { cookie: memberCookie(account) },
      });
      assert.equal(response.status, 200);
      const body: any = await response.json();
      assert.equal(body.data.member.id, expectedId);
      assert.equal(body.data.member.fullName, expectedName);
    }
  });
  assert.deepEqual(lookups, ["member-a", "member-a", "member-b", "member-b"]);
});

testCase("Member Portal loads only the data required by the requested section", async (t) => {
  mockTwoMemberAccounts(t);
  const sectionQueries: Array<{ section: string; include: any }> = [];
  const makeMember = () => ({
    id: "member-a",
    memberCode: "MEMBER-A",
    qrCode: "member-qr",
    fullName: "Member A",
    phone: "0900000001",
    email: "member-a@example.com",
    dateOfBirth: null,
    address: null,
    status: "ACTIVE",
    joinedAt: new Date("2026-01-01T00:00:00.000Z"),
    branchId,
    branch: { id: branchId, name: "Main", phone: null, email: null, address: null },
    memberships: [],
    checkIns: [],
    payments: [],
    workoutPlans: [],
  });
  let currentSection = "overview";
  const notificationSections: string[] = [];
  stub(t, prisma.member, "findUnique", async ({ include }: any) => {
    if (include) sectionQueries.push({ section: currentSection, include });
    return makeMember();
  });
  stub(t, prisma.trainer, "findMany", async () => []);
  stub(t, prisma.trainerAssignment, "findFirst", async () => null);
  stub(t, prisma.trainerSession, "findMany", async () => []);
  stub(t, prisma.exercise, "findMany", async () => []);
  stub(t, prisma.gymPackage, "findMany", async () => []);
  stub(t, prisma.crmActivity, "findMany", async () => []);
  stub(t, prisma.notification, "findMany", async () => {
    notificationSections.push(currentSection);
    return [];
  });

  const expected: Record<string, { memberships: boolean; checkIns: boolean; payments: boolean; workoutPlans: boolean }> = {
    overview: { memberships: true, checkIns: true, payments: false, workoutPlans: false },
    membership: { memberships: true, checkIns: false, payments: false, workoutPlans: false },
    profile: { memberships: false, checkIns: false, payments: false, workoutPlans: false },
    trainer: { memberships: false, checkIns: false, payments: false, workoutPlans: false },
    notifications: { memberships: false, checkIns: false, payments: false, workoutPlans: false },
    "check-ins": { memberships: false, checkIns: true, payments: false, workoutPlans: false },
    payments: { memberships: true, checkIns: false, payments: true, workoutPlans: false },
    "ai-workout": { memberships: false, checkIns: false, payments: false, workoutPlans: false },
    schedule: { memberships: false, checkIns: false, payments: false, workoutPlans: true },
    exercises: { memberships: false, checkIns: false, payments: false, workoutPlans: false },
  };

  await requestPortalApp(async (url) => {
    for (const [section, expectedIncludes] of Object.entries(expected)) {
      currentSection = section;
      const response = await fetch(`${url}/api/member-portal?section=${encodeURIComponent(section)}`, {
        headers: { cookie: memberCookie("a") },
      });
      assert.equal(response.status, 200, `section=${section}`);
    }
  });

  assert.equal(sectionQueries.length, Object.keys(expected).length);
  for (const { section, include } of sectionQueries) {
    const expectedIncludes = expected[section];
    for (const relation of ["memberships", "checkIns", "payments", "workoutPlans"] as const) {
      assert.equal(include[relation] !== false, expectedIncludes[relation], `${section}.${relation}`);
    }
    assert.ok(include.branch, `${section}.branch should remain available for gym contact details`);
  }
  assert.deepEqual(notificationSections, ["overview", "notifications"]);
});

testCase("Member Portal profile PATCH writes only the authenticated member and ignores forged ownership and role fields", async (t) => {
  mockTwoMemberAccounts(t);
  const memberWrites: any[] = [];
  const userWrites: any[] = [];
  const makeMember = (id: string) => ({
    id,
    branchId,
    fullName: id === "member-a" ? "Member A" : "Member B",
    phone: id === "member-a" ? "0900000001" : "0900000002",
    email: `${id}@example.com`,
    address: null,
    dateOfBirth: null,
  });
  stub(t, prisma.member, "findUnique", async ({ where }: any) => makeMember(where.id));
  stub(t, prisma.auditLog, "create", async () => ({}));
  stub(t, prisma.notification, "createMany", async () => ({ count: 0 }));
  const tx = {
    user: {
      findMany: async () => [],
      update: async (args: any) => { userWrites.push(args); return {}; },
    },
    member: {
      findMany: async () => [],
      update: async (args: any) => { memberWrites.push(args); return {}; },
    },
  };
  stub(t, prisma, "$transaction", async (callback: any) => callback(tx));

  await requestPortalApp(async (url) => {
    for (const account of ["a", "b"] as const) {
      const response = await fetch(`${url}/api/member-portal/profile`, {
        method: "PATCH",
        headers: { cookie: memberCookie(account), "content-type": "application/json" },
        body: JSON.stringify({
          fullName: `Updated ${account.toUpperCase()}`,
          phone: account === "a" ? "0912345671" : "0912345672",
          email: `updated-${account}@example.com`,
          memberId: account === "a" ? "member-b" : "member-a",
          id: account === "a" ? "member-b" : "member-a",
          role: "SUPER_ADMIN",
          status: "INACTIVE",
          branchId: "forged-branch",
          memberCode: "FORGED-CODE",
          ...(account === "a" ? { smsNotificationConsent: true } : {}),
        }),
      });
      assert.equal(response.status, 200);
    }
  });

  assert.deepEqual(memberWrites.map((write) => write.where.id), ["member-a", "member-b"]);
  assert.deepEqual(userWrites.map((write) => write.where.id), ["user-a", "user-b"]);
  for (const [index, write] of memberWrites.entries()) {
    assert.deepEqual(Object.keys(write.data).sort(), index === 0 ? ["email", "fullName", "phone", "smsNotificationConsent"] : ["email", "fullName", "phone"]);
    assert.equal(write.data.status, undefined);
    assert.equal(write.data.branchId, undefined);
    assert.equal(write.data.memberCode, undefined);
  }
  assert.equal(memberWrites[0].data.smsNotificationConsent, true);
  assert.equal(memberWrites[1].data.smsNotificationConsent, undefined);
  for (const write of userWrites) {
    assert.deepEqual(Object.keys(write.data).sort(), ["email", "fullName", "phone"]);
  }
});