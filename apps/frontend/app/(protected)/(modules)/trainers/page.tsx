"use client";

import { FormEvent, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Pencil, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

type Trainer = {
    id: string;
    name: string;
    email: string;
    phone: string;
    specialty: string;
    bio: string;
    hourlyRate: string;
    status: "Đang hoạt động" | "Tạm nghỉ";
};

const emptyForm = { name: "", email: "", phone: "", specialty: "", bio: "", hourlyRate: "" };
const emptySession = { trainerId: "", memberId: "", title: "Buổi tập PT", scheduledStart: "", scheduledEnd: "", note: "" };

export default function TrainersPage() {
    const [trainers, setTrainers] = useState<Trainer[]>([]);
    const [query, setQuery] = useState("");
    const [editing, setEditing] = useState<Trainer | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [members, setMembers] = useState<{ id: string; name: string; memberCode: string; status: string }[]>([]);
    const [assignments, setAssignments] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);
    const [assignmentTrainer, setAssignmentTrainer] = useState<Trainer | null>(null);
    const [assignmentMemberId, setAssignmentMemberId] = useState("");
    const [assignmentNote, setAssignmentNote] = useState("");
    const [sessionForm, setSessionForm] = useState(emptySession);
    const [savingAssignment, setSavingAssignment] = useState(false);
    const [savingSession, setSavingSession] = useState(false);

    async function loadTrainers() {
        setLoading(true);
        setError("");
        try {
            const response = await fetch("/api/trainers", { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể tải danh sách Trainer.");
            setTrainers(result.data);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể tải dữ liệu.");
        } finally {
            setLoading(false);
        }
    }

    async function loadRelations() {
        try {
            const [memberResponse, assignmentResponse, sessionResponse] = await Promise.all([
                fetch("/api/members", { cache: "no-store" }),
                fetch("/api/trainers/assignments", { cache: "no-store" }),
                fetch("/api/trainers/sessions", { cache: "no-store" }),
            ]);
            const [memberResult, assignmentResult, sessionResult] = await Promise.all([
                memberResponse.json(), assignmentResponse.json(), sessionResponse.json(),
            ]);
            if (!memberResponse.ok) throw new Error(memberResult.message || "Không thể tải hội viên.");
            if (!assignmentResponse.ok) throw new Error(assignmentResult.message || "Không thể tải phân công PT.");
            if (!sessionResponse.ok) throw new Error(sessionResult.message || "Không thể tải lịch buổi tập.");
            setMembers(memberResult.data ?? []);
            setAssignments(assignmentResult.data ?? []);
            setSessions(sessionResult.data ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể tải dữ liệu phân công và lịch PT.");
        }
    }

    useEffect(() => {
        void loadTrainers();
        void loadRelations();
    }, []);

    async function assignTrainer(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!assignmentTrainer || !assignmentMemberId) return;
        setSavingAssignment(true);
        setError("");
        try {
            const response = await fetch("/api/trainers/assignments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ trainerId: assignmentTrainer.id, memberId: assignmentMemberId, note: assignmentNote }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể phân công PT.");
            setAssignmentTrainer(null);
            setAssignmentMemberId("");
            setAssignmentNote("");
            await loadRelations();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể phân công PT.");
        } finally {
            setSavingAssignment(false);
        }
    }

    async function endAssignment(id: string) {
        if (!window.confirm("Kết thúc phân công PT này? Các buổi tập sắp tới của phân công sẽ được hủy và giữ lại lịch sử.")) return;
        try {
            const response = await fetch("/api/trainers/assignments", {
                method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể kết thúc phân công.");
            await loadRelations();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể kết thúc phân công.");
        }
    }

    async function createSession(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSavingSession(true);
        setError("");
        try {
            const response = await fetch("/api/trainers/sessions", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...sessionForm,
                    scheduledStart: new Date(sessionForm.scheduledStart).toISOString(),
                    scheduledEnd: new Date(sessionForm.scheduledEnd).toISOString(),
                }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể tạo lịch buổi tập.");
            setSessionForm(emptySession);
            await loadRelations();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể tạo lịch buổi tập.");
        } finally {
            setSavingSession(false);
        }
    }

    async function updateSessionStatus(id: string, status: "COMPLETED" | "CANCELLED" | "NO_SHOW") {
        try {
            const response = await fetch("/api/trainers/sessions", {
                method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể cập nhật buổi tập.");
            await loadRelations();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể cập nhật buổi tập.");
        }
    }

    function openCreate() {
        setEditing(null);
        setForm(emptyForm);
        setError("");
        setOpen(true);
    }

    function openEdit(trainer: Trainer) {
        setEditing(trainer);
        setForm({
            name: trainer.name,
            email: trainer.email,
            phone: trainer.phone,
            specialty: trainer.specialty,
            bio: trainer.bio,
            hourlyRate: trainer.hourlyRate,
        });
        setError("");
        setOpen(true);
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setError("");

        try {
            const response = await fetch("/api/trainers", {
                method: editing ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                    editing ? { id: editing.id, ...form, status: editing.status } : form,
                ),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể lưu Trainer.");
            setOpen(false);
            await loadTrainers();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể lưu dữ liệu.");
        } finally {
            setSaving(false);
        }
    }

    async function remove(id: string) {
        if (
            !window.confirm(
                "Trainer này sẽ được chuyển sang trạng thái Tạm nghỉ. Bạn có chắc không?",
            )
        )
            return;
        setError("");
        try {
            const response = await fetch("/api/trainers", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể cập nhật Trainer.");
            await loadTrainers();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể cập nhật dữ liệu.");
        }
    }

    const filtered = trainers.filter((trainer) =>
        [trainer.name, trainer.email, trainer.phone, trainer.specialty].some((value) =>
            value.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    );

    return (
        <>
            <PageTitle
                title="PT / Trainer"
                description="Quản lý huấn luyện viên trực tiếp trên PostgreSQL."
                action={
                    <button className="btn btn-primary" onClick={openCreate}>
                        <Plus size={17} />
                        Thêm Trainer
                    </button>
                }
            />

            <div className="px-5 pb-8 md:px-8">
                {error && (
                    <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}
                <section className="card overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 sm:max-w-md">
                            <Search size={17} className="text-[var(--subtle)]" />
                            <input
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                className="w-full bg-transparent text-sm outline-none"
                                placeholder="Tìm Trainer..."
                            />
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                            {filtered.length} / {trainers.length} Trainer trong DB
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        {loading ? (
                            <div className="p-12 text-center text-sm text-[var(--muted)]">
                                Đang tải dữ liệu từ PostgreSQL...
                            </div>
                        ) : (
                            <table className="w-full min-w-[900px] text-left text-sm">
                                <thead className="bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--muted)]">
                                    <tr>
                                        <th className="px-5 py-3">Họ và tên</th>
                                        <th>Email</th>
                                        <th>Số điện thoại</th>
                                        <th>Chuyên môn</th>
                                        <th>Phí PT / giờ</th>
                                        <th>Trạng thái</th>
                                        <th className="px-5 py-3 text-right">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map((trainer) => (
                                        <tr className="table-row" key={trainer.id}>
                                            <td className="px-5 py-3 font-semibold">
                                                {trainer.name}
                                            </td>
                                            <td>{trainer.email}</td>
                                            <td>{trainer.phone}</td>
                                            <td>{trainer.specialty || "—"}</td>
                                            <td>{trainer.hourlyRate ? Number(trainer.hourlyRate).toLocaleString("vi-VN") + " đ" : "Chưa thiết lập"}</td>
                                            <td>
                                                <span
                                                    className={`badge ${trainer.status === "Đang hoạt động" ? "badge-success" : "badge-neutral"}`}
                                                >
                                                    {trainer.status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3">
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        aria-label="Phân công hội viên"
                                                        title="Phân công hội viên"
                                                        className="btn btn-secondary !p-2"
                                                        disabled={trainer.status !== "Đang hoạt động"}
                                                        onClick={() => { setAssignmentTrainer(trainer); setAssignmentMemberId(""); setAssignmentNote(""); }}
                                                    >
                                                        <UserPlus size={15} />
                                                    </button>
                                                    <button
                                                        aria-label="Sửa"
                                                        className="btn btn-secondary !p-2"
                                                        onClick={() => openEdit(trainer)}
                                                    >
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button
                                                        aria-label="Tạm nghỉ"
                                                        className="btn btn-danger !p-2"
                                                        onClick={() => remove(trainer.id)}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {!loading && filtered.length === 0 && (
                            <div className="p-12 text-center text-sm text-[var(--muted)]">
                                Chưa có Trainer trong PostgreSQL.
                            </div>
                        )}
                    </div>
                </section>

                <section className="card mt-5 overflow-hidden">
                    <div className="border-b border-[var(--border)] p-4">
                        <h2 className="font-semibold">Phân công PT – Hội viên</h2>
                        <p className="mt-1 text-sm text-[var(--muted)]">Mỗi hội viên chỉ có một PT phụ trách tại một thời điểm. Lịch sử phân công cũ được giữ lại.</p>
                    </div>
                    {assignments.length === 0 ? <p className="p-5 text-sm text-[var(--muted)]">Chưa có phân công PT.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[var(--surface-subtle)] text-xs text-[var(--muted)]"><tr><th className="px-4 py-3">Hội viên</th><th>PT phụ trách</th><th>Ngày bắt đầu</th><th>Trạng thái</th><th className="text-right px-4">Thao tác</th></tr></thead><tbody>{assignments.map((item) => <tr key={item.id} className="table-row"><td className="px-4 py-3"><div className="font-semibold">{item.member?.fullName}</div><div className="text-xs text-[var(--muted)]">{item.member?.memberCode}</div></td><td>{item.trainer?.fullName}</td><td>{new Date(item.startedAt).toLocaleDateString("vi-VN")}</td><td><span className={`badge ${item.status === "ACTIVE" ? "badge-success" : "badge-neutral"}`}>{item.status === "ACTIVE" ? "Đang phụ trách" : item.status === "ENDED" ? "Đã kết thúc" : "Đã hủy"}</span></td><td className="px-4 text-right">{item.status === "ACTIVE" && <button className="btn btn-secondary text-xs" onClick={() => void endAssignment(item.id)}>Kết thúc</button>}</td></tr>)}</tbody></table></div>}
                </section>

                <section className="card mt-5 p-4 sm:p-5">
                    <div className="flex items-center gap-2"><CalendarDays size={18} /><h2 className="font-semibold">Lên lịch buổi tập PT</h2></div>
                    <p className="mt-1 text-sm text-[var(--muted)]">Chỉ lên lịch cho hội viên đang được phân công với PT đã chọn. Hệ thống từ chối lịch trùng giờ.</p>
                    <form onSubmit={createSession} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="text-sm font-medium">PT<select required className="field mt-1" value={sessionForm.trainerId} onChange={(e) => setSessionForm({ ...sessionForm, trainerId: e.target.value, memberId: "" })}><option value="">Chọn PT</option>{trainers.filter((item) => item.status === "Đang hoạt động").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                        <label className="text-sm font-medium">Hội viên<select required className="field mt-1" value={sessionForm.memberId} onChange={(e) => setSessionForm({ ...sessionForm, memberId: e.target.value })}><option value="">Chọn hội viên đã được phân công</option>{assignments.filter((item) => item.status === "ACTIVE" && (!sessionForm.trainerId || item.trainerId === sessionForm.trainerId)).map((item) => <option key={item.memberId} value={item.memberId}>{item.member?.fullName} ({item.member?.memberCode})</option>)}</select></label>
                        <label className="text-sm font-medium">Tên buổi tập<input required className="field mt-1" value={sessionForm.title} onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })} /></label>
                        <label className="text-sm font-medium">Bắt đầu<input required type="datetime-local" className="field mt-1" value={sessionForm.scheduledStart} onChange={(e) => setSessionForm({ ...sessionForm, scheduledStart: e.target.value })} /></label>
                        <label className="text-sm font-medium">Kết thúc<input required type="datetime-local" className="field mt-1" value={sessionForm.scheduledEnd} onChange={(e) => setSessionForm({ ...sessionForm, scheduledEnd: e.target.value })} /></label>
                        <label className="text-sm font-medium">Ghi chú<input className="field mt-1" value={sessionForm.note} onChange={(e) => setSessionForm({ ...sessionForm, note: e.target.value })} /></label>
                        <div className="sm:col-span-2 lg:col-span-3 flex justify-end"><button disabled={savingSession} className="btn btn-primary" type="submit">{savingSession ? "Đang lưu lịch..." : "Tạo lịch buổi tập"}</button></div>
                    </form>
                </section>

                <section className="card mt-5 overflow-hidden">
                    <div className="border-b border-[var(--border)] p-4"><h2 className="font-semibold">Lịch sử buổi tập</h2><p className="mt-1 text-sm text-[var(--muted)]">Theo dõi lịch đã lên, hoàn thành, hủy hoặc hội viên vắng mặt.</p></div>
                    {sessions.length === 0 ? <p className="p-5 text-sm text-[var(--muted)]">Chưa có buổi tập PT.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[var(--surface-subtle)] text-xs text-[var(--muted)]"><tr><th className="px-4 py-3">Thời gian</th><th>Hội viên</th><th>PT</th><th>Buổi tập</th><th>Trạng thái</th><th className="px-4">Cập nhật</th></tr></thead><tbody>{sessions.map((item) => <tr key={item.id} className="table-row"><td className="px-4 py-3">{new Date(item.scheduledStart).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}<div className="text-xs text-[var(--muted)]">đến {new Date(item.scheduledEnd).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</div></td><td>{item.member?.fullName}</td><td>{item.trainer?.fullName}</td><td>{item.title}</td><td>{item.status === "SCHEDULED" ? "Đã lên lịch" : item.status === "COMPLETED" ? "Hoàn thành" : item.status === "NO_SHOW" ? "Vắng mặt" : "Đã hủy"}</td><td className="px-4">{item.status === "SCHEDULED" && <div className="flex gap-1"><button title="Hoàn thành" className="btn btn-secondary !p-2" onClick={() => void updateSessionStatus(item.id, "COMPLETED")}><CheckCircle2 size={15} /></button><button className="btn btn-secondary text-xs" onClick={() => void updateSessionStatus(item.id, "NO_SHOW")}>Vắng</button><button className="btn btn-danger text-xs" onClick={() => void updateSessionStatus(item.id, "CANCELLED")}>Hủy</button></div>}</td></tr>)}</tbody></table></div>}
                </section>
            </div>

            {assignmentTrainer && (
                <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" onMouseDown={(event) => event.target === event.currentTarget && setAssignmentTrainer(null)}>
                    <form onSubmit={assignTrainer} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-bold">Phân công PT</h2><p className="mt-1 text-sm text-[var(--muted)]">PT: {assignmentTrainer.name}</p></div><button type="button" className="btn btn-secondary !p-2" onClick={() => setAssignmentTrainer(null)}><X size={17} /></button></div>
                        <label className="block text-sm font-medium">Hội viên<select required className="field mt-2" value={assignmentMemberId} onChange={(e) => setAssignmentMemberId(e.target.value)}><option value="">Chọn hội viên</option>{members.filter((item) => item.status === "Đang hoạt động").map((item) => <option key={item.id} value={item.id}>{item.name} ({item.memberCode})</option>)}</select></label>
                        <label className="mt-4 block text-sm font-medium">Ghi chú phân công<textarea className="field mt-2 min-h-24" value={assignmentNote} onChange={(e) => setAssignmentNote(e.target.value)} placeholder="Mục tiêu tập luyện, lưu ý hoặc phạm vi hỗ trợ..." /></label>
                        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setAssignmentTrainer(null)}>Hủy</button><button disabled={savingAssignment} className="btn btn-primary">{savingAssignment ? "Đang phân công..." : "Xác nhận phân công"}</button></div>
                    </form>
                </div>
            )}

            {open && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"
                    onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
                >
                    <form
                        onSubmit={save}
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
                    >
                        <div className="mb-6 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-bold">
                                    {editing ? "Sửa Trainer" : "Thêm Trainer"}
                                </h2>
                                <p className="mt-1 text-xs text-[var(--muted)]">
                                    {editing
                                        ? "Thay đổi sẽ được cập nhật vào PostgreSQL."
                                        : "PT mới sẽ được lưu trực tiếp vào PostgreSQL."}
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary !p-2"
                                onClick={() => setOpen(false)}
                            >
                                <X size={17} />
                            </button>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {(
                                [
                                    ["name", "Họ và tên"],
                                    ["email", "Email"],
                                    ["phone", "Số điện thoại"],
                                    ["specialty", "Chuyên môn"],
                                    ["bio", "Kinh nghiệm"],
                                    ["hourlyRate", "Phí PT / giờ"],
                                ] as const
                            ).map(([key, label]) => (
                                <label key={key} className="text-sm font-semibold">
                                    {label}
                                    {key === "bio" ? (
                                        <textarea
                                            name={key}
                                            value={form[key]}
                                            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                                            className="field mt-2 min-h-24"
                                        />
                                    ) : (
                                        <input
                                            required={key === "name" || key === "phone"}
                                            name={key}
                                            type={key === "hourlyRate" ? "number" : "text"}
                                            min={key === "hourlyRate" ? "0" : undefined}
                                            step={key === "hourlyRate" ? "1000" : undefined}
                                            value={form[key]}
                                            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                                            className="field mt-2"
                                        />
                                    )}
                                </label>
                            ))}
                        </div>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setOpen(false)}
                            >
                                Hủy
                            </button>
                            <button disabled={saving} className="btn btn-primary" type="submit">
                                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo Trainer"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </>
    );
}
