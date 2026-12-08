"use client";

import * as React from "react";
import { ChevronDown, KeyRound, Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label, RequiredTag } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CROSS_ZONES, LEVELS, type CrossZone, type Level } from "@/types/people";
import {
  ACCOUNT_STATUSES,
  ASSIGNED_MINISTRIES,
  getUserRoles,
  ROLE_LABELS,
  type AccountStatus,
  type AssignedMinistry,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import {
  DEFAULT_TEMP_PASSWORD,
  getCreatableRoles,
} from "@/lib/auth/permissions";
import {
  createMinisterAccountSchema,
  updateMinisterAccountSchema,
} from "@/lib/validations/minister";
import {
  createMinisterAccountAction,
  updateMinisterAccountAction,
} from "@/app/(dashboard)/ministers/actions";

interface MinisterFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actorRole: UserRole;
  actorCrossZone: CrossZone;
  actorLevel: Level | null;
  actorMinistry?: AssignedMinistry | null;
  minister?: UserProfile | null;
  onSuccess: () => void;
}

interface FormState {
  full_name: string;
  username: string;
  mobile_number: string;
  social_media: string;
  roles: UserRole[];
  assigned_cross_zone: CrossZone;
  personal_level: Level | null;
  assigned_ministry: AssignedMinistry | null;
  status: AccountStatus;
  position_title: string;
  notes: string;
  date_joined_ministry: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

interface RoleFieldConfig {
  showCrossZone: boolean;
  crossZoneRequired: boolean;
  showMinistry: boolean;
  ministryRequired: boolean;
  showPositionTitle: boolean;
}

function getRoleFieldConfig(roles: UserRole[]): RoleFieldConfig {
  if (roles.length === 0) {
    return {
      showCrossZone: true,
      crossZoneRequired: false,
      showMinistry: true,
      ministryRequired: false,
      showPositionTitle: true,
    };
  }

  return {
    showCrossZone: roles.some((r) => r !== "admin"),
    crossZoneRequired: roles.some((r) => r === "member" || r === "leader"),
    showMinistry: roles.some((r) => r !== "admin"),
    ministryRequired: roles.some(
      (r) => r === "level_pastor" || r === "level_head"
    ),
    showPositionTitle: roles.some((r) => r !== "member"),
  };
}

function deriveLegacyMinistry(
  level: Level | null | undefined
): AssignedMinistry | null {
  if (!level) return null;
  if (level === "Adult" || level === "Young Adult") return "Adult & Young Adult";
  if (
    level === "Singles" ||
    level === "Youth" ||
    level === "Bridging" ||
    level === "Kids"
  ) {
    return level;
  }
  return null;
}

function getInitialValues(
  minister: UserProfile | null | undefined,
  creatableRoles: UserRole[],
  actorCrossZone: CrossZone,
  actorLevel: Level | null,
  actorMinistry?: AssignedMinistry | null
): FormState {
  if (minister) {
    return {
      full_name: minister.full_name ?? minister.username,
      username: minister.username,
      mobile_number: minister.mobile_number ?? "",
      social_media: minister.social_media ?? "",
      roles: getUserRoles(minister),
      assigned_cross_zone: minister.assigned_cross_zone,
      personal_level: minister.personal_level ?? null,
      assigned_ministry:
        minister.assigned_ministry ??
        deriveLegacyMinistry(minister.assigned_level),
      status: minister.status,
      position_title: minister.position_title ?? "",
      notes: minister.notes ?? "",
      date_joined_ministry: minister.date_joined_ministry ?? "",
    };
  }

  const defaultRole: UserRole = creatableRoles.includes("member")
    ? "member"
    : (creatableRoles[0] ?? "member");
  const config = getRoleFieldConfig([defaultRole]);
  const defaultMinistry = actorMinistry ?? deriveLegacyMinistry(actorLevel);

  return {
    full_name: "",
    username: "",
    mobile_number: "",
    social_media: "",
    roles: [defaultRole],
    assigned_cross_zone: actorCrossZone ?? CROSS_ZONES[0],
    personal_level: null,
    assigned_ministry: config.showMinistry ? defaultMinistry : null,
    status: "Active",
    position_title: "",
    notes: "",
    date_joined_ministry: "",
  };
}

export function MinisterFormModal(props: MinisterFormModalProps) {
  const { open, onOpenChange, minister } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <MinisterFormContent
          key={`${minister?.id ?? "new"}-${open ? "open" : "closed"}`}
          {...props}
        />
      </DialogContent>
    </Dialog>
  );
}

function MinisterFormContent({
  onOpenChange,
  actorRole,
  actorCrossZone,
  actorLevel,
  actorMinistry,
  minister,
  onSuccess,
}: MinisterFormModalProps) {
  const isEditing = Boolean(minister);
  const creatableRoles = React.useMemo(
    () => getCreatableRoles(actorRole),
    [actorRole]
  );

  const [values, setValues] = React.useState<FormState>(() =>
    getInitialValues(
      minister,
      creatableRoles,
      actorCrossZone,
      actorLevel,
      actorMinistry
    )
  );
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [isAdvancedOpen, setIsAdvancedOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const roleConfig = getRoleFieldConfig(values.roles);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function handleToggleRole(role: UserRole) {
    const exists = values.roles.includes(role);
    const nextRoles = exists
      ? values.roles.filter((r) => r !== role)
      : [...values.roles, role];
    const nextConfig = getRoleFieldConfig(nextRoles);

    setValues((prev) => ({
      ...prev,
      roles: nextRoles,
      assigned_ministry: nextConfig.showMinistry ? prev.assigned_ministry : null,
      position_title: nextConfig.showPositionTitle ? prev.position_title : "",
    }));
    setErrors((prev) => ({
      ...prev,
      roles: undefined,
      assigned_cross_zone: undefined,
      assigned_ministry: undefined,
      position_title: undefined,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const schema = isEditing
      ? updateMinisterAccountSchema
      : createMinisterAccountSchema;
    const parsed = schema.safeParse(values);

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof FormState | undefined;
        if (field && !nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      }
      if (
        nextErrors.position_title ||
        nextErrors.date_joined_ministry ||
        nextErrors.notes
      ) {
        setIsAdvancedOpen(true);
      }
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const result =
        isEditing && minister
          ? await updateMinisterAccountAction(
              minister.id,
              parsed.data as Parameters<typeof updateMinisterAccountAction>[1]
            )
          : await createMinisterAccountAction(
              parsed.data as Parameters<typeof createMinisterAccountAction>[0]
            );

      if (!result.success) {
        toast.error(result.error ?? "Something went wrong.");
        return;
      }

      toast.success(
        isEditing
          ? `${values.full_name} has been updated.`
          : `Account created for ${values.full_name} (temp password: ${DEFAULT_TEMP_PASSWORD}).`
      );
      onOpenChange(false);
      onSuccess();
    } catch {
      toast.error("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const roleOptions = React.useMemo(() => {
    if (isEditing && minister) {
      const existingRoles = getUserRoles(minister);
      const extra = existingRoles.filter((r) => !creatableRoles.includes(r));
      return [...extra, ...creatableRoles];
    }
    return creatableRoles;
  }, [isEditing, minister, creatableRoles]);

  return (
    <>
      <DialogHeader className="shrink-0 border-b border-border px-6 pb-3.5 pt-5 pr-12">
        <DialogTitle>
          {isEditing ? "Edit Minister Account" : "Create Minister Account"}
        </DialogTitle>
        <DialogDescription>
          {isEditing
            ? "Update this worker's profile, role, and ministry assignment."
            : "Add a church worker with role-based access."}
        </DialogDescription>
      </DialogHeader>

      <form
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col"
        noValidate
      >
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
            {/* Compact Temporary Password Banner */}
            {!isEditing && (
              <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <div className="min-w-0 leading-relaxed">
                  <span className="font-medium text-foreground">
                    Temporary Password:{" "}
                  </span>
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-foreground border border-border">
                    {DEFAULT_TEMP_PASSWORD}
                  </code>
                  <span className="text-muted-foreground">
                    {" "}
                    — User will be required to change password upon first login.
                  </span>
                </div>
              </div>
            )}

            {/* Section 1: User Information */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                User Information
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="m-full-name">
                    Full Name <RequiredTag />
                  </Label>
                  <Input
                    id="m-full-name"
                    placeholder="e.g. Juan Dela Cruz"
                    value={values.full_name}
                    onChange={(e) => updateField("full_name", e.target.value)}
                  />
                  {errors.full_name && (
                    <p className="text-xs text-destructive">
                      {errors.full_name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="m-username">
                    Username <RequiredTag />
                  </Label>
                  <Input
                    id="m-username"
                    placeholder="e.g. juan.delacruz"
                    value={values.username}
                    disabled={isEditing}
                    onChange={(e) => updateField("username", e.target.value)}
                  />
                  {errors.username && (
                    <p className="text-xs text-destructive">
                      {errors.username}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="m-mobile">Mobile Number</Label>
                  <Input
                    id="m-mobile"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={11}
                    placeholder="e.g. 09171234567"
                    value={values.mobile_number}
                    onChange={(e) =>
                      updateField(
                        "mobile_number",
                        e.target.value.replace(/\D/g, "").slice(0, 11)
                      )
                    }
                  />
                  {errors.mobile_number && (
                    <p className="text-xs text-destructive">
                      {errors.mobile_number}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="m-social">Social Media</Label>
                  <Input
                    id="m-social"
                    placeholder="e.g. fb.com/juandelacruz"
                    value={values.social_media}
                    onChange={(e) =>
                      updateField("social_media", e.target.value)
                    }
                  />
                  {errors.social_media && (
                    <p className="text-xs text-destructive">
                      {errors.social_media}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Section 2: Ministry Assignment */}
            <div className="space-y-3 border-t border-border pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ministry Assignment
              </h4>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>
                    Role(s) <RequiredTag />{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      (Select one or more)
                    </span>
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {roleOptions.map((r) => {
                      const selected = values.roles.includes(r);
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => handleToggleRole(r)}
                          className={cn(
                            "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                            selected
                              ? "border-primary bg-primary text-primary-foreground shadow-xs"
                              : "border-border bg-background text-foreground hover:bg-muted"
                          )}
                        >
                          {ROLE_LABELS[r]}
                        </button>
                      );
                    })}
                  </div>
                  {errors.roles && (
                    <p className="text-xs text-destructive">{errors.roles}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="m-status">Status</Label>
                  <Select
                    value={values.status}
                    onValueChange={(val) =>
                      updateField("status", val as AccountStatus)
                    }
                  >
                    <SelectTrigger id="m-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {roleConfig.showCrossZone && (
                  <div className="space-y-1.5">
                    <Label htmlFor="m-zone">
                      Assigned Cross Zone{" "}
                      {roleConfig.crossZoneRequired ? (
                        <RequiredTag />
                      ) : (
                        <span className="text-xs font-normal text-muted-foreground">
                          (Optional)
                        </span>
                      )}
                    </Label>
                    <Select
                      value={values.assigned_cross_zone}
                      onValueChange={(val) =>
                        updateField("assigned_cross_zone", val as CrossZone)
                      }
                    >
                      <SelectTrigger id="m-zone">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CROSS_ZONES.map((z) => (
                          <SelectItem key={z} value={z}>
                            {z}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.assigned_cross_zone && (
                      <p className="text-xs text-destructive">
                        {errors.assigned_cross_zone}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="m-personal-level">
                    Personal Level{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      (Optional)
                    </span>
                  </Label>
                  <Select
                    value={values.personal_level ?? "none"}
                    onValueChange={(val) =>
                      updateField(
                        "personal_level",
                        val === "none" ? null : (val as Level)
                      )
                    }
                  >
                    <SelectTrigger id="m-personal-level">
                      <SelectValue placeholder="Unspecified" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unspecified</SelectItem>
                      {LEVELS.map((lvl) => (
                        <SelectItem key={lvl} value={lvl}>
                          {lvl}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Life-stage level they belong to (who they are).
                  </p>
                </div>

                {roleConfig.showMinistry && (
                  <div className="space-y-1.5">
                    <Label htmlFor="m-ministry">
                      Assigned Ministry{" "}
                      {roleConfig.ministryRequired ? (
                        <RequiredTag />
                      ) : (
                        <span className="text-xs font-normal text-muted-foreground">
                          (Optional)
                        </span>
                      )}
                    </Label>
                    <Select
                      value={values.assigned_ministry ?? "none"}
                      onValueChange={(val) =>
                        updateField(
                          "assigned_ministry",
                          val === "none" ? null : (val as AssignedMinistry)
                        )
                      }
                    >
                      <SelectTrigger id="m-ministry">
                        <SelectValue
                          placeholder={
                            roleConfig.ministryRequired
                              ? "Select a ministry"
                              : "All / None"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {!roleConfig.ministryRequired && (
                          <SelectItem value="none">All / None</SelectItem>
                        )}
                        {ASSIGNED_MINISTRIES.map((ministry) => (
                          <SelectItem key={ministry} value={ministry}>
                            {ministry}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Ministry level they serve, lead, or oversee.
                    </p>
                    {errors.assigned_ministry && (
                      <p className="text-xs text-destructive">
                        {errors.assigned_ministry}
                      </p>
                    )}
                  </div>
                )}
              </div>
              </div>
            </div>

            {/* Collapsible Advanced Options */}
            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setIsAdvancedOpen((prev) => !prev)}
                aria-expanded={isAdvancedOpen}
                className="flex w-full cursor-pointer items-center justify-between rounded-md py-1 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>Advanced Options</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform duration-200",
                    isAdvancedOpen && "rotate-180"
                  )}
                />
              </button>

              {isAdvancedOpen && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {roleConfig.showPositionTitle && (
                      <div className="space-y-1.5">
                        <Label htmlFor="m-title">Position Title</Label>
                        <Input
                          id="m-title"
                          placeholder="e.g. Youth Cell Leader"
                          value={values.position_title}
                          onChange={(e) =>
                            updateField("position_title", e.target.value)
                          }
                        />
                        {errors.position_title && (
                          <p className="text-xs text-destructive">
                            {errors.position_title}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="m-joined">Date Joined Ministry</Label>
                      <Input
                        id="m-joined"
                        type="date"
                        value={values.date_joined_ministry}
                        onChange={(e) =>
                          updateField("date_joined_ministry", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="m-notes">Notes</Label>
                    <textarea
                      id="m-notes"
                      rows={2}
                      placeholder="Ministry notes or responsibilities..."
                      value={values.notes}
                      onChange={(e) => updateField("notes", e.target.value)}
                      className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    {errors.notes && (
                      <p className="text-xs text-destructive">{errors.notes}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t border-border bg-card px-6 py-3.5">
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
              {isEditing ? "Save Changes" : "Create Account"}
            </Button>
          </DialogFooter>
        </form>
    </>
  );
}
