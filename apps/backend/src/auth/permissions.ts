export type Permission =
  | "branch.read" | "branch.create" | "branch.update" | "branch.delete"
  | "user.read" | "user.create" | "user.update" | "user.delete"
  | "member.read" | "member.create" | "member.update" | "member.delete"
  | "lead.read" | "lead.create" | "lead.update" | "lead.delete"
  | "crm.read" | "crm.create" | "crm.update" | "crm.delete"
  | "payment.read" | "payment.create" | "payment.update" | "payment.delete"
  | "package.read" | "package.create" | "package.update" | "package.delete"
  | "checkin.read" | "checkin.create" | "checkin.update" | "checkin.delete"
  | "trainer.read" | "trainer.create" | "trainer.update" | "trainer.delete" | "trainer.assign" | "trainer.session.manage"
  | "exercise.read" | "exercise.create" | "exercise.update" | "exercise.delete"
  | "workout.read" | "workout.generate" | "report.read" | "settings.read" | "settings.update";

export type AppRole = "SUPER_ADMIN" | "BRANCH_MANAGER" | "STAFF" | "MEMBER";

export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    "branch.read","branch.create","branch.update","branch.delete","user.read","user.create","user.update","user.delete",
    "member.read","member.create","member.update","member.delete","lead.read","lead.create","lead.update","lead.delete",
    "crm.read","crm.create","crm.update","crm.delete","payment.read","payment.create","payment.update","payment.delete",
    "package.read","package.create","package.update","package.delete","checkin.read","checkin.create","checkin.update","checkin.delete",
    "trainer.read","trainer.create","trainer.update","trainer.delete","trainer.assign","trainer.session.manage","exercise.read","exercise.create","exercise.update","exercise.delete",
    "workout.read","workout.generate","report.read","settings.read","settings.update",
  ],
  BRANCH_MANAGER: [
    // Tương thích tài khoản cũ: quyền tương đương Nhân viên, không còn vai trò quản lý chi nhánh trong UI.
    "branch.read","member.read","member.create","member.update",
    "lead.read","lead.create","lead.update","lead.delete",
    "crm.read","crm.create","crm.update","crm.delete",
    "payment.read","payment.create","payment.update","package.read",
    "checkin.read","checkin.create","trainer.read","trainer.assign","trainer.session.manage","exercise.read",
    "workout.read","workout.generate",
  ],
  STAFF: [
    "branch.read",
    "member.read","member.create","member.update",
    "lead.read","lead.create","lead.update","lead.delete",
    "crm.read","crm.create","crm.update","crm.delete",
    "payment.read","payment.create","payment.update",
    "package.read",
    "checkin.read","checkin.create",
    "trainer.read","trainer.assign","trainer.session.manage",
    "exercise.read","exercise.create","exercise.update",
    "workout.read","workout.generate",
  ],
  MEMBER: [
    // Hội viên đọc hồ sơ, thanh toán và check-in qua /api/member-portal,
    // nơi mọi truy vấn được ràng buộc theo user.memberId. Không cấp quyền list tổng.
    "exercise.read","workout.read","workout.generate",
  ],
};

export function hasPermission(role: AppRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
