"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useAuth } from "@/components/auth/auth-context";
import { HelpWidget } from "@/components/support/help-widget";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user.role === "MEMBER" && pathname !== "/member" && !pathname.startsWith("/member/")) {
      router.replace("/member");
      return;
    }

    if (user.role !== "MEMBER" && (pathname === "/member" || pathname.startsWith("/member/"))) {
      router.replace("/");
      return;
    }

    if (user.role !== "SUPER_ADMIN" && (pathname === "/reports" || pathname.startsWith("/settings"))) {
      router.replace("/");
    }
  }, [pathname, router, user.role]);

  const blocked =
    (user.role === "MEMBER" && pathname !== "/member" && !pathname.startsWith("/member/")) ||
    (user.role !== "MEMBER" && (pathname === "/member" || pathname.startsWith("/member/"))) ||
    (user.role !== "SUPER_ADMIN" && (pathname === "/reports" || pathname.startsWith("/settings")));

  if (blocked) {
    return <div className="grid min-h-screen place-items-center text-sm text-[var(--muted)]">Đang chuyển trang...</div>;
  }

  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="min-h-screen md:ml-[250px]">
        <Header />
        <main className={user.role === "MEMBER" ? "pb-24 md:pb-0" : "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0"}>{children}</main>
        <HelpWidget />
      </div>
    </div>
  );
}
