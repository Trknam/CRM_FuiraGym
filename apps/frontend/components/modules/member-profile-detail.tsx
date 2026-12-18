"use client";

type Row = Record<string, any> & { id: string };

type Props = {
    member: Row;
    memberships: Row[];
    payments: Row[];
    checkIns: Row[];
    account: Row | null;
    accountLookupAvailable: boolean;
    paymentError: string;
    checkInError: string;
};

function date(value: unknown, withTime = false) {
    if (!value) return "—";
    const parsed = new Date(String(value));
    return Number.isNaN(parsed.getTime())
        ? String(value)
        : parsed.toLocaleString("vi-VN", withTime ? undefined : { dateStyle: "medium" });
}

function money(value: unknown) {
    return `${Number(value ?? 0).toLocaleString("vi-VN")} đ`;
}

function statusText(value: unknown, labels: Record<string, string>) {
    const raw = String(value ?? "");
    return (labels[raw] ?? raw) || "Không rõ";
}

function tone(value: unknown) {
    const status = String(value ?? "").toUpperCase();
    if (["PAID", "ĐÃ THANH TOÁN", "VALID", "HỢP LỆ", "ACTIVE", "ĐANG HOẠT ĐỘNG"].includes(status)) return "badge badge-success";
    if (["PENDING", "CHỜ THANH TOÁN", "CHỜ XÁC NHẬN", "CHỜ KÍCH HOẠT"].includes(status)) return "badge badge-warning";
    if (["CANCELLED", "ĐÃ HỦY", "REJECTED", "TỪ CHỐI", "EXPIRED", "HẾT HẠN", "BLOCKED", "BỊ KHÓA", "LOCKED", "SUSPENDED"].includes(status)) return "badge badge-danger";
    if (["INACTIVE", "TẠM NGHỈ"].includes(status)) return "badge badge-warning";
    return "badge badge-neutral";
}

const paymentLabels = { PAID: "Đã thanh toán", PENDING: "Chờ thanh toán", CANCELLED: "Đã hủy" };
const checkInLabels = { VALID: "Hợp lệ", REJECTED: "Từ chối" };
const membershipLabels = { ACTIVE: "Đang hoạt động", EXPIRED: "Hết hạn", CANCELLED: "Đã hủy" };
const approvalLabels = { ACTIVE: "Đã phê duyệt", PENDING: "Chờ phê duyệt", REJECTED: "Đã từ chối" };

function membershipStatus(item: Row) {
    if (item.note === "PAYMENT_PENDING" || item.note === "MANUAL_ACTIVATION_REQUIRED") return item.note === "PAYMENT_PENDING" ? "Chờ thanh toán" : "Chờ kích hoạt";
    if (String(item.note ?? "").startsWith("PAYMENT_EXCEPTION:MANUAL:")) return statusText(item.status, membershipLabels);
    if (item.status === "ACTIVE" && Array.isArray(item.payments) && item.payments.length > 0) {
        const paidTotal = item.payments.filter((payment: Row) => payment.status === "PAID").reduce((sum: number, payment: Row) => sum + Number(payment.amount ?? 0), 0);
        if (Number(item.price ?? 0) <= 0 || paidTotal < Number(item.price ?? 0)) return "Chờ thanh toán";
    }
    return statusText(item.status, membershipLabels);
}

function Empty({ children }: { children: string }) {
    return <p className="px-5 py-8 text-center text-sm text-[var(--muted)]">{children}</p>;
}

export function MemberProfileDetail({
    member, memberships, payments, checkIns, account, accountLookupAvailable, paymentError, checkInError,
}: Props) {

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Hồ sơ hội viên</p>
                    <h1 className="mt-1 text-2xl font-bold">{member.name ?? member.fullName ?? "Hội viên"}</h1>
                    <p className="mt-1 text-sm text-[var(--muted)]">Mã hội viên: {member.memberCode ?? "—"}</p>
                </div>
                <span className={tone(member.memberStatus ?? member.status)}>{statusText(member.memberStatus ?? member.status, { ACTIVE: "Đang hoạt động", INACTIVE: "Tạm nghỉ", BLOCKED: "Bị khóa" })}</span>
            </header>

            <section className="card p-5 md:p-6">
                <h2 className="text-lg font-bold">Thông tin cá nhân</h2>
                <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <div><div className="text-xs text-[var(--muted)]">Họ và tên</div><div className="mt-1 font-medium">{member.name ?? member.fullName ?? "—"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Số điện thoại</div><div className="mt-1 font-medium">{member.phone ?? "—"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Email</div><div className="mt-1 break-all font-medium">{member.email || "—"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Nhận SMS nhắc hạn</div><div className="mt-1 font-medium">{member.smsNotificationConsent ? "Đã đồng ý" : "Chưa đồng ý"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Ngày sinh</div><div className="mt-1 font-medium">{date(member.dateOfBirth)}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Ngày tham gia</div><div className="mt-1 font-medium">{date(member.joinedAt ?? member.createdAt)}</div></div>
                    <div className="sm:col-span-2 lg:col-span-1"><div className="text-xs text-[var(--muted)]">Địa chỉ</div><div className="mt-1 font-medium">{member.address || "—"}</div></div>
                </div>
                {!member.joinedAt && !member.createdAt && <p className="mt-4 text-xs text-amber-700">API danh sách hội viên hiện chưa trả về ngày tham gia.</p>}
            </section>

            {member.leadSource && (
                <section className="card p-5 md:p-6">
                    <h2 className="text-lg font-bold">Nguồn khách hàng ban đầu</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Thông tin được giữ từ Lead trước khi chuyển thành hội viên.</p>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div><div className="text-xs text-[var(--muted)]">Nguồn</div><div className="mt-1 font-semibold">{member.leadSource.source || "Chưa phân loại"}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Chi tiết / người giới thiệu</div><div className="mt-1 font-medium">{member.leadSource.sourceDetail || "—"}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Chiến dịch</div><div className="mt-1 font-medium">{member.leadSource.sourceCampaign || "Không gắn chiến dịch"}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Ngày chuyển đổi</div><div className="mt-1 font-medium">{date(member.leadSource.convertedAt)}</div></div>
                    </div>
                </section>
            )}

            <section className="card p-5 md:p-6">
                <h2 className="text-lg font-bold">Tài khoản đăng nhập</h2>
                {!accountLookupAvailable ? (
                    <p className="mt-3 text-sm text-[var(--muted)]">API tài khoản không khả dụng với quyền hiện tại; không thể xác nhận liên kết hoặc trạng thái phê duyệt.</p>
                ) : account ? (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div><div className="text-xs text-[var(--muted)]">Tài khoản</div><div className="mt-1 break-all font-medium">{account.email || account.phone || account.id}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Vai trò</div><div className="mt-1 font-medium">{account.roleLabel ?? account.role ?? "—"}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Phê duyệt</div><div className="mt-1"><span className={tone(account.approvalStatus)}>{statusText(account.approvalStatus, approvalLabels)}</span></div></div>
                        <div><div className="text-xs text-[var(--muted)]">Hoạt động</div><div className="mt-1 font-medium">{account.isActive ? "Đang hoạt động" : "Đã khóa / chưa kích hoạt"}</div></div>
                    </div>
                ) : (
                    <p className="mt-3 text-sm text-[var(--muted)]">Chưa có tài khoản đăng nhập liên kết với hồ sơ này.</p>
                )}
            </section>

            <section className="card overflow-hidden">
                <div className="border-b border-[var(--border)] p-5 md:p-6">
                    <h2 className="text-lg font-bold">Lịch sử gói tập</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">{memberships.length} gói đã đăng ký.</p>
                </div>
                {memberships.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] text-sm">
                            <thead className="bg-[var(--surface-subtle)] text-left text-xs text-[var(--muted)]">
                                <tr><th className="px-5 py-3">Gói tập</th><th className="px-5 py-3">Bắt đầu</th><th className="px-5 py-3">Kết thúc</th><th className="px-5 py-3">Giá</th><th className="px-5 py-3">Trạng thái</th></tr>
                            </thead>
                            <tbody>
                                {memberships.map((item) => (
                                    <tr key={item.id} className="border-t border-[var(--border)]">
                                        <td className="px-5 py-4 font-medium">{item.package?.name ?? "—"}</td>
                                        <td className="px-5 py-4">{date(item.startDate)}</td>
                                        <td className="px-5 py-4">{date(item.endDate)}</td>
                                        <td className="px-5 py-4">{money(item.price)}</td>
                                        <td className="px-5 py-4"><span className={tone(membershipStatus(item))}>{membershipStatus(item)}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <Empty>Hội viên chưa có lịch sử gói tập.</Empty>}
            </section>

            <section className="card overflow-hidden">
                <div className="border-b border-[var(--border)] p-5 md:p-6"><h2 className="text-lg font-bold">Lịch sử thanh toán</h2><p className="mt-1 text-sm text-[var(--muted)]">{payments.length} giao dịch từ dữ liệu API.</p></div>
                {paymentError ? <p className="p-5 text-sm text-[var(--danger)]">{paymentError}</p> : payments.length === 0 ? <Empty>Chưa có giao dịch thanh toán.</Empty> : (
                    <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm"><thead className="bg-[var(--surface-subtle)] text-left text-xs text-[var(--muted)]"><tr><th className="px-5 py-3">Ngày</th><th className="px-5 py-3">Số tiền</th><th className="px-5 py-3">Phương thức</th><th className="px-5 py-3">Gói liên quan</th><th className="px-5 py-3">Mã thanh toán</th><th className="px-5 py-3">Ghi chú</th><th className="px-5 py-3">Trạng thái</th></tr></thead><tbody>{payments.map((item) => <tr key={item.id} className="border-t border-[var(--border)]"><td className="px-5 py-4">{date(item.paidAt ?? item.createdAt, true)}</td><td className="px-5 py-4 font-medium">{money(item.amount)}</td><td className="px-5 py-4">{item.method ?? "Không rõ"}</td><td className="px-5 py-4">{item.packageName ?? item.membership?.package?.name ?? "Chưa xác định"}</td><td className="px-5 py-4 font-mono text-xs">{item.paymentCode ?? "Không có mã"}</td><td className="max-w-xs truncate px-5 py-4">{item.note || "Không có ghi chú"}</td><td className="px-5 py-4"><span className={tone(item.status)}>{statusText(item.status, paymentLabels)}</span></td></tr>)}</tbody></table></div>
                )}
            </section>

            <section className="card overflow-hidden">
                <div className="border-b border-[var(--border)] p-5 md:p-6"><h2 className="text-lg font-bold">Lịch sử check-in</h2><p className="mt-1 text-sm text-[var(--muted)]">{checkIns.length} lượt check-in từ dữ liệu API.</p></div>
                {checkInError ? <p className="p-5 text-sm text-[var(--danger)]">{checkInError}</p> : checkIns.length === 0 ? <Empty>Chưa có lịch sử check-in.</Empty> : (
                    <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead className="bg-[var(--surface-subtle)] text-left text-xs text-[var(--muted)]"><tr><th className="px-5 py-3">Thời gian</th><th className="px-5 py-3">Hình thức</th><th className="px-5 py-3">Trạng thái</th></tr></thead><tbody>{checkIns.map((item) => <tr key={item.id} className="border-t border-[var(--border)]"><td className="px-5 py-4">{date(item.checkedInAt ?? item.time, true)}</td><td className="px-5 py-4">{item.method ?? "—"}</td><td className="px-5 py-4"><span className={tone(item.status)}>{statusText(item.status, checkInLabels)}</span></td></tr>)}</tbody></table></div>
                )}
            </section>
        </div>
    );
}