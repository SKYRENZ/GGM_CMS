"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, Loader2, ShieldAlert, UserCheck } from "lucide-react";
import { toast } from "sonner";
import {
  fetchPreviewableUsersAction,
  startRolePreviewAction,
} from "@/app/(dashboard)/settings/preview-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getDemoScopeForRole,
  PREVIEWABLE_ROLES,
  ROLE_PREVIEW_DESCRIPTIONS,
  type PreviewableRole,
  type PreviewableUserOption,
} from "@/lib/auth/preview";
import { ROLE_LABELS } from "@/types/auth";

export function RolePreviewPanel() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] =
    React.useState<PreviewableRole>("cross_zone_leader");
  const [selectedUserId, setSelectedUserId] = React.useState<string>("__none__");
  const [users, setUsers] = React.useState<PreviewableUserOption[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = React.useState(true);
  const [isStarting, setIsStarting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    async function loadUsers() {
      const res = await fetchPreviewableUsersAction();
      if (!active) return;
      if (res.success && res.data) {
        setUsers(res.data);
      }
      setIsLoadingUsers(false);
    }
    void loadUsers();
    return () => {
      active = false;
    };
  }, []);

  const selectedUser = React.useMemo(
    () =>
      selectedUserId !== "__none__"
        ? users.find((u) => u.id === selectedUserId) ?? null
        : null,
    [selectedUserId, users]
  );

  const effectiveRole: PreviewableRole = selectedUser
    ? selectedUser.role
    : selectedRole;

  const demoScope = getDemoScopeForRole(effectiveRole);

  const scopeLabel = selectedUser
    ? [
        selectedUser.assigned_ministry ?? selectedUser.assigned_level
          ? `Ministry: ${selectedUser.assigned_ministry ?? selectedUser.assigned_level}`
          : null,
        selectedUser.assigned_cross_zone
          ? `Cross Zone: ${selectedUser.assigned_cross_zone}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Default Scope"
    : demoScope.scopeSummary;

  async function handleStartPreview() {
    setIsStarting(true);
    try {
      const res = await startRolePreviewAction(
        selectedUser
          ? {
              mode: "user",
              role: selectedUser.role,
              userId: selectedUser.id,
            }
          : {
              mode: "role",
              role: selectedRole,
            }
      );
      if (!res.success) {
        toast.error(res.error ?? "Failed to start Role Preview.");
        return;
      }
      toast.success(
        `Preview Mode started as ${ROLE_LABELS[effectiveRole]}.`
      );
      router.push("/");
      router.refresh();
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">
              View as User (Role Preview Mode)
            </CardTitle>
          </div>
          <Badge variant="outline" className="text-[11px]">
            Admin Only · Read-Only
          </Badge>
        </div>
        <CardDescription>
          Preview navigation, visibility scope, and permissions as another role
          or existing user without modifying your Admin session or database
          records.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="preview-role-select">Select Role</Label>
            <Select
              value={effectiveRole}
              disabled={Boolean(selectedUser)}
              onValueChange={(v) => setSelectedRole(v as PreviewableRole)}
            >
              <SelectTrigger id="preview-role-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PREVIEWABLE_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="preview-user-select">
              Existing Account (Optional)
            </Label>
            <Select
              value={selectedUserId}
              onValueChange={setSelectedUserId}
              disabled={isLoadingUsers}
            >
              <SelectTrigger id="preview-user-select">
                <SelectValue
                  placeholder={
                    isLoadingUsers ? "Loading accounts..." : "Role-Only (Demo Scope)"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">
                  Role-Only (Demo Scope)
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.full_name || u.username} (@{u.username}) ·{" "}
                    {ROLE_LABELS[u.role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Role Description & Scope Summary */}
        <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-semibold">
              {ROLE_LABELS[effectiveRole]}
            </Badge>
            <Badge variant="outline" className="gap-1">
              <UserCheck className="h-3 w-3 text-primary" />
              {scopeLabel}
            </Badge>
          </div>
          <p className="leading-relaxed text-muted-foreground">
            {ROLE_PREVIEW_DESCRIPTIONS[effectiveRole]}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            Data-modifying actions are disabled while Preview Mode is active.
          </p>
          <Button
            type="button"
            onClick={() => void handleStartPreview()}
            disabled={isStarting}
            className="gap-1.5"
          >
            {isStarting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            Start Preview
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
