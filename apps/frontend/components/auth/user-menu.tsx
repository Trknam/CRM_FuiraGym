"use client";

import { ChevronDown, LogOut, Mail, Phone, Shield, UserRound, X } from "lucide-react";
import { useState } from "react";
import { getRoleLabel } from "@/lib/auth/role-labels";
import { useAuth } from "@/components/auth/auth-context";

export function UserMenu() {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [form, setForm] = useState({ fullName: user.fullName, email: user.email ?? "", phone: user.phone ?? "" });

    async function logout() {
        try { await fetch("/api/auth/logout", { method: "POST", credentials: "include", cache: "no-store" }); }
        finally { window.location.replace("/login"); }
    }

    function openProfile() {
        setForm({ fullName: user.fullName, email: user.email ?? "", phone: user.phone ?? "" });
        setError("");
        setEditing(false);
        setOpen(false);
        setProfileOpen(true);
    }

    function editMemberProfile() { window.location.href = "/member#profile"; }

    async function saveProfile() {
        setSaving(true);
        setError("");
        try {
            const response = await fetch("/api/auth/me", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.message || "Không thể cập nhật thông tin.");
            window.location.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Không thể cập nhật thông tin.");
        } finally { setSaving(false); }
    }

    const roleLabel = getRoleLabel(user.role);
    const initial = user.fullName.trim().charAt(0).toUpperCase() || "U";

    return (
        <div className="relative">
            <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--surface-subtle)]">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-[var(--primary-soft)] text-sm font-bold text-[var(--primary)]">{initial}</div>
                <div className="hidden leading-tight sm:block"><div className="text-sm font-semibold">{user.fullName}</div><div className="text-[11px] text-[var(--muted)]">{roleLabel}</div></div>
                <ChevronDown size={16} className="text-[var(--muted)]" />
            </button>

            {open && <>
                <button type="button" aria-label="Đóng menu tài khoản" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-2xl border border-[var(--border)] bg-white p-2 shadow-xl">
                    <div className="border-b border-[var(--border)] px-3 py-3"><div className="font-semibold">{user.fullName}</div><div className="mt-1 text-xs text-[var(--muted)]">{roleLabel}</div></div>
                    <button type="button" className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-[var(--surface-subtle)]" onClick={openProfile}><UserRound size={17} />Thông tin tài khoản</button>
                    <button type="button" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[var(--danger)] hover:bg-[var(--danger-soft)]" onClick={() => void logout()}><LogOut size={17} />Đăng xuất</button>
                </div>
            </>}

            {profileOpen && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true">
                <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-white p-6 shadow-2xl">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="grid h-12 w-12 place-items-center rounded-full bg-[var(--primary-soft)] text-lg font-bold text-[var(--primary)]">{initial}</div>
                            <div><h2 className="font-bold">Thông tin cá nhân</h2><p className="text-xs text-[var(--muted)]">Chỉ chỉnh sửa thông tin cá nhân của bạn</p></div>
                        </div>
                        <button type="button" onClick={() => setProfileOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--surface-subtle)]" aria-label="Đóng"><X size={18} /></button>
                    </div>
                    <div className="mt-6 space-y-3">
                        {([["fullName", "Họ và tên", UserRound], ["email", "Email", Mail], ["phone", "Số điện thoại", Phone]] as const).map(([key, label, Icon]) => (
                            <label key={key} className="flex items-center gap-3 rounded-xl bg-[var(--surface-subtle)] p-3">
                                <Icon size={17} className="shrink-0 text-[var(--muted)]" />
                                <span className="min-w-0 flex-1"><span className="block text-xs text-[var(--muted)]">{label}</span>{editing ? <input value={form[key]} onChange={(e) => setForm((v) => ({ ...v, [key]: e.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[var(--primary)]" /> : <span className="font-medium">{form[key] || "Chưa cập nhật"}</span>}</span>
                            </label>
                        ))}
                        <div className="flex items-center gap-3 rounded-xl bg-[var(--surface-subtle)] p-3"><Shield size={17} className="text-[var(--muted)]" /><div><div className="text-xs text-[var(--muted)]">Vai trò</div><div className="font-medium">{roleLabel}</div></div></div>
                    </div>
                    {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
                    <div className="mt-6 flex justify-end gap-2">
                        {editing ? <><button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setEditing(false)}>Hủy</button><button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveProfile()}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button></> : <button type="button" className="btn btn-primary" onClick={() => user.role === "MEMBER" ? editMemberProfile() : setEditing(true)}>Chỉnh sửa thông tin cá nhân</button>}
                        {!editing && <button type="button" className="btn btn-secondary" onClick={() => setProfileOpen(false)}>Đóng</button>}
                    </div>
                </div>
            </div>}
        </div>
    );
}
