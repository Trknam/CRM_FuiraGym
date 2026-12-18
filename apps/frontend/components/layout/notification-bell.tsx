"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type NotificationItem = {
    id: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
};

export function NotificationBell() {
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [unread, setUnread] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    async function load() {
        try {
            const response = await fetch("/api/notifications", {
                credentials: "include",
                cache: "no-store",
            });
            if (!response.ok) return;
            const data = await response.json();
            setItems(data.data ?? []);
            setUnread(Number(data.unreadCount ?? 0));
        } catch {}
    }

    useEffect(() => {
        void load();
        const handleNotificationCreated = () => {
            void load();
        };
        window.addEventListener("fuira:notification-created", handleNotificationCreated);
        const timer = window.setInterval(() => void load(), 30000);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("fuira:notification-created", handleNotificationCreated);
        };
    }, []);

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (target instanceof Node && !containerRef.current?.contains(target)) {
                setOpen(false);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
        };
    }, [open]);

    async function read(id: string) {
        await fetch("/api/notifications/" + id + "/read", {
            method: "PATCH",
            credentials: "include",
        });
        await load();
    }

    async function readAll() {
        await fetch("/api/notifications/read-all", {
            method: "POST",
            credentials: "include",
        });
        await load();
    }

    return (
        <div ref={containerRef} className="relative">
            <button
                aria-label="Thông báo"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className="relative grid h-10 w-10 place-items-center rounded-xl border border-[#e8ebf2] bg-white"
            >
                <Bell size={18} />
                {unread > 0 && (
                    <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-[10px] font-bold leading-5 text-white">
                        {unread > 99 ? "99+" : unread}
                    </span>
                )}
            </button>
            {open && (
                <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[55] flex max-h-[calc(100dvh-5.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e8ebf2] bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[360px] sm:max-w-[calc(100vw-2rem)] sm:max-h-[min(80dvh,520px)]">
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e8ebf2] px-4 py-3">
                        <div className="font-bold">Thông báo</div>
                        {unread > 0 && (
                            <button
                                className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)]"
                                onClick={() => void readAll()}
                            >
                                <CheckCheck size={14} />
                                Đọc tất cả
                            </button>
                        )}
                    </div>
                    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
                        {items.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-[var(--muted)]">
                                Chưa có thông báo.
                            </div>
                        ) : (
                            items.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => void read(item.id)}
                                    className={
                                        "block w-full min-w-0 whitespace-normal break-words [overflow-wrap:anywhere] border-b border-[#f0f2f6] px-4 py-3 text-left hover:bg-[#fafbfc] " +
                                        (item.isRead ? "" : "bg-blue-50/50")
                                    }
                                >
                                    <div className="min-w-0 whitespace-normal break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.title}</div>
                                    <div className="mt-1 min-w-0 whitespace-normal break-words text-xs leading-5 text-[var(--muted)] [overflow-wrap:anywhere]">
                                        {item.message}
                                    </div>
                                    <div className="mt-1 whitespace-normal break-words text-[10px] text-[#98a2b3]">
                                        {new Date(item.createdAt).toLocaleString("vi-VN")}
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
