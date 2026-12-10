"use client";

import * as React from "react";
import {
  Activity,
  Briefcase,
  Calendar,
  Clock,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Power,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QrIdCard } from "@/components/attendance/qr-id-card";
import { getUserRoles, ROLE_LABELS, type UserProfile } from "@/types/auth";
import { DEFAULT_TEMP_PASSWORD } from "@/lib/auth/permissions";
import { resetMinisterPasswordAction } from "@/app/(dashboard)/ministers/actions";
import { cn } from "@/lib/utils";

interface ViewMinisterModalProps {
  minister: UserProfile | null;
  open: boolean;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (minister: UserProfile) => void;
  onToggleStatus?: (minister: UserProfile) => void;
}

type MinisterTab = "details" | "assignment" | "activity" | "history";

function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "Not recorded";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ViewMinisterModal({
  minister,
  open,
  canEdit,
  onOpenChange,
  onEdit,
  onToggleStatus,
}: ViewMinisterModalProps) {
  const [activeTab, setActiveTab] = React.useState<MinisterTab>("details");
  const [isResetting, setIsResetting] = React.useState(false);

  if (!minister) return null;

  const isActive = minister.status === "Active";
  const displayName = minister.full_name || minister.username;

  async function handleResetPassword() {
    if (!minister) return;
    setIsResetting(true);
    try {
      const result = await resetMinisterPasswordAction(minister.id);
      if (!result.success) {
        toast.error(result.error ?? "Failed to reset password.");
        return;
      }
      toast.success(
        `Password reset to ${DEFAULT_TEMP_PASSWORD}. ${minister.username} must change it on next login.`
      );
    } finally {
      setIsResetting(false);
    }
  }

  const tabs: { id: MinisterTab; label: string; icon: React.ReactNode }[] = [
    { id: "details", label: "Details", icon: <User className="h-3.5 w-3.5" /> },
    {
      id: "assignment",
      label: "Ministry Assignment",
      icon: <MapPin className="h-3.5 w-3.5" />,
    },
    {
      id: "activity",
      label: "Activity",
      icon: <Activity className="h-3.5 w-3.5" />,
    },
    { id: "history", label: "History", icon: <Clock className="h-3.5 w-3.5" /> },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="inset-0 flex h-[100dvh] max-h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>{displayName}</DialogTitle>
              <DialogDescription>
                @{minister.username} &bull; {ROLE_LABELS[minister.role]}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/50 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-1 sm:max-h-[55vh]">
          {activeTab === "details" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isActive ? "success" : "secondary"}>
                  {minister.status}
                </Badge>
                <Badge variant="default">{ROLE_LABELS[minister.role]}</Badge>
              </div>

              <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Full Name</span>
                  <span className="font-medium">{displayName}</span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Username</span>
                  <span className="font-medium">@{minister.username}</span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-4 w-4" />
                    Mobile Number
                  </span>
                  <span className="font-medium">
                    {minister.mobile_number || "Not provided"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Globe className="h-4 w-4" />
                    Social Media
                  </span>
                  <span className="max-w-[200px] truncate font-medium">
                    {minister.social_media || "Not provided"}
                  </span>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Attendance QR Card
                </h4>
                <QrIdCard
                  identityKind="profile"
                  identityId={minister.id}
                  fullName={displayName}
                  personalLevel={
                    minister.personal_level ??
                    minister.assigned_level ??
                    "Minister"
                  }
                  compact
                />
              </div>
            </div>
          )}

          {activeTab === "assignment" && (
            <div className="space-y-4">
              <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <ShieldCheck className="h-4 w-4" />
                    Role
                  </span>
                  <span className="font-medium">
                    {getUserRoles(minister)
                      .map((r) => ROLE_LABELS[r])
                      .join(", ")}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    Cross Zone
                  </span>
                  <span className="font-medium">
                    {minister.assigned_cross_zone}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Layers className="h-4 w-4" />
                    Personal Level
                  </span>
                  <span className="font-medium">
                    {minister.personal_level || "Unspecified"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <ShieldCheck className="h-4 w-4" />
                    Assigned Ministry
                  </span>
                  <span className="font-medium">
                    {minister.assigned_ministry ||
                      minister.assigned_level ||
                      "All / Unassigned"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Briefcase className="h-4 w-4" />
                    Position Title
                  </span>
                  <span className="font-medium">
                    {minister.position_title || "Not specified"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    Date Joined Ministry
                  </span>
                  <span className="font-medium">
                    {minister.date_joined_ministry || "Not specified"}
                  </span>
                </div>
              </div>

              {minister.notes && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                  <p className="mb-1 font-semibold uppercase tracking-wider text-foreground">
                    Notes
                  </p>
                  <p className="whitespace-pre-wrap">{minister.notes}</p>
                </div>
              )}
            </div>
          )}

          {activeTab === "activity" && (
            <div className="space-y-4">
              <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Account Status</span>
                  <Badge variant={isActive ? "success" : "secondary"}>
                    {minister.status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Approval Status</span>
                  <Badge variant="outline" className="capitalize">
                    {minister.approval_status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">
                    Password Security
                  </span>
                  <Badge
                    variant={
                      minister.must_change_password ? "warning" : "success"
                    }
                  >
                    {minister.must_change_password
                      ? "Temp Password Pending"
                      : "Password Set"}
                  </Badge>
                </div>
              </div>

              {canEdit && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5">
                  <p className="text-xs font-medium text-foreground">
                    Security Actions
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Resetting password sets it back to{" "}
                    <span className="font-mono font-semibold">
                      {DEFAULT_TEMP_PASSWORD}
                    </span>{" "}
                    and requires a change on next login.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={handleResetPassword}
                    disabled={isResetting}
                  >
                    {isResetting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    Reset Password
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeTab === "history" && (
            <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  Account Created
                </span>
                <span className="font-medium">
                  {formatDateTime(minister.created_at)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  Last Updated
                </span>
                <span className="font-medium">
                  {formatDateTime(minister.updated_at)}
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-row flex-wrap items-center justify-end gap-2 border-t border-border pt-3 sm:border-0 sm:pt-0">
          {canEdit && onToggleStatus && (
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              onClick={() => {
                onOpenChange(false);
                onToggleStatus(minister);
              }}
            >
              <Power className="h-4 w-4" />
              {isActive ? "Deactivate" : "Activate"}
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canEdit && (
            <Button
              onClick={() => {
                onOpenChange(false);
                onEdit(minister);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
