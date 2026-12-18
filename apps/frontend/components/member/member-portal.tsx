"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
    Bell,
    CalendarDays,
    Check,
    CheckCircle2,
    CreditCard,
    Dumbbell,
    Mail,
    MessageCircle,
    MapPin,
    Pencil,
    Phone,
    RefreshCw,
    Sparkles,
    UserRound,
    X,
} from "lucide-react";
import { ExerciseDetailDialog, type ExerciseDetail } from "@/components/modules/exercise-detail-dialog";

type PortalData = {
    member: {
        id: string;
        memberCode: string;
        qrCode: string;
        fullName: string;
        phone: string;
        email: string | null;
        smsNotificationConsent: boolean;
        dateOfBirth: string | null;
        address: string | null;
        status: string;
        joinedAt: string;
        branch: { name: string; phone: string | null; email: string | null; address: string | null };
    };
    membership: any | null;
    memberships: any[];
    checkIns: any[];
    payments: any[];
    workoutPlans: any[];
    trainers: any[];
    trainerAssignment: any | null;
    trainerSessions: any[];
    exercises: any[];
    notifications: any[];
    availablePackages: any[];
    consultationRequests: any[];
};

const initialWorkoutForm = {
    goal: "Tăng cơ",
    level: "Beginner",
    sessionsPerWeek: 3,
    durationMinutes: 60,
    equipment: "Gym đầy đủ thiết bị",
    limitations: "",
    preferences: "",
};

function formatDate(value: string | null | undefined) {
    return value ? new Date(value).toLocaleDateString("vi-VN") : "—";
}

function formatMoney(value: unknown) {
    return Number(value ?? 0).toLocaleString("vi-VN") + " đ";
}

function membershipLabel(membership: any) {
    if (membership?.operationalStatus === "PAYMENT_PENDING" || membership?.note === "PAYMENT_PENDING") return "Chờ thanh toán";
    if (membership?.operationalStatus === "MANUAL_ACTIVATION_REQUIRED" || membership?.note === "MANUAL_ACTIVATION_REQUIRED") return "Chờ kích hoạt";
    if (membership?.status === "ACTIVE") return "Đang hoạt động";
    if (membership?.status === "EXPIRED") return "Hết hạn";
    if (membership?.status === "CANCELLED") return "Đã hủy";
    return "Chưa có gói";
}

function normalizeExerciseSearch(value: unknown) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/đ/g, "d");
}

export type MemberPortalSection = "overview" | "membership" | "profile" | "trainer" | "notifications" | "check-ins" | "payments" | "ai-workout" | "schedule" | "exercises";

export function MemberPortal({ section = "overview" }: { section?: MemberPortalSection }) {
    const [data, setData] = useState<PortalData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [renewing, setRenewing] = useState(false);
    const [renewal, setRenewal] = useState<any | null>(null);
    const [checkingRenewal, setCheckingRenewal] = useState(false);
    const [editingProfile, setEditingProfile] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [generatingWorkout, setGeneratingWorkout] = useState(false);
    const [workoutNotice, setWorkoutNotice] = useState("");
    const [workoutFormCollapsed, setWorkoutFormCollapsed] = useState(false);
    const [workoutForm, setWorkoutForm] = useState(initialWorkoutForm);
    const [exerciseSearch, setExerciseSearch] = useState("");
    const [exerciseMuscleFilter, setExerciseMuscleFilter] = useState("all");
    const [exerciseLevelFilter, setExerciseLevelFilter] = useState("all");
    const [exerciseEquipmentFilter, setExerciseEquipmentFilter] = useState("all");
    const [selectedExercise, setSelectedExercise] = useState<ExerciseDetail | null>(null);
    const [memberQrImage, setMemberQrImage] = useState("");
    const [expandedWorkoutPlans, setExpandedWorkoutPlans] = useState<string[]>([]);
    const [consultationPackageId, setConsultationPackageId] = useState("");
    const [consultationNote, setConsultationNote] = useState("");
    const [submittingConsultation, setSubmittingConsultation] = useState(false);
    const [consultationNotice, setConsultationNotice] = useState("");

    async function load() {
        setLoading(true);
        setError("");
        try {
            const response = await fetch(`/api/member-portal?section=${encodeURIComponent(section)}`, {
                credentials: "include",
                cache: "no-store",
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể tải thông tin hội viên.");
            setData(payload.data);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Không thể tải thông tin hội viên.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, [section]);

    useEffect(() => {
        if (section !== "overview" || !data?.member.qrCode) {
            setMemberQrImage("");
            return;
        }
        let cancelled = false;
        QRCode.toDataURL(data.member.qrCode, { width: 280, margin: 2, errorCorrectionLevel: "M" })
            .then((url) => { if (!cancelled) setMemberQrImage(url); })
            .catch(() => { if (!cancelled) setMemberQrImage(""); });
        return () => { cancelled = true; };
    }, [data?.member.qrCode, section]);

    const daysLeft = useMemo(() => {
        if (!data?.membership?.endDate) return null;
        return Math.ceil((new Date(data.membership.endDate).getTime() - Date.now()) / 86400000);
    }, [data?.membership?.endDate]);

    const exerciseFilterOptions = useMemo(() => {
        const exercises = data?.exercises ?? [];
        const uniqueValues = (pick: (item: any) => unknown) => Array.from(new Set(
            exercises.map((item) => String(pick(item) ?? "").trim()).filter(Boolean),
        )).sort((a, b) => a.localeCompare(b, "vi"));
        return {
            muscles: uniqueValues((item) => item.muscle),
            levels: uniqueValues((item) => item.level),
            equipment: uniqueValues((item) => item.equipment || "Không yêu cầu thiết bị"),
        };
    }, [data?.exercises]);

    const filteredExercises = useMemo(() => {
        const query = normalizeExerciseSearch(exerciseSearch.trim());
        const exercises = data?.exercises ?? [];
        return exercises.filter((item) =>
            (!query || [item.name, item.muscle, item.level, item.equipment].some((value) =>
                normalizeExerciseSearch(value).includes(query),
            ))
            && (exerciseMuscleFilter === "all" || item.muscle === exerciseMuscleFilter)
            && (exerciseLevelFilter === "all" || item.level === exerciseLevelFilter)
            && (exerciseEquipmentFilter === "all" || (item.equipment || "Không yêu cầu thiết bị") === exerciseEquipmentFilter),
        );
    }, [data?.exercises, exerciseSearch, exerciseMuscleFilter, exerciseLevelFilter, exerciseEquipmentFilter]);

    const hasExerciseFilters = exerciseSearch.trim() !== "" || exerciseMuscleFilter !== "all"
        || exerciseLevelFilter !== "all" || exerciseEquipmentFilter !== "all";

    function resetExerciseFilters() {
        setExerciseSearch("");
        setExerciseMuscleFilter("all");
        setExerciseLevelFilter("all");
        setExerciseEquipmentFilter("all");
    }

    async function requestRenewal() {
        setRenewing(true);
        setError("");
        try {
            const response = await fetch("/api/member-portal/renewal", {
                method: "POST",
                credentials: "include",
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể đăng ký gia hạn.");
            setRenewal(payload.data);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Không thể đăng ký gia hạn.");
        } finally {
            setRenewing(false);
        }
    }

    async function submitPackageConsultation(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!consultationPackageId) {
            setConsultationNotice("Vui lòng chọn gói tập muốn tư vấn.");
            return;
        }
        setSubmittingConsultation(true);
        setConsultationNotice("");
        try {
            const response = await fetch("/api/member-portal/consultations", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ packageId: consultationPackageId, message: consultationNote }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể gửi yêu cầu tư vấn.");
            setConsultationNotice(payload.message ?? "Đã gửi yêu cầu tư vấn thành công.");
            setConsultationNote("");
            await load();
        } catch (e) {
            setConsultationNotice(e instanceof Error ? e.message : "Không thể gửi yêu cầu tư vấn.");
        } finally {
            setSubmittingConsultation(false);
        }
    }

    async function openPaymentCheckout(payment: any) {
        setRenewing(true);
        setError("");
        try {
            const response = await fetch(`/api/member-portal/payments/${encodeURIComponent(payment.id)}/checkout`, {
                method: "POST",
                credentials: "include",
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể mở mã thanh toán.");
            setRenewal({ ...payload.data, title: "Thanh toán khoản đang chờ" });
        } catch (e) {
            setError(e instanceof Error ? e.message : "Không thể mở mã thanh toán.");
        } finally {
            setRenewing(false);
        }
    }

    async function checkRenewalPayment() {
        if (!renewal?.paymentId) return;
        setCheckingRenewal(true);
        setError("");
        try {
            const response = await fetch(`/api/member-portal/payments/${encodeURIComponent(renewal.paymentId)}/check`, {
                method: "POST",
                credentials: "include",
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể kiểm tra giao dịch.");
            setRenewal((current: any) => ({ ...current, status: payload.data.status, message: payload.message }));
            if (payload.data.status === "PAID") await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Không thể kiểm tra giao dịch.");
        } finally {
            setCheckingRenewal(false);
        }
    }

    async function saveProfile(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSavingProfile(true);
        setError("");
        const form = new FormData(event.currentTarget);
        try {
            const response = await fetch("/api/member-portal/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    fullName: String(form.get("fullName") ?? ""),
                    phone: String(form.get("phone") ?? ""),
                    email: String(form.get("email") ?? ""),
                    address: String(form.get("address") ?? ""),
                    dateOfBirth: String(form.get("dateOfBirth") ?? ""),
                    smsNotificationConsent: form.get("smsNotificationConsent") === "on",
                }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message ?? "Không thể cập nhật hồ sơ.");
            setEditingProfile(false);
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Không thể cập nhật hồ sơ.");
        } finally {
            setSavingProfile(false);
        }
    }

    async function markNotificationRead(id: string) {
        const response = await fetch(`/api/notifications/${id}/read`, {
            method: "PATCH",
            credentials: "include",
        });
        if (!response.ok) return;
        setData((current) =>
            current
                ? {
                      ...current,
                      notifications: current.notifications.map((item) =>
                          item.id === id ? { ...item, isRead: true } : item,
                      ),
                  }
                : current,
        );
    }

    async function markAllNotificationsRead() {
        const response = await fetch("/api/notifications/read-all", {
            method: "POST",
            credentials: "include",
        });
        if (!response.ok) return;
        setData((current) =>
            current
                ? { ...current, notifications: current.notifications.map((item) => ({ ...item, isRead: true })) }
                : current,
        );
    }

    async function generateWorkout(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!data) return;
        setGeneratingWorkout(true);
        setWorkoutNotice("");
        setError("");
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 95000);
        try {
            const response = await fetch("/api/workouts", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({ memberId: data.member.id, ...workoutForm }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.message ?? "Không thể tạo giáo án AI.");
            setWorkoutFormCollapsed(true);
            await load();
            if (payload.data?.generationMode === "rule-engine-fallback") {
                setWorkoutNotice("Dịch vụ AI đang quá tải nên hệ thống đã tạo giáo án dự phòng bằng Rule Engine. Giáo án vẫn được lưu; hãy kiểm tra kỹ trước khi áp dụng.");
            }
        } catch (e) {
            setError(e instanceof Error && e.name === "AbortError"
                ? "Yêu cầu tạo giáo án đã hết thời gian chờ. Kiểm tra kết nối và thử lại."
                : e instanceof Error ? e.message : "Không thể tạo giáo án AI.");
        } finally {
            clearTimeout(timeout);
            setGeneratingWorkout(false);
        }
    }

    if (loading) {
        return <div className="p-8 text-sm text-[var(--muted)]">Đang tải trang hội viên...</div>;
    }

    if (!data) {
        return (
            <div className="p-8">
                <div className="card p-6 text-sm text-[var(--danger)]">{error || "Không có dữ liệu."}</div>
            </div>
        );
    }

    const membership = data.membership;
    const unreadNotifications = data.notifications.filter((item) => !item.isRead).length;
    const sectionTitles: Record<MemberPortalSection, string> = {
        overview: "Tổng quan",
        membership: "Gói tập của tôi",
        profile: "Thông tin cá nhân",
        trainer: "Huấn luyện viên",
        notifications: "Thông báo",
        "check-ins": "Lịch sử check-in",
        payments: "Lịch sử thanh toán",
        "ai-workout": "AI Workout",
        schedule: "Lịch tập của tôi",
        exercises: "Kho bài tập",
    };

    return (
        <div id="member-home" className="space-y-4 p-3 sm:space-y-6 sm:p-5 md:p-8">
            {section !== "overview" && <div className="min-w-0"><p className="text-[10px] font-bold tracking-[.14em] text-[#635bff]">KHU VỰC HỘI VIÊN</p><h1 className="mt-1 text-xl font-bold text-[#172033] sm:text-2xl">{sectionTitles[section]}</h1></div>}
            {section === "overview" && <>
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold text-[#635bff]">KHU VỰC HỘI VIÊN</p>
                    <h1 className="mt-1 text-2xl font-bold">Xin chào, {data.member.fullName}</h1>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                        Theo dõi hồ sơ, gói tập, thanh toán, check-in và kế hoạch tập luyện cá nhân.
                    </p>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-right">
                    <div className="text-xs text-[var(--muted)]">Mã hội viên</div>
                    <div className="mt-1 font-bold">{data.member.memberCode}</div>
                </div>
            </div>

            {error && (
                <div className="rounded-xl border border-[var(--danger)]/20 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
                <div className="card p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-2 text-sm text-[var(--muted)]"><CheckCircle2 size={17} /> Trạng thái</div>
                    <div className="text-xl font-bold">{data.member.status === "ACTIVE" ? "Đang hoạt động" : "Tạm nghỉ / khóa"}</div>
                </div>
                <div className="card p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-2 text-sm text-[var(--muted)]"><CalendarDays size={17} /> Gói còn lại</div>
                    <div className="text-xl font-bold">{daysLeft === null ? "—" : Math.max(0, daysLeft) + " ngày"}</div>
                </div>
                <div className="card p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-2 text-sm text-[var(--muted)]"><Dumbbell size={17} /> Check-in</div>
                    <div className="text-xl font-bold">{data.checkIns.length} lần</div>
                </div>
                <div className="card p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-2 text-sm text-[var(--muted)]"><Bell size={17} /> Thông báo</div>
                    <div className="text-xl font-bold">{unreadNotifications} chưa đọc</div>
                </div>
            </div>

            <section className="card grid min-w-0 gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
                <div className="min-w-0">
                    <h2 className="text-lg font-bold">Mã QR hội viên</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Đưa mã này cho nhân viên tại quầy để quét và ghi nhận lượt vào tập.</p>
                    <p className="mt-3 text-sm font-semibold">{data.member.memberCode}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">Mã QR được làm mới sau mỗi lần check-in thành công. Nếu mã cũ không còn hiệu lực, hãy tải lại trang này.</p>
                    {data.member.status !== "ACTIVE" || !membership || membership.status !== "ACTIVE" || membership.operationalStatus === "PAYMENT_PENDING" || membership.operationalStatus === "MANUAL_ACTIVATION_REQUIRED" || new Date(membership.startDate).getTime() > Date.now() || new Date(membership.endDate).getTime() < Date.now() ? (
                        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{membership?.operationalStatus === "PAYMENT_PENDING" || membership?.note === "PAYMENT_PENDING" ? "Gói tập đang chờ thanh toán đủ. Sau khi trung tâm xác nhận thanh toán, quyền check-in sẽ được kích hoạt." : membership?.operationalStatus === "MANUAL_ACTIVATION_REQUIRED" || membership?.note === "MANUAL_ACTIVATION_REQUIRED" ? "Gói tập đang chờ Admin/Staff phê duyệt kích hoạt ngoại lệ." : "Gói tập hiện không đủ điều kiện check-in. Mã QR sẽ không được chấp nhận tại quầy."}</p>
                    ) : null}
                </div>
                <div className="mx-auto flex size-44 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-white p-2 sm:mx-0">
                    {memberQrImage ? <img src={memberQrImage} alt="Mã QR hội viên" className="h-full w-full object-contain" /> : <span className="text-xs text-[var(--muted)]">Đang tạo mã QR...</span>}
                </div>
            </section>
            </>}

            {error && section !== "overview" && (
                <div className="rounded-xl border border-[var(--danger)]/20 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
                    {error}
                </div>
            )}

            <section id="membership" className={section === "membership" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold">Gói tập và lịch sử đăng ký</h2>
                        <p className="mt-1 text-sm text-[var(--muted)]">Gói hiện tại và các lần đăng ký được API trả về.</p>
                    </div>
                    {membership && (
                        <button className="btn btn-primary" onClick={() => void requestRenewal()} disabled={renewing}>
                            <RefreshCw size={16} /> {renewing ? "Đang tạo yêu cầu..." : "Đăng ký gia hạn"}
                        </button>
                    )}
                </div>
                {membership ? (
                    <div className="grid gap-4 md:grid-cols-4">
                        <div><div className="text-xs text-[var(--muted)]">Gói</div><div className="mt-1 font-semibold">{membership.package?.name ?? "—"}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Trạng thái</div><div className="mt-1 font-semibold">{membershipLabel(membership)}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Ngày bắt đầu</div><div className="mt-1 font-semibold">{formatDate(membership.startDate)}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Ngày hết hạn</div><div className="mt-1 font-semibold">{formatDate(membership.endDate)}</div></div>
                    </div>
                ) : (
                    <div className="rounded-xl bg-[var(--surface-subtle)] p-4 text-sm text-[var(--muted)]">
                        Chưa có gói tập. Bạn có thể chọn gói phù hợp bên dưới và gửi yêu cầu để Staff tư vấn.
                    </div>
                )}
                <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h3 className="font-semibold">Tư vấn và chọn gói tập</h3>
                            <p className="mt-1 text-sm text-[var(--muted)]">Chọn gói bạn quan tâm. Yêu cầu sẽ được chuyển đến nhân viên và lưu trong CRM để theo dõi.</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {data.member.branch.phone && <a className="btn btn-secondary" href={`tel:${data.member.branch.phone}`}><Phone size={15} /> Gọi trung tâm</a>}
                            {data.member.branch.phone && <a className="btn btn-secondary" href={`https://zalo.me/${data.member.branch.phone.replace(/\D/g, "").replace(/^0/, "84")}`} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Zalo</a>}
                        </div>
                    </div>
                    {data.availablePackages.length ? <form className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-end" onSubmit={submitPackageConsultation}>
                        <label className="text-sm font-semibold">Gói muốn tư vấn
                            <select className="field mt-1" value={consultationPackageId} onChange={(event) => setConsultationPackageId(event.target.value)} required>
                                <option value="">Chọn gói tập</option>
                                {data.availablePackages.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(item.price)} · {item.durationDays} ngày</option>)}
                            </select>
                        </label>
                        <label className="text-sm font-semibold">Nội dung cần tư vấn <span className="font-normal text-[var(--muted)]">(không bắt buộc)</span>
                            <input className="field mt-1" maxLength={500} value={consultationNote} onChange={(event) => setConsultationNote(event.target.value)} placeholder="Ví dụ: muốn tập buổi tối, cần tư vấn PT..." />
                        </label>
                        <button className="btn btn-primary" disabled={submittingConsultation || !consultationPackageId}><MessageCircle size={15} /> {submittingConsultation ? "Đang gửi..." : "Gửi yêu cầu tư vấn"}</button>
                    </form> : <p className="mt-4 text-sm text-[var(--muted)]">Hiện chưa có gói tập đang mở bán. Bạn có thể liên hệ trung tâm qua hotline hoặc Zalo.</p>}
                    {consultationNotice && <p role="status" className="mt-3 rounded-lg bg-white px-3 py-2 text-sm">{consultationNotice}</p>}
                    {data.consultationRequests.length > 0 && <div className="mt-5 border-t border-[var(--border)] pt-4">
                        <h4 className="text-sm font-semibold">Yêu cầu tư vấn gần đây</h4>
                        <div className="mt-2 space-y-2">{data.consultationRequests.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
                            <div><div className="font-medium">{item.packageName}</div><div className="text-xs text-[var(--muted)]">{new Date(item.createdAt).toLocaleString("vi-VN")} · Nhân viên: {item.assignedTo}</div></div>
                            <span className={`badge ${item.status === "Đã xử lý" ? "badge-success" : "badge-warning"}`}>{item.status}</span>
                        </div>)}</div>
                    </div>}
                </div>
                <div className="mt-6 border-t border-[var(--border)] pt-5">
                    <h3 className="font-semibold">Lịch sử gói tập</h3>
                    {data.memberships.length === 0 ? (
                        <p className="mt-3 rounded-lg bg-[var(--surface-subtle)] p-4 text-sm text-[var(--muted)]">Chưa có lịch sử gói tập.</p>
                    ) : (
                        <div className="mt-3 space-y-3">
                            {data.memberships.map((item) => (
                                <div key={item.id} className="grid gap-2 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-2 lg:grid-cols-5">
                                    <div><div className="text-xs text-[var(--muted)]">Gói tập</div><div className="mt-1 font-semibold">{item.package?.name ?? "—"}</div></div>
                                    <div><div className="text-xs text-[var(--muted)]">Trạng thái</div><div className="mt-1 font-medium">{membershipLabel(item)}</div></div>
                                    <div><div className="text-xs text-[var(--muted)]">Ngày bắt đầu</div><div className="mt-1 font-medium">{formatDate(item.startDate)}</div></div>
                                    <div><div className="text-xs text-[var(--muted)]">Ngày hết hạn</div><div className="mt-1 font-medium">{formatDate(item.endDate)}</div></div>
                                    <div><div className="text-xs text-[var(--muted)]">Giá gói</div><div className="mt-1 font-medium">{formatMoney(item.price)}</div></div>
                                </div>
                            ))}
                        </div>
                    )}
                    
                </div>
            </section>

            <div className={section === "profile" || section === "trainer" ? "grid gap-4 lg:grid-cols-2" : "hidden"}>
                <section id="profile" className={section === "profile" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-bold">Thông tin cá nhân</h2>
                            <p className="mt-1 text-sm text-[var(--muted)]">Bạn có thể tự cập nhật thông tin liên hệ.</p>
                        </div>
                        <button className="btn btn-secondary" onClick={() => setEditingProfile(true)}><Pencil size={15} /> Chỉnh sửa</button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div><div className="text-xs text-[var(--muted)]">Họ và tên</div><div className="mt-1 font-medium">{data.member.fullName}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Ngày tham gia</div><div className="mt-1 font-medium">{formatDate(data.member.joinedAt)}</div></div>
                        <div><div className="text-xs text-[var(--muted)]">Ngày sinh</div><div className="mt-1 font-medium">{formatDate(data.member.dateOfBirth)}</div></div>
                        <div><div className="flex items-center gap-1 text-xs text-[var(--muted)]"><Phone size={13} /> Số điện thoại</div><div className="mt-1 font-medium">{data.member.phone}</div></div>
                        <div><div className="flex items-center gap-1 text-xs text-[var(--muted)]"><Mail size={13} /> Email</div><div className="mt-1 font-medium">{data.member.email ?? "—"}</div></div>
                        <div className="sm:col-span-2"><div className="flex items-center gap-1 text-xs text-[var(--muted)]"><MapPin size={13} /> Địa chỉ</div><div className="mt-1 font-medium">{data.member.address ?? "—"}</div></div>
                    </div>
                </section>

                <section id="trainer" className={section === "trainer" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                    <h2 className="text-lg font-bold">PT / Trainer</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Thông tin PT được phân công trực tiếp cho hồ sơ hội viên của bạn.</p>
                    {data.trainerAssignment?.trainer ? (
                        <div className="mt-4 rounded-xl border border-[var(--border)] p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div className="font-semibold">{data.trainerAssignment.trainer.fullName}</div>
                                    <div className="mt-1 text-sm text-[var(--muted)]">{data.trainerAssignment.trainer.specialty || "Huấn luyện thể hình"}</div>
                                </div>
                                <span className="badge badge-success">Đang phụ trách</span>
                            </div>
                            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                                <div><span className="text-[var(--muted)]">Số điện thoại:</span> {data.trainerAssignment.trainer.phone || "—"}</div>
                                <div><span className="text-[var(--muted)]">Email:</span> {data.trainerAssignment.trainer.email || "—"}</div>
                                <div><span className="text-[var(--muted)]">Phí PT / giờ:</span> {data.trainerAssignment.trainer.hourlyRate == null ? "Liên hệ trung tâm" : formatMoney(data.trainerAssignment.trainer.hourlyRate)}</div>
                                <div><span className="text-[var(--muted)]">Ngày bắt đầu:</span> {formatDate(data.trainerAssignment.startedAt)}</div>
                            </div>
                            <p className="mt-3 text-sm text-[var(--muted)]">{data.trainerAssignment.trainer.bio || "PT chưa cập nhật phần giới thiệu."}</p>
                        </div>
                    ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-[var(--border)] p-5 text-sm text-[var(--muted)]">Bạn chưa được phân công PT riêng. Vui lòng liên hệ nhân viên trung tâm nếu muốn đăng ký huấn luyện cá nhân.</div>
                    )}
                    <div className="mt-6">
                        <h3 className="font-semibold">Lịch buổi tập với PT</h3>
                        <div className="mt-3 space-y-3">
                            {data.trainerSessions.length === 0 ? <p className="text-sm text-[var(--muted)]">Chưa có lịch buổi tập PT.</p> : data.trainerSessions.map((session) => (
                                <div key={session.id} className="rounded-xl border border-[var(--border)] p-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="font-semibold">{session.title}</div>
                                        <span className={`badge ${session.status === "SCHEDULED" ? "badge-warning" : session.status === "COMPLETED" ? "badge-success" : "badge-neutral"}`}>{session.status === "SCHEDULED" ? "Đã lên lịch" : session.status === "COMPLETED" ? "Đã hoàn thành" : session.status === "NO_SHOW" ? "Vắng mặt" : "Đã hủy"}</span>
                                    </div>
                                    <div className="mt-2 grid gap-1 text-sm text-[var(--muted)] sm:grid-cols-2">
                                        <div>Thời gian: {new Date(session.scheduledStart).toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" })} – {new Date(session.scheduledEnd).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</div>
                                        <div>PT: {session.trainer?.fullName || "—"}</div>
                                        {session.workoutPlan?.goal && <div>Giáo án: {session.workoutPlan.goal}</div>}
                                    </div>
                                    {session.note && <p className="mt-2 text-sm">{session.note}</p>}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>

            <section className={section === "profile" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                <h2 className="text-lg font-bold">Thông tin trung tâm</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">Thông tin liên hệ của trung tâm bạn đang đăng ký.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div><div className="text-xs text-[var(--muted)]">Tên trung tâm</div><div className="mt-1 font-semibold">{data.member.branch.name}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Số điện thoại</div><div className="mt-1 font-semibold">{data.member.branch.phone || "—"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Email</div><div className="mt-1 font-semibold">{data.member.branch.email || "—"}</div></div>
                    <div><div className="text-xs text-[var(--muted)]">Địa chỉ</div><div className="mt-1 font-semibold">{data.member.branch.address || "—"}</div></div>
                </div>
            </section>

            <section id="notifications" className={section === "notifications" ? "card scroll-mt-6 overflow-hidden" : "hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-6">
                    <div><h2 className="text-lg font-bold">Thông báo</h2><p className="mt-1 text-sm text-[var(--muted)]">Thông báo phê duyệt tài khoản, gia hạn và hoạt động của trung tâm.</p></div>
                    {unreadNotifications > 0 && <button className="btn btn-secondary" onClick={() => void markAllNotificationsRead()}>Đánh dấu tất cả đã đọc</button>}
                </div>
                <div className="divide-y divide-[var(--border)]">
                    {data.notifications.length === 0 ? (
                        <div className="p-6 text-sm text-[var(--muted)]">Chưa có thông báo.</div>
                    ) : data.notifications.map((item) => (
                        <div key={item.id} className={`flex items-start justify-between gap-4 p-5 ${item.isRead ? "" : "bg-[#f7f7ff]"}`}>
                            <div>
                                <div className="flex items-center gap-2 font-semibold">{!item.isRead && <span className="h-2 w-2 rounded-full bg-[#635bff]" />}{item.title}</div>
                                <p className="mt-1 text-sm text-[var(--muted)]">{item.message}</p>
                                <div className="mt-2 text-xs text-[var(--muted)]">{new Date(item.createdAt).toLocaleString("vi-VN")}</div>
                            </div>
                            {!item.isRead && <button className="btn btn-secondary shrink-0" onClick={() => void markNotificationRead(item.id)}><Check size={15} /> Đã đọc</button>}
                        </div>
                    ))}
                </div>
            </section>

            <div className={section === "check-ins" || section === "payments" ? "grid gap-4 lg:grid-cols-2" : "hidden"}>
                <section id="checkins" className={section === "check-ins" ? "card scroll-mt-6 overflow-hidden" : "hidden"}>
                    <div className="border-b border-[var(--border)] p-6"><h2 className="text-lg font-bold">Lịch sử check-in</h2><p className="mt-1 text-sm text-[var(--muted)]">{data.checkIns.length} lượt được API trả về.</p></div>
                    <div className="hidden overflow-x-auto sm:block"><table className="w-full text-sm"><thead><tr className="border-b border-[var(--border)] text-left"><th className="px-5 py-3">Thời gian</th><th className="px-5 py-3">Hình thức</th><th className="px-5 py-3">Trạng thái</th></tr></thead><tbody>
                        {data.checkIns.map((item) => <tr key={item.id} className="border-b border-[var(--border)] last:border-0"><td className="px-5 py-3">{new Date(item.checkedInAt).toLocaleString("vi-VN")}</td><td className="px-5 py-3">{item.method === "QR_CODE" ? "QR Code" : "Quầy lễ tân"}</td><td className="px-5 py-3"><span className={item.status === "VALID" ? "badge badge-success" : "badge badge-danger"}>{item.status === "VALID" ? "Hợp lệ" : item.status === "REJECTED" ? "Từ chối" : String(item.status ?? "Không rõ")}</span></td></tr>)}
                        {data.checkIns.length === 0 && <tr><td colSpan={3} className="px-5 py-8 text-center text-[var(--muted)]">Chưa có lịch sử check-in.</td></tr>}
                    </tbody></table></div>
                    <div className="space-y-2 p-3 sm:hidden">{data.checkIns.length === 0 ? <p className="py-5 text-center text-sm text-[var(--muted)]">Chưa có lịch sử check-in.</p> : data.checkIns.map((item) => <article key={item.id} className="rounded-xl border border-[var(--border)] p-3"><div className="font-semibold">{new Date(item.checkedInAt).toLocaleString("vi-VN")}</div><div className="mt-2 flex items-center justify-between gap-2 text-sm"><span className="text-[var(--muted)]">{item.method === "QR_CODE" ? "QR Code" : "Quầy lễ tân"}</span><span className={item.status === "VALID" ? "badge badge-success" : "badge badge-danger"}>{item.status === "VALID" ? "Hợp lệ" : item.status === "REJECTED" ? "Từ chối" : String(item.status ?? "Không rõ")}</span></div></article>)}</div>
                    
                </section>

                <section id="payments" className={section === "payments" ? "card scroll-mt-6 overflow-hidden" : "hidden"}>
                    <div className="border-b border-[var(--border)] p-6"><h2 className="text-lg font-bold">Lịch sử thanh toán</h2><p className="mt-1 text-sm text-[var(--muted)]">Xem chi tiết từng khoản và mở lại mã QR cho khoản chuyển khoản đang chờ.</p></div>
                    <div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b border-[var(--border)] text-left"><th className="px-5 py-3">Ngày</th><th className="px-5 py-3">Gói tập</th><th className="px-5 py-3">Mã thanh toán</th><th className="px-5 py-3">Số tiền</th><th className="px-5 py-3">Phương thức</th><th className="px-5 py-3">Trạng thái</th><th className="px-5 py-3">Thao tác</th></tr></thead><tbody>
                        {data.payments.map((item) => <tr key={item.id} className="border-b border-[var(--border)] last:border-0"><td className="px-5 py-3">{formatDate(item.paidAt ?? item.createdAt)}</td><td className="px-5 py-3">{item.packageName ?? item.membership?.package?.name ?? "Chưa xác định"}</td><td className="px-5 py-3 font-mono text-xs">{item.paymentCode ?? (item.method === "BANK_TRANSFER" ? "Chưa có mã" : "Không áp dụng")}</td><td className="px-5 py-3 font-medium">{formatMoney(item.amount)}</td><td className="px-5 py-3">{item.method === "BANK_TRANSFER" || item.method === "Chuyển khoản" ? "Chuyển khoản" : item.method === "CARD" || item.method === "Thẻ" ? "Thẻ" : "Tiền mặt"}</td><td className="px-5 py-3"><span className={item.status === "PAID" || item.status === "Đã thanh toán" ? "badge badge-success" : item.status === "PENDING" || item.status === "Chờ thanh toán" ? "badge badge-warning" : "badge badge-danger"}>{item.status === "PAID" || item.status === "Đã thanh toán" ? "Đã thanh toán" : item.status === "PENDING" || item.status === "Chờ thanh toán" ? "Chờ thanh toán" : item.status === "CANCELLED" || item.status === "Đã hủy" ? "Đã hủy" : String(item.status ?? "Không rõ")}</span></td><td className="px-5 py-3">{item.status === "PENDING" && item.method === "BANK_TRANSFER" ? <button className="btn btn-primary whitespace-nowrap" disabled={renewing} onClick={() => void openPaymentCheckout(item)}><CreditCard size={15} /> Xem mã QR / Thanh toán</button> : <span className="text-xs text-[var(--muted)]">Không có thao tác</span>}</td></tr>)}
                        {data.payments.length === 0 && <tr><td colSpan={7} className="px-5 py-8 text-center text-[var(--muted)]">Chưa có giao dịch.</td></tr>}
                    </tbody></table></div>
                    <div className="space-y-3 p-3 sm:hidden">{data.payments.length === 0 ? <p className="py-5 text-center text-sm text-[var(--muted)]">Chưa có giao dịch.</p> : data.payments.map((item) => <article key={item.id} className="rounded-xl border border-[var(--border)] p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-semibold">{item.packageName ?? item.membership?.package?.name ?? "Chưa xác định"}</div><div className="mt-1 text-xs text-[var(--muted)]">{formatDate(item.paidAt ?? item.createdAt)}</div></div><div className="shrink-0 text-right font-bold">{formatMoney(item.amount)}</div></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><div className="text-[var(--muted)]">Mã thanh toán</div><div className="mt-1 break-all font-mono">{item.paymentCode ?? (item.method === "BANK_TRANSFER" ? "Chưa có mã" : "Không áp dụng")}</div></div><div><div className="text-[var(--muted)]">Phương thức</div><div className="mt-1">{item.method === "BANK_TRANSFER" || item.method === "Chuyển khoản" ? "Chuyển khoản" : item.method === "CARD" || item.method === "Thẻ" ? "Thẻ" : "Tiền mặt"}</div></div></div><div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className={item.status === "PAID" || item.status === "Đã thanh toán" ? "badge badge-success" : item.status === "PENDING" || item.status === "Chờ thanh toán" ? "badge badge-warning" : "badge badge-danger"}>{item.status === "PAID" || item.status === "Đã thanh toán" ? "Đã thanh toán" : item.status === "PENDING" || item.status === "Chờ thanh toán" ? "Chờ thanh toán" : item.status === "CANCELLED" || item.status === "Đã hủy" ? "Đã hủy" : String(item.status ?? "Không rõ")}</span>{item.status === "PENDING" && item.method === "BANK_TRANSFER" && <button className="btn btn-primary" disabled={renewing} onClick={() => void openPaymentCheckout(item)}><CreditCard size={15} /> Thanh toán</button>}</div></article>)}</div>
                    
                </section>
            </div>

            <section id="ai-workout" className={section === "ai-workout" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Sparkles size={18} className="text-[#635bff]" /><h2 className="text-lg font-bold">Tạo AI Workout</h2></div><button type="button" onClick={() => setWorkoutFormCollapsed((value) => !value)} aria-expanded={!workoutFormCollapsed} className="text-xs font-semibold text-[#635bff]">{workoutFormCollapsed ? "Mở biểu mẫu" : "Thu gọn biểu mẫu"}</button></div>
                <p className="mt-1 text-sm text-[var(--muted)]">Tạo giáo án cá nhân hóa, lưu vào tài khoản và xem lại ở bên dưới.</p>
                {workoutNotice && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{workoutNotice}</p>}
                <form className={`${workoutFormCollapsed ? "hidden" : "mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4"}`} onSubmit={generateWorkout}>
                    <label className="text-sm font-semibold">Mục tiêu<select className="field mt-2" value={workoutForm.goal} onChange={(e) => setWorkoutForm({ ...workoutForm, goal: e.target.value })}><option>Tăng cơ</option><option>Giảm mỡ</option><option>Tăng sức mạnh</option><option>Cải thiện thể lực</option></select></label>
                    <label className="text-sm font-semibold">Trình độ<select className="field mt-2" value={workoutForm.level} onChange={(e) => setWorkoutForm({ ...workoutForm, level: e.target.value })}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
                    <label className="text-sm font-semibold">Buổi / tuần<input className="field mt-2" type="number" min={1} max={7} value={workoutForm.sessionsPerWeek} onChange={(e) => setWorkoutForm({ ...workoutForm, sessionsPerWeek: Number(e.target.value) })} /></label>
                    <label className="text-sm font-semibold">Phút / buổi<input className="field mt-2" type="number" min={20} max={180} value={workoutForm.durationMinutes} onChange={(e) => setWorkoutForm({ ...workoutForm, durationMinutes: Number(e.target.value) })} /></label>
                    <label className="text-sm font-semibold lg:col-span-2">Thiết bị<input className="field mt-2" value={workoutForm.equipment} onChange={(e) => setWorkoutForm({ ...workoutForm, equipment: e.target.value })} /></label>
                    <label className="text-sm font-semibold">Hạn chế / đau<textarea className="field mt-2 min-h-24" value={workoutForm.limitations} onChange={(e) => setWorkoutForm({ ...workoutForm, limitations: e.target.value })} placeholder="Ví dụ: đau gối, đau vai..." /></label>
                    <label className="text-sm font-semibold">Sở thích<textarea className="field mt-2 min-h-24" value={workoutForm.preferences} onChange={(e) => setWorkoutForm({ ...workoutForm, preferences: e.target.value })} placeholder="Ví dụ: thích tập máy..." /></label>
                    <div className="md:col-span-2 lg:col-span-4">
                        <button className="btn btn-primary" disabled={generatingWorkout}><Sparkles size={16} />{generatingWorkout ? "Đang phân tích và tạo giáo án..." : "Tạo giáo án"}</button>
                        {generatingWorkout && <p className="mt-2 text-xs text-[var(--muted)]">AI có thể cần một chút thời gian. Hệ thống sẽ tự thử lại nếu nhà cung cấp tạm thời quá tải.</p>}
                    </div>
                </form>
            </section>

            <section id="schedule" className={section === "schedule" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><h2 className="text-lg font-bold">AI Workout & lịch tập đã lưu</h2><p className="mt-1 text-sm text-[var(--muted)]">Các kế hoạch được lưu trực tiếp trong PostgreSQL.</p></div>
                    {data.workoutPlans.length > 0 && <button className="btn btn-secondary" onClick={() => window.print()}>In lịch tập</button>}
                </div>
                <div className="mt-5 rounded-xl border border-[var(--border)] p-4">
                    <h3 className="font-semibold">Lịch buổi tập với PT</h3>
                    <div className="mt-3 space-y-2">
                        {data.trainerSessions.length === 0 ? <p className="text-sm text-[var(--muted)]">Chưa có lịch buổi tập PT.</p> : data.trainerSessions.map((session) => <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--surface-subtle)] p-3"><div><div className="font-medium">{session.title}</div><div className="mt-1 text-xs text-[var(--muted)]">{new Date(session.scheduledStart).toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" })} · PT: {session.trainer?.fullName || "—"}</div></div><span className={`badge ${session.status === "SCHEDULED" ? "badge-warning" : session.status === "COMPLETED" ? "badge-success" : "badge-neutral"}`}>{session.status === "SCHEDULED" ? "Đã lên lịch" : session.status === "COMPLETED" ? "Đã hoàn thành" : session.status === "NO_SHOW" ? "Vắng mặt" : "Đã hủy"}</span></div>)}
                    </div>
                </div>
                <div className="mt-5 space-y-4">
                    {data.workoutPlans.length === 0 ? <p className="text-sm text-[var(--muted)]">Chưa có kế hoạch tập luyện.</p> : data.workoutPlans.map((plan) => (
                        <div key={plan.id} className="rounded-xl border border-[var(--border)] p-4 sm:p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div><div className="font-semibold">{plan.goal}</div><div className="mt-1 text-sm text-[var(--muted)]">{plan.sessionsPerWeek} buổi/tuần · {plan.durationMinutes} phút/buổi · {plan.level}</div></div>
                                <div className="flex items-center gap-3"><span className="text-xs text-[var(--muted)]">{formatDate(plan.createdAt)}</span><button type="button" className="btn btn-secondary" aria-expanded={expandedWorkoutPlans.includes(plan.id)} onClick={() => setExpandedWorkoutPlans((current) => current.includes(plan.id) ? current.filter((id) => id !== plan.id) : [...current, plan.id])}>{expandedWorkoutPlans.includes(plan.id) ? "Thu gọn" : "Xem giáo án"}</button></div>
                            </div>
                            {expandedWorkoutPlans.includes(plan.id) && <><div className="mt-4 grid gap-3 md:grid-cols-2">{plan.days.map((day: any) => <div key={day.id} className="rounded-lg bg-[var(--surface-subtle)] p-4"><div className="font-semibold">{day.dayName}: {day.title}</div><div className="mt-1 text-xs text-[var(--muted)]">{day.focus}</div><ul className="mt-3 space-y-2 text-sm">{day.exercises.map((item: any) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2"><span>{item.exercise?.name} · {item.sets ?? 0} set · {item.reps ? item.reps + " reps" : item.durationMinutes + " phút"} · nghỉ {item.restSeconds ?? 0}s</span><button type="button" className="text-xs font-semibold text-indigo-600 hover:underline" onClick={() => item.exercise && setSelectedExercise({ ...item.exercise, equipment: item.exercise.equipment ?? "", description: item.exercise.description ?? "" })}>Xem hướng dẫn</button></li>)}</ul></div>)}</div>{plan.notes && <div className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{plan.notes}</div>}</>}
                        </div>
                    ))}
                </div>
            </section>

            <section id="exercises" className={section === "exercises" ? "card scroll-mt-6 p-4 sm:p-6" : "hidden"}>
                <div className="mb-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div><div className="flex items-center gap-2"><Dumbbell size={18} /><h2 className="text-lg font-bold">Kho bài tập</h2></div><p className="mt-1 text-sm text-[var(--muted)]">Lọc theo nhóm cơ, trình độ và thiết bị để tìm bài phù hợp. Có {filteredExercises.length}/{data.exercises.length} bài tập phù hợp.</p></div>
                        {hasExerciseFilters && <button type="button" onClick={resetExerciseFilters} className="text-sm font-semibold text-indigo-600 transition hover:text-indigo-800">Xóa bộ lọc</button>}
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="text-xs font-semibold text-[var(--muted)]">Nhóm cơ
                            <select className="field mt-1" value={exerciseMuscleFilter} onChange={(e) => setExerciseMuscleFilter(e.target.value)}>
                                <option value="all">Tất cả nhóm cơ</option>
                                {exerciseFilterOptions.muscles.map((value) => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-[var(--muted)]">Trình độ
                            <select className="field mt-1" value={exerciseLevelFilter} onChange={(e) => setExerciseLevelFilter(e.target.value)}>
                                <option value="all">Tất cả trình độ</option>
                                {exerciseFilterOptions.levels.map((value) => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-[var(--muted)]">Thiết bị
                            <select className="field mt-1" value={exerciseEquipmentFilter} onChange={(e) => setExerciseEquipmentFilter(e.target.value)}>
                                <option value="all">Tất cả thiết bị</option>
                                {exerciseFilterOptions.equipment.map((value) => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-[var(--muted)]">Tìm theo tên (không bắt buộc)
                            <input className="field mt-1" value={exerciseSearch} onChange={(e) => setExerciseSearch(e.target.value)} placeholder="Nhập tên nếu đã biết..." />
                        </label>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    {filteredExercises.map((exercise) => {
                        const cover = exercise.media?.find((media: any) => media.type === "IMAGE" && (media.rightsStatus === "DECLARED" || media.rightsStatus === "VERIFIED"));
                        return <button type="button" key={exercise.id} onClick={() => setSelectedExercise(exercise)} className="overflow-hidden rounded-xl border border-[var(--border)] p-0 text-left transition hover:border-indigo-300 hover:shadow-sm">
                        {cover ? <img src={cover.url} alt={exercise.name} loading="lazy" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center bg-[var(--surface-subtle)] text-sm text-[var(--muted)]"><Dumbbell size={24} /></div>}
                        <div className="p-4"><div className="font-semibold">{exercise.name}</div><div className="mt-1 text-xs text-[var(--muted)]">{exercise.muscle} · {exercise.level}</div><div className="mt-2 text-xs text-[var(--muted)]">{exercise.equipment ?? "Không yêu cầu thiết bị"}</div>{exercise.description && <p className="mt-2 line-clamp-3 text-xs text-[var(--muted)]">{exercise.description}</p>}<span className="mt-3 inline-flex text-xs font-semibold text-indigo-600">Xem hướng dẫn →</span></div>
                    </button>;
                    })}
                    {filteredExercises.length === 0 && <p className="text-sm text-[var(--muted)]">Không tìm thấy bài tập.</p>}
                </div>
                <p className="mt-4 text-right text-[11px] text-[var(--muted)]">
                    Exercise data by{" "}
                    <a href="https://repdb.co" target="_blank" rel="nofollow noreferrer" className="font-semibold underline underline-offset-2">
                        RepDB (repdb.co)
                    </a>
                </p>
            </section>

            {editingProfile && (
                <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
                    <form className="card w-full max-w-lg p-6" onSubmit={saveProfile}>
                        <div className="mb-5 flex items-center justify-between">
                            <h2 className="text-xl font-bold">Chỉnh sửa thông tin cá nhân</h2>
                            <button type="button" onClick={() => setEditingProfile(false)}><X size={20} /></button>
                        </div>
                        <div className="space-y-4">
                            <label className="block text-sm font-semibold">Họ và tên<input className="field mt-2" name="fullName" defaultValue={data.member.fullName} required /></label>
                            <label className="block text-sm font-semibold">Số điện thoại<input className="field mt-2" name="phone" defaultValue={data.member.phone} required /></label>
                            <label className="block text-sm font-semibold">Email<input className="field mt-2" type="email" name="email" defaultValue={data.member.email ?? ""} /></label>
                            <label className="block text-sm font-semibold">Ngày sinh<input className="field mt-2" type="date" name="dateOfBirth" defaultValue={data.member.dateOfBirth ? data.member.dateOfBirth.slice(0, 10) : ""} /></label>
                            <label className="block text-sm font-semibold">Địa chỉ<textarea className="field mt-2 min-h-24" name="address" defaultValue={data.member.address ?? ""} /></label>
                            <label className="flex items-start gap-3 rounded-xl border border-[var(--border)] p-3 text-sm">
                                <input type="checkbox" name="smsNotificationConsent" defaultChecked={data.member.smsNotificationConsent} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
                                <span><span className="font-semibold">Đồng ý nhận SMS nhắc gói tập sắp hết hạn</span><span className="mt-1 block text-xs font-normal text-[var(--muted)]">Chỉ gửi tin nhắn chăm sóc liên quan đến gói tập. Bạn có thể bỏ chọn bất cứ lúc nào.</span></span>
                            </label>
                            <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setEditingProfile(false)}>Hủy</button><button className="btn btn-primary" disabled={savingProfile}>{savingProfile ? "Đang lưu..." : "Lưu thay đổi"}</button></div>
                        </div>
                    </form>
                </div>
            )}
            {selectedExercise && <ExerciseDetailDialog exercise={selectedExercise} onClose={() => setSelectedExercise(null)} />}

            {renewal && (
                <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
                    <div className="card w-full max-w-md p-6">
                        <h2 className="text-xl font-bold">{renewal.title ?? "Thanh toán gia hạn"}</h2>
                        <p className="mt-2 text-sm text-[var(--muted)]">{renewal.message}</p>
                        <div className="mt-5 rounded-xl bg-[var(--surface-subtle)] p-4 text-sm"><div className="flex justify-between"><span>Gói</span><strong>{renewal.packageName}</strong></div><div className="mt-2 flex justify-between"><span>Số tiền</span><strong>{formatMoney(renewal.amount)}</strong></div>{renewal.expiresAt && <div className="mt-2 flex justify-between"><span>Hạn thanh toán</span><strong>{new Date(renewal.expiresAt).toLocaleTimeString("vi-VN")}</strong></div>}</div>
                        {renewal.qrUrl && <img src={renewal.qrUrl} alt="QR thanh toán gia hạn" className="mx-auto mt-5 h-56 w-56 rounded-xl border p-2" />}
                        {renewal.accountNo && <div className="mt-4 text-center text-sm"><div className="font-semibold">{renewal.bankId} · {renewal.accountNo}</div><div className="mt-1 text-[var(--muted)]">{renewal.accountName}</div><div className="mt-1 text-xs text-[var(--muted)]">Nội dung: {renewal.addInfo}</div></div>}
                        {renewal.status !== "PAID" && <button className="btn btn-primary mt-5 w-full" disabled={checkingRenewal} onClick={() => void checkRenewalPayment()}>{checkingRenewal ? "Đang kiểm tra SePay..." : "Tôi đã chuyển khoản – Kiểm tra thanh toán"}</button>}
                        {renewal.status === "PAID" && <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">Đã nhận thanh toán. Gói tập đã được gia hạn.</div>}
                        <button className="btn btn-secondary mt-3 w-full" onClick={() => setRenewal(null)}>Đóng</button>
                    </div>
                </div>
            )}
        </div>
    );
}
