function formatMoney(value: number): string {
    return `${Math.round(value).toLocaleString("vi-VN")} VNĐ`;
}

function formatCompactMoney(value: number): string {
    if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
    if (value >= 1_000) return `${Math.round(value / 1_000).toLocaleString("vi-VN")} nghìn`;
    return value.toLocaleString("vi-VN");
}

export function RevenueChart({ values }: { values: Array<{ label: string; value: number }> }) {
    const max = Math.max(...values.map((item) => item.value), 0);
    const total = values.reduce((sum, item) => sum + item.value, 0);
    const average = values.length ? total / values.length : 0;
    const topMonth = values.reduce<(typeof values)[number] | null>((top, item) => !top || item.value > top.value ? item : top, null);
    const ticks = [max, max / 2, 0];

    return (
        <section className="card min-w-0 p-5">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="font-bold">Doanh thu thực thu</h3>
                    <p className="mt-1 text-xs text-[var(--muted)]">6 tháng gần nhất · Chỉ tính giao dịch đã thanh toán</p>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-right">
                    <div className="text-[10px] font-medium text-[var(--muted)]">Tổng 6 tháng</div>
                    <div className="text-sm font-bold tabular-nums">{formatMoney(total)}</div>
                </div>
            </div>

            {values.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-sm text-[var(--muted)]">Chưa có dữ liệu doanh thu.</div>
            ) : max === 0 ? (
                <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm text-[var(--muted)]">Chưa phát sinh doanh thu trong khoảng thời gian này.</div>
            ) : (
                <>
                    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                        <div className="flex h-52 flex-col justify-between pb-1 text-right text-[10px] font-medium tabular-nums text-[var(--muted)]">
                            {ticks.map((tick, index) => <span key={index}>{formatCompactMoney(tick)}</span>)}
                        </div>
                        <div className="relative h-52 min-w-0 border-b border-[var(--border)]">
                            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-1">
                                <div className="border-t border-dashed border-[var(--border)]" />
                                <div className="border-t border-dashed border-[var(--border)]" />
                                <div className="border-t border-[var(--border)]" />
                            </div>
                            <div className="relative flex h-full items-end gap-2 px-1 sm:gap-4">
                                {values.map((item) => {
                                    const height = item.value > 0 ? Math.max(4, item.value / max * 88) : 1;
                                    return (
                                        <div key={item.label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${item.label}: ${formatMoney(item.value)}`}>
                                            <span className="mb-1 max-w-full truncate text-center text-[9px] font-semibold tabular-nums text-[var(--foreground)]">{formatCompactMoney(item.value)}</span>
                                            <div
                                                role="img"
                                                aria-label={`${item.label}: ${formatMoney(item.value)}`}
                                                className="w-full max-w-12 rounded-t-md bg-[var(--primary)]/75 transition-colors group-hover:bg-[var(--primary)]"
                                                style={{ height: `${height}%` }}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    <div className="mt-2 grid gap-2 pl-11 text-center text-[10px] font-semibold text-[var(--muted)]" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}>
                        {values.map((item) => <span key={item.label} className="truncate">{item.label}</span>)}
                    </div>
                </>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4">
                <div>
                    <div className="text-[10px] text-[var(--muted)]">Trung bình / tháng</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(average)}</div>
                </div>
                <div>
                    <div className="text-right text-[10px] text-[var(--muted)]">Tháng cao nhất</div>
                    <div className="mt-1 text-right text-sm font-semibold tabular-nums">{formatMoney(max)}</div>
                    <div className="text-right text-[10px] text-[var(--muted)]">{topMonth?.label ?? "—"}</div>
                </div>
            </div>
        </section>
    );
}
