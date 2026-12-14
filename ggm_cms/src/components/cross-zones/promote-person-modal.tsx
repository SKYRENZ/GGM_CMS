"use client";

import * as React from "react";
import { Loader2, ShieldPlus } from "lucide-react";
import { toast } from "sonner";
import { promotePersonToAccountAction } from "@/app/(dashboard)/users/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  canCreateAccountWithRole,
  DEFAULT_TEMP_PASSWORD,
} from "@/lib/auth/permissions";
import {
  ACCOUNT_ROLES,
  ASSIGNED_MINISTRIES,
  ROLE_LABELS,
  type AccountRole,
  type AssignedMinistry,
  type UserRole,
} from "@/types/auth";
import { CROSS_ZONES, type CrossZone, type Person } from "@/types/people";

interface PromotePersonModalProps {
  person: Person | null;
  actorRole: UserRole;
  crossZones?: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

function suggestUsername(fullName: string): string {
  const cleaned = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) return cleaned[0]!.slice(0, 24);
  return `${cleaned[0]}.${cleaned[cleaned.length - 1]}`.slice(0, 28);
}

export function PromotePersonModal({
  person,
  actorRole,
  crossZones,
  open,
  onOpenChange,
  onSuccess,
}: PromotePersonModalProps) {
  const availableRoles = React.useMemo(
    () => ACCOUNT_ROLES.filter((r) => canCreateAccountWithRole(actorRole, r)),
    [actorRole]
  );

  const [username, setUsername] = React.useState(() =>
    person ? suggestUsername(person.full_name) : ""
  );
  const [role, setRole] = React.useState<AccountRole>(
    availableRoles.includes("leader")
      ? "leader"
      : (availableRoles[0] ?? "leader")
  );
  const [assignedCrossZone, setAssignedCrossZone] = React.useState<CrossZone>(
    person?.cross_zone ?? CROSS_ZONES[0]
  );
  const [assignedMinistry, setAssignedMinistry] = React.useState<string>("none");
  const [positionTitle, setPositionTitle] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const personCrossZone = person?.cross_zone;
  const zoneOptions = React.useMemo(() => {
    const list =
      crossZones && crossZones.length > 0 ? crossZones : [...CROSS_ZONES];
    if (personCrossZone && !list.includes(personCrossZone)) {
      return [personCrossZone, ...list];
    }
    return list;
  }, [crossZones, personCrossZone]);

  if (!person) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;

    setIsSubmitting(true);
    try {
      const res = await promotePersonToAccountAction({
        personId: person.id,
        username,
        role,
        assigned_cross_zone: assignedCrossZone,
        assigned_ministry:
          assignedMinistry === "none"
            ? null
            : (assignedMinistry as AssignedMinistry),
        position_title: positionTitle,
      });
      if (!res.success) {
        toast.error(res.error ?? "Failed to promote person.");
        return;
      }
      toast.success(
        `Account @${res.data?.username ?? username} created for ${person.full_name}.`
      );
      onOpenChange(false);
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldPlus className="h-4 w-4 text-primary" />
            Promote Person &amp; Create Account
          </DialogTitle>
          <DialogDescription className="text-xs">
            Grant system login access by assigning a ministry role. Temporary
            password:{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
              {DEFAULT_TEMP_PASSWORD}
            </code>{" "}
            (must change on first login).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                {person.full_name}
              </span>
              <Badge variant="outline">{person.level}</Badge>
            </div>
            <p className="mt-0.5 text-muted-foreground">
              {person.cross_zone ?? "No Cross Zone"} · Current Status:{" "}
              {person.status}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="promote-username">Username</Label>
            <Input
              id="promote-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. juan.delacruz"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="promote-role">Assign System Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as AccountRole)}
            >
              <SelectTrigger id="promote-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableRoles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="promote-zone">Assigned Cross Zone</Label>
              <Select
                value={assignedCrossZone}
                onValueChange={setAssignedCrossZone}
              >
                <SelectTrigger id="promote-zone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {zoneOptions.map((cz) => (
                    <SelectItem key={cz} value={cz}>
                      {cz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="promote-ministry">Assigned Ministry</Label>
              <Select
                value={assignedMinistry}
                onValueChange={setAssignedMinistry}
              >
                <SelectTrigger id="promote-ministry">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None / General</SelectItem>
                  {ASSIGNED_MINISTRIES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="promote-position">Position Title (optional)</Label>
            <Input
              id="promote-position"
              value={positionTitle}
              onChange={(e) => setPositionTitle(e.target.value)}
              placeholder="e.g. Youth Cell Leader"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Promote &amp; Create Account
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
