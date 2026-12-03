"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";

type SearchItem = {
    id: string;
    label: string;
    description: string;
    href: string;
    type: "Hội viên" | "Lead" | "Gói tập" | "Trainer" | "Bài tập" | "Chức năng";
};

const modules: SearchItem[] = [
    { id: "module-dashboard", label: "Dashboard", description: "Tổng quan hệ thống", href: "/", type: "Chức năng" },
    { id: "module-leads", label: "Leads", description: "Khách hàng tiềm năng", href: "/leads", type: "Chức năng" },
    { id: "module-members", label: "Hội viên", description: "Quản lý hội viên", href: "/members", type: "Chức năng" },
    { id: "module-packages", label: "Gói tập", description: "Quản lý sản phẩm gói tập", href: "/packages", type: "Chức năng" },
    { id: "module-payments", label: "Thanh toán", description: "Giao dịch và doanh thu", href: "/payments", type: "Chức năng" },
    { id: "module-checkin", label: "Check-in", description: "Lịch sử vào tập", href: "/checkin", type: "Chức năng" },
    { id: "module-trainers", label: "Huấn luyện viên", description: "Quản lý PT / Trainer", href: "/trainers", type: "Chức năng" },
    { id: "module-exercises", label: "Bài tập", description: "Exercise Database", href: "/exercises", type: "Chức năng" },
    { id: "module-ai", label: "AI Workout", description: "Tạo kế hoạch tập luyện", href: "/ai-workout", type: "Chức năng" },
    { id: "module-crm", label: "CRM chăm sóc", description: "Follow-up và chăm sóc khách hàng", href: "/crm", type: "Chức năng" },
    { id: "module-reports", label: "Báo cáo", description: "Báo cáo hoạt động và doanh thu", href: "/reports", type: "Chức năng" },
];

function normalize(value: unknown) {
    return String(value ?? "").trim().toLowerCase();
}

export function GlobalSearch() {
    const [query, setQuery] = useState("");
    const [items, setItems] = useState<SearchItem[]>([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [searchError, setSearchError] = useState("");
    const [retryToken, setRetryToken] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                inputRef.current?.focus();
                setOpen(true);
            }
            if (event.key === "Escape") {
                setOpen(false);
                inputRef.current?.blur();
            }
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    useEffect(() => {
        function onPointerDown(event: MouseEvent) {
            if (!containerRef.current?.contains(event.target as Node)) {
                setOpen(false);
                inputRef.current?.blur();
            }
        }
        document.addEventListener("mousedown", onPointerDown);
        return () => document.removeEventListener("mousedown", onPointerDown);
    }, []);

    useEffect(() => {
        const q = normalize(query);
        if (!q) {
            setItems([]);
            setSearchError("");
            setLoading(false);
            return;
        }

        let cancelled = false;
        const timer = window.setTimeout(async () => {
            setLoading(true);
            setSearchError("");
            const sources: Array<{ endpoint: string; type: SearchItem["type"]; href: string; getLabel: (x: Record<string, unknown>) => string; getDescription: (x: Record<string, unknown>) => string }> = [
                { endpoint: `/api/members/search?q=${encodeURIComponent(query)}`, type: "Hội viên", href: "/members", getLabel: (x) => String(x.name ?? "Hội viên"), getDescription: (x) => `${x.memberCode ?? ""} · ${x.phone ?? ""} · ${x.package ?? "Chưa có gói"}` },
                { endpoint: "/api/leads", type: "Lead", href: "/leads", getLabel: (x) => String(x.name ?? "Lead"), getDescription: (x) => `${x.phone ?? ""} · ${x.status ?? ""}` },
                { endpoint: "/api/packages?status=all", type: "Gói tập", href: "/packages", getLabel: (x) => String(x.name ?? "Gói tập"), getDescription: (x) => `${Number(x.price ?? 0).toLocaleString("vi-VN")} VNĐ · ${x.duration ?? ""} tháng` },
                { endpoint: "/api/trainers", type: "Trainer", href: "/trainers", getLabel: (x) => String(x.name ?? "Trainer"), getDescription: (x) => `${x.phone ?? ""} · ${x.specialty ?? ""}` },
                { endpoint: "/api/exercises", type: "Bài tập", href: "/exercises", getLabel: (x) => String(x.name ?? "Bài tập"), getDescription: (x) => `${x.muscle ?? ""} · ${x.equipment ?? "Không yêu cầu"}` },
            ];

            const sourceErrors: string[] = [];
            const responses = await Promise.all(
                sources.map(async (source) => {
                    try {
                        const response = await fetch(source.endpoint, { cache: "no-store" });
                        if (!response.ok) {
                            sourceErrors.push(`${source.type}: API trả về HTTP ${response.status}.`);
                            return [] as SearchItem[];
                        }
                        const result = await response.json();
                        if (!Array.isArray(result.data)) {
                            sourceErrors.push(`${source.type}: API trả về dữ liệu không hợp lệ.`);
                            return [] as SearchItem[];
                        }
                        return result.data
                            .filter((item: Record<string, unknown>) => {
                                const haystack = Object.values(item).map(normalize).join(" ");
                                return haystack.includes(q);
                            })
                            .slice(0, 5)
                            .map((item: Record<string, unknown>, index: number) => ({
                                id: `${source.type}-${String(item.id ?? index)}`,
                                label: source.getLabel(item),
                                description: source.getDescription(item),
                                href: source.type === "Hội viên" && item.id
                                    ? `/members/${encodeURIComponent(String(item.id))}`
                                    : source.href,
                                type: source.type,
                            }));
                    } catch (cause) {
                        sourceErrors.push(`${source.type}: ${cause instanceof Error ? cause.message : "Không thể kết nối API."}`);
                        return [] as SearchItem[];
                    }
                }),
            );

            if (!cancelled) {
                const entityResults = responses.flat();
                const moduleResults = modules.filter((item) =>
                    `${normalize(item.label)} ${normalize(item.description)}`.includes(q),
                );
                setItems([...entityResults, ...moduleResults].slice(0, 12));
                setSearchError(sourceErrors.length ? `Một số nguồn tìm kiếm gặp lỗi: ${sourceErrors.join(" · ")}` : "");
                setLoading(false);
            }
        }, 180);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [query, retryToken]);

    const visible = useMemo(() => items, [items]);

    return (
        <div ref={containerRef} className="relative hidden sm:block">
            <div className={`flex w-[320px] items-center gap-2 rounded-xl border bg-[#fafbfc] px-3 py-2 ${open ? "border-[#635bff] ring-2 ring-[#635bff]/10" : "border-[#e8ebf2]"}`}>
                <Search size={16} className="shrink-0 text-[#98a2b3]" />
                <input
                    ref={inputRef}
                    value={query}
                    onFocus={() => setOpen(true)}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" && visible[0]) {
                            window.location.href = visible[0].href;
                            setOpen(false);
                        }
                    }}
                    className="w-full bg-transparent text-sm outline-none"
                    placeholder="Tìm hội viên, lead, gói tập..."
                />
                {query ? (
                    <button type="button" onClick={() => setQuery("")} className="text-[#98a2b3]" aria-label="Xóa tìm kiếm">
                        <X size={15} />
                    </button>
                ) : null}
            </div>

            {open && (query || loading) && (
                <>
                    <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Đóng tìm kiếm" onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[420px] overflow-hidden rounded-2xl border border-[#e8ebf2] bg-white shadow-xl">
                        {loading ? (
                            <div className="p-5 text-center text-sm text-[#98a2b3]">Đang tìm kiếm...</div>
                        ) : visible.length ? (
                            <div className="max-h-[440px] overflow-y-auto p-2">
                                {searchError && <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"><span>{searchError}</span><button type="button" className="font-semibold underline" onClick={() => setRetryToken((value) => value + 1)}>Thử lại</button></div>}
                                {visible.map((item) => (
                                    <Link key={item.id} href={item.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-[#f7f7fb]">
                                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f1f0ff] text-[#635bff]">
                                            <Search size={15} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="truncate text-sm font-semibold">{item.label}</span>
                                                <span className="shrink-0 rounded-md bg-[#f2f4f7] px-1.5 py-0.5 text-[10px] font-semibold text-[#667085]">{item.type}</span>
                                            </div>
                                            <div className="truncate text-xs text-[#98a2b3]">{item.description}</div>
                                        </div>
                                        <ArrowRight size={15} className="shrink-0 text-[#98a2b3]" />
                                    </Link>
                                ))}
                            </div>
                        ) : searchError ? (
                            <div className="p-6 text-center">
                                <div className="text-sm font-semibold text-[var(--danger)]">Không thể hoàn tất tìm kiếm</div>
                                <div className="mt-1 text-xs text-[#98a2b3]">{searchError}</div>
                                <button type="button" className="btn btn-secondary mt-4" onClick={() => setRetryToken((value) => value + 1)}>Thử lại</button>
                            </div>
                        ) : (
                            <div className="p-6 text-center">
                                <div className="text-sm font-semibold">Không tìm thấy kết quả</div>
                                <div className="mt-1 text-xs text-[#98a2b3]">Thử tên, số điện thoại hoặc tên chức năng khác.</div>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}