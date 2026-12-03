import type { AppRole } from "./authorization";

export const ROLE_LABELS: Record<AppRole, string> = {
  SUPER_ADMIN: "Quản trị hệ thống",
  BRANCH_MANAGER: "Nhân viên",
  STAFF: "Nhân viên",
  MEMBER: "Hội viên",
};

export function getRoleLabel(role: AppRole): string {
  return ROLE_LABELS[role] ?? "Người dùng";
}
