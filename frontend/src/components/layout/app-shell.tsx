"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, LogOut, Menu } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { User } from "@/types/auth";
import { errorMessage } from "@/services/auth-api";
import { useLogoutMutation } from "@/services/authentication-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { toggleSidebar } from "@/features/ui/ui-slice";
import { cn } from "@/lib/utils";
import { safeDestination } from "@/lib/auth-validation";
import { navigation } from "./navigation";
import { useNotificationsQuery } from "@/services/api";
import { useTheme } from "next-themes";

function UserAvatar({ user }: { user: User }) {
  const [failed, setFailed] = useState(false);
  const initials = user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <span aria-label={`Signed in as ${user.name}`} className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium">
    {user.avatarUrl && !failed
      ? <Image src={user.avatarUrl} alt="" width={32} height={32} unoptimized referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setFailed(true)} />
      : initials}
  </span>;
}

export function AppShell({ user: validatedUser, children }: { user: User; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const profile = useAppSelector((state) => state.profile.user);
  const status = useAppSelector((state) => state.auth.status);
  const user = profile ?? validatedUser;
  const { setTheme } = useTheme();
  const { data: notifications, error: notificationError } = useNotificationsQuery(undefined, { pollingInterval: 60_000, skip: status === "anonymous" });
  const [signOut, { isLoading: signingOut, isSuccess: signedOut }] = useLogoutMutation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [error, setError] = useState<string>();
  const currentPage = navigation.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.label ?? "Workspace";
  useEffect(() => {
    setTheme(status === "anonymous" ? "system" : user.theme.toLowerCase());
  }, [setTheme, status, user.theme]);
  useEffect(() => {
    if (status === "anonymous" && !signingOut && !signedOut) {
      const destination = pathname === "/invitations/accept" ? pathname + window.location.search : pathname;
      router.replace(`/login?next=${encodeURIComponent(safeDestination(destination))}`);
    }
  }, [status, router, pathname, signingOut, signedOut]);

  async function logout() {
    setError(undefined);
    try {
      await signOut().unwrap();
      toast.success("Signed out successfully.");
      router.replace("/login");
      router.refresh();
    } catch (failure) {
      const message = errorMessage(failure);
      setError(message);
      toast.error(message);
    }
  }

  function links(compact: boolean, mobile = false) {
    return (
      <nav aria-label={mobile ? "Mobile workspace navigation" : "Workspace navigation"} className="space-y-1">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} aria-label={label} title={compact ? label : undefined}
              onClick={mobile ? () => setMobileOpen(false) : undefined}
              className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                compact && "justify-center px-0")}>
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {!compact && label}
              {href === "/notifications" && notifications && notifications.unreadCount > 0 && <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground" aria-label={`${notifications.unreadCount} unread notifications`}>{notifications.unreadCount}</span>}
            </Link>
          );
        })}
      </nav>
    );
  }

  if (status === "anonymous") return <p role="status" className="p-8 text-sm text-muted-foreground">Redirecting to sign in...</p>;

  return (
    <div className="flex min-h-dvh">
      <a href="#main-content" className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground focus:translate-y-0">Skip to content</a>
      <aside aria-label="Sidebar" className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar p-4 transition-[width] md:flex", collapsed ? "w-20" : "w-64")}>
        <div className={cn("mb-8 flex h-10 items-center", collapsed && "justify-center")}><Brand compact={collapsed} href="/dashboard" /></div>
        {!collapsed && <p className="mb-3 px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Workspace</p>}
        {links(collapsed)}
        <div className="mt-auto space-y-3 pt-8">
          <Separator />
          {!collapsed && <div className="px-3"><p className="truncate text-sm font-medium">{user.name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{user.email}</p></div>}
          <Button type="button" variant="ghost" className={cn("w-full text-muted-foreground", !collapsed && "justify-start")}
            onClick={logout} disabled={signingOut} aria-label="Sign out" aria-busy={signingOut} title={collapsed ? "Sign out" : undefined}>
            <LogOut aria-hidden="true" />{!collapsed && (signingOut ? "Signing out..." : "Sign out")}
          </Button>
          <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={() => dispatch(toggleSidebar())}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
            {collapsed ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
            {!collapsed && <span className="text-xs">Collapse sidebar</span>}
          </Button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation"><Menu aria-hidden="true" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 gap-0">
                <SheetHeader>
                  <SheetTitle>DevFlow workspace</SheetTitle>
                  <SheetDescription>Navigate your workspace and manage your session.</SheetDescription>
                </SheetHeader>
                <div className="flex flex-1 flex-col p-4">
                  {links(false, true)}
                  <div className="mt-auto space-y-4 pt-8">
                    <Separator />
                    <div><p className="break-words text-sm font-medium">{user.name}</p><p className="mt-1 break-all text-xs text-muted-foreground">{user.email}</p></div>
                    <Button variant="ghost" onClick={logout} disabled={signingOut} className="w-full justify-start"><LogOut aria-hidden="true" />{signingOut ? "Signing out..." : "Sign out"}</Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
            <p className="truncate text-sm"><span className="hidden text-muted-foreground sm:inline">Workspace <span className="mx-2">/</span></span>{currentPage}</p>
          </div>
          <div className="flex items-center gap-3">
            {notificationError && <Link href="/notifications" className="text-xs text-destructive">Notifications unavailable</Link>}
            <span className="hidden rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground sm:inline">Phase 7</span>
            <UserAvatar key={user.avatarUrl ?? ""} user={user} />
          </div>
        </header>
        {error && <p role="alert" className="border-b border-destructive/20 bg-destructive/5 px-6 py-3 text-sm text-destructive">{error}</p>}
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-5 py-8 outline-none sm:px-8 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
