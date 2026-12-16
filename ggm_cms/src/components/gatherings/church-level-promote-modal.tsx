"use client";

import * as React from "react";
import {
  Award,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { promoteChurchLevelPersonAction } from "@/app/(dashboard)/cross-zones/actions";
import { promotePersonToAccountAction } from "@/app/(dashboard)/users/actions";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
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
  canPromotePersonToAccount,
  DEFAULT_TEMP_PASSWORD,
} from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_ROLES,
  ASSIGNED_MINISTRIES,
  ROLE_LABELS,
  type AccountRole,
  type AssignedMinistry,
  type UserRole,
} from "@/types/auth";
import {
  CROSS_ZONES,
  LEVELS,
  SPECIAL_MINISTRY_ROLES,
  type CrossZone,
  type Level,
  type Person,
} from "@/types/people";

type PromoteTab = "level" | "role" | "special_role";

interface ChurchLevelPromoteModalProps {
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

const LEADERSHIP_PROMOTION_ORDER: readonly AccountRole[] = [
  "usher",
  "leader",
  "cross_zone_leader",
  "level_head",
  "level_pastor",
  "admin",
  "pastor",
];

export function ChurchLevelPromoteModal({
  person,
  actorRole,
  crossZones,
  open,
  onOpenChange,
  onSuccess,
}: ChurchLevelPromoteModalProps) {
  const { isSandboxMode, updateSandboxPerson } = useTutorial();

  const [activeTab, setActiveTab] = React.useState<PromoteTab>("level");
  const [selectedLevel, setSelectedLevel] = React.useState<Level>(
    person?.level ?? "Youth"
  );
  const [leadershipRole, setLeadershipRole] = React.useState<AccountRole>(
    (person?.leadership_role as AccountRole | undefined) &&
      (ACCOUNT_ROLES as readonly string[]).includes(person?.leadership_role ?? "")
      ? (person?.leadership_role as AccountRole)
      : "leader"
  );
  const [createAccount, setCreateAccount] = React.useState(false);
  const [username, setUsername] = React.useState(() =>
    person ? suggestUsername(person.full_name) : ""
  );
  const [assignedCrossZone, setAssignedCrossZone] = React.useState<CrossZone>(
    person?.cross_zone ?? CROSS_ZONES[0]
  );
  const [assignedMinistry, setAssignedMinistry] = React.useState<string>("none");
  const [positionTitle, setPositionTitle] = React.useState("");

  const [specialRoles, setSpecialRoles] = React.useState<string[]>(
    person?.special_roles ?? []
  );
  const [customSpecialRole, setCustomSpecialRole] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const canActorCreateAccount =
    canPromotePersonToAccount(actorRole) &&
    canCreateAccountWithRole(actorRole, leadershipRole);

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

  function toggleSpecialRole(roleName: string) {
    setSpecialRoles((prev) =>
      prev.includes(roleName)
        ? prev.filter((r) => r !== roleName)
        : [...prev, roleName]
    );
  }

  function handleAddCustomSpecialRole() {
    const trimmed = customSpecialRole.trim();
    if (!trimmed) return;
    if (!specialRoles.includes(trimmed)) {
      setSpecialRoles((prev) => [...prev, trimmed]);
    }
    setCustomSpecialRole("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;

    if (isSandboxMode) {
      if (activeTab === "level") {
        updateSandboxPerson(person.id, { level: selectedLevel });
        emitTutorialAction("cl:level_promoted");
        toast.success(
          `Tutorial Sandbox: Updated ${person.full_name}'s Personal Level to ${selectedLevel}.`
        );
      } else if (activeTab === "role") {
        updateSandboxPerson(person.id, { leadership_role: leadershipRole });
        emitTutorialAction("cl:role_assigned");
        toast.success(
          createAccount && canActorCreateAccount
            ? `Tutorial Sandbox: Assigned ${ROLE_LABELS[leadershipRole]} and simulated account (${username}) — not saved to production.`
            : `Tutorial Sandbox: Assigned ${ROLE_LABELS[leadershipRole]} (no account created).`
        );
      } else {
        updateSandboxPerson(person.id, { special_roles: specialRoles });
        toast.success(
          `Tutorial Sandbox: Updated Special Roles for ${person.full_name}.`
        );
      }
      onOpenChange(false);
      onSuccess?.();
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeTab === "level") {
        const res = await promoteChurchLevelPersonAction({
          personId: person.id,
          mode: "level",
          level: selectedLevel,
        });
        if (!res.success) {
          toast.error(res.error ?? "Failed to update level.");
          return;
        }
        toast.success(
          `Updated ${person.full_name}'s Personal Level to ${selectedLevel}.`
        );
        emitTutorialAction("cl:level_promoted");
      } else if (activeTab === "role") {
        const res = await promoteChurchLevelPersonAction({
          personId: person.id,
          mode: "role",
          leadershipRole,
        });
        if (!res.success) {
          toast.error(res.error ?? "Failed to assign leadership role.");
          return;
        }

        if (createAccount && canActorCreateAccount) {
          const acctRes = await promotePersonToAccountAction({
            personId: person.id,
            username,
            role: leadershipRole,
            assigned_cross_zone: assignedCrossZone,
            assigned_ministry:
              assignedMinistry === "none"
                ? null
                : (assignedMinistry as AssignedMinistry),
            position_title: positionTitle,
          });
          if (!acctRes.success) {
            toast.error(
              acctRes.error ??
                "Role assigned, but account creation failed."
            );
            onSuccess?.();
            return;
          }
          toast.success(
            `Assigned ${ROLE_LABELS[leadershipRole]} and created account "${acctRes.data?.username ?? username}".`
          );
        } else {
          toast.success(
            `Assigned ${ROLE_LABELS[leadershipRole]} to ${person.full_name} (no account created).`
          );
        }
        emitTutorialAction("cl:role_assigned");
      } else {
        const res = await promoteChurchLevelPersonAction({
          personId: person.id,
          mode: "special_role",
          specialRoles,
        });
        if (!res.success) {
          toast.error(res.error ?? "Failed to assign special roles.");
          return;
        }
        toast.success(
          `Updated Special Roles for ${person.full_name}.`
        );
      }

      onOpenChange(false);
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            Promote {person.full_name}
          </DialogTitle>
          <DialogDescription>
            Choose life-stage progression, leadership responsibility, or
            ministry team assignment. Account creation is optional and separate.
          </DialogDescription>
        </DialogHeader>

        {/* 3-Tab Switcher: Level | Role | Special Role */}
        <div
          role="tablist"
          aria-label="Promotion type"
          className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-muted/40 p-1"
        >
          {(
            [
              { id: "level" as const, label: "Level", icon: UserCheck },
              { id: "role" as const, label: "Role", icon: ShieldCheck },
              { id: "special_role" as const, label: "Special Role", icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-all",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-background hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {activeTab === "level" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  Personal Level Promotion (No Account Created)
                </p>
                <p className="mt-0.5">
                  Kids → Bridging → Youth → Singles → Adult &amp; Young Adult
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cl-promote-level">Personal Level</Label>
                <Select
                  value={selectedLevel}
                  onValueChange={(v) => setSelectedLevel(v as Level)}
                >
                  <SelectTrigger id="cl-promote-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEVELS.map((lvl) => (
                      <SelectItem key={lvl} value={lvl}>
                        {lvl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {activeTab === "role" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="cl-promote-role">Leadership Role</Label>
                <Select
                  value={leadershipRole}
                  onValueChange={(v) => setLeadershipRole(v as AccountRole)}
                >
                  <SelectTrigger id="cl-promote-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEADERSHIP_PROMOTION_ORDER.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Optional Account Creation Workflow */}
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold">Create Account?</p>
                    <p className="text-[11px] text-muted-foreground">
                      Optional — only needed if this leader requires CMS login
                      access.
                    </p>
                  </div>
                  {canActorCreateAccount ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={createAccount ? "default" : "outline"}
                      className="h-8 text-xs"
                      onClick={() => setCreateAccount((prev) => !prev)}
                    >
                      {createAccount ? "Yes, Create Account" : "No Account"}
                    </Button>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Admin / Pastor Only
                    </Badge>
                  )}
                </div>

                {createAccount && canActorCreateAccount && (
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="cl-promote-username">
                        Generate Username
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          id="cl-promote-username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="e.g. juan.delacruz"
                          required
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setUsername(suggestUsername(person.full_name))
                          }
                          title="Regenerate username"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Temporary password:{" "}
                        <code className="font-mono font-semibold text-foreground">
                          {DEFAULT_TEMP_PASSWORD}
                        </code>
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="cl-promote-cz">Cross Zone Scope</Label>
                        <Select
                          value={assignedCrossZone}
                          onValueChange={setAssignedCrossZone}
                        >
                          <SelectTrigger id="cl-promote-cz">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {zoneOptions.map((z) => (
                              <SelectItem key={z} value={z}>
                                {z}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cl-promote-ministry">
                          Ministry Scope
                        </Label>
                        <Select
                          value={assignedMinistry}
                          onValueChange={setAssignedMinistry}
                        >
                          <SelectTrigger id="cl-promote-ministry">
                            <SelectValue />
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
                      <Label htmlFor="cl-promote-title">
                        Position / Title (Optional)
                      </Label>
                      <Input
                        id="cl-promote-title"
                        value={positionTitle}
                        onChange={(e) => setPositionTitle(e.target.value)}
                        placeholder="e.g. Youth Cell Leader"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "special_role" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  Special Ministry Roles (No Account Required)
                </p>
                <p className="mt-0.5">
                  Assign ministry teams without granting system login access.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {SPECIAL_MINISTRY_ROLES.map((sr) => {
                  const selected = specialRoles.includes(sr);
                  return (
                    <button
                      key={sr}
                      type="button"
                      onClick={() => toggleSpecialRole(sr)}
                      className={cn(
                        "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:border-primary/50"
                      )}
                    >
                      {sr}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <Input
                  value={customSpecialRole}
                  onChange={(e) => setCustomSpecialRole(e.target.value)}
                  placeholder="Add custom ministry team..."
                  className="text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddCustomSpecialRole}
                >
                  Add
                </Button>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              {activeTab === "level"
                ? "Save Level"
                : activeTab === "role"
                  ? createAccount && canActorCreateAccount
                    ? "Assign Role & Create Account"
                    : "Assign Role"
                  : "Save Special Roles"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
