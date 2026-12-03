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
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.create"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.update"), true);
    strict_1.default.equal((0, permissions_1.hasPermission)("STAFF", "exercise.delete"), false);
    strict_1.default.equal((0, permissions_1.hasPermission)("BRANCH_MANAGER", "settings.update"), false);
});
