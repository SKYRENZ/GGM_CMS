"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Infinity as InfinityIcon,
  KeyRound,
  ListOrdered,
  Monitor,
  Moon,
  Settings,
  Shield,
  Sun,
  User,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdministrationWorkspace } from "@/components/administration/administration-workspace";
import { QrIdCard } from "@/components/attendance/qr-id-card";
import { PushNotificationsCard } from "@/components/settings/push-notifications-card";
import { RolePreviewPanel } from "@/components/settings/role-preview-panel";
import {
  useListPreferences,
  type PageSizeOption,
} from "@/hooks/use-list-preferences";
import { canAccessAdministration } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type AuditLog, type UserProfile } from "@/types/auth";

const emptySubscribe = () => () => {};
const PAGE_SIZES: PageSizeOption[] = [10, 25, 50];

interface SettingsWorkspaceProps {
  profile?: UserProfile | null;
  initialLogs?: AuditLog[];
  pendingUsersCount?: number;
}

export function SettingsWorkspace({
  profile = null,
  initialLogs = [],
  pendingUsersCount = 0,
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, setTheme } = useTheme();
  const { preferences, updatePreferences } = useListPreferences();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const showAdministration = profile
    ? canAccessAdministration(profile.role)
    : false;
  const isAdmin = profile?.role === "admin";

  const sectionParam = searchParams.get("section");
  const initialSection: "personal" | "administration" =
    showAdministration && sectionParam === "administration"
      ? "administration"
      : "personal";

  const [activeSection, setActiveSection] = React.useState<
    "personal" | "administration"
  >(initialSection);

  function handleSelectSection(section: "personal" | "administration") {
    setActiveSection(section);
    const params = new URLSearchParams(searchParams.toString());
    params.set("section", section);
    if (section === "personal") {
      params.delete("tab");
    }
    router.replace(`/settings?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Settings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your personal preferences
            {showAdministration ? " and church administration tools" : ""}.
          </p>
        </div>
      </div>

      {/* Top-level Settings Navigation (Personal vs Administration for Admin/Pastor) */}
      {showAdministration && (
        <div
          className="flex items-center gap-2 border-b border-border pb-2"
          role="tablist"
          aria-label="Settings Sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "personal"}
            onClick={() => handleSelectSection("personal")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
              activeSection === "personal"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Settings className="h-4 w-4" />
            <span>Personal Settings</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "administration"}
            onClick={() => handleSelectSection("administration")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
              activeSection === "administration"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Shield className="h-4 w-4" />
            <span>Administration</span>
            {isAdmin && pendingUsersCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                  activeSection === "administration"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                )}
              >
                {pendingUsersCount}
              </span>
            )}
          </button>
        </div>
      )}

      {activeSection === "administration" && showAdministration && profile ? (
        <AdministrationWorkspace
          userRole={profile.role}
          currentUserId={profile.id}
          initialLogs={initialLogs}
          pendingUsersCount={pendingUsersCount}
          embedded
        />
      ) : (
        <div className="max-w-3xl space-y-6">
          {isAdmin && <RolePreviewPanel />}
          {profile && <PushNotificationsCard isAdmin={isAdmin} />}
          {/* Profile & Security */}
          {profile && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" />
                  Profile &amp; Security
                </CardTitle>
                <CardDescription>
                  Your signed-in ministry account details and password security.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 rounded-lg border border-border bg-muted/20 p-3.5 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Full Name</p>
                    <p className="font-medium">
                      {profile.full_name || profile.username}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Username</p>
                    <p className="font-medium">@{profile.username}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Role</p>
                    <Badge variant="secondary" className="mt-0.5">
                      {ROLE_LABELS[profile.role] ?? profile.role}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Assigned Cross Zone
                    </p>
                    <p className="font-medium">
                      {profile.assigned_cross_zone}
                      {profile.assigned_ministry || profile.assigned_level
                        ? ` (${profile.assigned_ministry ?? profile.assigned_level})`
                        : ""}
                    </p>
                  </div>
                  {profile.personal_level && (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Personal Level
                      </p>
                      <p className="font-medium">{profile.personal_level}</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div>
                    <p className="text-sm font-medium">Password</p>
                    <p className="text-xs text-muted-foreground">
                      Update your account password anytime.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/change-password">
                      <KeyRound className="h-3.5 w-3.5" />
                      Change Password
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* My QR */}
          {profile && (
            <Card>
              <CardHeader>
                <CardTitle>My QR</CardTitle>
                <CardDescription>
                  Your personal attendance QR card (CR80 standard). Save or print
                  it for fast event check-in.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <QrIdCard
                  identityKind="profile"
                  identityId={profile.id}
                  fullName={profile.full_name || profile.username}
                  personalLevel={
                    profile.personal_level ?? profile.assigned_level ?? "Member"
                  }
                />
              </CardContent>
            </Card>
          )}

          {/* Appearance */}
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>
                Choose between Light Mode, Dark Mode, or follow your system
                theme.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant={
                    mounted && theme === "light" ? "default" : "outline"
                  }
                  onClick={() => setTheme("light")}
                  className="gap-2"
                >
                  <Sun className="h-4 w-4" />
                  Light Mode
                </Button>
                <Button
                  variant={mounted && theme === "dark" ? "default" : "outline"}
                  onClick={() => setTheme("dark")}
                  className="gap-2"
                >
                  <Moon className="h-4 w-4" />
                  Dark Mode
                </Button>
                <Button
                  variant={
                    mounted && theme === "system" ? "default" : "outline"
                  }
                  onClick={() => setTheme("system")}
                  className="gap-2"
                >
                  <Monitor className="h-4 w-4" />
                  System
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Table & List Display */}
          <Card>
            <CardHeader>
              <CardTitle>List Display &amp; Pagination</CardTitle>
              <CardDescription>
                Choose how tables and mobile lists load records across Cross
                Zones, Ministers, and Users.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-medium">Browsing Mode</p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant={
                      mounted && preferences.mode === "pagination"
                        ? "default"
                        : "outline"
                    }
                    onClick={() => {
                      updatePreferences({ mode: "pagination" });
                      toast.success("Switched to Pagination mode.");
                    }}
                    className="gap-2"
                  >
                    <ListOrdered className="h-4 w-4" />
                    Pagination
                  </Button>
                  <Button
                    variant={
                      mounted && preferences.mode === "infinite"
                        ? "default"
                        : "outline"
                    }
                    onClick={() => {
                      updatePreferences({ mode: "infinite" });
                      toast.success(
                        "Switched to Infinite Scroll (10 items per batch)."
                      );
                    }}
                    className="gap-2"
                  >
                    <InfinityIcon className="h-4 w-4" />
                    Infinite Scroll (10 at a time)
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Infinite Scroll keeps a fixed-height scrollable list so the
                  rest of the screen stays steady while loading 10 more items at
                  a time.
                </p>
              </div>

              {mounted && preferences.mode === "pagination" && (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-sm font-medium">Default Rows Per Page</p>
                  <div className="flex flex-wrap gap-2.5">
                    {PAGE_SIZES.map((size) => (
                      <Button
                        key={size}
                        size="sm"
                        variant={
                          preferences.pageSize === size ? "default" : "outline"
                        }
                        onClick={() => {
                          updatePreferences({ pageSize: size });
                          toast.success(
                            `Default page size set to ${size} items.`
                          );
                        }}
                      >
                        {size} per page
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
