"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CloudOff,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { REPORT_CATEGORIES } from "@/lib/reports/categories";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  TutorialProvider,
  useTutorial,
} from "@/components/tutorials/tutorial-provider";
import { AdminDebugOverlay } from "@/components/administration/admin-debug-overlay";
import { AutoPushManager } from "@/components/notifications/auto-push-manager";
import { RolePreviewBanner } from "@/components/settings/role-preview-banner";
import { useSyncStatus } from "@/components/providers/query-provider";
import { logoutAction } from "@/app/(auth)/actions";
import { idbClearAllCaches } from "@/lib/offline/idb";
import {
  consumeNavigationDuration,
  markNavigationStart,
  recordNavigationTiming,
  recordReactRenderPerf,
} from "@/lib/perf/logger";
import type { RolePreviewState } from "@/lib/auth/preview";
import { ROLE_LABELS, type UserProfile } from "@/types/auth";

interface DashboardShellProps {
  children: React.ReactNode;
  profile?: UserProfile | null;
  pendingUsersCount?: number;
  activePreview?: RolePreviewState | null;
}

interface SidebarContentProps {
  pathname: string;
  profile?: UserProfile | null;
  pendingUsersCount?: number;
  collapsed?: boolean;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
}

function SidebarContent({
  pathname,
  profile,
  pendingUsersCount = 0,
  collapsed = false,
  onNavigate,
  onToggleCollapse,
}: SidebarContentProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeTourId } = useTutorial();
  const isTrainingLocked = Boolean(activeTourId);
  const isAdmin = profile?.role === "admin";
  const isUsher = profile?.role === "usher";
  const showCrossZones = !isUsher;
  const showGatherings = profile?.role !== "member" && !isUsher;
  const showAttendance = profile?.role !== "member";
  const showCalendar = profile?.role !== "member";
  const showUtilities = profile?.role !== "member";
  const showMinisters = !isUsher;
  const showReports = profile?.role !== "member" && !isUsher;
  const isReportsRoute = pathname.startsWith("/reports");
  const isUtilitiesRoute = pathname.startsWith("/utilities");
  const [reportsToggled, setReportsToggled] = React.useState<boolean | null>(
    null
  );
  const [utilitiesToggled, setUtilitiesToggled] = React.useState<
    boolean | null
  >(null);
  const reportsExpanded = reportsToggled ?? isReportsRoute;
  const utilitiesExpanded = utilitiesToggled ?? isUtilitiesRoute;

  const navItems = [
    {
      label: "Dashboard",
      href: "/",
      icon: LayoutDashboard,
      badge: 0,
    },
    ...(showCrossZones
      ? [
          {
            label: "Cross Zones",
            href: "/cross-zones",
            icon: MapPin,
            badge: 0,
          },
        ]
      : []),
    ...(showGatherings
      ? [
          {
            label: "Church Levels",
            href: "/church-levels",
            icon: Sparkles,
            badge: 0,
          },
        ]
      : []),
    ...(showAttendance
      ? [
          {
            label: "Attendance",
            href: "/attendance",
            icon: ClipboardCheck,
            badge: 0,
          },
        ]
      : []),
    ...(showCalendar
      ? [
          {
            label: "Calendar",
            href: "/calendar",
            icon: CalendarDays,
            badge: 0,
          },
        ]
      : []),
    ...(showUtilities
      ? [
          {
            label: "Utilities",
            href: "/utilities",
            icon: Wrench,
            badge: 0,
          },
        ]
      : []),
    ...(showMinisters
      ? [
          {
            label: "Ministers",
            href: "/ministers",
            icon: ShieldCheck,
            badge: 0,
          },
        ]
      : []),
    ...(showReports
      ? [
          {
            label: "Reports",
            href: "/reports",
            icon: BarChart3,
            badge: 0,
          },
        ]
      : []),
    {
      label: "Settings",
      href: "/settings",
      icon: Settings,
      badge: isAdmin ? pendingUsersCount : 0,
    },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Brand with Galilean Gospel Mission Logo */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-border",
          collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
        )}
      >
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-white p-0.5 shadow-xs">
              <Image
                src="/images/ggm-logo.jpg"
                alt="Galilean Gospel Mission Inc."
                width={40}
                height={40}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-bold tracking-tight">
                GGM CMS
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                Galilean Gospel Mission
              </span>
            </div>
          </div>
        ) : (
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-border bg-white p-0.5 shadow-xs">
            <Image
              src="/images/ggm-logo.jpg"
              alt="Galilean Gospel Mission Inc."
              width={36}
              height={36}
              className="h-full w-full object-contain"
            />
          </div>
        )}

        {!collapsed && onToggleCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Collapse navigation"
            aria-label="Collapse navigation"
            className="hidden shrink-0 lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && onToggleCollapse && (
        <div className="flex justify-center border-b border-border py-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Expand navigation"
            aria-label="Expand navigation"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Navigation */}
      <nav
        className={cn(
          "flex-1 space-y-1.5",
          collapsed ? "p-2" : "p-3"
        )}
        aria-label="Main Navigation"
      >
        {navItems.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/settings"
                ? pathname.startsWith("/settings") ||
                  pathname.startsWith("/administration") ||
                  pathname.startsWith("/users") ||
                  pathname.startsWith("/audit-logs") ||
                  pathname.startsWith("/bulk-import")
                : pathname.startsWith(item.href);
          const Icon = item.icon;

          const isReportsItem = item.href === "/reports";
          const isUtilitiesItem = item.href === "/utilities";
          if (isUtilitiesItem && !collapsed) {
            const utilitySubItems = [
              { id: "inventory", label: "Inventory", href: "/utilities/inventory" },
              {
                id: "car-scheduling",
                label: "Car Scheduling",
                href: "/utilities/car-scheduling",
              },
            ];
            return (
              <div key={item.href} className="space-y-1">
                <button
                  type="button"
                  data-tour="nav-utilities"
                  disabled={isTrainingLocked}
                  aria-disabled={isTrainingLocked}
                  onClick={() => {
                    if (isTrainingLocked) return;
                    setUtilitiesToggled((prev) => !(prev ?? isUtilitiesRoute));
                  }}
                  aria-expanded={utilitiesExpanded}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isTrainingLocked &&
                      "pointer-events-none opacity-45 cursor-not-allowed",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {utilitiesExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  )}
                </button>

                {utilitiesExpanded && (
                  <div className="ml-4 space-y-1 border-l border-border pl-3">
                    {utilitySubItems.map((sub) => {
                      const subActive = pathname.startsWith(sub.href);
                      return (
                        <Link
                          key={sub.id}
                          href={sub.href}
                          onClick={(e) => {
                            if (isTrainingLocked) {
                              e.preventDefault();
                              e.stopPropagation();
                              return;
                            }
                            markNavigationStart(sub.href);
                            onNavigate?.();
                          }}
                          aria-disabled={isTrainingLocked}
                          tabIndex={isTrainingLocked ? -1 : undefined}
                          className={cn(
                            "flex items-center rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                            isTrainingLocked &&
                              "pointer-events-none opacity-45 cursor-not-allowed",
                            subActive
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (isReportsItem && !collapsed) {
            return (
              <div key={item.href} className="space-y-1">
                <button
                  type="button"
                  data-tour="nav-reports"
                  disabled={isTrainingLocked}
                  aria-disabled={isTrainingLocked}
                  onClick={() => {
                    if (isTrainingLocked) return;
                    setReportsToggled((prev) => !(prev ?? isReportsRoute));
                  }}
                  aria-expanded={reportsExpanded}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isTrainingLocked && "pointer-events-none opacity-45 cursor-not-allowed",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {reportsExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  )}
                </button>

                {reportsExpanded && (
                  <div className="ml-4 space-y-1 border-l border-border pl-3">
                    {REPORT_CATEGORIES.filter(
                      (sub) => !sub.adminOnly || isAdmin
                    ).map((sub) => {
                      const subActive = pathname.startsWith(sub.href);
                      return (
                        <Link
                          key={sub.id}
                          href={sub.href}
                          onClick={(e) => {
                            if (isTrainingLocked) {
                              e.preventDefault();
                              e.stopPropagation();
                              return;
                            }
                            markNavigationStart(sub.href);
                            onNavigate?.();
                          }}
                          aria-disabled={isTrainingLocked}
                          tabIndex={isTrainingLocked ? -1 : undefined}
                          className={cn(
                            "flex items-center rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                            isTrainingLocked &&
                              "pointer-events-none opacity-45 cursor-not-allowed",
                            subActive
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={isReportsItem ? "/reports/cross-zones" : item.href}
              onMouseEnter={() =>
                router.prefetch(isReportsItem ? "/reports/cross-zones" : item.href)
              }
              onFocus={() =>
                router.prefetch(isReportsItem ? "/reports/cross-zones" : item.href)
              }
              data-tour={
                item.href === "/cross-zones"
                  ? "nav-cross-zones"
                  : item.href === "/church-levels"
                    ? "nav-church-levels"
                    : item.href === "/attendance"
                      ? "nav-attendance"
                      : item.href === "/reports"
                        ? "nav-reports"
                        : undefined
              }
              onClick={(e) => {
                if (isTrainingLocked) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                markNavigationStart(isReportsItem ? "/reports/cross-zones" : item.href);
                onNavigate?.();
              }}
              aria-disabled={isTrainingLocked}
              tabIndex={isTrainingLocked ? -1 : undefined}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              className={cn(
                "relative flex items-center rounded-lg text-sm font-medium transition-colors",
                isTrainingLocked && "pointer-events-none opacity-45 cursor-not-allowed",
                collapsed
                  ? "mx-auto h-10 w-10 justify-center"
                  : "justify-between px-3 py-2.5",
                isActive
                  ? "bg-primary text-primary-foreground shadow-[0_2px_8px_rgba(37,99,235,0.28)]"
                  : "text-slate-700 hover:bg-slate-200/65 hover:text-slate-950 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-accent-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </span>
              {!collapsed && item.badge > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  )}
                >
                  {item.badge}
                </span>
              )}
              {collapsed && item.badge > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer: Current User + Theme + Sign Out */}
      <div
        className={cn(
          "border-t border-border",
          collapsed ? "flex flex-col items-center gap-2 p-2.5" : "space-y-3 p-4"
        )}
      >
        {!collapsed && profile && (
          <div className="rounded-lg border border-border bg-muted/40 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold">
                {profile.username}
              </span>
              <Badge
                variant={profile.role === "admin" ? "default" : "secondary"}
                className="px-1.5 py-0 text-[10px]"
              >
                {ROLE_LABELS[profile.role]}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {profile.role === "admin" || profile.role === "pastor"
                ? "All Cross Zones & Levels"
                : profile.role === "member"
                ? "Read-only access"
                : profile.assigned_ministry || profile.assigned_level
                ? `Ministry: ${profile.assigned_ministry ?? profile.assigned_level}`
                : `Zone: ${profile.assigned_cross_zone}`}
            </p>
          </div>
        )}
        <SyncStatusPill collapsed={collapsed} />

        {collapsed ? (
          <>
            <ThemeToggle />
            <form
              action={logoutAction}
              onSubmit={() => {
                queryClient.clear();
                void idbClearAllCaches();
              }}
            >
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </form>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <form
              action={logoutAction}
              className="flex-1"
              onSubmit={() => {
                queryClient.clear();
                void idbClearAllCaches();
              }}
            >
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="w-full justify-start"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </form>
            <ThemeToggle />
          </div>
        )}
      </div>
    </div>
  );
}

function SyncStatusPill({ collapsed }: { collapsed: boolean }) {
  const { state, pendingCount, isOnline, syncNow } = useSyncStatus();

  if (state === "idle" && pendingCount === 0) return null;

  const label =
    state === "syncing"
      ? "Syncing..."
      : state === "synced"
        ? "Synced"
        : !isOnline || state === "offline"
          ? pendingCount > 0
            ? `Offline (${pendingCount} queued)`
            : "Offline"
          : pendingCount > 0
            ? `Sync pending (${pendingCount})`
            : "Sync error";

  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      title={label}
      className={cn(
        "flex w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
        collapsed && "justify-center px-1.5",
        state === "synced" &&
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        state === "syncing" &&
          "border-primary/30 bg-primary/10 text-primary",
        (state === "offline" || state === "error" || pendingCount > 0) &&
          state !== "syncing" &&
          state !== "synced" &&
          "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
      )}
    >
      {state === "syncing" ? (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : state === "synced" ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <CloudOff className="h-3.5 w-3.5 shrink-0" />
      )}
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );
}

function LockedDesktopAside({
  collapsed,
  children,
}: {
  collapsed: boolean;
  children: React.ReactNode;
}) {
  const { activeTourId } = useTutorial();
  const isTrainingLocked = Boolean(activeTourId);
  return (
    <aside
      style={isTrainingLocked ? { pointerEvents: "none" } : undefined}
      className={cn(
        "hidden shrink-0 border-r border-border bg-[#F8FAFC] shadow-[1px_0_0_rgba(15,23,42,0.03)] transition-all duration-200 [[data-map-focus=true]_&]:opacity-40 [[data-training-mode=true]_&]:pointer-events-none [[data-training-mode=true]_&]:opacity-40 dark:bg-card dark:shadow-none lg:block",
        isTrainingLocked && "pointer-events-none opacity-40",
        collapsed ? "w-16" : "w-64"
      )}
    >
      {children}
    </aside>
  );
}

export function DashboardShell({
  children,
  profile,
  pendingUsersCount = 0,
  activePreview = null,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const visitedRoutesRef = React.useRef<Set<string>>(new Set([pathname]));

  React.useEffect(() => {
    const isWarm = visitedRoutesRef.current.has(pathname);
    visitedRoutesRef.current.add(pathname);
    const navigationMs = consumeNavigationDuration(pathname);
    if (navigationMs > 0) {
      recordNavigationTiming({
        route: pathname,
        label: pathname === "/" ? "Dashboard" : pathname,
        navigationMs,
        isWarm,
      });
    }
  }, [pathname]);

  return (
    <TutorialProvider userId={profile?.id ?? "guest"} userRole={profile?.role}>
      <RolePreviewBanner preview={activePreview} />
      <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar (Expanded or Compact Icon Rail) */}
      <LockedDesktopAside collapsed={collapsed}>
        <div className="sticky top-0 h-screen">
          <SidebarContent
            pathname={pathname}
            profile={profile}
            pendingUsersCount={pendingUsersCount}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((prev) => !prev)}
          />
        </div>
      </LockedDesktopAside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-border bg-[#F8FAFC] shadow-xl dark:bg-card">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-3.5"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </Button>
            <SidebarContent
              pathname={pathname}
              profile={profile}
              pendingUsersCount={pendingUsersCount}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-[#F8FAFC]/95 px-4 backdrop-blur-xs transition-opacity duration-200 [[data-map-focus=true]_&]:opacity-40 [[data-training-mode=true]_&]:pointer-events-none [[data-training-mode=true]_&]:opacity-40 dark:bg-card/95 lg:hidden">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 overflow-hidden rounded-md border border-border bg-white p-0.5">
                <Image
                  src="/images/ggm-logo.jpg"
                  alt="GGM CMS"
                  width={28}
                  height={28}
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-sm font-bold">GGM CMS</span>
            </div>
          </div>
          <ThemeToggle />
        </header>

        <main className="flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8">
          <React.Profiler
            id={pathname}
            onRender={(id, _phase, actualDuration) => {
              recordReactRenderPerf(id, actualDuration);
            }}
          >
            {children}
          </React.Profiler>
        </main>
      </div>
      <AdminDebugOverlay isAdmin={profile?.role === "admin"} />
      <AutoPushManager userId={profile?.id} userRole={profile?.role} />
      </div>
    </TutorialProvider>
  );
}
