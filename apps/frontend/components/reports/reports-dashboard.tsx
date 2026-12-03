"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, CheckCircle2, CircleDollarSign, Clock3, RefreshCw, Users, UserRoundCheck } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

type ReportItem = { id: string; name: string; type: string; period: string; status: string };

function parseMoney(value: string) {
    const number = Number(value.replace(/[^\d-]/g, ""));
    return Number.isFinite(number) ? number : 0;
}

function money(value: number) {
    return `${Math.round(value).toLocaleString("vi-VN")} VNĐ`;
}

function iconFor(type: string) {
    if (type === "Doanh thu") return CircleDollarSign;
    if (type === "Thanh toán") return CheckCircle2;
    if (type === "Hội viên") return Users;
    if (type === "Check-in") return UserRoundCheck;
    return BarChart3;
}

export function ReportsDashboard() {
    const [items, setItems] = useState<ReportItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await fetch("/api/reports", { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Không thể tải báo cáo.");
            setItems(Array.isArray(result.data) ? result.data : []);
            setUpdatedAt(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể tải báo cáo.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const revenueMonth = parseMoney(items.find((item) => item.id === "revenue-month")?.status ?? "0");
    const revenueTotal = parseMoney(items.find((item) => item.id === "revenue-total")?.status ?? "0");
    const pending = parseMoney(items.find((item) => item.id === "due")?.status ?? "0");
    const memberText = items.find((item) => item.id === "members")?.status ?? "0 hội viên";
    const checkinText = items.find((item) => item.id === "checkins")?.status ?? "0 lượt";
    const crmText = items.find((item) => item.id === "leads")?.status ?? "0 follow-up";

    return (
        <>
            <PageTitle
                title="Báo cáo"
                description="Tổng hợp doanh thu, hội viên, check-in và hoạt động CRM từ dữ liệu hệ thống."
                action={<button type="button" className="btn btn-secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Làm mới</button>}
            />
            <div className="px-5 pb-8 md:px-8">
                {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

                <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric title="Doanh thu tháng" value={money(revenueMonth)} icon={CircleDollarSign} />
                    <Metric title="Tổng doanh thu" value={money(revenueTotal)} icon={BarChart3} />
                    <Metric title="Còn phải thu" value={money(pending)} icon={Clock3} />
                    <Metric title="Hội viên" value={memberText} icon={Users} />
                </div>

                <div className="grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
                    <section className="card p-6">
                        <div className="flex items-center justify-between gap-3">
                            <div><h2 className="text-lg font-bold">Tình hình vận hành</h2><p className="mt-1 text-sm text-[var(--muted)]">Số liệu được lấy từ PostgreSQL thông qua API báo cáo.</p></div>
                            {updatedAt && <span className="text-xs text-[var(--muted)]">Cập nhật {updatedAt.toLocaleTimeString("vi-VN")}</span>}
                        </div>
                        <div className="mt-6 space-y-5">
                            <ProgressRow label="Check-in 7 ngày gần nhất" value={checkinText} percent={Math.min(100, Math.max(8, Number(checkinText.match(/\d+/)?.[0] ?? 0) * 3))} />
                            <ProgressRow label="CRM cần xử lý" value={crmText} percent={Math.min(100, Math.max(8, Number(crmText.match(/\d+/)?.[0] ?? 0) * 5))} />
                            <ProgressRow label="Khoản chờ thanh toán" value={money(pending)} percent={revenueTotal > 0 ? Math.min(100, (pending / revenueTotal) * 100) : 0} />
                        </div>
                    </section>

                    <section className="card p-6">
                        <h2 className="text-lg font-bold">Chỉ số báo cáo</h2>
                        <div className="mt-5 space-y-3">
                            {items.map((item) => {
                                const Icon = iconFor(item.type);
                                return <div key={item.id} className="flex items-center gap-3 rounded-xl bg-[var(--surface-subtle)] p-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-white text-[var(--primary)]"><Icon size={17} /></div><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{item.name}</div><div className="text-xs text-[var(--muted)]">{item.period}</div></div><div className="max-w-[45%] text-right text-xs font-semibold">{item.status}</div></div>;
                            })}
                            {!loading && items.length === 0 && <div className="py-8 text-center text-sm text-[var(--muted)]">Chưa có dữ liệu báo cáo.</div>}
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}

function Metric({ title, value, icon: Icon }: { title: string; value: string; icon: typeof BarChart3 }) {
    return <section className="card p-5"><div className="flex items-start justify-between gap-3"><div><div className="text-xs font-semibold text-[var(--muted)]">{title}</div><div className="mt-2 text-xl font-bold tracking-tight">{value}</div></div><div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]"><Icon size={19} /></div></div></section>;
}

function ProgressRow({ label, value, percent }: { label: string; value: string; percent: number }) {
    return <div><div className="mb-2 flex items-center justify-between gap-3 text-sm"><span className="font-medium">{label}</span><span className="font-semibold text-[var(--muted)]">{value}</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]"><div className="h-full rounded-full bg-[var(--primary)] transition-all" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></div></div>;
}