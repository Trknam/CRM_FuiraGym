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
  assert.equal(hasPermission("STAFF", "exercise.create"), true);
  assert.equal(hasPermission("STAFF", "exercise.update"), true);
  assert.equal(hasPermission("STAFF", "exercise.delete"), false);
  assert.equal(hasPermission("BRANCH_MANAGER", "settings.update"), false);
});
