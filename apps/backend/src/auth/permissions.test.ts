import assert from "node:assert/strict";
import testCase from "node:test";
import { hasPermission } from "./permissions";

testCase("Admin và Staff được xem hồ sơ hội viên, Member chỉ xem hồ sơ qua cổng cá nhân", () => {
  assert.equal(hasPermission("SUPER_ADMIN", "member.read"), true);
  assert.equal(hasPermission("STAFF", "member.read"), true);
  assert.equal(hasPermission("STAFF", "member.update"), true);
  assert.equal(hasPermission("STAFF", "member.delete"), false);
  assert.equal(hasPermission("MEMBER", "member.read"), false);
  assert.equal(hasPermission("MEMBER", "member.update"), false);
});

testCase("hội viên không có quyền đọc danh sách quản trị tổng", () => {
  assert.equal(hasPermission("MEMBER", "member.read"), false);
  assert.equal(hasPermission("MEMBER", "payment.read"), false);
  assert.equal(hasPermission("MEMBER", "checkin.read"), false);
});

testCase("hội viên vẫn có thể dùng luồng giáo án cá nhân và dữ liệu công khai cần thiết", () => {
  assert.equal(hasPermission("MEMBER", "workout.read"), true);
  assert.equal(hasPermission("MEMBER", "workout.generate"), true);
  assert.equal(hasPermission("MEMBER", "trainer.read"), false);
  assert.equal(hasPermission("MEMBER", "exercise.read"), true);
  assert.equal(hasPermission("MEMBER", "exercise.create"), false);
  assert.equal(hasPermission("MEMBER", "exercise.update"), false);
});

testCase("nhân viên không có quyền quản trị hệ thống hoặc báo cáo", () => {
  assert.equal(hasPermission("STAFF", "settings.update"), false);
  assert.equal(hasPermission("STAFF", "user.delete"), false);
  assert.equal(hasPermission("STAFF", "report.read"), false);
  assert.equal(hasPermission("STAFF", "package.create"), false);
  assert.equal(hasPermission("STAFF", "trainer.update"), false);
  assert.equal(hasPermission("STAFF", "trainer.assign"), true);
  assert.equal(hasPermission("STAFF", "trainer.session.manage"), true);
  assert.equal(hasPermission("STAFF", "exercise.create"), true);
  assert.equal(hasPermission("STAFF", "exercise.update"), true);
  assert.equal(hasPermission("STAFF", "exercise.delete"), false);
  assert.equal(hasPermission("BRANCH_MANAGER", "settings.update"), false);
});

testCase("chỉ Admin và Staff được phân công PT và quản lý lịch buổi tập", () => {
  for (const permission of ["trainer.assign", "trainer.session.manage"] as const) {
    assert.equal(hasPermission("SUPER_ADMIN", permission), true);
    assert.equal(hasPermission("STAFF", permission), true);
    assert.equal(hasPermission("MEMBER", permission), false);
  }
});

testCase("ma trận quyền hồ sơ hội viên giữa Admin, Staff và Member", () => {
  const cases = [
    { role: "SUPER_ADMIN" as const, read: true, create: true, update: true, delete: true },
    { role: "STAFF" as const, read: true, create: true, update: true, delete: false },
    { role: "MEMBER" as const, read: false, create: false, update: false, delete: false },
  ];

  for (const item of cases) {
    assert.equal(hasPermission(item.role, "member.read"), item.read, `${item.role}: member.read`);
    assert.equal(hasPermission(item.role, "member.create"), item.create, `${item.role}: member.create`);
    assert.equal(hasPermission(item.role, "member.update"), item.update, `${item.role}: member.update`);
    assert.equal(hasPermission(item.role, "member.delete"), item.delete, `${item.role}: member.delete`);
  }
});

testCase("Member không được dùng API quản trị hồ sơ, thanh toán hoặc điểm danh", () => {
  for (const permission of ["member.read", "member.create", "member.update", "member.delete", "payment.read", "payment.update", "checkin.read", "checkin.create"] as const) {
    assert.equal(hasPermission("MEMBER", permission), false, `MEMBER must not have ${permission}`);
  }
});
