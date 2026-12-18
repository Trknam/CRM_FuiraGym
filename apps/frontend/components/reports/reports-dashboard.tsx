"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CalendarDays, CheckCircle2, Clock3, CreditCard, Download, RefreshCw, TrendingDown, TrendingUp, UserRoundCheck, Users, Wallet } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

type SeriesItem = { key: string; label: string; value: number };
type BreakdownItem = { label: string; value: number; key?: string };
type ReportData = {
    filters: { from: string; to: string; groupBy: "day" | "week" | "month"; timezone: string; maxRangeDays: number };
    overview: {
        paidRevenue: number; paidTransactions: number; averagePayment: number; pendingAmount: number; pendingTransactions: number;
        newMembers: number; activeMembersCurrent: number; expiringMembersIn7Days: number; expiredMemberships: number; membersWithExpiredMemberships: number;
        inactiveOrBlockedMembers: number; validCheckIns: number;
        previousPeriod: { from: string; to: string; paidRevenue: number; paidTransactions: number; newMembers: number; validCheckIns: number; leadsCreated: number };
        comparison: { revenueChangePercent: number | null; newMembersChange: number; checkInsChange: number; leadsChange: number };
    };
    revenue: { series: SeriesItem[]; byMethod: BreakdownItem[]; byPackage: BreakdownItem[] };
    members: { series: SeriesItem[]; activeCurrent: number; expiringIn7Days: number; expiredMemberships: number; membersWithExpiredMemberships: number; inactiveOrBlocked: number };
    attendance: { series: SeriesItem[]; byWeekday: BreakdownItem[]; byHour: Array<{ label: string; hour: number; value: number }> };
    crm: {
        leadsCreated: number; convertedLeads: number; convertedInPeriod: number; openLeads: number; unqualifiedLeads: number; conversionRate: number;
        activitiesCreated: number; completedActivities: number; pendingActivities: number; overdueActivitiesCurrent: number;
        leadsBySource: BreakdownItem[]; leadsByCampaign: BreakdownItem[]; activitiesByType: BreakdownItem[]; series: SeriesItem[]; conversionRateBasis: string;
    };
    generatedAt: string;
};

const money = (value: number) => `${Math.round(value).toLocaleString("vi-VN")} đ`;
const count = (value: number) => value.toLocaleString("vi-VN");

function localDate(date: Date) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}

function formatDateVi(value: string) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
}

function daysAgo(days: number) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return localDate(date);
}

export function ReportsDashboard() {
    const [from, setFrom] = useState(() => daysAgo(29));
    const [to, setTo] = useState(() => localDate(new Date()));
    const [groupBy, setGroupBy] = useState<"day" | "week" | "month">("day");
    const [data, setData] = useState<ReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const query = new URLSearchParams({ from, to, groupBy });
            const response = await fetch(`/api/reports?${query.toString()}`, { cache: "no-store", credentials: "include" });
            const result = await response.json();
            if (response.status === 401) {
                window.location.replace("/login");
                return;
            }
            if (!response.ok) throw new Error(result.message || "Không thể tải phân tích báo cáo.");
            setData(result.data as ReportData);
        } catch (err) {
            setData(null);
            setError(err instanceof Error ? err.message : "Không thể tải phân tích báo cáo.");
        } finally {
            setLoading(false);
        }
    }, [from, to, groupBy]);

    useEffect(() => { void load(); }, [load]);

    const csvRows = useMemo(() => {
        if (!data) return [];
        return [
            ["Nhóm", "Chỉ số", "Giá trị"],
            ["Tổng quan", "Doanh thu đã thanh toán", String(data.overview.paidRevenue)],
            ["Tổng quan", "Số giao dịch đã thanh toán", String(data.overview.paidTransactions)],
            ["Tổng quan", "Giá trị giao dịch trung bình", String(data.overview.averagePayment)],
            ["Tổng quan", "Khoản chờ thanh toán hiện tại", String(data.overview.pendingAmount)],
            ["Hội viên", "Hội viên mới", String(data.overview.newMembers)],
            ["Hội viên", "Số gói đã hết hạn", String(data.members.expiredMemberships)],
            ["Hội viên", "Số hội viên có gói hết hạn", String(data.members.membersWithExpiredMemberships)],
            ["Hội viên", "Hội viên hoạt động hiện tại", String(data.overview.activeMembersCurrent)],
            ["Check-in", "Lượt check-in hợp lệ", String(data.overview.validCheckIns)],
            ["CRM", "Lead tạo trong kỳ", String(data.crm.leadsCreated)],
            ["CRM", "Lead chuyển đổi theo trạng thái hiện tại", String(data.crm.convertedLeads)],
            ["CRM", "Lead chuyển đổi trong kỳ", String(data.crm.convertedInPeriod)],
            ["CRM", "Tỷ lệ chuyển đổi phần trăm", String(data.crm.conversionRate)],
            ["CRM", "Hoạt động CRM tạo trong kỳ", String(data.crm.activitiesCreated)],
            ["CRM", "Hoạt động CRM đang chờ", String(data.crm.pendingActivities)],
            ["CRM", "Hoạt động CRM quá hạn hiện tại", String(data.crm.overdueActivitiesCurrent)],
            ...data.revenue.series.map((item) => ["Doanh thu theo kỳ", item.label, String(item.value)]),
            ...data.members.series.map((item) => ["Hội viên mới theo kỳ", item.label, String(item.value)]),
            ...data.attendance.series.map((item) => ["Check-in theo kỳ", item.label, String(item.value)]),
            ...data.revenue.byMethod.map((item) => ["Doanh thu theo phương thức", item.label, String(item.value)]),
            ...data.revenue.byPackage.map((item) => ["Doanh thu theo gói", item.label, String(item.value)]),
            ...data.attendance.byWeekday.map((item) => ["Check-in theo thứ", item.label, String(item.value)]),
            ...data.attendance.byHour.map((item) => ["Check-in theo giờ", item.label, String(item.value)]),
            ...data.crm.leadsBySource.map((item) => ["Lead theo nguồn", item.label, String(item.value)]),
            ...data.crm.leadsByCampaign.map((item) => ["Lead theo chiến dịch", item.label, String(item.value)]),
            ...data.crm.activitiesByType.map((item) => ["Hoạt động CRM theo loại", item.label, String(item.value)]),
        ];
    }, [data]);

    function exportCsv() {
        if (!csvRows.length) return;
        const content = "\uFEFF" + csvRows.map((row) => row.map((value) => {
            const safe = /^[=+@\-\t\r]/.test(value) ? `'${value}` : value;
            return `"${safe.replace(/"/g, '""')}"`;
        }).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `fuiragym-bao-cao-${from}-${to}.csv`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function preset(days: number) {
        setFrom(daysAgo(days - 1));
        setTo(localDate(new Date()));
        setGroupBy(days <= 31 ? "day" : days <= 120 ? "week" : "month");
    }

    return (
        <>
            <PageTitle
                title="Báo cáo & phân tích"
                description="Phân tích doanh thu, hội viên, hành vi check-in và hiệu quả chăm sóc khách hàng."
                action={<button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!data || loading}><Download size={16} /> Xuất CSV</button>}
            />
            <div className="space-y-6 px-5 pb-8 md:px-8">
                <section className="card flex flex-col gap-4 p-4 xl:flex-row xl:items-end xl:justify-between">
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[180px_180px_150px]">
                        <label className="text-xs font-semibold text-[var(--muted)]">Từ ngày<input lang="vi" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)]" /></label>
                        <label className="text-xs font-semibold text-[var(--muted)]">Đến ngày<input lang="vi" type="date" value={to} min={from} max={localDate(new Date())} onChange={(event) => setTo(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)]" /></label>
                        <label className="text-xs font-semibold text-[var(--muted)]">Nhóm dữ liệu<select value={groupBy} onChange={(event) => setGroupBy(event.target.value as "day" | "week" | "month")} className="mt-1.5 block h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)]"><option value="day">Theo ngày</option><option value="week">Theo tuần</option><option value="month">Theo tháng</option></select></label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {[{ label: "7 ngày", days: 7 }, { label: "30 ngày", days: 30 }, { label: "90 ngày", days: 90 }, { label: "1 năm", days: 365 }].map((item) => <button key={item.days} type="button" onClick={() => preset(item.days)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold transition hover:border-[var(--primary)] hover:text-[var(--primary)]">{item.label}</button>)}
                        <button type="button" onClick={() => void load()} disabled={loading} className="btn btn-primary"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Phân tích</button>
                    </div>
                </section>

                {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
                {loading && !data && <div className="card p-10 text-center text-sm text-[var(--muted)]">Đang tổng hợp dữ liệu từ các phân hệ…</div>}
                {data && <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                        <span><CalendarDays size={14} className="mr-1 inline" /> {formatDateVi(data.filters.from)} → {formatDateVi(data.filters.to)} · Múi giờ Việt Nam</span>
                        <span>{loading ? "Đang cập nhật…" : `Cập nhật ${new Date(data.generatedAt).toLocaleString("vi-VN")}`}</span>
                    </div>

                    <section>
                        <SectionTitle title="Hiệu quả kinh doanh" detail="Doanh thu chỉ tính giao dịch PAID theo thời điểm xác nhận thanh toán." />
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                            <Metric title="Doanh thu đã thu" value={money(data.overview.paidRevenue)} detail={`${count(data.overview.paidTransactions)} giao dịch`} icon={Wallet} />
                            <Metric title="Giá trị giao dịch TB" value={money(data.overview.averagePayment)} detail="Trên giao dịch đã thanh toán" icon={CreditCard} />
                            <Metric title="Khoản đang chờ" value={money(data.overview.pendingAmount)} detail={`${count(data.overview.pendingTransactions)} giao dịch hiện tại`} icon={Clock3} />
                            <Metric title="Hội viên mới" value={count(data.overview.newMembers)} detail={changeLabel(data.overview.comparison.newMembersChange, "so với kỳ trước")} icon={Users} />
                            <Metric title="Check-in hợp lệ" value={count(data.overview.validCheckIns)} detail={changeLabel(data.overview.comparison.checkInsChange, "so với kỳ trước")} icon={UserRoundCheck} />
                        </div>
                    </section>

                    <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                        <TrendChart title="Xu hướng doanh thu" description="Dòng tiền thực thu theo ngày, tuần hoặc tháng" items={data.revenue.series} format="money" />
                        <div className="card p-5">
                            <SectionTitle title="So sánh kỳ trước" detail={`${data.overview.previousPeriod.from} → ${data.overview.previousPeriod.to}`} />
                            <div className="mt-4 space-y-4">
                                <Comparison label="Doanh thu" current={data.overview.paidRevenue} previous={data.overview.previousPeriod.paidRevenue} format="money" percent={data.overview.comparison.revenueChangePercent} />
                                <Comparison label="Hội viên mới" current={data.overview.newMembers} previous={data.overview.previousPeriod.newMembers} />
                                <Comparison label="Lượt check-in" current={data.overview.validCheckIns} previous={data.overview.previousPeriod.validCheckIns} />
                                <Comparison label="Lead mới" current={data.crm.leadsCreated} previous={data.overview.previousPeriod.leadsCreated} />
                            </div>
                        </div>
                    </section>

                    <section className="grid gap-5 lg:grid-cols-2">
                        <Breakdown title="Doanh thu theo phương thức" description="Chỉ tính các giao dịch đã thanh toán" items={data.revenue.byMethod} format="money" />
                        <Breakdown title="Doanh thu theo gói tập" description="Gói được xác định qua liên kết Payment → Membership → Package" items={data.revenue.byPackage} format="money" />
                    </section>

                    <section>
                        <SectionTitle title="Phân tích hội viên" detail="Trạng thái gói hiện tại được đối chiếu với cùng điều kiện cấp quyền check-in đang áp dụng." />
                        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <Metric title="Đang hoạt động hiện tại" value={count(data.members.activeCurrent)} detail="Có gói hợp lệ và đủ điều kiện tập" icon={CheckCircle2} />
                            <Metric title="Sắp hết hạn" value={count(data.members.expiringIn7Days)} detail="Trong 7 ngày tới tính từ hiện tại" icon={Clock3} />
                            <Metric title="Hội viên có gói hết hạn" value={count(data.members.membersWithExpiredMemberships)} detail={`${count(data.members.expiredMemberships)} gói đã hết hạn · có thể nhiều gói/hội viên`} icon={TrendingDown} />
                            <Metric title="Ngừng hoạt động / khóa" value={count(data.members.inactiveOrBlocked)} detail="Theo trạng thái hồ sơ hội viên" icon={Users} />
                        </div>
                        <TrendChart title="Hội viên mới theo thời gian" description="Theo ngày tham gia hồ sơ hội viên" items={data.members.series} />
                    </section>

                    <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
                        <TrendChart title="Lượt check-in theo thời gian" description="Chỉ đếm bản ghi CheckIn có trạng thái VALID" items={data.attendance.series} />
                        <div className="card p-5">
                            <SectionTitle title="Khung giờ đông khách" detail="Phân bổ check-in theo giờ Việt Nam trong kỳ." />
                            <div className="mt-4 space-y-3">{data.attendance.byHour.length ? data.attendance.byHour.map((item) => <HorizontalBar key={item.hour} label={item.label} value={item.value} max={Math.max(...data.attendance.byHour.map((entry) => entry.value), 1)} />) : <Empty />}</div>
                        </div>
                    </section>

                    <section className="grid gap-5 lg:grid-cols-2">
                        <Breakdown title="Check-in theo thứ" description="Ngày trong tuần có lượt check-in hợp lệ" items={data.attendance.byWeekday} />
                        <div className="card p-5">
                            <SectionTitle title="Hiệu quả CRM" detail="Lead tạo trong kỳ, phân loại theo trạng thái hiện tại." />
                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <MiniMetric label="Lead mới" value={data.crm.leadsCreated} />
                                <MiniMetric label="Đã chuyển đổi" value={data.crm.convertedLeads} />
                                <MiniMetric label="Chuyển đổi trong kỳ" value={data.crm.convertedInPeriod} />
                                <MiniMetric label="Đang theo đuổi" value={data.crm.openLeads} />
                                <MiniMetric label="Không phù hợp" value={data.crm.unqualifiedLeads} />
                            </div>
                            <div className="mt-5 rounded-xl bg-[var(--surface-subtle)] p-4">
                                <div className="flex items-center justify-between text-sm"><span className="font-semibold">Tỷ lệ chuyển đổi</span><strong className="text-lg">{data.crm.conversionRate.toFixed(1)}%</strong></div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.min(100, data.crm.conversionRate)}%` }} /></div>
                                <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">{data.crm.conversionRateBasis}</p>
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                                <MiniMetric label="Hoạt động CRM" value={data.crm.activitiesCreated} />
                                <MiniMetric label="Đã hoàn tất" value={data.crm.completedActivities} />
                                <MiniMetric label="Quá hạn hiện tại" value={data.crm.overdueActivitiesCurrent} />
                            </div>
                        </div>
                    </section>
                    <section className="grid gap-5 lg:grid-cols-2">
                        <TrendChart title="Lead mới theo thời gian" description="Số Lead được tạo trong từng ngày, tuần hoặc tháng" items={data.crm.series} />
                        <Breakdown title="Nguồn Lead" description="Số lượng Lead theo nguồn ghi nhận" items={data.crm.leadsBySource} />
                        <Breakdown title="Lead theo chiến dịch" description="Đối chiếu số Lead được ghi nhận theo chiến dịch quảng cáo hoặc nội dung" items={data.crm.leadsByCampaign} />
                        <Breakdown title="Hoạt động CRM theo loại" description="Cơ cấu các hoạt động chăm sóc được tạo trong kỳ" items={data.crm.activitiesByType} />
                        <div className="card p-5">
                            <SectionTitle title="Tình trạng chăm sóc" detail="Các hoạt động được tạo trong kỳ, phân loại theo trạng thái hiện tại." />
                            <div className="mt-4 grid grid-cols-3 gap-3">
                                <MiniMetric label="Đã hoàn tất" value={data.crm.completedActivities} />
                                <MiniMetric label="Chưa xử lý" value={data.crm.pendingActivities} />
                                <MiniMetric label="Quá hạn hiện tại" value={data.crm.overdueActivitiesCurrent} />
                            </div>
                        </div>
                    </section>
                    <p className="text-[11px] leading-5 text-[var(--muted)]">Quy ước: doanh thu lấy theo paidAt và trạng thái PAID; giao dịch PENDING được tách riêng, CANCELLED không tính doanh thu; check-in chỉ tính VALID. Số hội viên hoạt động dùng cùng điều kiện đủ quyền tập với hệ thống check-in. Dữ liệu lịch sử chuyển đổi Lead chưa có timestamp riêng nên tỷ lệ CRM phản ánh trạng thái hiện tại của Lead được tạo trong kỳ.</p>
                </>}
            </div>
        </>
    );
}

function changeLabel(value: number, suffix: string) {
    if (value > 0) return `Tăng ${count(value)} ${suffix}`;
    if (value < 0) return `Giảm ${count(Math.abs(value))} ${suffix}`;
    return `Không đổi ${suffix}`;
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
    return <div className="mb-4"><h2 className="text-base font-bold">{title}</h2>{detail && <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{detail}</p>}</div>;
}

function Metric({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: typeof Activity }) {
    return <article className="card min-w-0 p-4"><div className="flex items-start justify-between gap-2"><span className="text-xs font-semibold text-[var(--muted)]">{title}</span><Icon size={17} className="shrink-0 text-[var(--primary)]" /></div><div className="mt-3 break-words text-xl font-bold tracking-tight">{value}</div><p className="mt-1 text-[11px] leading-4 text-[var(--muted)]">{detail}</p></article>;
}

function MiniMetric({ label, value }: { label: string; value: number }) {
    return <div className="rounded-xl border border-[var(--border)] p-3"><div className="text-lg font-bold">{count(value)}</div><div className="mt-1 text-[11px] text-[var(--muted)]">{label}</div></div>;
}

function TrendChart({ title, description, items, format = "count" }: { title: string; description: string; items: SeriesItem[]; format?: "count" | "money" }) {
    const max = Math.max(...items.map((item) => item.value), 1);
    const mid = max / 2;
    const valueLabel = (value: number) => format === "money" ? money(value) : count(Math.round(value));
    const chartWidth = Math.max(560, items.length * 28);
    const points = items.map((item, index) => ({
        ...item,
        x: items.length <= 1 ? 500 : 20 + index / (items.length - 1) * 960,
        y: 176 - item.value / max * 156,
    }));
    const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
    const areaPath = points.length ? `${linePath} L ${points[points.length - 1].x} 180 L ${points[0].x} 180 Z` : "";
    return <section className="card min-w-0 p-5">
        <SectionTitle title={title} detail={description} />
        {items.length ? <>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                <div className="flex h-52 flex-col justify-between pb-1 text-right text-[10px] font-semibold tabular-nums text-[var(--muted)]">
                    <span>{valueLabel(max)}</span><span>{valueLabel(mid)}</span><span>0</span>
                </div>
                <div className="min-w-0 overflow-x-auto">
                    {format === "money" ? (
                        <svg
                            role="img"
                            aria-label={`${title}: biểu đồ đường gồm ${items.length} mốc dữ liệu`}
                            viewBox="0 0 1000 190"
                            width={chartWidth}
                            height="208"
                            preserveAspectRatio="none"
                            className="block border-b border-[var(--border)]"
                        >
                            <line x1="0" y1="20" x2="1000" y2="20" stroke="currentColor" opacity=".12" strokeDasharray="4 4" />
                            <line x1="0" y1="98" x2="1000" y2="98" stroke="currentColor" opacity=".12" strokeDasharray="4 4" />
                            <line x1="0" y1="180" x2="1000" y2="180" stroke="currentColor" opacity=".25" />
                            <path d={areaPath} fill="var(--primary)" opacity=".10" />
                            <path d={linePath} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                            {points.map((point) => <g key={point.key}>
                                <circle cx={point.x} cy={point.y} r="4" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" vectorEffect="non-scaling-stroke">
                                    <title>{point.label}: {money(point.value)}</title>
                                </circle>
                            </g>)}
                        </svg>
                    ) : (
                        <div className="relative h-52 min-w-[560px] border-b border-[var(--border)]">
                            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-1">
                                <div className="border-t border-dashed border-[var(--border)]" />
                                <div className="border-t border-dashed border-[var(--border)]" />
                                <div className="border-t border-[var(--border)]" />
                            </div>
                            <div className="relative flex h-full items-end gap-1 px-1 sm:gap-2">
                                {items.map((item) => <div key={item.key} className="group flex h-full min-w-[12px] flex-1 flex-col justify-end" title={`${item.label}: ${count(item.value)}`}>
                                    <div className="mb-1 truncate text-center text-[9px] font-semibold text-[var(--foreground)] opacity-0 transition group-hover:opacity-100">{count(item.value)}</div>
                                    <div role="img" aria-label={`${item.label}: ${count(item.value)}`} className="w-full rounded-t-md bg-[var(--primary)]/75 transition group-hover:bg-[var(--primary)]" style={{ height: `${item.value > 0 ? Math.max(3, item.value / max * 88) : 1}%` }} />
                                </div>)}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <div className="mt-2 flex justify-between gap-2 pl-10 text-[10px] font-semibold text-[var(--muted)]"><span>{items[0].label}</span><span>{items[Math.floor((items.length - 1) / 2)]?.label}</span><span>{items[items.length - 1].label}</span></div>
        </> : <Empty />}
    </section>;
}

function Breakdown({ title, description, items, format = "count" }: { title: string; description: string; items: BreakdownItem[]; format?: "count" | "money" }) {
    const max = Math.max(...items.map((item) => item.value), 1);
    const total = items.reduce((sum, item) => sum + item.value, 0);
    return <section className="card p-5"><div className="flex items-start justify-between gap-3"><div><SectionTitle title={title} detail={description} /></div><span className="text-xs font-semibold text-[var(--muted)]">{format === "money" ? money(total) : count(total)}</span></div>{items.length ? <div className="space-y-3">{items.slice(0, 8).map((item) => <HorizontalBar key={item.key ?? item.label} label={item.label} value={item.value} max={max} format={format} />)}</div> : <Empty />}</section>;
}

function HorizontalBar({ label, value, max, format = "count" }: { label: string; value: number; max: number; format?: "count" | "money" }) {
    return <div><div className="mb-1 flex items-center justify-between gap-3 text-xs"><span className="truncate">{label}</span><strong className="shrink-0">{format === "money" ? money(value) : count(value)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.max(0, value / max * 100)}%` }} /></div></div>;
}

function Comparison({ label, current, previous, format = "count", percent }: { label: string; current: number; previous: number; format?: "count" | "money"; percent?: number | null }) {
    const diff = percent ?? (current - previous);
    const positive = diff >= 0;
    const Icon = positive ? TrendingUp : TrendingDown;
    const tone = percent === null ? "text-[var(--muted)]" : positive ? "text-emerald-600" : "text-rose-600";
    const revenueFirstPeriod = percent === null && previous === 0 && current > 0;
    const noRevenueBothPeriods = percent === null && previous === 0 && current === 0;
    return <div className="flex items-center justify-between gap-3"><div><div className="text-sm font-semibold">{label}</div><div className="mt-0.5 text-xs text-[var(--muted)]">Kỳ này {format === "money" ? money(current) : count(current)} · Kỳ trước {format === "money" ? money(previous) : count(previous)}</div></div><div className={`flex shrink-0 items-center gap-1 text-xs font-bold ${tone}`}>{percent === null ? null : <Icon size={14} />}{revenueFirstPeriod ? `Mới phát sinh +${money(current)}` : noRevenueBothPeriods ? "Không phát sinh" : percent === undefined ? `${diff > 0 ? "+" : ""}${count(diff)}` : percent === null ? "Không có doanh thu kỳ trước" : `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`}</div></div>;
}

function Empty() {
    return <div className="py-8 text-center text-xs text-[var(--muted)]">Không có dữ liệu trong khoảng thời gian này.</div>;
}