import Link from "next/link";

export default function SettingsPage() {
    return (
        <div className="space-y-6">
            <div className="grid gap-4 px-5 pt-5 md:grid-cols-3 md:px-8">
                <Link href="/settings/general" className="card block p-5 transition hover:-translate-y-0.5">
                    <div className="text-lg font-bold">Thông tin chung</div>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                        Chỉnh sửa tên, địa chỉ, số điện thoại, email trung tâm và tài khoản nhận thanh toán.
                    </p>
                    <div className="mt-3 text-sm font-semibold text-[#635bff]">Cấu hình ngay →</div>
                </Link>
                <Link href="/settings/accounts" className="card block p-5 transition hover:-translate-y-0.5">
                    <div className="text-lg font-bold">Tài khoản & phân quyền</div>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                        Tạo tài khoản, duyệt Hội viên, khóa tài khoản và gán vai trò Admin / Nhân viên / Hội viên.
                    </p>
                    <div className="mt-3 text-sm font-semibold text-[#635bff]">Quản lý ngay →</div>
                </Link>
                <Link href="/settings/audit" className="card block p-5 transition hover:-translate-y-0.5">
                    <div className="text-lg font-bold">Audit hoạt động</div>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                        Theo dõi tài khoản nào đã thực hiện các thao tác quản trị trong hệ thống.
                    </p>
                    <div className="mt-3 text-sm font-semibold text-[#635bff]">Xem Audit →</div>
                </Link>
            </div>
        </div>
    );
}
