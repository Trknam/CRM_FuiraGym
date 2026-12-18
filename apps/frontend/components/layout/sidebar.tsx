"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import {
    LayoutDashboard,
    Users,
    UserRoundPlus,
    Dumbbell,
    CreditCard,
    QrCode,
    UserCog,
    LibraryBig,
    Sparkles,
    HeartHandshake,
    BarChart3,
    Settings,
    CalendarDays,
    Bell,
    Menu,
    MoreHorizontal,
    X,
} from "lucide-react";

const adminGroups = [
    { title: "TỔNG QUAN", items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
    {
        title: "QUẢN LÝ",
        items: [
            { href: "/leads", label: "Leads", icon: UserRoundPlus },
            { href: "/members", label: "Hội viên", icon: Users },
            { href: "/packages", label: "Gói tập", icon: Dumbbell },
            { href: "/payments", label: "Thanh toán", icon: CreditCard },
            { href: "/checkin", label: "Check-in", icon: QrCode },
            { href: "/trainers", label: "PT / Trainer", icon: UserCog },
        ],
    },
    {
        title: "AI & CRM",
        items: [
            { href: "/exercises", label: "Exercise Database", icon: LibraryBig },
            { href: "/ai-workout", label: "AI Workout", icon: Sparkles },
            { href: "/crm", label: "CRM chăm sóc", icon: HeartHandshake },
            { href: "/reports", label: "Báo cáo", icon: BarChart3 },
        ],
    },
];

const staffGroups = adminGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.href !== "/reports"),
}));

const memberItems = [
    { href: "/member", label: "Trang chủ", icon: LayoutDashboard },
    { href: "/member/membership", label: "Gói tập của tôi", icon: Dumbbell },
    { href: "/member/profile", label: "Thông tin cá nhân", icon: Users },
    { href: "/member/trainer", label: "Huấn luyện viên", icon: UserCog },
    { href: "/member/notifications", label: "Thông báo", icon: Bell },
    { href: "/member/check-ins", label: "Lịch sử check-in", icon: QrCode },
    { href: "/member/payments", label: "Lịch sử thanh toán", icon: CreditCard },
    { href: "/member/ai-workout", label: "AI Workout", icon: Sparkles },
    { href: "/member/schedule", label: "Lịch tập của tôi", icon: CalendarDays },
    { href: "/member/exercises", label: "Bài tập", icon: LibraryBig },
];

export function Sidebar() {
    const pathname = usePathname();
    const { user, can } = useAuth();
    const [showMemberMore, setShowMemberMore] = useState(false);
    const [showStaffAdminMore, setShowStaffAdminMore] = useState(false);

    useEffect(() => {
        if (user.role !== "MEMBER") return;
        setShowMemberMore(false);
    }, [pathname, user.role]);

    useEffect(() => {
        setShowStaffAdminMore(false);
    }, [pathname]);

    if (user.role === "MEMBER") {
        const primaryItems = [memberItems[0], memberItems[1], memberItems[8], memberItems[7]];
        const moreItems = memberItems.filter((item) => !primaryItems.some((primary) => primary.href === item.href));
        return (
            <>
            <aside className="fixed left-0 top-0 z-30 hidden h-screen w-[250px] border-r border-[#e8ebf2] bg-white md:block">
                <div className="flex h-[72px] items-center gap-3 border-b border-[#e8ebf2] px-5">
                    <Image src="/Logokemten.png" alt="FuiraGym" width={180} height={54} className="h-11 w-auto object-contain" priority />
                </div>
                <nav className="flex h-[calc(100vh-72px)] flex-col px-3 py-5">
                    <div className="mb-2 px-3 text-[10px] font-bold tracking-[.14em] text-[#98a2b3]">HỘI VIÊN</div>
                    <div className="space-y-1">
                        {memberItems.map(({ href, label, icon: Icon }) => {
                            const active = href === "/member" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
                            return (
                                <Link
                                    key={href}
                                    href={href}
                                    aria-current={active ? "location" : undefined}
                                    className={`sidebar-item ${active ? "active" : ""}`}
                                >
                                    <Icon size={18} />
                                    <span className="text-sm">{label}</span>
                                </Link>
                            );
                        })}
                    </div>
                </nav>
            </aside>
            <nav aria-label="Điều hướng hội viên" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8ebf2] bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-8px_24px_rgba(16,24,40,0.08)] backdrop-blur md:hidden">
                {showMemberMore && <div className="absolute inset-x-3 bottom-full mb-2 grid grid-cols-2 gap-2 rounded-2xl border border-[#e8ebf2] bg-white p-3 shadow-[0_12px_36px_rgba(16,24,40,0.16)]">{moreItems.map(({ href, label, icon: Icon }) => { const active = pathname === href || pathname.startsWith(`${href}/`); return <Link key={href} href={href} className={`flex items-center gap-2 rounded-lg px-2 py-3 text-xs font-medium ${active ? "bg-[#f1f0ff] text-[#5148d8]" : "text-[#475467]"}`}><Icon size={16} /><span>{label}</span></Link>; })}</div>}
                <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
                    {primaryItems.slice(0, 4).map(({ href, label, icon: Icon }) => {
                        const active = href === "/member" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
                        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors ${active ? "bg-[#f1f0ff] text-[#5148d8]" : "text-[#667085]"}`}><Icon size={19} /><span className="max-w-full truncate">{label}</span></Link>;
                    })}
                    <button type="button" aria-expanded={showMemberMore} onClick={() => setShowMemberMore((value) => !value)} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors ${showMemberMore || moreItems.some((item) => pathname === item.href) ? "bg-[#f1f0ff] text-[#5148d8]" : "text-[#667085]"}`}><Menu size={19} /><span>Thêm</span></button>
                </div>
            </nav>
            </>
        );
    }
    const groups = user.role === "SUPER_ADMIN" ? adminGroups : staffGroups;
    const visibleGroups = groups.map((group) => ({
        ...group,
        items: group.items.filter((item) => {
            const permissionMap: Record<string, string> = {
                "/leads": "lead.read",
                "/members": "member.read",
                "/packages": "package.read",
                "/payments": "payment.read",
                "/checkin": "checkin.read",
                "/trainers": "trainer.read",
                "/exercises": "exercise.read",
                "/ai-workout": "workout.read",
                "/crm": "crm.read",
                "/reports": "report.read",
            };
            return !permissionMap[item.href] || can(permissionMap[item.href]);
        }),
    }));

    const primaryHrefs = ["/", "/members", "/checkin", "/crm"];
    const availableItems = visibleGroups.flatMap((group) => group.items);
    const primaryItems = primaryHrefs
        .map((href) => availableItems.find((item) => item.href === href))
        .filter((item): item is (typeof availableItems)[number] => Boolean(item));
    const moreGroups = visibleGroups
        .map((group) => ({
            ...group,
            items: group.items.filter((item) => !primaryItems.some((primary) => primary.href === item.href)),
        }))
        .filter((group) => group.items.length > 0);

    return (
        <>
            <aside className="fixed left-0 top-0 z-30 hidden h-screen w-[250px] border-r border-[#e8ebf2] bg-white md:block">
                <div className="flex h-[72px] items-center gap-3 border-b border-[#e8ebf2] px-5">
                    <Image
                        src="/Logokemten.png"
                        alt="FuiraCRM"
                        width={180}
                        height={54}
                        className="h-11 w-auto object-contain"
                        priority
                    />
                </div>
                <nav className="h-[calc(100vh-72px)] overflow-y-auto px-3 py-5">
                    {visibleGroups.map((group) => (
                        <div key={group.title} className="mb-6">
                            <div className="mb-2 px-3 text-[10px] font-bold tracking-[.14em] text-[#98a2b3]">
                                {group.title}
                            </div>
                            <div className="space-y-1">
                                {group.items.map(({ href, label, icon: Icon }) => {
                                    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
                                    return (
                                        <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`sidebar-item ${active ? "active" : ""}`}>
                                            <Icon size={18} />
                                            <span className="text-sm">{label}</span>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                    <div className="mt-8 rounded-xl bg-[#f7f7ff] p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                            <Sparkles size={16} className="text-[#635bff]" />
                            AI Workout
                        </div>
                        <p className="mb-3 text-xs leading-5 text-[#667085]">Tạo kế hoạch tập cá nhân hóa từ mục tiêu, trình độ và lịch tập.</p>
                        <Link href="/ai-workout" className="text-xs font-semibold text-[#635bff]">Mở AI Planner →</Link>
                    </div>
                    {user.role === "SUPER_ADMIN" && <Link href="/settings" className={`sidebar-item mt-5 ${pathname.startsWith("/settings") ? "active" : ""}`}><Settings size={18} /><span className="text-sm">Cài đặt</span></Link>}
                </nav>
            </aside>

            <nav aria-label="Điều hướng quản trị" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8ebf2] bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-8px_24px_rgba(16,24,40,0.08)] backdrop-blur md:hidden">
                {showStaffAdminMore && (
                    <div className="absolute inset-x-3 bottom-full mb-2 max-h-[min(68dvh,560px)] overflow-y-auto rounded-2xl border border-[#e8ebf2] bg-white p-3 shadow-[0_12px_36px_rgba(16,24,40,0.16)]">
                        <div className="mb-3 flex items-center justify-between px-1">
                            <div><p className="text-sm font-bold text-[#172033]">Tất cả chức năng</p><p className="mt-0.5 text-xs text-[#667085]">Chạm vào mục muốn mở</p></div>
                            <button type="button" onClick={() => setShowStaffAdminMore(false)} aria-label="Đóng danh sách chức năng" className="grid h-9 w-9 place-items-center rounded-lg text-[#667085] hover:bg-[#f2f4f7]"><X size={18} /></button>
                        </div>
                        {moreGroups.map((group) => (
                            <section key={group.title} className="mb-3 last:mb-0">
                                <h3 className="mb-2 px-1 text-[10px] font-bold tracking-[.12em] text-[#98a2b3]">{group.title}</h3>
                                <div className="grid grid-cols-2 gap-2">
                                    {group.items.map(({ href, label, icon: Icon }) => {
                                        const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
                                        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${active ? "border-[#d8d5ff] bg-[#f1f0ff] text-[#5148d8]" : "border-[#eef0f4] text-[#475467] hover:bg-[#f8f9fc]"}`}><Icon size={17} className="shrink-0" /><span className="min-w-0 leading-4">{label}</span></Link>;
                                    })}
                                </div>
                            </section>
                        ))}
                        {user.role === "SUPER_ADMIN" && <Link href="/settings" className={`mt-3 flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${pathname.startsWith("/settings") ? "border-[#d8d5ff] bg-[#f1f0ff] text-[#5148d8]" : "border-[#eef0f4] text-[#475467]"}`}><Settings size={17} />Cài đặt hệ thống</Link>}
                    </div>
                )}
                <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
                    {primaryItems.map(({ href, label, icon: Icon }) => {
                        const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
                        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors ${active ? "bg-[#f1f0ff] text-[#5148d8]" : "text-[#667085] hover:bg-[#f8f9fc]"}`}><Icon size={19} /><span className="max-w-full truncate">{label === "Dashboard" ? "Tổng quan" : label}</span></Link>;
                    })}
                    <button type="button" aria-expanded={showStaffAdminMore} onClick={() => setShowStaffAdminMore((value) => !value)} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors ${showStaffAdminMore || moreGroups.some((group) => group.items.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))) || pathname.startsWith("/settings") ? "bg-[#f1f0ff] text-[#5148d8]" : "text-[#667085] hover:bg-[#f8f9fc]"}`}><MoreHorizontal size={20} /><span>Thêm</span></button>
                </div>
            </nav>
        </>
    );
}
