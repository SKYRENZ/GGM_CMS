"use client";

import * as React from "react";
import {
  Briefcase,
  Calendar,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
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
import { ROLE_LABELS, type UserProfile } from "@/types/auth";
import { DEFAULT_TEMP_PASSWORD } from "@/lib/auth/permissions";
import { resetMinisterPasswordAction } from "@/app/(dashboard)/ministers/actions";

interface ViewMinisterModalProps {
  minister: UserProfile | null;
  open: boolean;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (minister: UserProfile) => void;
}

export function ViewMinisterModal({
  minister,
  open,
  canEdit,
  onOpenChange,
  onEdit,
}: ViewMinisterModalProps) {
  const [isResetting, setIsResetting] = React.useState(false);

  if (!minister) return null;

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>
                {minister.full_name || minister.username}
              </DialogTitle>
              <DialogDescription>@{minister.username}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={minister.status === "Active" ? "success" : "secondary"}
            >
              {minister.status}
            </Badge>
            <Badge variant="default">{ROLE_LABELS[minister.role]}</Badge>
            {minister.must_change_password && (
              <Badge variant="warning">Temp Password Pending</Badge>
            )}
          </div>

          <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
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
                Assigned Level
              </span>
              <span className="font-medium">
                {minister.assigned_level || "All / Unassigned"}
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
              <span className="max-w-[180px] truncate font-medium">
                {minister.social_media || "Not provided"}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-4 w-4" />
                Date Joined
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

        <DialogFooter className="flex-wrap gap-2">
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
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
