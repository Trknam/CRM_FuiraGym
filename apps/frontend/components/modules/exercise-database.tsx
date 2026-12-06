"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    Eye,
    Filter,
    Pencil,
    Plus,
    Search,
    SlidersHorizontal,
    Trash2,
    X,
} from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { ExerciseDetailDialog, type ExerciseDetail, type ExerciseMediaItem } from "@/components/modules/exercise-detail-dialog";
import { useAuth } from "@/components/auth/auth-context";

type Exercise = ExerciseDetail;

const PAGE_SIZE = 20;
const LEVELS = ["Tất cả trình độ", "Beginner", "Intermediate", "Advanced"];
const SORTS = ["Tên A → Z", "Tên Z → A", "Trình độ", "Nhóm cơ"];

const normalize = (value: unknown) =>
    String(value ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");

export function ExerciseDatabase() {
    const { can } = useAuth();
    const [items, setItems] = useState<Exercise[]>([]);
    const [query, setQuery] = useState("");
    const [muscle, setMuscle] = useState("Tất cả nhóm cơ");
    const [level, setLevel] = useState(LEVELS[0]);
    const [equipment, setEquipment] = useState("Tất cả thiết bị");
    const [sort, setSort] = useState(SORTS[0]);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState<Exercise | null>(null);
    const [open, setOpen] = useState(false);
    const [showFilters, setShowFilters] = useState(true);
    const [viewing, setViewing] = useState<Exercise | null>(null);
    const [mediaEditing, setMediaEditing] = useState<{ exerciseId: string; media: ExerciseMediaItem; exerciseName: string } | null>(null);

    async function loadItems() {
        setLoading(true);
        setError("");
        try {
            const response = await fetch("/api/exercises", { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể tải kho bài tập.");
            setItems(result.data ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể tải kho bài tập.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void loadItems();
    }, []);
    useEffect(() => {
        setPage(1);
    }, [query, muscle, level, equipment, sort]);

    const muscles = useMemo(() => {
        const values = new Set(
            items.flatMap((item) =>
                item.muscle
                    .split(/[,;/]+/)
                    .map((value) => value.trim())
                    .filter(Boolean),
            ),
        );
        return ["Tất cả nhóm cơ", ...Array.from(values).sort((a, b) => a.localeCompare(b, "vi"))];
    }, [items]);

    const equipments = useMemo(() => {
        const values = new Set(
            items.flatMap((item) =>
                item.equipment
                    .split(/[,;/]+/)
                    .map((value) => value.trim())
                    .filter(Boolean),
            ),
        );
        return ["Tất cả thiết bị", ...Array.from(values).sort((a, b) => a.localeCompare(b, "vi"))];
    }, [items]);

    const filtered = useMemo(() => {
        const q = normalize(query.trim());
        const result = items.filter((item) => {
            const searchable = normalize(
                `${item.name} ${item.muscle} ${item.equipment} ${item.level} ${item.description}`,
            );
            const matchesQuery = !q || searchable.includes(q);
            const matchesMuscle =
                muscle === "Tất cả nhóm cơ" || normalize(item.muscle).includes(normalize(muscle));
            const matchesLevel = level === "Tất cả trình độ" || item.level === level;
            const matchesEquipment =
                equipment === "Tất cả thiết bị" ||
                normalize(item.equipment).includes(normalize(equipment));
            return matchesQuery && matchesMuscle && matchesLevel && matchesEquipment;
        });

        return result.sort((a, b) => {
            if (sort === "Tên Z → A") return b.name.localeCompare(a.name, "vi");
            if (sort === "Trình độ")
                return a.level.localeCompare(b.level) || a.name.localeCompare(b.name, "vi");
            if (sort === "Nhóm cơ")
                return a.muscle.localeCompare(b.muscle, "vi") || a.name.localeCompare(b.name, "vi");
            return a.name.localeCompare(b.name, "vi");
        });
    }, [items, query, muscle, level, equipment, sort]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    const stats = useMemo(
        () => ({
            total: items.length,
            beginner: items.filter((x) => x.level === "Beginner").length,
            intermediate: items.filter((x) => x.level === "Intermediate").length,
            muscleGroups: muscles.length - 1,
        }),
        [items, muscles.length],
    );

    const openCreate = () => {
        setEditing(null);
        setError("");
        setOpen(true);
    };
    const openEdit = (item: Exercise) => {
        setEditing(item);
        setError("");
        setOpen(true);
    };

    async function remove(id: string) {
        if (!window.confirm("Bạn có chắc muốn xóa bài tập này khỏi Exercise Database?")) return;
        try {
            const response = await fetch("/api/exercises", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể xóa bài tập.");
            setItems((current) => current.filter((item) => item.id !== id));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể xóa bài tập.");
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setError("");
        const form = new FormData(event.currentTarget);
        const values = {
            name: String(form.get("name") ?? "").trim(),
            muscle: String(form.get("muscle") ?? "").trim(),
            equipment: String(form.get("equipment") ?? "").trim(),
            level: String(form.get("level") ?? "Beginner"),
            description: String(form.get("description") ?? "").trim(),
            instructions: String(form.get("instructions") ?? "").trim(),
            safetyNotes: String(form.get("safetyNotes") ?? "").trim(),
        };
        let savedExercise: Exercise | null = null;
        try {
            const response = await fetch("/api/exercises", {
                method: editing ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editing ? { id: editing.id, ...values } : values),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể lưu bài tập.");
            let saved = result.data as Exercise;
            savedExercise = saved;
            if (!editing) setEditing(saved);
            const mediaFiles = form.getAll("mediaFiles").filter((value): value is File => value instanceof File && value.size > 0);
            if (mediaFiles.length) {
                if (form.get("rightsConfirmed") !== "on") {
                    throw new Error("Hãy xác nhận phòng gym sở hữu hoặc có quyền sử dụng các tệp đã chọn.");
                }
                const mediaForm = new FormData();
                mediaFiles.forEach((file) => mediaForm.append("files", file));
                mediaForm.append("rightsConfirmed", "true");
                const uploadResponse = await fetch(`/api/exercises/${saved.id}/media`, { method: "POST", body: mediaForm });
                const uploadResult = await uploadResponse.json();
                if (!uploadResponse.ok) throw new Error(uploadResult.message || "Không thể tải ảnh/video lên.");
                saved = { ...saved, media: uploadResult.data ?? [] };
                savedExercise = saved;
            }
            const externalUrl = String(form.get("externalUrl") ?? "").trim();
            if (externalUrl) {
                const externalPayload = {
                    type: String(form.get("externalType") ?? "VIDEO"),
                    url: externalUrl,
                    sourceName: String(form.get("externalSourceName") ?? "").trim(),
                    sourceUrl: String(form.get("externalSourceUrl") ?? "").trim(),
                    licenseName: String(form.get("externalLicenseName") ?? "").trim(),
                    licenseUrl: String(form.get("externalLicenseUrl") ?? "").trim(),
                    attribution: String(form.get("externalAttribution") ?? "").trim(),
                };
                if (!externalPayload.sourceName || !externalPayload.licenseName || !externalPayload.licenseUrl) {
                    throw new Error("Media bên ngoài cần có tên nguồn, tên giấy phép và đường dẫn giấy phép.");
                }
                const externalResponse = await fetch(`/api/exercises/${saved.id}/media/external`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(externalPayload),
                });
                const externalResult = await externalResponse.json();
                if (!externalResponse.ok) throw new Error(externalResult.message || "Không thể thêm media bên ngoài.");
                saved = { ...saved, media: [...(saved.media ?? []), externalResult.data] };
                savedExercise = saved;
            }
            setItems((current) =>
                editing
                    ? current.map((item) => (item.id === editing.id ? saved : item))
                    : [saved, ...current],
            );
            setOpen(false);
            setPage(1);
        } catch (err) {
            if (savedExercise) {
                const recovered = savedExercise;
                setEditing(recovered);
                setItems((current) => current.some((item) => item.id === recovered.id)
                    ? current.map((item) => item.id === recovered.id ? recovered : item)
                    : [recovered, ...current]);
            }
            setError(err instanceof Error ? err.message : "Không thể lưu bài tập.");
        } finally {
            setSaving(false);
        }
    }

    async function saveMediaMetadata(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!mediaEditing) return;
        const form = new FormData(event.currentTarget);
        const payload = {
            sourceName: String(form.get("sourceName") ?? "").trim(),
            sourceUrl: String(form.get("sourceUrl") ?? "").trim(),
            licenseName: String(form.get("licenseName") ?? "").trim(),
            licenseUrl: String(form.get("licenseUrl") ?? "").trim(),
            attribution: String(form.get("attribution") ?? "").trim(),
        };
        setSaving(true);
        setError("");
        try {
            const response = await fetch(`/api/exercises/${mediaEditing.exerciseId}/media/${mediaEditing.media.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể cập nhật nguồn/giấy phép media.");
            const updated = result.data as ExerciseMediaItem;
            setItems((current) => current.map((exercise) => exercise.id === mediaEditing.exerciseId
                ? { ...exercise, media: exercise.media?.map((item) => item.id === updated.id ? updated : item) }
                : exercise));
            setEditing((current) => current?.id === mediaEditing.exerciseId
                ? { ...current, media: current.media?.map((item) => item.id === updated.id ? updated : item) }
                : current);
            setMediaEditing(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể cập nhật nguồn/giấy phép media.");
        } finally {
            setSaving(false);
        }
    }

    async function setExternalMediaRights(media: ExerciseMediaItem, rightsStatus: "VERIFIED" | "REJECTED") {
        if (!editing) return;
        setSaving(true);
        setError("");
        try {
            const response = await fetch(`/api/exercises/${editing.id}/media/${media.id}/verification`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rightsStatus }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message || "Không thể cập nhật trạng thái quyền media.");
            const nextMedia = editing.media?.map((entry) => entry.id === media.id ? payload.data : entry) ?? [];
            setEditing({ ...editing, media: nextMedia });
            setItems((current) => current.map((entry) => entry.id === editing.id ? { ...entry, media: nextMedia } : entry));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái quyền media.");
        } finally {
            setSaving(false);
        }
    }

    async function deleteMedia(media: ExerciseMediaItem) {
        if (!editing || !window.confirm("Xóa media này khỏi bài tập? Thao tác không thể hoàn tác.")) return;
        setSaving(true);
        setError("");
        try {
            const response = await fetch(`/api/exercises/${editing.id}/media/${media.id}`, { method: "DELETE" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message || "Không thể xóa tệp.");
            const nextMedia = editing.media?.filter((entry) => entry.id !== media.id) ?? [];
            setEditing({ ...editing, media: nextMedia });
            setItems((current) => current.map((entry) => entry.id === editing.id ? { ...entry, media: nextMedia } : entry));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể xóa tệp.");
        } finally {
            setSaving(false);
        }
    }

    const resetFilters = () => {
        setQuery("");
        setMuscle("Tất cả nhóm cơ");
        setLevel(LEVELS[0]);
        setEquipment("Tất cả thiết bị");
        setSort(SORTS[0]);
        setPage(1);
    };

    return (
        <>
            <PageTitle
                title="Exercise Database"
                description="Kho bài tập tập trung cho nhân viên tra cứu nhanh và AI Workout Planner chọn bài an toàn."
                action={can("exercise.create") ? (
                    <button className="btn btn-primary" onClick={openCreate}>
                        <Plus size={17} />
                        Thêm bài tập
                    </button>
                ) : undefined}
            />

            <div className="px-5 pb-8 md:px-8">
                {error && (
                    <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        ["Tổng bài tập", stats.total, "Toàn bộ bài đang hoạt động"],
                        ["Beginner", stats.beginner, "Dễ tra cứu cho khách mới"],
                        ["Intermediate", stats.intermediate, "Bài mức trung bình"],
                        ["Nhóm cơ", stats.muscleGroups, "Có thể lọc theo nhóm cơ"],
                    ].map(([label, value, note]) => (
                        <div className="card px-4 py-4" key={String(label)}>
                            <div className="text-xs font-semibold text-[var(--muted)]">{label}</div>
                            <div className="mt-1 text-2xl font-bold">{value}</div>
                            <div className="mt-1 text-xs text-[var(--subtle)]">{note}</div>
                        </div>
                    ))}
                </div>

                <section className="card overflow-hidden">
                    <div className="border-b border-[var(--border)] p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                            <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 lg:max-w-xl">
                                <Search size={18} className="shrink-0 text-[var(--subtle)]" />
                                <input
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    className="w-full bg-transparent text-sm outline-none"
                                    placeholder="Tìm tên bài, nhóm cơ, thiết bị, trình độ..."
                                />
                                {query && (
                                    <button
                                        className="text-[var(--subtle)]"
                                        onClick={() => setQuery("")}
                                    >
                                        <X size={16} />
                                    </button>
                                )}
                            </div>
                            <button
                                className={`btn ${showFilters ? "btn-primary" : "btn-secondary"}`}
                                onClick={() => setShowFilters((value) => !value)}
                            >
                                <SlidersHorizontal size={16} />
                                Bộ lọc
                            </button>
                            <button className="btn btn-secondary" onClick={resetFilters}>
                                <Filter size={16} />
                                Đặt lại
                            </button>
                            <div className="text-xs text-[var(--muted)] lg:ml-auto">
                                {loading
                                    ? "Đang tải..."
                                    : `${filtered.length} bài phù hợp / ${items.length} bài`}
                            </div>
                        </div>

                        {showFilters && (
                            <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-4 md:grid-cols-2 xl:grid-cols-4">
                                <label className="text-xs font-semibold text-[var(--muted)]">
                                    Nhóm cơ
                                    <select
                                        value={muscle}
                                        onChange={(e) => setMuscle(e.target.value)}
                                        className="field mt-1.5"
                                    >
                                        <option>Tất cả nhóm cơ</option>
                                        {muscles.slice(1).map((value) => (
                                            <option key={value}>{value}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-xs font-semibold text-[var(--muted)]">
                                    Trình độ
                                    <select
                                        value={level}
                                        onChange={(e) => setLevel(e.target.value)}
                                        className="field mt-1.5"
                                    >
                                        {LEVELS.map((value) => (
                                            <option key={value}>{value}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-xs font-semibold text-[var(--muted)]">
                                    Thiết bị
                                    <select
                                        value={equipment}
                                        onChange={(e) => setEquipment(e.target.value)}
                                        className="field mt-1.5"
                                    >
                                        <option>Tất cả thiết bị</option>
                                        {equipments.slice(1).map((value) => (
                                            <option key={value}>{value}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-xs font-semibold text-[var(--muted)]">
                                    Sắp xếp
                                    <select
                                        value={sort}
                                        onChange={(e) => setSort(e.target.value)}
                                        className="field mt-1.5"
                                    >
                                        {SORTS.map((value) => (
                                            <option key={value}>{value}</option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                        )}
                    </div>

                    <div className="p-4 md:p-5">
                        {loading ? (
                            <div className="p-14 text-center text-sm text-[var(--muted)]">
                                Đang tải Exercise Database từ PostgreSQL...
                            </div>
                        ) : (
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                                {visible.map((item) => {
                                    const cover = item.media?.find((media) => media.type === "IMAGE" && (media.rightsStatus === "VERIFIED" || media.rightsStatus === "DECLARED"));
                                    const mediaCount = item.media?.length ?? 0;
                                    return (
                                        <article key={item.id} className="group overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                                            <button type="button" onClick={() => setViewing(item)} className="block w-full text-left" aria-label={`Xem chi tiết ${item.name}`}>
                                                <div className="relative aspect-[16/10] overflow-hidden bg-[var(--surface-subtle)]">
                                                    {cover ? <img src={cover.url} alt={`Minh họa ${item.name}`} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="flex h-full flex-col items-center justify-center gap-2 text-[var(--subtle)]"><span className="text-3xl">🏋️</span><span className="text-xs">Chưa có ảnh minh họa</span></div>}
                                                    <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">{item.level}</span>
                                                    {mediaCount > 0 && <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">{mediaCount} media</span>}
                                                </div>
                                                <div className="p-4">
                                                    <h3 className="line-clamp-1 font-bold text-[var(--foreground)]">{item.name}</h3>
                                                    <p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{item.muscle}</p>
                                                    <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[var(--muted)]">{item.description || "Chưa có mô tả chi tiết cho bài tập này."}</p>
                                                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                                                        <span className="truncate text-[11px] text-[var(--subtle)]">{item.equipment || "Không yêu cầu thiết bị"}</span>
                                                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-indigo-600">Chi tiết <Eye size={13} /></span>
                                                    </div>
                                                </div>
                                            </button>
                                            <div className="flex justify-end gap-1 border-t border-[var(--border)] px-3 py-2">
                                                {can("exercise.update") && <button aria-label={`Sửa ${item.name}`} className="btn btn-secondary !p-2" onClick={() => openEdit(item)}><Pencil size={15} /></button>}
                                                {can("exercise.delete") && <button aria-label={`Ngừng ${item.name}`} className="btn btn-danger !p-2" onClick={() => remove(item.id)}><Trash2 size={15} /></button>}
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                        {!loading && visible.length === 0 && (
                            <div className="p-14 text-center">
                                <div className="text-sm font-semibold">Không tìm thấy bài tập</div>
                                <div className="mt-1 text-xs text-[var(--muted)]">
                                    Thử đổi từ khóa hoặc nới bộ lọc.
                                </div>
                                <button className="btn btn-secondary mt-4" onClick={resetFilters}>
                                    Xóa bộ lọc
                                </button>
                            </div>
                        )}
                    </div>

                    {!loading && filtered.length > 0 && (
                        <div className="flex flex-col gap-3 border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
                            <span>
                                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
                                {Math.min(safePage * PAGE_SIZE, filtered.length)} trên{" "}
                                {filtered.length} bài
                            </span>
                            <div className="flex items-center gap-1">
                                <button
                                    disabled={safePage === 1}
                                    className="btn btn-secondary !p-2 disabled:cursor-not-allowed disabled:opacity-40"
                                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <span className="px-3 font-semibold text-[var(--foreground)]">
                                    Trang {safePage} / {totalPages}
                                </span>
                                <button
                                    disabled={safePage === totalPages}
                                    className="btn btn-secondary !p-2 disabled:cursor-not-allowed disabled:opacity-40"
                                    onClick={() =>
                                        setPage((value) => Math.min(totalPages, value + 1))
                                    }
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
                <p className="mt-4 text-right text-[11px] text-[var(--muted)]">
                    Exercise data by{" "}
                    <a href="https://repdb.co" target="_blank" rel="nofollow noreferrer" className="font-semibold underline underline-offset-2">
                        RepDB (repdb.co)
                    </a>
                </p>
            </div>

            {open && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"
                    onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
                >
                    <form
                        onSubmit={save}
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
                    >
                        <div className="mb-6 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-bold">
                                    {editing ? "Sửa bài tập" : "Thêm bài tập"}
                                </h2>
                                <p className="mt-1 text-xs text-[var(--muted)]">
                                    Bài tập lưu trực tiếp vào PostgreSQL và sẽ được AI Workout sử
                                    dụng.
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
                            <label className="text-sm font-semibold sm:col-span-2">
                                Tên bài tập *
                                <input
                                    required
                                    name="name"
                                    defaultValue={editing?.name ?? ""}
                                    className="field mt-2"
                                    placeholder="Ví dụ: Cable Chest Fly"
                                />
                            </label>
                            <label className="text-sm font-semibold">
                                Nhóm cơ *
                                <input
                                    required
                                    name="muscle"
                                    defaultValue={editing?.muscle ?? ""}
                                    className="field mt-2"
                                    placeholder="Chest, Triceps"
                                />
                            </label>
                            <label className="text-sm font-semibold">
                                Thiết bị
                                <input
                                    name="equipment"
                                    defaultValue={editing?.equipment ?? ""}
                                    className="field mt-2"
                                    placeholder="Cable Machine"
                                />
                            </label>
                            <label className="text-sm font-semibold">
                                Trình độ
                                <select
                                    name="level"
                                    defaultValue={editing?.level ?? "Beginner"}
                                    className="field mt-2"
                                >
                                    {LEVELS.slice(1).map((value) => (
                                        <option key={value}>{value}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="text-sm font-semibold sm:col-span-2">
                                Mô tả
                                <textarea
                                    name="description"
                                    defaultValue={editing?.description ?? ""}
                                    className="field mt-2 min-h-24 resize-y"
                                    placeholder="Mô tả ngắn về kỹ thuật và mục tiêu của bài tập..."
                                />
                            </label>
                            <label className="text-sm font-semibold sm:col-span-2">
                                Các bước thực hiện
                                <textarea name="instructions" defaultValue={editing?.instructions ?? ""} className="field mt-2 min-h-28 resize-y" placeholder="Mỗi bước viết trên một dòng..." />
                            </label>
                            <label className="text-sm font-semibold sm:col-span-2">
                                Lưu ý an toàn
                                <textarea name="safetyNotes" defaultValue={editing?.safetyNotes ?? ""} className="field mt-2 min-h-20 resize-y" placeholder="Các lỗi kỹ thuật hoặc lưu ý cần tránh..." />
                            </label>
                            <label className="text-sm font-semibold sm:col-span-2">
                                Ảnh / video hướng dẫn
                                <input name="mediaFiles" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="field mt-2" />
                                <span className="mt-1 block text-xs font-normal text-[var(--muted)]">Tối đa 8 ảnh (10 MB/ảnh) và 2 video (100 MB/video). Có thể chọn nhiều tệp cùng lúc.</span>
                            </label>
                            <label className="flex items-start gap-2 text-xs font-medium sm:col-span-2">
                                <input name="rightsConfirmed" type="checkbox" className="mt-0.5" />
                                <span>Tôi xác nhận phòng gym sở hữu hoặc đã được cấp quyền sử dụng các ảnh/video tự tải lên. Media sẽ được đánh dấu đã khai báo quyền sử dụng.</span>
                            </label>
                            <div className="rounded-xl border border-[var(--border)] p-4 sm:col-span-2">
                                <h3 className="text-sm font-bold">Thêm media từ nguồn bên ngoài</h3>
                                <p className="mt-1 text-xs text-[var(--muted)]">Chỉ thêm URL HTTPS từ nguồn được cho phép. Media mới sẽ ở trạng thái chưa xác minh cho đến khi Admin duyệt.</p>
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                    <label className="text-xs font-semibold">Loại media<select name="externalType" className="field mt-1.5" defaultValue="VIDEO"><option value="VIDEO">Video</option><option value="IMAGE">Ảnh</option></select></label>
                                    <label className="text-xs font-semibold">URL media<input name="externalUrl" type="url" className="field mt-1.5" placeholder="https://..." /></label>
                                    <label className="text-xs font-semibold">Tên nguồn<input name="externalSourceName" className="field mt-1.5" placeholder="Ví dụ: Free Exercise DB / YouTube" /></label>
                                    <label className="text-xs font-semibold">URL trang nguồn<input name="externalSourceUrl" type="url" className="field mt-1.5" placeholder="https://github.com/..." /></label>
                                    <label className="text-xs font-semibold">Tên giấy phép<input name="externalLicenseName" className="field mt-1.5" placeholder="Ví dụ: CC BY 4.0" /></label>
                                    <label className="text-xs font-semibold">URL giấy phép<input name="externalLicenseUrl" type="url" className="field mt-1.5" placeholder="https://creativecommons.org/..." /></label>
                                    <label className="text-xs font-semibold">Ghi công<input name="externalAttribution" className="field mt-1.5" placeholder="Tác giả / tổ chức / yêu cầu ghi công" /></label>
                                </div>
                            </div>
                            {editing?.media?.length ? (
                                <div className="sm:col-span-2">
                                    <p className="mb-2 text-sm font-semibold">Tệp đã đính kèm</p>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        {editing.media.map((media) => (
                                            <div key={media.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2 text-xs">
                                                <div className="min-w-0">
                                                    <span className="block truncate">{media.type === "IMAGE" ? "Ảnh" : "Video"}: {media.originalName || media.sourceName || media.url}</span>
                                                    <span className={`mt-1 inline-block text-[10px] ${media.rightsStatus === "VERIFIED" || media.rightsStatus === "DECLARED" ? "text-emerald-700" : "text-amber-700"}`}>{media.rightsStatus === "VERIFIED" ? "Đã xác minh" : media.rightsStatus === "DECLARED" ? "Đã khai báo quyền" : media.rightsStatus === "REJECTED" ? "Bị từ chối" : "Chưa xác minh"}</span>
                                                </div>
                                                <button type="button" className="text-indigo-700 hover:underline" onClick={() => setMediaEditing({ exerciseId: editing.id, exerciseName: editing.name, media })}>Sửa nguồn</button>
                                                {can("settings.update") && media.sourceType === "EXTERNAL" && media.rightsStatus !== "VERIFIED" && <button type="button" disabled={saving} className="text-emerald-700 hover:underline disabled:opacity-50" onClick={() => void setExternalMediaRights(media, "VERIFIED")}>Duyệt</button>}
                                                {can("settings.update") && media.sourceType === "EXTERNAL" && media.rightsStatus !== "REJECTED" && <button type="button" disabled={saving} className="text-amber-700 hover:underline disabled:opacity-50" onClick={() => void setExternalMediaRights(media, "REJECTED")}>Từ chối</button>}
                                                <button type="button" disabled={saving} className="text-red-600 hover:underline disabled:opacity-50" onClick={() => void deleteMedia(media)}>Xóa</button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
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
                                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Thêm bài tập"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
            {mediaEditing && (
                <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4" onMouseDown={(event) => event.target === event.currentTarget && setMediaEditing(null)}>
                    <form onSubmit={saveMediaMetadata} className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="mb-4 flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-bold">Sửa nguồn và giấy phép media</h2>
                                <p className="mt-1 text-xs text-slate-500">{mediaEditing.exerciseName} · {mediaEditing.media.originalName || mediaEditing.media.sourceName || mediaEditing.media.url}</p>
                            </div>
                            <button type="button" className="btn btn-secondary !p-2" onClick={() => setMediaEditing(null)}><X size={16} /></button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="text-sm font-semibold">Tên nguồn<input name="sourceName" required maxLength={255} defaultValue={mediaEditing.media.sourceName ?? ""} className="field mt-1.5" /></label>
                            <label className="text-sm font-semibold">URL trang nguồn<input name="sourceUrl" type="url" defaultValue={mediaEditing.media.sourceUrl ?? ""} className="field mt-1.5" /></label>
                            <label className="text-sm font-semibold">Tên giấy phép<input name="licenseName" required={mediaEditing.media.sourceType === "EXTERNAL"} maxLength={255} defaultValue={mediaEditing.media.licenseName ?? ""} className="field mt-1.5" /></label>
                            <label className="text-sm font-semibold">URL giấy phép<input name="licenseUrl" type="url" required={mediaEditing.media.sourceType === "EXTERNAL"} defaultValue={mediaEditing.media.licenseUrl ?? ""} className="field mt-1.5" /></label>
                            <label className="text-sm font-semibold sm:col-span-2">Ghi công<input name="attribution" maxLength={2000} defaultValue={mediaEditing.media.attribution ?? ""} className="field mt-1.5" /></label>
                        </div>
                        {mediaEditing.media.sourceType === "EXTERNAL" && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Nếu thay đổi thông tin nguồn/giấy phép, media sẽ trở về trạng thái Chưa xác minh và cần Admin duyệt lại trước khi Member xem được.</p>}
                        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
                        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setMediaEditing(null)}>Hủy</button><button type="submit" disabled={saving} className="btn btn-primary">{saving ? "Đang lưu..." : "Lưu thông tin"}</button></div>
                    </form>
                </div>
            )}
            {viewing && <ExerciseDetailDialog exercise={viewing} onClose={() => setViewing(null)} />}
        </>
    );
}
