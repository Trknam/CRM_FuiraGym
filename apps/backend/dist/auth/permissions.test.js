"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const permissions_1 = require("./permissions");
(0, node_test_1.default)("Admin và Staff được xem hồ sơ hội viên, Member chỉ xem hồ sơ qua cổng cá nhân", () => {
    strict_1.default.equal((0, permissions_1.hasPermission)("SUPER_ADMIN", "member.read"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "member.read"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "member.update"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "member.delete"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "member.read"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "member.update"), false);
});
(0, node_test_1.default)("hội viên không có quyền đọc danh sách quản trị tổng", () => {
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "member.read"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "payment.read"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "checkin.read"), false);
});
(0, node_test_1.default)("hội viên vẫn có thể dùng luồng giáo án cá nhân và dữ liệu công khai cần thiết", () => {
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "workout.read"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "workout.generate"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "trainer.read"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "exercise.read"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "exercise.create"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", "exercise.update"), false);
});
(0, node_test_1.default)("nhân viên không có quyền quản trị hệ thống hoặc báo cáo", () => {
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "settings.update"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "user.delete"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "report.read"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "package.create"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "trainer.update"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "trainer.assign"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "trainer.session.manage"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.create"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.update"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.delete"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("BRANCH_MANAGER", "settings.update"), false);
});
(0, node_test_1.default)("chỉ Admin và Staff được phân công PT và quản lý lịch buổi tập", () => {
    for (const permission of ["trainer.assign", "trainer.session.manage"]) {
        strict_1.default.equal((0, permissions_1.hasPermission)("SUPER_ADMIN", permission), true);
        strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", permission), true);
        strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", permission), false);
    }
});
(0, node_test_1.default)("ma trận quyền hồ sơ hội viên giữa Admin, Staff và Member", () => {
    const cases = [
        { role: "SUPER_ADMIN", read: true, create: true, update: true, delete: true },
        { role: "STAFF", read: true, create: true, update: true, delete: false },
        { role: "MEMBER", read: false, create: false, update: false, delete: false },
    ];
    for (const item of cases) {
        strict_1.default.equal((0, permissions_1.hasPermission)(item.role, "member.read"), item.read, `${item.role}: member.read`);
        strict_1.default.equal((0, permissions_1.hasPermission)(item.role, "member.create"), item.create, `${item.role}: member.create`);
        strict_1.default.equal((0, permissions_1.hasPermission)(item.role, "member.update"), item.update, `${item.role}: member.update`);
        strict_1.default.equal((0, permissions_1.hasPermission)(item.role, "member.delete"), item.delete, `${item.role}: member.delete`);
    }
});
(0, node_test_1.default)("Member không được dùng API quản trị hồ sơ, thanh toán hoặc điểm danh", () => {
    for (const permission of ["member.read", "member.create", "member.update", "member.delete", "payment.read", "payment.update", "checkin.read", "checkin.create"]) {
        strict_1.default.equal((0, permissions_1.hasPermission)("MEMBER", permission), false, `MEMBER must not have ${permission}`);
    }
});
