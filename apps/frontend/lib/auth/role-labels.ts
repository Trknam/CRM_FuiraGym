export type AppRole = "SUPER_ADMIN" | "BRANCH_MANAGER" | "STAFF" | "MEMBER" | "TRAINER";

export const ROLE_LABELS: Record<AppRole, string> = {
  SUPER_ADMIN: "Quản trị hệ thống",
  BRANCH_MANAGER: "Nhân viên",
  STAFF: "Nhân viên",
  MEMBER: "Hội viên",
  TRAINER: "Huấn luyện viên",
};

export function getRoleLabel(role: AppRole): string {
  return ROLE_LABELS[role] ?? "Người dùng";
}
