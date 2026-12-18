import type { LucideIcon } from "lucide-react";
import Link from "next/link";

export function StatCard({
    label,
    value,
    change,
    changeTone = "neutral",
    icon: Icon,
    href,
}: {
    label: string;
    value: string;
    change: string;
    changeTone?: "positive" | "warning" | "neutral";
    icon: LucideIcon;
    href: string;
}) {
    return (
        <div className="card p-5">
            <div className="mb-5 flex items-center justify-between">
                <Link
                    href={href}
                    aria-label={`Mở ${label}`}
                    className="stat-icon-link grid h-10 w-10 place-items-center rounded-xl bg-[#f1f0ff] text-[#635bff]"
                >
                    <Icon size={19} />
                </Link>
                <span className={`max-w-[60%] text-right text-xs font-semibold ${
                    changeTone === "positive" ? "text-emerald-600" :
                    changeTone === "warning" ? "text-amber-700" : "text-[var(--muted)]"
                }`}>{change}</span>
            </div>
            <div className="text-2xl font-bold">{value}</div>
            <div className="mt-1 text-sm text-[#667085]">{label}</div>
        </div>
    );
}
