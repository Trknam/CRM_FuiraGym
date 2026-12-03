"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { MemberProfileDetail } from "@/components/modules/member-profile-detail";

type ApiRow = Record<string, any> & { id: string };

type DetailState = {
    member: ApiRow;
    memberships: ApiRow[];
    payments: ApiRow[];
    checkIns: ApiRow[];
    account: ApiRow | null;
    accountLookupAvailable: boolean;
    paymentError: string;
    checkInError: string;
};

async function readDetail(path: string) {
    const response = await fetch(path, { cache: "no-store", credentials: "include" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.message || "Không thể tải dữ liệu.");
    if (!payload.data?.member) throw new Error("Dữ liệu hồ sơ hội viên không hợp lệ.");
    if (!Array.isArray(payload.data.memberships) || !Array.isArray(payload.data.payments) || !Array.isArray(payload.data.checkIns)) {
        throw new Error("API hồ sơ chưa trả về đầy đủ lịch sử gói tập, thanh toán và check-in. Vui lòng thử lại hoặc báo quản trị viên.");
    }
    return payload.data as {
        member: ApiRow;
        memberships: ApiRow[];
        payments: ApiRow[];
        checkIns: ApiRow[];
        account?: ApiRow | null;
    };
}

export default function MemberDetailPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const memberId = params.id;
    const [detail, setDetail] = useState<DetailState | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await readDetail(`/api/members/${encodeURIComponent(memberId)}`);
            setDetail({
                member: data.member,
                memberships: Array.isArray(data.memberships) ? data.memberships : [],
                payments: Array.isArray(data.payments) ? data.payments : [],
                checkIns: Array.isArray(data.checkIns) ? data.checkIns : [],
                account: data.account ?? null,
                accountLookupAvailable: true,
                paymentError: "",
                checkInError: "",
            });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Không thể tải hồ sơ hội viên.");
            setDetail(null);
        } finally {
            setLoading(false);
        }
    }, [memberId]);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <main className="min-h-full px-5 pb-10 pt-5 md:px-8">
            <button type="button" className="btn btn-secondary mb-5" onClick={() => router.push("/members")}>
                <ArrowLeft size={16} /> Quay lại danh sách hội viên
            </button>
            {loading ? (
                <div className="card p-8 text-center text-sm text-[var(--muted)]">Đang tải hồ sơ hội viên...</div>
            ) : error ? (
                <div className="card p-6">
                    <h1 className="text-lg font-bold">Không thể mở hồ sơ hội viên</h1>
                    <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>
                    <button type="button" className="btn btn-primary mt-5" onClick={() => void load()}>
                        <RefreshCw size={15} /> Thử tải lại
                    </button>
                </div>
            ) : detail ? (
                <MemberProfileDetail {...detail} />
            ) : (
                <div className="card p-8 text-center text-sm text-[var(--muted)]">Không có dữ liệu hồ sơ.</div>
            )}
        </main>
    );
}