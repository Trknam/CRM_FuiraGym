"use client";
import { Search, X } from "lucide-react";
export function SearchInput({ value, onChange, placeholder = "Tìm kiếm..." }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
    return <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5"><Search size={17} className="text-[var(--subtle)]" /><input value={value} onChange={(event) => onChange(event.target.value)} className="w-full bg-transparent text-sm outline-none" placeholder={placeholder} />{value && <button type="button" onClick={() => onChange("")} aria-label="Xóa tìm kiếm"><X size={15} className="text-[var(--subtle)]" /></button>}</div>;
}