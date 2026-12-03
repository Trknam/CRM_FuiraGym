"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Setting = { id: string; name: string; value: string; group: string };
type Center = { id: string; code: string; name: string; address: string | null; phone: string | null; email: string | null };

const paymentFields = [
    { name: "PAYMENT_BANK_ID", label: "Ngân hàng", placeholder: "MB", defaultValue: "MB" },
    {
        name: "PAYMENT_ACCOUNT_NO",
        label: "Số tài khoản",
        placeholder: "0377433503",
        defaultValue: "0377433503",
    },
    {
        name: "PAYMENT_ACCOUNT_NAME",
        label: "Tên tài khoản",
        placeholder: "Trần Khánh Nam",
        defaultValue: "Trần Khánh Nam",
    },
];

export default function GeneralSettingsPage() {
    const [settings, setSettings] = useState<Setting[]>([]);
    const [center, setCenter] = useState<Center | null>(null);
    const [centerValues, setCenterValues] = useState({ name: "", address: "", phone: "", email: "" });
    const [values, setValues] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [savingCenter, setSavingCenter] = useState(false);
    const [savingPayment, setSavingPayment] = useState(false);
    const [message, setMessage] = useState("");

    useEffect(() => {
        void loadSettings();
    }, []);

    async function loadSettings() {
        try {
            const response = await fetch("/api/settings", { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message ?? "Không thể tải cài đặt.");
            const data = Array.isArray(result.data) ? (result.data as Setting[]) : [];
            setSettings(data);
            setValues(
                Object.fromEntries(
                    paymentFields.map((field) => [
                        field.name,
                        data.find((item) => item.name === field.name)?.value ?? field.defaultValue,
                    ]),
                ),
            );
            const centerResponse = await fetch("/api/settings/center", { cache: "no-store" });
            const centerResult = await centerResponse.json();
            if (!centerResponse.ok) throw new Error(centerResult.message ?? "Không thể tải thông tin trung tâm.");
            const centerData = centerResult.data as Center;
            setCenter(centerData);
            setCenterValues({
                name: centerData.name ?? "",
                address: centerData.address ?? "",
                phone: centerData.phone ?? "",
                email: centerData.email ?? "",
            });
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Không thể tải cài đặt.");
        } finally {
            setLoading(false);
        }
    }

    async function saveCenterSettings() {
        setSavingCenter(true);
        setMessage("");
        try {
            const response = await fetch("/api/settings/center", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(centerValues),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message ?? "Không thể lưu thông tin trung tâm.");
            setCenter(result.data);
            setMessage("Đã lưu thông tin trung tâm.");
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Không thể lưu thông tin trung tâm.");
        } finally {
            setSavingCenter(false);
        }
    }

    async function savePaymentSettings() {
        setSavingPayment(true);
        setMessage("");
        try {
            for (const field of paymentFields) {
                const current = settings.find((item) => item.name === field.name);
                const body = {
                    name: field.name,
                    value: values[field.name] ?? "",
                    group: "Thanh toán",
                };
                const response = await fetch("/api/settings", {
                    method: current ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(current ? { id: current.id, ...body } : body),
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.message ?? "Không thể lưu cài đặt.");
            }
            await loadSettings();
            setMessage("Đã lưu cấu hình tài khoản nhận tiền.");
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Không thể lưu cài đặt.");
        } finally {
            setSavingPayment(false);
        }
    }

    return (
        <div className="space-y-6">
            <div className="card p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold">Cài đặt chung</h1>
                        <p className="mt-2 text-sm text-[var(--muted)]">
                            Các thiết lập chung của hệ thống FuiraGym.
                        </p>
                    </div>
                    <Link href="/settings" className="btn btn-secondary">
                        ← Quay lại Cài đặt
                    </Link>
                </div>
            </div>

            <div className="card overflow-hidden">
                <div className="border-b border-[var(--border)] p-6">
                    <h2 className="text-lg font-semibold">Thông tin trung tâm</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Thông tin này được hiển thị cho hội viên trong khu vực FuiraGym.</p>
                </div>
                <div className="grid gap-4 p-6 md:grid-cols-2">
                    {(["name", "phone", "email", "address"] as const).map((key) => (
                        <label key={key} className={`text-sm font-medium ${key === "address" ? "md:col-span-2" : ""}`}>
                            {key === "name" ? "Tên trung tâm" : key === "phone" ? "Số điện thoại" : key === "email" ? "Email" : "Địa chỉ"}
                            {key === "address" ? (
                                <textarea value={centerValues[key]} onChange={(e) => setCenterValues((v) => ({ ...v, [key]: e.target.value }))} className="field mt-2 min-h-24 w-full" disabled={loading || savingCenter} />
                            ) : (
                                <input value={centerValues[key]} onChange={(e) => setCenterValues((v) => ({ ...v, [key]: e.target.value }))} className="field mt-2" disabled={loading || savingCenter} />
                            )}
                        </label>
                    ))}
                </div>
                <div className="flex items-center gap-3 px-6 pb-6">
                    <button type="button" onClick={saveCenterSettings} disabled={loading || savingCenter || !center} className="btn btn-primary">
                        {savingCenter ? "Đang lưu..." : "Lưu thông tin trung tâm"}
                    </button>
                    {center?.code && <span className="text-xs text-[var(--muted)]">Mã trung tâm: {center.code}</span>}
                </div>
            </div>

            <div className="card overflow-hidden">
                <div className="border-b border-[var(--border)] p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-semibold">Tài khoản nhận thanh toán</h2>
                            <p className="mt-1 text-sm text-[var(--muted)]">
                                Tài khoản dùng để nhận chuyển khoản và tạo mã VietQR.
                            </p>
                        </div>
                        <div className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700">
                            MB Bank
                        </div>
                    </div>
                </div>
                <div className="grid gap-4 p-6 md:grid-cols-3">
                    {paymentFields.map((field) => (
                        <label key={field.name} className="text-sm font-medium">
                            {field.label}
                            <input
                                value={values[field.name] ?? ""}
                                onChange={(event) =>
                                    setValues((current) => ({
                                        ...current,
                                        [field.name]: event.target.value,
                                    }))
                                }
                                placeholder={field.placeholder}
                                disabled={loading || savingPayment}
                                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                            />
                        </label>
                    ))}
                </div>
                <div className="mx-6 mb-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-blue-700">
                        Xem trước tài khoản nhận tiền
                    </div>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <div className="text-lg font-bold text-slate-900">
                                {values.PAYMENT_ACCOUNT_NAME || "Chưa có tên tài khoản"}
                            </div>
                            <div className="mt-1 text-sm text-slate-600">
                                {values.PAYMENT_ACCOUNT_NO || "Chưa có số tài khoản"}
                            </div>
                        </div>
                        <div className="rounded-xl bg-white px-4 py-3 text-right shadow-sm">
                            <div className="text-xs text-slate-500">Ngân hàng</div>
                            <div className="font-bold text-slate-900">
                                {values.PAYMENT_BANK_ID || "Chưa cấu hình"}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3 px-6 pb-6">
                    <button
                        type="button"
                        onClick={savePaymentSettings}
                        disabled={loading || savingPayment}
                        className="btn btn-primary"
                    >
                        {savingPayment ? "Đang lưu..." : "Lưu cấu hình thanh toán"}
                    </button>
                    {message && <span className="text-sm">{message}</span>}
                </div>
            </div>
        </div>
    );
}
