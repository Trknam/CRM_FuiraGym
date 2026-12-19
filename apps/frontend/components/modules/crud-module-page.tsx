"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    Check,
    CheckSquare,
    CirclePause,
    Ellipsis,
    Pencil,
    Plus,
    Search,
    Trash2,
    UserRoundX,
    X,
} from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

export type Field = {
    key: string;
    label: string;
    type?: "text" | "number" | "date" | "datetime-local" | "select" | "duration";
    options?: string[];
    optionsEndpoint?: string;
    allowEmptyOption?: boolean;
    required?: boolean;
    hiddenOnCreate?: boolean;
    hiddenOnEdit?: boolean;
    optionLabel?: (item: Record<string, unknown>) => string;
    optionDescription?: (item: Record<string, unknown>) => string;
};
export type CrudItem = Record<string, string | number> & { id: string };

const displayFieldValue = (item: CrudItem, key: string) => {
    const value = item[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value);
    if (key === "membershipStatus") return "Chưa có gói";
    return "—";
};

type Props = {
    title: string;
    description: string;
    action: string;
    moduleKey: string;
    fields: Field[];
    seed: CrudItem[];
    columns: string[];
    columnLabels?: Record<string, string>;
    tableMinWidth?: number;
    readOnly?: boolean;
    canCreate?: boolean;
    canUpdate?: boolean;
    canDelete?: boolean;
    removeActionLabel?: string;
    removeConfirmMessage?: string;
    removeIcon?: "pause" | "user-off" | "trash";
    bulkActionLabel?: string;
    bulkConfirmMessage?: string;
    rowAction?: {
        label: string;
        endpoint: string;
        method?: "POST" | "PATCH";
        icon?: ReactNode;
        confirmMessage?: string;
        hideWhenStatuses?: string[];
    };
    onCreate?: (values: Record<string, string | number>) => Promise<CrudItem | void>;
    createResult?: ReactNode;
    keepCreateModalOpen?: (values: Record<string, string | number>) => boolean;
    onOpenCreate?: () => void;
    refreshKey?: number;
};

const inputValue = (field: Field, value: unknown) => {
    const text = String(value ?? "");
    if (field.type === "datetime-local" && text) return text.slice(0, 16);
    if (field.type === "date" && text) return text.slice(0, 10);
    return text;
};

const statusTone = (value: string) => {
    const v = value.toLowerCase();
    if (
        v.includes("hoạt động") ||
        v.includes("đã thanh toán") ||
        v.includes("đã chuyển đổi") ||
        v.includes("đã tạo")
    )
        return "badge badge-success";
    if (
        v.includes("sắp") ||
        v.includes("chờ") ||
        v.includes("tiềm năng") ||
        v.includes("đang xử lý")
    )
        return "badge badge-warning";
    if (v.includes("hết") || v.includes("hủy") || v.includes("không") || v.includes("tạm nghỉ") || v.includes("bị khóa") || v.includes("đã khóa") || v.includes("blocked") || v.includes("locked") || v.includes("suspended") || v.includes("disabled"))
        return "badge badge-danger";
    return "badge badge-neutral";
};

const formatDate = (date: Date) =>
    `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;

const displayValue = (field: Field | undefined, value: unknown) => {
    const text = String(value ?? "—");
    if (!field || !text || text === "—") return text || "—";
    if (field.type === "date") {
        const date = new Date(text);
        return Number.isNaN(date.getTime()) ? text : formatDate(date);
    }
    if (field.type === "datetime-local") {
        const date = new Date(text);
        if (Number.isNaN(date.getTime())) return text;

        const day = String(date.getDate()).padStart(2, "0");
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const year = date.getFullYear();
        const hours = String(date.getHours()).padStart(2, "0");
        const minutes = String(date.getMinutes()).padStart(2, "0");

        return `${hours}:${minutes} ${day}/${month}/${year}`;
    }
    return text;
};

export function CrudModulePage({
    title,
    description,
    action,
    moduleKey,
    fields,
    seed,
    columns,
    columnLabels = {},
    tableMinWidth,
    readOnly = false,
    canCreate = !readOnly,
    canUpdate = !readOnly,
    canDelete = !readOnly,
    removeActionLabel = "Xóa",
    removeConfirmMessage = "Bạn có chắc muốn xóa bản ghi này?",
    removeIcon = "pause",
    bulkActionLabel = removeActionLabel,
    bulkConfirmMessage = removeConfirmMessage,
    rowAction,
    onCreate,
    createResult,
    keepCreateModalOpen,
    onOpenCreate,
    refreshKey = 0,
}: Props) {
    const [items, setItems] = useState<CrudItem[]>([]);
    const [query, setQuery] = useState("");
    const [editing, setEditing] = useState<CrudItem | null>(null);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [loadError, setLoadError] = useState("");
    const [fieldOptions, setFieldOptions] = useState<
        Record<string, { value: string; label: string; description?: string }[]>
    >({});
    const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkMenuOpen, setBulkMenuOpen] = useState(false);

    const apiPath = `/api/${moduleKey}`;

    async function loadItems() {
        setLoading(true);
        setError("");
        setLoadError("");
        try {
            const response = await fetch(apiPath, { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể tải dữ liệu.");
            if (!Array.isArray(result.data)) throw new Error("Máy chủ trả về danh sách không hợp lệ.");
            let data = result.data as CrudItem[];

            if (data.length === 0 && seed.length > 0 && moduleKey === "legacy") {
                const seedResponse = await fetch(apiPath, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ items: seed }),
                });
                if (seedResponse.ok) data = (await seedResponse.json()).data;
            }

            setItems(data);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : "Không thể tải dữ liệu.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void loadItems();
    }, [moduleKey, refreshKey]);

    useEffect(() => {
        let cancelled = false;
        async function loadOptions() {
            const fieldsWithEndpoints = fields.filter((field) => field.optionsEndpoint);
            const loaded = await Promise.all(
                fieldsWithEndpoints.map(async (field) => {
                    const response = await fetch(field.optionsEndpoint!, { cache: "no-store" });
                    if (!response.ok) throw new Error("Không thể tải lựa chọn cho " + field.label);
                    const result = await response.json();
                    return [
                        field.key,
                        (result.data ?? []).map((item: Record<string, unknown>) => ({
                            value: String(item.id),
                            label: field.optionLabel
                                ? field.optionLabel(item)
                                : String(item.name ?? item.fullName ?? item.id),
                            description: field.optionDescription
                                ? field.optionDescription(item)
                                : undefined,
                        })),
                    ] as const;
                }),
            );
            if (!cancelled) setFieldOptions(Object.fromEntries(loaded));
        }
        loadOptions().catch((err) => {
            if (!cancelled)
                setError(err instanceof Error ? err.message : "Không thể tải dữ liệu lựa chọn.");
        });
        return () => {
            cancelled = true;
        };
    }, [fields]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return items;
        return items.filter((item) =>
            Object.values(item).some((v) => String(v).toLowerCase().includes(q)),
        );
    }, [items, query]);

    const canBulkSelect = (item: CrudItem) =>
        moduleKey !== "payments" || !String(item.note ?? "").startsWith("RENEWAL:");

    const toggleSelection = (id: string) => {
        setSelectedIds((current) =>
            current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
        );
    };

    const toggleSelectAll = () => {
        const ids = filtered.filter(canBulkSelect).map((item) => item.id);
        setSelectedIds((current) =>
            ids.length > 0 && ids.every((id) => current.includes(id))
                ? current.filter((id) => !ids.includes(id))
                : Array.from(new Set([...current, ...ids])),
        );
    };

    const exitSelectionMode = () => {
        setSelectionMode(false);
        setSelectedIds([]);
        setBulkMenuOpen(false);
    };

    const openCreate = () => {
        if (readOnly) {
            void loadItems();
            return;
        }
        setEditing(null);
        setError("");
        setSelectedOptions({});
        onOpenCreate?.();
        setOpen(true);
    };
    const openEdit = (item: CrudItem) => {
        setEditing(item);
        setError("");
        setSelectedOptions(
            Object.fromEntries(
                fields
                    .filter((field) => field.type === "select" || field.optionsEndpoint)
                    .map((field) => [field.key, String(item[field.key] ?? "")]),
            ),
        );
        setOpen(true);
    };

    async function remove(id: string) {
        if (!window.confirm(removeConfirmMessage)) return;
        setError("");
        try {
            const response = await fetch(apiPath, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể xóa dữ liệu.");
            if (Array.isArray(result.deletedIds)) {
                setItems((current) =>
                    current.filter((item) => !result.deletedIds.includes(item.id)),
                );
                return;
            }
            if (Array.isArray(result.data)) {
                const updatedMap = new Map(
                    (result.data as CrudItem[]).map((item) => [item.id, item]),
                );
                setItems((current) =>
                    current.map(
                        (item) =>
                            updatedMap.get(item.id) ??
                            (item.id === id ? { ...item, status: "Tạm nghỉ" } : item),
                    ),
                );
            } else {
                const updated = result.data as CrudItem | undefined;
                setItems((current) =>
                    current.map((item) =>
                        item.id === id ? (updated ?? { ...item, status: "Tạm nghỉ" }) : item,
                    ),
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể xóa dữ liệu.");
        }
    }

    async function runRowAction(item: CrudItem) {
        if (rowAction?.confirmMessage && !window.confirm(rowAction.confirmMessage)) return;
        setError("");
        setNotice("");
        try {
            const response = await fetch(rowAction!.endpoint.replace(":id", item.id), {
                method: rowAction!.method ?? "POST",
                headers: { "Content-Type": "application/json" },
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể thực hiện thao tác.");
            if (result.data) {
                setItems((current) =>
                    current.map((currentItem) =>
                        currentItem.id === item.id ? (result.data as CrudItem) : currentItem,
                    ),
                );
            } else {
                await loadItems();
            }
            setNotice(result.message || "Đã thực hiện thao tác thành công.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể thực hiện thao tác.");
        }
    }

    async function cancelRenewalInvoice(item: CrudItem) {
        if (!window.confirm("Hủy hóa đơn gia hạn đang chờ thanh toán? Hóa đơn sẽ được giữ trong lịch sử và gói hội viên không bị thay đổi.")) return;
        setError("");
        try {
            const response = await fetch(apiPath, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: item.id, status: "Đã hủy" }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể hủy hóa đơn gia hạn.");
            if (result.data) {
                setItems((current) => current.map((currentItem) =>
                    currentItem.id === item.id ? result.data as CrudItem : currentItem,
                ));
            } else {
                await loadItems();
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể hủy hóa đơn gia hạn.");
        }
    }

    async function bulkRemove() {
        if (selectedIds.length === 0) return;
        if (!window.confirm(bulkConfirmMessage + "\n\nSố lượng: " + selectedIds.length)) return;
        setError("");
        try {
            const response = await fetch(apiPath, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids: selectedIds }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể xử lý dữ liệu.");
            if (Array.isArray(result.deletedIds)) {
                setItems((current) =>
                    current.filter((item) => !result.deletedIds.includes(item.id)),
                );
                exitSelectionMode();
                return;
            }
            const updatedItems = (result.data ?? []) as CrudItem[];
            const updatedMap = new Map(updatedItems.map((item) => [item.id, item]));
            setItems((current) =>
                current.map(
                    (item) =>
                        updatedMap.get(item.id) ??
                        (selectedIds.includes(item.id) ? { ...item, status: "Tạm nghỉ" } : item),
                ),
            );
            exitSelectionMode();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể xử lý dữ liệu.");
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            const data = new FormData(event.currentTarget);
            const values: Record<string, string | number> = {};
            fields.forEach((field) => {
                if (field.type === "duration") {
                    const days = String(data.get("durationDays") ?? "").trim();
                    const months = String(data.get("durationMonths") ?? "").trim();
                    const years = String(data.get("durationYears") ?? "").trim();
                    const populated = [days, months, years].filter((value) => value !== "");
                    if (populated.length !== 1 || !/^\d+$/.test(populated[0]) || Number(populated[0]) <= 0) {
                        throw new Error("Chỉ nhập một trong ba ô Ngày, Tháng hoặc Năm với số nguyên lớn hơn 0.");
                    }
                    values.durationDays = Number(days || 0) + Number(months || 0) * 30 + Number(years || 0) * 365;
                    return;
                }
                const raw = String(data.get(field.key) ?? "").trim();
                values[field.key] = field.type === "number" ? Number(raw) : raw;
            });
            if (!editing && onCreate) {
                const saved = await onCreate(values);
                if (saved) {
                    setItems((current) => [saved, ...current]);
                    window.dispatchEvent(new CustomEvent("fuira:notification-created"));
                }
                if (!keepCreateModalOpen?.(values)) {
                    setOpen(false);
                }
                return;
            }
            const response = await fetch(apiPath, {
                method: editing ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editing ? { id: editing.id, ...values } : values),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể lưu dữ liệu.");
            const saved = result.data as CrudItem;
            setItems((current) =>
                editing
                    ? current.map((item) => (item.id === editing.id ? saved : item))
                    : [saved, ...current],
            );
            if (editing && Number(saved.upgradeAmount ?? 0) > 0) {
                window.alert(
                    "Đổi gói thành công. Đã ghi nhận phần chênh lệch " +
                        Number(saved.upgradeAmount).toLocaleString("vi-VN") +
                        " VNĐ.",
                );
            }
            window.dispatchEvent(new CustomEvent("fuira:notification-created"));
            setOpen(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể lưu dữ liệu.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <PageTitle
                title={title}
                description={description}
                action={canCreate && !readOnly ? (
                    <button className="btn btn-primary" onClick={openCreate}>
                        <Plus size={17} />
                        {action}
                    </button>
                ) : undefined}
            />
            <div className="px-5 pb-8 md:px-8">
                {loadError && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <span>Không thể tải danh sách: {loadError}</span>
                        <button type="button" className="font-semibold underline" onClick={() => void loadItems()}>Thử tải lại</button>
                    </div>
                )}
                {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
                {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
                <section className="card overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 sm:max-w-md">
                            <Search size={17} className="text-[var(--subtle)]" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                className="w-full bg-transparent text-sm outline-none"
                                placeholder={`Tìm trong ${title.toLowerCase()}...`}
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            {selectionMode && selectedIds.length > 0 && (
                                <span className="text-xs font-semibold text-[var(--muted)]">
                                    Đã chọn {selectedIds.length}
                                </span>
                            )}
                            {canDelete && !readOnly && (
                                <div className="relative">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setBulkMenuOpen((value) => !value)}
                                    >
                                        <Ellipsis size={17} />
                                        {selectionMode ? "Đang chọn nhiều" : "Chọn nhiều"}
                                    </button>
                                    {bulkMenuOpen && (
                                        <div className="absolute right-0 top-full z-10 mt-2 w-48 rounded-xl border border-[var(--border)] bg-white p-1 shadow-lg">
                                            <button
                                                type="button"
                                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--surface-subtle)]"
                                                onClick={() => {
                                                    setSelectionMode(true);
                                                    setSelectedIds(filtered.map((item) => item.id));
                                                    setBulkMenuOpen(false);
                                                }}
                                            >
                                                <CheckSquare size={16} /> Chọn tất cả
                                            </button>
                                            <button
                                                type="button"
                                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--surface-subtle)]"
                                                onClick={() => {
                                                    setSelectionMode(true);
                                                    setSelectedIds([]);
                                                    setBulkMenuOpen(false);
                                                }}
                                            >
                                                <Check size={16} /> Chọn thủ công
                                            </button>
                                            {selectionMode && selectedIds.length > 0 && (
                                                <button
                                                    type="button"
                                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                                                    onClick={() => {
                                                        setBulkMenuOpen(false);
                                                        void bulkRemove();
                                                    }}
                                                >
                                                    {removeIcon === "trash" ? (
                                                        <Trash2 size={16} />
                                                    ) : removeIcon === "user-off" ? (
                                                        <UserRoundX size={16} />
                                                    ) : (
                                                        <CirclePause size={16} />
                                                    )}{" "}
                                                    {bulkActionLabel}
                                                </button>
                                            )}
                                            {selectionMode && (
                                                <button
                                                    type="button"
                                                    className="w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--muted)] hover:bg-[var(--surface-subtle)]"
                                                    onClick={exitSelectionMode}
                                                >
                                                    Thoát chọn nhiều
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                            <div className="text-xs text-[var(--muted)]">
                                {loading
                                    ? "Đang tải..."
                                    : `${filtered.length} / ${items.length} bản ghi`}
                            </div>
                        </div>
                    </div>
                    {moduleKey === "crm" && !loading && !loadError && (
                        <div className="space-y-3 p-3 md:hidden">
                            {filtered.map((item) => (
                                <article key={item.id} className="rounded-xl border border-[var(--border)] bg-white p-3 shadow-sm">
                                    <div className="flex items-start gap-2">
                                        {selectionMode && <input type="checkbox" aria-label={`Chọn ${displayFieldValue(item, "member")}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelection(item.id)} className="mt-1" />}
                                        <div className="min-w-0 flex-1">
                                            <h3 className="break-words text-sm font-bold text-[var(--foreground)]">{displayFieldValue(item, "member")}</h3>
                                            <p className="mt-0.5 break-words text-xs text-[var(--muted)]">{displayFieldValue(item, "memberPhone")} · {displayFieldValue(item, "memberEmail")}</p>
                                        </div>
                                        {canUpdate && !readOnly && <button type="button" aria-label="Sửa" className="btn btn-secondary !p-2" onClick={() => openEdit(item)}><Pencil size={15} /></button>}
                                        {canDelete && !readOnly && <button type="button" aria-label={removeActionLabel} className="btn btn-danger !p-2" onClick={() => remove(item.id)}>{removeIcon === "trash" ? <Trash2 size={15} /> : removeIcon === "user-off" ? <UserRoundX size={15} /> : <CirclePause size={15} />}</button>}
                                    </div>
                                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-[var(--border)] pt-3">
                                        {columns.filter((key) => !["member", "memberPhone", "memberEmail", "note", "outcome", "nextAction", "createdBy"].includes(key)).map((key) => {
                                            const field = fields.find((candidate) => candidate.key === key);
                                            const value = displayValue(field, displayFieldValue(item, key));
                                            return <div key={key} className="min-w-0">
                                                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{columnLabels[key] ?? field?.label ?? key}</p>
                                                <div className="mt-1 break-words text-xs text-[var(--foreground)]">{field?.options || field?.optionsEndpoint ? <span className={statusTone(value)}>{value}</span> : value}</div>
                                            </div>;
                                        })}
                                    </div>
                                    {columns.filter((key) => ["note", "outcome", "nextAction", "createdBy"].includes(key)).map((key) => <div key={key} className="mt-3 border-t border-[var(--border)] pt-2">
                                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{columnLabels[key] ?? key}</p>
                                        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--foreground)]">{displayFieldValue(item, key)}</p>
                                    </div>)}
                                </article>
                            ))}
                        </div>
                    )}
                    <div className={moduleKey === "crm" ? "hidden w-full overflow-x-auto md:block" : "overflow-x-auto"}>
                        {moduleKey !== "crm" && <p className="border-b border-[var(--border)] px-4 py-2 text-[11px] text-[var(--muted)] sm:hidden">Vuốt ngang bảng để xem thêm thông tin và các nút thao tác.</p>}
                        {loading ? (
                            <div className="p-12 text-center text-sm text-[var(--muted)]">
                                Đang tải dữ liệu...
                            </div>
                        ) : loadError ? (
                            <div className="p-12 text-center text-sm text-red-700">Không thể hiển thị danh sách do lỗi tải dữ liệu. Hãy thử tải lại ở thông báo phía trên.</div>
                        ) : (
                            <table
                                className={`w-full ${moduleKey === "crm" ? "crm-activity-table" : "min-w-[760px]"} text-left text-sm`}
                                style={moduleKey === "crm" ? { minWidth: "1440px", tableLayout: "auto" } : tableMinWidth ? { minWidth: `${tableMinWidth}px` } : undefined}
                            >
                                <thead className="bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--muted)]">
                                    <tr>
                                        {selectionMode && (
                                            <th className="w-12 px-5 py-3">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Chọn tất cả"
                                                    checked={
                                                        filtered.some(canBulkSelect) &&
                                                        filtered.filter(canBulkSelect).every((item) =>
                                                            selectedIds.includes(item.id),
                                                        )
                                                    }
                                                    onChange={toggleSelectAll}
                                                />
                                            </th>
                                        )}
                                        {columns.map((key) => (
                                            <th key={key} className={moduleKey === "crm" ? "whitespace-normal break-words px-2 py-3" : "px-5 py-3"}>
                                                {columnLabels[key] ??
                                                    fields.find((f) => f.key === key)?.label ??
                                                    key}
                                            </th>
                                        ))}
                                        {(!readOnly || moduleKey === "members") && (
                                            <th className="px-5 py-3 text-right">Thao tác</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map((item) => (
                                        <tr className="table-row" key={item.id}>
                                            {selectionMode && (
                                                <td className="px-5 py-3">
                                                    <input
                                                        type="checkbox"
                                                        aria-label={
                                                            "Chọn " +
                                                            displayFieldValue(item, columns[0])
                                                        }
                                                        checked={selectedIds.includes(item.id)}
                                                        disabled={!canBulkSelect(item)}
                                                        onChange={() => toggleSelection(item.id)}
                                                    />
                                                </td>
                                            )}
                                            {columns.map((key, index) => {
                                                const field = fields.find((f) => f.key === key);
                                                const rawValue = displayFieldValue(item, key);
                                                const value = displayValue(field, rawValue);
                                                return (
                                                    <td key={key} className={moduleKey === "crm" ? "crm-activity-cell break-words px-2 py-3 align-top" : "px-5 py-3"}>
                                                        {index === 0 ? (
                                                            <span className="font-semibold">
                                                                {value}
                                                            </span>
                                                        ) : field?.options ||
                                                          field?.optionsEndpoint ? (
                                                            <span className={statusTone(value)}>
                                                                {value}
                                                            </span>
                                                        ) : (
                                                            value
                                                        )}
                                                    </td>
                                                );
                                            })}
                                            {(!readOnly || moduleKey === "members") && (
                                                <td className={moduleKey === "crm" ? "px-1 py-3 align-top" : "px-5 py-3"}>
                                                    <div className="flex justify-end gap-1">
                                                        {moduleKey === "members" && (
                                                            <Link
                                                                href={`/members/${encodeURIComponent(item.id)}`}
                                                                className="btn btn-secondary whitespace-nowrap !px-3 !py-2 text-xs"
                                                            >
                                                                Xem hồ sơ
                                                            </Link>
                                                        )}
                                                        {!readOnly && rowAction &&
                                                            (rowAction.hideWhenStatuses
                                                                ? !rowAction.hideWhenStatuses.includes(String(item.status ?? ""))
                                                                : item.status === "Chờ thanh toán") && (
                                                                <button
                                                                    aria-label={rowAction.label}
                                                                    className="btn btn-primary !p-2"
                                                                    onClick={() =>
                                                                        runRowAction(item)
                                                                    }
                                                                >
                                                                    {rowAction.icon ?? (
                                                                        <Check size={15} />
                                                                    )}
                                                                </button>
                                                            )}
                                                        {!readOnly && moduleKey === "payments" &&
                                                            String(item.note ?? "").startsWith("RENEWAL:") &&
                                                            item.status === "Chờ thanh toán" &&
                                                            !String(item.note ?? "").includes("|MEMBER_REPORTED_PAID:") && (
                                                                <button
                                                                    type="button"
                                                                    aria-label="Hủy hóa đơn gia hạn"
                                                                    title="Hủy hóa đơn gia hạn"
                                                                    className="btn btn-danger !px-3 !py-2 text-xs"
                                                                    onClick={() => void cancelRenewalInvoice(item)}
                                                                >
                                                                    Hủy hóa đơn
                                                                </button>
                                                            )}
                                                        {canUpdate && !readOnly && (moduleKey !== "payments" ||
                                                            (item.status === "Chờ thanh toán" &&
                                                                !String(item.note ?? "").startsWith("RENEWAL:"))) && (
                                                            <button
                                                                aria-label="Sửa"
                                                                className="btn btn-secondary !p-2"
                                                                onClick={() => openEdit(item)}
                                                            >
                                                                <Pencil size={15} />
                                                            </button>
                                                        )}
                                                        {canDelete && !readOnly && (moduleKey !== "payments" ||
                                                            (item.status !== "Đã thanh toán" &&
                                                                !String(item.note ?? "").startsWith("RENEWAL:"))) && (
                                                            <button
                                                                aria-label={removeActionLabel}
                                                                className="btn btn-danger !p-2"
                                                                onClick={() => remove(item.id)}
                                                            >
                                                                {removeIcon === "trash" ? (
                                                                    <Trash2 size={15} />
                                                                ) : removeIcon === "user-off" ? (
                                                                    <UserRoundX size={15} />
                                                                ) : (
                                                                    <CirclePause size={15} />
                                                                )}
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {!loading && !loadError && filtered.length === 0 && (
                            <div className="p-12 text-center text-sm text-[var(--muted)]">
                                Không có dữ liệu.
                            </div>
                        )}
                    </div>
                </section>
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
                                    {editing ? `Sửa ${title}` : action}
                                </h2>
                                <p className="mt-1 text-xs text-[var(--muted)]">
                                    Nhập thông tin và lưu thay đổi.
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
                            {fields
                                .filter(
                                    (field) =>
                                        !(field.hiddenOnCreate && !editing) &&
                                        !(field.hiddenOnEdit && editing),
                                )
                                .map((field) => {
                                    const options = field.optionsEndpoint
                                        ? (fieldOptions[field.key] ?? [])
                                        : (field.options ?? []).map((option) => ({
                                              value: option,
                                              label: option,
                                              description: undefined,
                                          }));
                                    const currentValue = inputValue(
                                        field,
                                        editing?.[field.key] ??
                                            (field.allowEmptyOption
                                                ? ""
                                                : (options[0]?.value ?? "")),
                                    );
                                    return (
                                        <label key={field.key} className="text-sm font-semibold">
                                            {field.label}
                                            {field.required && (
                                                <span className="text-red-500"> *</span>
                                            )}
                                            {field.type === "duration" ? (
                                                <div className="mt-2 grid grid-cols-3 gap-2">
                                                    {([
                                                        ["durationDays", "Ngày", 1],
                                                        ["durationMonths", "Tháng", 30],
                                                        ["durationYears", "Năm", 365],
                                                    ] as const).map(([name, label, factor]) => {
                                                        const durationDays = Number(editing?.durationDays ?? 0);
                                                        const selectedFactor = durationDays % 365 === 0 ? 365 : durationDays % 30 === 0 ? 30 : 1;
                                                        const current = durationDays > 0 && factor === selectedFactor
                                                            ? String(durationDays / factor)
                                                            : "";
                                                        return (
                                                            <div key={name}>
                                                                <span className="text-xs font-medium text-[var(--muted)]">{label}</span>
                                                                <input
                                                                    name={name}
                                                                    type="number"
                                                                    min="1"
                                                                    step="1"
                                                                    defaultValue={current}
                                                                    className="field mt-1"
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : field.type === "select" || field.optionsEndpoint ? (
                                                <>
                                                    <select
                                                        required={field.required}
                                                        name={field.key}
                                                        defaultValue={currentValue}
                                                        onChange={(event) =>
                                                            setSelectedOptions((current) => ({
                                                                ...current,
                                                                [field.key]: event.target.value,
                                                            }))
                                                        }
                                                        className="field mt-2"
                                                    >
                                                        <option
                                                            value=""
                                                            disabled={!field.allowEmptyOption}
                                                        >
                                                            {field.allowEmptyOption
                                                                ? "Không có gói"
                                                                : "Chọn " + field.label.toLowerCase()}
                                                        </option>
                                                        {options.map((option) => (
                                                            <option
                                                                key={option.value}
                                                                value={option.value}
                                                            >
                                                                {option.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    {field.optionsEndpoint &&
                                                        (() => {
                                                            const selectedValue =
                                                                selectedOptions[field.key] ?? currentValue;
                                                            const selected = options.find(
                                                                (option) => option.value === selectedValue,
                                                            );
                                                            return selected?.description ? (
                                                                <div className="mt-2 rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--muted)]">
                                                                    {selected.description}
                                                                </div>
                                                            ) : null;
                                                        })()}
                                                </>
                                            ) : (
                                                <input
                                                    required={field.required}
                                                    name={field.key}
                                                    type={field.type ?? "text"}
                                                    defaultValue={inputValue(
                                                        field,
                                                        editing?.[field.key] ?? "",
                                                    )}
                                                    className="field mt-2"
                                                />
                                            )}
                                        </label>
                                    );
                                })}
                        </div>
                        {!editing && createResult && (
                            <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                                {createResult}
                            </div>
                        )}
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setOpen(false)}
                            >
                                Hủy
                            </button>
                            <button disabled={saving} className="btn btn-primary" type="submit">
                                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo mới"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </>
    );
}
