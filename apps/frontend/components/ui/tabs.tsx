"use client";
import type { ReactNode } from "react";
export function Tabs({ tabs, value, onChange }: { tabs: Array<{ key: string; label: string; content?: ReactNode }>; value: string; onChange: (key: string) => void }) {
    const current = tabs.find((tab) => tab.key === value) ?? tabs[0];
    return <div><div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">{tabs.map((tab) => <button key={tab.key} type="button" onClick={() => onChange(tab.key)} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab.key === value ? "border-[var(--primary)] text-[var(--primary)]" : "border-transparent text-[var(--muted)]"}`}>{tab.label}</button>)}</div><div className="pt-4">{current?.content}</div></div>;
}