"use client";

import * as React from "react";
import { KeyRound, Loader2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CROSS_ZONES, LEVELS, type CrossZone, type Level } from "@/types/people";
import {
  ACCOUNT_STATUSES,
  ROLE_LABELS,
  type AccountStatus,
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
  minister?: UserProfile | null;
  onSuccess: () => void;
}

interface FormState {
  full_name: string;
  username: string;
  mobile_number: string;
  social_media: string;
  role: UserRole;
  assigned_cross_zone: CrossZone;
  assigned_level: Level | null;
  status: AccountStatus;
  position_title: string;
  notes: string;
  date_joined_ministry: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

function getInitialValues(
  minister: UserProfile | null | undefined,
  creatableRoles: UserRole[],
  actorCrossZone: CrossZone,
  actorLevel: Level | null
): FormState {
  if (minister) {
    return {
      full_name: minister.full_name ?? minister.username,
      username: minister.username,
      mobile_number: minister.mobile_number ?? "",
      social_media: minister.social_media ?? "",
      role: minister.role,
      assigned_cross_zone: minister.assigned_cross_zone,
      assigned_level: minister.assigned_level ?? null,
      status: minister.status,
      position_title: minister.position_title ?? "",
      notes: minister.notes ?? "",
      date_joined_ministry: minister.date_joined_ministry ?? "",
    };
  }

  const defaultRole: UserRole = creatableRoles.includes("member")
    ? "member"
    : (creatableRoles[0] ?? "member");

  return {
    full_name: "",
    username: "",
    mobile_number: "",
    social_media: "",
    role: defaultRole,
    assigned_cross_zone: actorCrossZone ?? CROSS_ZONES[0],
    assigned_level: actorLevel ?? null,
    status: "Active",
    position_title: "",
    notes: "",
    date_joined_ministry: "",
  };
}

export function MinisterFormModal({
  open,
  onOpenChange,
  actorRole,
  actorCrossZone,
  actorLevel,
  minister,
  onSuccess,
}: MinisterFormModalProps) {
  const isEditing = Boolean(minister);
  const creatableRoles = React.useMemo(
    () => getCreatableRoles(actorRole),
    [actorRole]
  );

  const [values, setValues] = React.useState<FormState>(() =>
    getInitialValues(minister, creatableRoles, actorCrossZone, actorLevel)
  );
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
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
    if (isEditing && minister && !creatableRoles.includes(minister.role)) {
      return [minister.role, ...creatableRoles];
    }
    return creatableRoles;
  }, [isEditing, minister, creatableRoles]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Minister Account" : "Create Minister / User Account"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this church worker's profile, role, and ministry assignment."
              : "Creates a Supabase Auth account and Profile with the default temporary password."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Account & Personal Information */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Account &amp; Personal Information
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="m-full-name">
                  Full Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="m-full-name"
                  placeholder="e.g. Juan Dela Cruz"
                  value={values.full_name}
                  onChange={(e) => updateField("full_name", e.target.value)}
                />
                {errors.full_name && (
                  <p className="text-xs text-destructive">{errors.full_name}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-username">
                  Username <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="m-username"
                  placeholder="e.g. juan.delacruz"
                  value={values.username}
                  disabled={isEditing}
                  onChange={(e) => updateField("username", e.target.value)}
                />
                {errors.username && (
                  <p className="text-xs text-destructive">{errors.username}</p>
                )}
              </div>
            </div>

            {!isEditing && (
              <div className="space-y-1.5">
                <Label htmlFor="m-temp-password" className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                  Default Temporary Password (Non-editable)
                </Label>
                <Input
                  id="m-temp-password"
                  type="text"
                  value={DEFAULT_TEMP_PASSWORD}
                  readOnly
                  disabled
                  className="font-mono tracking-wider"
                />
                <p className="text-[11px] text-muted-foreground">
                  User will be required to change this password on first login.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="m-mobile">
                  Mobile Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="m-mobile"
                  type="tel"
                  placeholder="e.g. 0917 123 4567"
                  value={values.mobile_number}
                  onChange={(e) => updateField("mobile_number", e.target.value)}
                />
                {errors.mobile_number && (
                  <p className="text-xs text-destructive">
                    {errors.mobile_number}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-social">
                  Social Media <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="m-social"
                  placeholder="e.g. fb.com/juandelacruz"
                  value={values.social_media}
                  onChange={(e) => updateField("social_media", e.target.value)}
                />
                {errors.social_media && (
                  <p className="text-xs text-destructive">
                    {errors.social_media}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Role & Ministry Assignment */}
          <div className="space-y-3 border-t border-border pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Role &amp; Ministry Assignment
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="m-role">
                  Role <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={values.role}
                  onValueChange={(val) => updateField("role", val as UserRole)}
                >
                  <SelectTrigger id="m-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-zone">
                  Assigned Cross Zone <span className="text-destructive">*</span>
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
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-level">Assigned Level (Optional)</Label>
                <Select
                  value={values.assigned_level ?? "none"}
                  onValueChange={(val) =>
                    updateField(
                      "assigned_level",
                      val === "none" ? null : (val as Level)
                    )
                  }
                >
                  <SelectTrigger id="m-level">
                    <SelectValue placeholder="All / None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">All / None</SelectItem>
                    {LEVELS.map((lvl) => (
                      <SelectItem key={lvl} value={lvl}>
                        {lvl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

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
            </div>
          </div>

          {/* Additional Details */}
          <div className="space-y-3 border-t border-border pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Additional Ministry Info (Optional)
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              </div>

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
            </div>
          </div>

          <DialogFooter className="pt-2">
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
      </DialogContent>
    </Dialog>
  );
}
