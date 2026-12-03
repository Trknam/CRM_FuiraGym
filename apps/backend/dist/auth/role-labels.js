"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLE_LABELS = void 0;
exports.getRoleLabel = getRoleLabel;
exports.ROLE_LABELS = {
    SUPER_ADMIN: "Quản trị hệ thống",
    BRANCH_MANAGER: "Nhân viên",
    STAFF: "Nhân viên",
    MEMBER: "Hội viên",
};
function getRoleLabel(role) {
    return exports.ROLE_LABELS[role] ?? "Người dùng";
}
