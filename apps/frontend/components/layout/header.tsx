"use client";

import { UserMenu } from "@/components/auth/user-menu";
import { NotificationBell } from "@/components/layout/notification-bell";
import { GlobalSearch } from "@/components/layout/global-search";
import { useAuth } from "@/components/auth/auth-context";

export function Header() {
    const { user } = useAuth();
    const isMember = user.role === "MEMBER";

    return (
        <header className={`sticky top-0 z-40 flex min-h-[64px] items-center justify-between border-b border-[#e8ebf2] bg-white/95 px-3 backdrop-blur sm:min-h-[72px] sm:px-5 md:px-8 ${isMember ? "" : "md:relative"}`}>
            <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#98a2b3]">
                    {isMember ? "FuiraGym" : "FuiraCRM"}
                </p>
                <h1 className="text-lg font-bold text-[#172033]">
                    {isMember ? "Khu vực hội viên" : "Quản lý phòng Gym"}
                </h1>
            </div>
            <div className="flex items-center gap-3">
                {!isMember && <GlobalSearch />}
                <NotificationBell />
                <UserMenu />
            </div>
        </header>
    );
}
