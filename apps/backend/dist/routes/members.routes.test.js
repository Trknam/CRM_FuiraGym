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
const members_1 = require("./members");
const member_portal_1 = require("./member-portal");
const branchId = "test-main-branch";
const hash = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
async function requestApp(run) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use("/api/members", members_1.membersRoutes);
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
async function requestPortalApp(run) {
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
function stub(t, target, method, implementation) {
    const original = target[method];
    target[method] = implementation;
    t.after(() => { target[method] = original; });
}
function mockAuth(t) {
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => {
        const roles = {
            [hash("admin")]: "SUPER_ADMIN",
            [hash("staff")]: "STAFF",
            [hash("member")]: "MEMBER",
        };
        const role = roles[where.tokenHash];
        return role ? { id: "test-session", expiresAt: new Date(Date.now() + 60_000), user: { id: role, role, isActive: true } } : null;
    });
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
}
function mockTwoMemberAccounts(t) {
    const users = {
        [hash("member-a")]: { id: "user-a", role: "MEMBER", isActive: true, memberId: "member-a" },
        [hash("member-b")]: { id: "user-b", role: "MEMBER", isActive: true, memberId: "member-b" },
    };
    stub(t, prisma_1.prisma.session, "findUnique", async ({ where }) => {
        const user = users[where.tokenHash];
        return user ? { id: `session-${user.id}`, expiresAt: new Date(Date.now() + 60_000), user: { id: user.id, role: user.role, isActive: user.isActive } } : null;
    });
    stub(t, prisma_1.prisma.user, "findUnique", async ({ where }) => {
        const user = Object.values(users).find((item) => item.id === where.id);
        return user ? { memberId: user.memberId } : null;
    });
    stub(t, prisma_1.prisma.branch, "findFirst", async () => ({ id: branchId }));
}
const cookie = (role) => `gymcrm_session=${role}`;
const memberCookie = (member) => `gymcrm_session=member-${member}`;
(0, node_test_1.default)("members search permits Admin and Staff and keeps branch scope", async (t) => {
    mockAuth(t);
    const queries = [];
    stub(t, prisma_1.prisma.member, "findMany", async (args) => { queries.push(args); return []; });
    await requestApp(async (url) => {
        for (const role of ["admin", "staff"]) {
            const response = await fetch(`${url}/api/members/search?q=%2B84912345678`, { headers: { cookie: cookie(role) } });
            strict_1.default.equal(response.status, 200);
            const body = await response.json();
            strict_1.default.deepEqual(body.data, []);
        }
    });
    strict_1.default.equal(queries.length, 2);
    for (const query of queries) {
        strict_1.default.equal(query.where.branchId, branchId);
        strict_1.default.ok(query.where.OR.some((item) => item.memberCode));
        strict_1.default.ok(query.where.OR.some((item) => item.fullName));
        strict_1.default.ok(query.where.OR.some((item) => item.phone?.contains === "0912345678"));
    }
});
(0, node_test_1.default)("members search rejects unauthenticated and Member requests before querying", async (t) => {
    mockAuth(t);
    let queries = 0;
    stub(t, prisma_1.prisma.member, "findMany", async () => { queries += 1; return []; });
    await requestApp(async (url) => {
        strict_1.default.equal((await fetch(`${url}/api/members/search?q=0912`)).status, 401);
        strict_1.default.equal((await fetch(`${url}/api/members/search?q=0912`, { headers: { cookie: cookie("member") } })).status, 403);
    });
    strict_1.default.equal(queries, 0);
});
(0, node_test_1.default)("members search trims short queries and avoids a database lookup", async (t) => {
    mockAuth(t);
    let queries = 0;
    stub(t, prisma_1.prisma.member, "findMany", async () => { queries += 1; return []; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/members/search?q=%20a%20`, { headers: { cookie: cookie("staff") } });
        strict_1.default.equal(response.status, 200);
        const body = await response.json();
        strict_1.default.deepEqual(body.data, []);
    });
    strict_1.default.equal(queries, 0);
});
(0, node_test_1.default)("members PATCH rejects Member before touching the requested record", async (t) => {
    mockAuth(t);
    let reads = 0;
    let writes = 0;
    stub(t, prisma_1.prisma.member, "findFirst", async () => { reads += 1; return null; });
    stub(t, prisma_1.prisma.member, "updateMany", async () => { writes += 1; return { count: 1 }; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/members`, {
            method: "PATCH",
            headers: { cookie: cookie("member"), "content-type": "application/json" },
            body: JSON.stringify({ id: "other-member", status: "BLOCKED", branchId: "forged-branch" }),
        });
        strict_1.default.equal(response.status, 403);
    });
    strict_1.default.equal(reads, 0);
    strict_1.default.equal(writes, 0);
});
(0, node_test_1.default)("member detail lookup is restricted to the authenticated main branch", async (t) => {
    mockAuth(t);
    let lookup;
    stub(t, prisma_1.prisma.membership, "updateMany", async () => ({ count: 0 }));
    stub(t, prisma_1.prisma.member, "findFirst", async (args) => { lookup = args; return null; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/members/foreign-member-id`, {
            headers: { cookie: cookie("admin") },
        });
        strict_1.default.equal(response.status, 404);
    });
    strict_1.default.equal(lookup.where.id, "foreign-member-id");
    strict_1.default.equal(lookup.where.branchId, branchId);
});
(0, node_test_1.default)("member detail returns complete membership, payment and check-in histories without query limits", async (t) => {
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
    let detailQuery;
    stub(t, prisma_1.prisma.membership, "updateMany", async () => ({ count: 0 }));
    stub(t, prisma_1.prisma.member, "findFirst", async (args) => { detailQuery = args; return member; });
    await requestApp(async (url) => {
        const response = await fetch(`${url}/api/members/member-a`, { headers: { cookie: cookie("admin") } });
        strict_1.default.equal(response.status, 200);
        const body = await response.json();
        strict_1.default.equal(body.data.memberships.length, 6);
        strict_1.default.equal(body.data.payments.length, 7);
        strict_1.default.equal(body.data.checkIns.length, 8);
        strict_1.default.equal(body.data.payments[0].paymentCode, "CODE1");
        strict_1.default.equal(body.data.payments[0].packageName, "Package 1");
    });
    strict_1.default.deepEqual(detailQuery.where, { id: "member-a", branchId });
    strict_1.default.equal(detailQuery.include.memberships.take, undefined);
    strict_1.default.equal(detailQuery.include.payments.take, undefined);
    strict_1.default.equal(detailQuery.include.checkIns.take, undefined);
});
(0, node_test_1.default)("Admin and Staff can update only allowlisted member fields and keep branch scope", async (t) => {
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
    const memberReads = [];
    const memberWrites = [];
    const userWrites = [];
    stub(t, prisma_1.prisma.member, "findFirst", async (args) => { memberReads.push(args); return existing; });
    stub(t, prisma_1.prisma.member, "findMany", async () => []);
    stub(t, prisma_1.prisma.user, "findMany", async () => []);
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
    stub(t, prisma_1.prisma.notification, "createMany", async () => ({ count: 0 }));
    const tx = {
        member: {
            findMany: async () => [],
            updateMany: async (args) => { memberWrites.push(args); return { count: 1 }; },
            findFirstOrThrow: async (args) => { memberReads.push(args); return updated; },
        },
        user: {
            findMany: async () => [],
            update: async (args) => { userWrites.push(args); return {}; },
        },
        membership: { updateMany: async () => ({ count: 1 }) },
    };
    stub(t, prisma_1.prisma, "$transaction", async (callback) => callback(tx));
    await requestApp(async (url) => {
        for (const role of ["admin", "staff"]) {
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
            strict_1.default.equal(response.status, 200);
            const body = await response.json();
            strict_1.default.equal(body.data.name, "Updated Name");
        }
    });
    strict_1.default.equal(memberReads.length, 4);
    for (const read of memberReads)
        strict_1.default.deepEqual(read.where, { id: "member-a", branchId });
    strict_1.default.equal(memberWrites.length, 2);
    for (const write of memberWrites) {
        strict_1.default.deepEqual(write.where, { id: "member-a", branchId });
        strict_1.default.deepEqual(Object.keys(write.data).sort(), ["address", "dateOfBirth", "email", "fullName", "phone", "status"]);
        strict_1.default.equal(write.data.fullName, "Updated Name");
        strict_1.default.equal(write.data.phone, "0912345678");
        strict_1.default.equal(write.data.email, "new@example.com");
        strict_1.default.equal(write.data.status, "ACTIVE");
    }
    strict_1.default.equal(userWrites.length, 2);
    for (const write of userWrites) {
        strict_1.default.deepEqual(Object.keys(write.data).sort(), ["email", "fullName", "phone"]);
        strict_1.default.equal(write.data.phone, "0912345678");
    }
});
(0, node_test_1.default)("members PATCH rejects invalid phone and duplicate phone before transaction", async (t) => {
    mockAuth(t);
    const existing = {
        id: "member-a", branchId, fullName: "Member A", phone: "0900000000", email: null,
        dateOfBirth: null, address: null, status: "ACTIVE", memberships: [], user: null,
    };
    let transactions = 0;
    stub(t, prisma_1.prisma.member, "findFirst", async () => existing);
    stub(t, prisma_1.prisma.member, "findMany", async ({ where }) => where?.id?.not ? [{ id: "member-b", phone: "0912345678" }] : []);
    stub(t, prisma_1.prisma.user, "findMany", async () => []);
    stub(t, prisma_1.prisma, "$transaction", async () => { transactions += 1; throw new Error("transaction should not run"); });
    await requestApp(async (url) => {
        const invalid = await fetch(`${url}/api/members`, {
            method: "PATCH",
            headers: { cookie: cookie("admin"), "content-type": "application/json" },
            body: JSON.stringify({ id: "member-a", phone: "not-a-phone" }),
        });
        strict_1.default.equal(invalid.status, 400);
        const duplicate = await fetch(`${url}/api/members`, {
            method: "PATCH",
            headers: { cookie: cookie("staff"), "content-type": "application/json" },
            body: JSON.stringify({ id: "member-a", phone: "0912345678" }),
        });
        strict_1.default.equal(duplicate.status, 409);
    });
    strict_1.default.equal(transactions, 0);
});
(0, node_test_1.default)("Member Portal GET resolves each account only to its own linked member despite forged query ids", async (t) => {
    mockTwoMemberAccounts(t);
    const lookups = [];
    const makeMember = (id) => ({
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
    stub(t, prisma_1.prisma.member, "findUnique", async ({ where }) => {
        lookups.push(where.id);
        return makeMember(where.id);
    });
    stub(t, prisma_1.prisma.trainer, "findMany", async () => []);
    stub(t, prisma_1.prisma.trainerAssignment, "findFirst", async () => null);
    stub(t, prisma_1.prisma.trainerSession, "findMany", async () => []);
    stub(t, prisma_1.prisma.exercise, "findMany", async () => []);
    stub(t, prisma_1.prisma.gymPackage, "findMany", async () => []);
    stub(t, prisma_1.prisma.crmActivity, "findMany", async () => []);
    stub(t, prisma_1.prisma.notification, "findMany", async () => []);
    await requestPortalApp(async (url) => {
        for (const [account, expectedId, expectedName] of [["a", "member-a", "Member A"], ["b", "member-b", "Member B"]]) {
            const response = await fetch(`${url}/api/member-portal?memberId=member-${account === "a" ? "b" : "a"}`, {
                headers: { cookie: memberCookie(account) },
            });
            strict_1.default.equal(response.status, 200);
            const body = await response.json();
            strict_1.default.equal(body.data.member.id, expectedId);
            strict_1.default.equal(body.data.member.fullName, expectedName);
        }
    });
    strict_1.default.deepEqual(lookups, ["member-a", "member-a", "member-b", "member-b"]);
});
(0, node_test_1.default)("Member Portal loads only the data required by the requested section", async (t) => {
    mockTwoMemberAccounts(t);
    const sectionQueries = [];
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
    const notificationSections = [];
    stub(t, prisma_1.prisma.member, "findUnique", async ({ include }) => {
        if (include)
            sectionQueries.push({ section: currentSection, include });
        return makeMember();
    });
    stub(t, prisma_1.prisma.trainer, "findMany", async () => []);
    stub(t, prisma_1.prisma.trainerAssignment, "findFirst", async () => null);
    stub(t, prisma_1.prisma.trainerSession, "findMany", async () => []);
    stub(t, prisma_1.prisma.exercise, "findMany", async () => []);
    stub(t, prisma_1.prisma.gymPackage, "findMany", async () => []);
    stub(t, prisma_1.prisma.crmActivity, "findMany", async () => []);
    stub(t, prisma_1.prisma.notification, "findMany", async () => {
        notificationSections.push(currentSection);
        return [];
    });
    const expected = {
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
            strict_1.default.equal(response.status, 200, `section=${section}`);
        }
    });
    strict_1.default.equal(sectionQueries.length, Object.keys(expected).length);
    for (const { section, include } of sectionQueries) {
        const expectedIncludes = expected[section];
        for (const relation of ["memberships", "checkIns", "payments", "workoutPlans"]) {
            strict_1.default.equal(include[relation] !== false, expectedIncludes[relation], `${section}.${relation}`);
        }
        strict_1.default.ok(include.branch, `${section}.branch should remain available for gym contact details`);
    }
    strict_1.default.deepEqual(notificationSections, ["overview", "notifications"]);
});
(0, node_test_1.default)("Member Portal profile PATCH writes only the authenticated member and ignores forged ownership and role fields", async (t) => {
    mockTwoMemberAccounts(t);
    const memberWrites = [];
    const userWrites = [];
    const makeMember = (id) => ({
        id,
        branchId,
        fullName: id === "member-a" ? "Member A" : "Member B",
        phone: id === "member-a" ? "0900000001" : "0900000002",
        email: `${id}@example.com`,
        address: null,
        dateOfBirth: null,
    });
    stub(t, prisma_1.prisma.member, "findUnique", async ({ where }) => makeMember(where.id));
    stub(t, prisma_1.prisma.auditLog, "create", async () => ({}));
    stub(t, prisma_1.prisma.notification, "createMany", async () => ({ count: 0 }));
    const tx = {
        user: {
            findMany: async () => [],
            update: async (args) => { userWrites.push(args); return {}; },
        },
        member: {
            findMany: async () => [],
            update: async (args) => { memberWrites.push(args); return {}; },
        },
    };
    stub(t, prisma_1.prisma, "$transaction", async (callback) => callback(tx));
    await requestPortalApp(async (url) => {
        for (const account of ["a", "b"]) {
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
            strict_1.default.equal(response.status, 200);
        }
    });
    strict_1.default.deepEqual(memberWrites.map((write) => write.where.id), ["member-a", "member-b"]);
    strict_1.default.deepEqual(userWrites.map((write) => write.where.id), ["user-a", "user-b"]);
    for (const [index, write] of memberWrites.entries()) {
        strict_1.default.deepEqual(Object.keys(write.data).sort(), index === 0 ? ["email", "fullName", "phone", "smsNotificationConsent"] : ["email", "fullName", "phone"]);
        strict_1.default.equal(write.data.status, undefined);
        strict_1.default.equal(write.data.branchId, undefined);
        strict_1.default.equal(write.data.memberCode, undefined);
    }
    strict_1.default.equal(memberWrites[0].data.smsNotificationConsent, true);
    strict_1.default.equal(memberWrites[1].data.smsNotificationConsent, undefined);
    for (const write of userWrites) {
        strict_1.default.deepEqual(Object.keys(write.data).sort(), ["email", "fullName", "phone"]);
    }
});
