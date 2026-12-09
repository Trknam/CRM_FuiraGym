"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Search, UserRound, XCircle } from "lucide-react";
import { CrudModulePage } from "@/components/modules/crud-module-page";
import { CheckinQrScanner } from "@/components/modules/checkin-qr-scanner";

type EligibleMember = {
    id: string;
    name: string;
    memberCode: string;
    phone: string;
    package: string;
    endDate: string | null;
};

type CheckinResult = { success: boolean; message: string };

function extractQrToken(value: string) {
    try {
        const url = new URL(value);
        return url.searchParams.get("code") || value;
    } catch {
        return value;
    }
}

export default function CheckinPage() {
    const [members, setMembers] = useState<EligibleMember[]>([]);
    const [memberQuery, setMemberQuery] = useState("");
    const [loadingMembers, setLoadingMembers] = useState(true);
    const [memberLoadError, setMemberLoadError] = useState("");
    const [result, setResult] = useState<CheckinResult | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const processingRef = useRef(false);

    async function loadEligibleMembers() {
        setLoadingMembers(true);
        setMemberLoadError("");
        try {
            const response = await fetch("/api/checkins/eligible-members", { cache: "no-store" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message || "Không thể tải danh sách hội viên.");
            setMembers(Array.isArray(payload.data) ? payload.data : []);
        } catch (error) {
            setMemberLoadError(error instanceof Error ? error.message : "Không thể tải danh sách hội viên.");
        } finally {
            setLoadingMembers(false);
        }
    }

    useEffect(() => { void loadEligibleMembers(); }, []);

    async function submitCheckin(endpoint: string, body: Record<string, string>) {
        if (processingRef.current) return;
        processingRef.current = true;
        setSubmitting(true);
        setResult(null);
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message || "Không thể ghi nhận check-in.");
            setResult({ success: true, message: payload.message || `Check-in thành công: ${payload.data?.member ?? "Hội viên"}.` });
            setRefreshKey((value) => value + 1);
            await loadEligibleMembers();
        } catch (error) {
            setResult({ success: false, message: error instanceof Error ? error.message : "Không thể ghi nhận check-in." });
        } finally {
            processingRef.current = false;
            setSubmitting(false);
        }
    }

    async function handleQrDetected(value: string) {
        const qrCode = extractQrToken(value).trim();
        if (!qrCode) {
            setResult({ success: false, message: "Không đọc được mã QR. Vui lòng thử lại." });
            return;
        }
        await submitCheckin("/api/checkins/scan", { qrCode });
    }

    async function handleManualCheckin(member: EligibleMember) {
        await submitCheckin("/api/checkins", { memberId: member.id, method: "Quầy lễ tân" });
    }

    const filteredMembers = useMemo(() => {
        const query = memberQuery.trim().toLocaleLowerCase("vi-VN");
        if (!query) return members.slice(0, 8);
        return members.filter((member) =>
            [member.memberCode, member.name, member.phone].some((value) =>
                String(value ?? "").toLocaleLowerCase("vi-VN").includes(query),
            ),
        ).slice(0, 8);
    }, [members, memberQuery]);

    return (
        <>
            <div className="px-5 pt-5 md:px-8 md:pt-8">
                <div className="mb-5">
                    <h1 className="text-2xl font-bold">Check-in</h1>
                    <p className="mt-1 text-sm text-[var(--muted)]">Quét QR bằng camera hoặc tìm mã hội viên để ghi nhận lượt vào tập.</p>
                </div>
                <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
                    <CheckinQrScanner onDetected={handleQrDetected} />
                    <section className="card min-w-0 overflow-hidden">
                        <div className="border-b border-[var(--border)] p-4 sm:p-5">
                            <div className="flex items-center gap-2"><Search size={19} className="text-[var(--primary)]" /><h2 className="font-bold">Check-in thủ công</h2></div>
                            <p className="mt-1 text-xs text-[var(--muted)]">Dùng khi camera không hoạt động hoặc không thể quét QR.</p>
                            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
                                <Search size={17} className="shrink-0 text-[var(--muted)]" />
                                <input value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Nhập mã hội viên, tên hoặc SĐT..." />
                                {memberQuery && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setMemberQuery("")}><XCircle size={16} className="text-[var(--muted)]" /></button>}
                            </div>
                        </div>
                        <div className="max-h-[390px] space-y-2 overflow-y-auto p-3 sm:p-4">
                            {loadingMembers && <p className="p-4 text-center text-sm text-[var(--muted)]">Đang tải hội viên đủ điều kiện...</p>}
                            {memberLoadError && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{memberLoadError}<button type="button" onClick={() => void loadEligibleMembers()} className="ml-2 font-semibold underline">Thử lại</button></div>}
                            {!loadingMembers && !memberLoadError && filteredMembers.map((member) => (
                                <div key={member.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] p-3">
                                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)]"><UserRound size={19} /></div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold">{member.name}</p>
                                        <p className="text-xs text-[var(--muted)]">{member.memberCode} · {member.phone}</p>
                                        <p className="mt-0.5 truncate text-xs text-[var(--muted)]">{member.package}</p>
                                    </div>
                                    <button type="button" disabled={submitting} onClick={() => void handleManualCheckin(member)} className="btn btn-secondary min-h-10 shrink-0 px-3 text-xs">Check-in</button>
                                </div>
                            ))}
                            {!loadingMembers && !memberLoadError && filteredMembers.length === 0 && <p className="p-5 text-center text-sm text-[var(--muted)]">{members.length ? "Không tìm thấy hội viên phù hợp." : "Hiện không có hội viên đủ điều kiện check-in."}</p>}
                        </div>
                        <div className="border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted)]">Chỉ hiển thị hội viên đang hoạt động và có gói tập còn hiệu lực.</div>
                    </section>
                </div>
                {result && (
                    <div role="status" className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 ${result.success ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
                        {result.success ? <CheckCircle2 className="mt-0.5 shrink-0" size={21} /> : <XCircle className="mt-0.5 shrink-0" size={21} />}
                        <div className="min-w-0"><p className="font-semibold">{result.success ? "Check-in thành công" : "Không thể check-in"}</p><p className="mt-1 break-words text-sm">{result.message}</p>{result.success && <p className="mt-1 text-xs">Mã QR đã được làm mới sau lượt quét. Hội viên tải lại Member Portal để hiển thị mã mới.</p>}</div>
                    </div>
                )}
            </div>
            <CrudModulePage
                title="Lịch sử check-in"
                description="Theo dõi và quản lý các lượt vào tập đã ghi nhận."
                action="Tạo check-in thủ công"
                moduleKey="checkins"
                fields={[
                    {
                        key: "memberId",
                        label: "Hội viên",
                        required: true,
                        type: "select",
                        optionsEndpoint: "/api/checkins/eligible-members",
                        optionLabel: (item) => String(item.name ?? "Không xác định"),
                        optionDescription: (item) => `Mã: ${String(item.memberCode ?? "—")} · Gói: ${String(item.package ?? "Chưa có gói")}`,
                    },
                    { key: "time", label: "Thời gian", type: "datetime-local", required: true, hiddenOnCreate: true },
                    { key: "method", label: "Phương thức", type: "select", options: ["QR Code", "Quầy lễ tân"], hiddenOnCreate: true },
                    { key: "status", label: "Trạng thái", type: "select", options: ["Hợp lệ", "Từ chối"], hiddenOnCreate: true },
                ]}
                columns={["member", "time", "method", "status"]}
                removeActionLabel="Xóa check-in"
                removeConfirmMessage="Lượt check-in này sẽ bị xóa khỏi lịch sử. Thao tác này không thể hoàn tác. Bạn có chắc muốn tiếp tục?"
                bulkActionLabel="Xóa check-in"
                bulkConfirmMessage="Các lượt check-in đã chọn sẽ bị xóa khỏi lịch sử. Thao tác này không thể hoàn tác. Bạn có chắc muốn tiếp tục?"
                removeIcon="trash"
                refreshKey={refreshKey}
                seed={[]}
            />
        </>
    );
}