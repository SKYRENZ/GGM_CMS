"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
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
import {
  ACTION_STEPS,
  CROSS_ZONES,
  GENDERS,
  LEVELS,
  STATUSES,
  type ActionStep,
  type CrossZone,
  type Person,
} from "@/types/people";
import {
  personFormSchema,
  type PersonFormValues,
} from "@/lib/validations/person";
import {
  createPersonAction,
  updatePersonAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { useSyncStatus } from "@/components/providers/query-provider";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { cn } from "@/lib/utils";

interface PersonFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCrossZone?: CrossZone | null;
  availableCrossZones?: CrossZone[];
  allowNoCrossZone?: boolean;
  defaultLevel?: PersonFormValues["level"] | null;
  lockLevel?: boolean;
  person?: Person | null;
  onSuccess: () => void;
  onCreatedPerson?: (person: Person) => Promise<void> | void;
}

type FieldErrors = Partial<Record<keyof PersonFormValues, string>>;

const STEP_1_SCHEMA = personFormSchema.pick({
  full_name: true,
  age: true,
  gender: true,
  mobile_number: true,
  social_media: true,
});

function getInitialValues(
  person: Person | null | undefined,
  defaultCrossZone?: CrossZone | null,
  defaultLevel?: PersonFormValues["level"] | null,
  allowNoCrossZone = false
): PersonFormValues {
  if (person) {
    return {
      full_name: person.full_name,
      age: person.age ?? ("" as unknown as number),
      gender: person.gender ?? "Male",
      mobile_number: person.mobile_number ?? "",
      social_media: person.social_media ?? "",
      cross_zone: person.cross_zone ?? "",
      level: person.level,
      status: person.status,
      engagement_stage: person.engagement_stage,
      regular_attendee_date: person.regular_attendee_date ?? "",
      salvation_shared_date: person.salvation_shared_date ?? "",
      accepted_christ_date: person.accepted_christ_date ?? "",
      current_action_step: person.current_action_step ?? null,
    };
  }

  return {
    full_name: "",
    age: "" as unknown as number,
    gender: "Male",
    mobile_number: "",
    social_media: "",
    cross_zone: allowNoCrossZone ? "" : defaultCrossZone ?? "",
    level: defaultLevel ?? "Youth",
    status: "Community",
    engagement_stage: allowNoCrossZone ? "Gathering Attendee" : undefined,
    regular_attendee_date: "",
    salvation_shared_date: "",
    accepted_christ_date: "",
    current_action_step: null,
  };
}

export function PersonFormModal({
  open,
  onOpenChange,
  defaultCrossZone,
  availableCrossZones,
  allowNoCrossZone = false,
  defaultLevel,
  lockLevel = false,
  person,
  onSuccess,
  onCreatedPerson,
}: PersonFormModalProps) {
  const zoneOptions =
    availableCrossZones && availableCrossZones.length > 0
      ? availableCrossZones
      : [...CROSS_ZONES];
  const isEditing = Boolean(person);
  const [step, setStep] = React.useState<1 | 2>(1);
  const [values, setValues] = React.useState<PersonFormValues>(() =>
    getInitialValues(person, defaultCrossZone, defaultLevel, allowNoCrossZone)
  );
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { runWithBackgroundSync } = useSyncStatus();
  const { isSandboxMode, addSandboxPerson, updateSandboxPerson } = useTutorial();

  function updateField<K extends keyof PersonFormValues>(
    key: K,
    value: PersonFormValues[K]
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function handleNextStep() {
    const parsed = STEP_1_SCHEMA.safeParse(values);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof PersonFormValues | undefined;
        if (field && !nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setStep(2);
  }

  async function handleSavePerson() {
    if (step !== 2) {
      handleNextStep();
      return;
    }

    const parsed = personFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof PersonFormValues | undefined;
        if (field && !nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const data = parsed.data;

    if (isSandboxMode) {
      if (isEditing && person) {
        updateSandboxPerson(person.id, data);
      } else {
        const created = addSandboxPerson(data, defaultCrossZone ?? "Bethel");
        if (onCreatedPerson) {
          await onCreatedPerson(created);
        }
      }
      onSuccess();
      setIsSubmitting(false);
      toast.success(
        isEditing
          ? `${data.full_name} updated in Tutorial Sandbox.`
          : `${data.full_name} added in Tutorial Sandbox (not saved to production).`
      );
      onOpenChange(false);
      return;
    }

    const res = await runWithBackgroundSync({
      action: () =>
        isEditing && person
          ? updatePersonAction(person.id, data)
          : createPersonAction(data),
      offlineKind: isEditing && person ? "person_update" : "person_create",
      offlinePayload:
        isEditing && person ? { id: person.id, values: data } : { values: data },
      onSynced: async (savedPerson) => {
        if (!isEditing && savedPerson && onCreatedPerson) {
          await onCreatedPerson(savedPerson);
        }
        onSuccess();
      },
      onQueuedOffline: () => {
        toast.info("Saved offline — will sync automatically when connected.");
        onSuccess();
      },
      onError: (msg) => {
        toast.error(msg);
      },
    });

    setIsSubmitting(false);
    if (res.success) {
      toast.success(
        isEditing
          ? `${data.full_name} has been updated.`
          : `${data.full_name} has been added${data.cross_zone ? ` to ${data.cross_zone}` : ""}.`
      );
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Person" : "Add New Person"}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? "Step 1 of 2 — Personal & Contact Information"
              : "Step 2 of 2 — Ministry Information & Discipleship Milestones"}
          </DialogDescription>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
              step === 1
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-accent"
            )}
          >
            1. Personal &amp; Contact
          </button>
          <button
            type="button"
            onClick={() => {
              if (step === 1) handleNextStep();
            }}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
              step === 2
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-accent"
            )}
          >
            2. Ministry &amp; Milestones
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step === 1) {
              handleNextStep();
            }
          }}
          className="space-y-5"
          noValidate
        >
          {step === 1 ? (
            <>
              {/* Personal Information */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Personal Information
                </h4>

                <div className="space-y-1.5">
                  <Label htmlFor="full_name">
                    Full Name <RequiredTag />
                  </Label>
                  <Input
                    id="full_name"
                    placeholder="e.g. Juan Dela Cruz"
                    value={values.full_name}
                    onChange={(e) => updateField("full_name", e.target.value)}
                    aria-invalid={Boolean(errors.full_name)}
                  />
                  {errors.full_name && (
                    <p className="text-xs text-destructive">
                      {errors.full_name}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="age">
                      Age <RequiredTag />
                    </Label>
                    <Input
                      id="age"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={3}
                      placeholder="e.g. 24"
                      value={
                        values.age === ("" as unknown as number)
                          ? ""
                          : values.age
                      }
                      onChange={(e) =>
                        updateField(
                          "age",
                          e.target.value.replace(/\D/g, "") as unknown as number
                        )
                      }
                      aria-invalid={Boolean(errors.age)}
                    />
                    {errors.age && (
                      <p className="text-xs text-destructive">{errors.age}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="gender">
                      Gender <RequiredTag />
                    </Label>
                    <Select
                      value={values.gender}
                      onValueChange={(val) =>
                        updateField("gender", val as PersonFormValues["gender"])
                      }
                    >
                      <SelectTrigger id="gender">
                        <SelectValue placeholder="Select gender" />
                      </SelectTrigger>
                      <SelectContent>
                        {GENDERS.map((g) => (
                          <SelectItem key={g} value={g}>
                            {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.gender && (
                      <p className="text-xs text-destructive">
                        {errors.gender}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Contact Information */}
              <div className="space-y-3 border-t border-border pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Contact Information
                </h4>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mobile_number">Mobile Number</Label>
                    <Input
                      id="mobile_number"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={11}
                      placeholder="e.g. 09171234567"
                      value={values.mobile_number ?? ""}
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
                    <Label htmlFor="social_media">
                      Social Media (Optional)
                    </Label>
                    <Input
                      id="social_media"
                      placeholder="e.g. fb.com/juandelacruz"
                      value={values.social_media ?? ""}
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

              <DialogFooter className="flex-row justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-initial"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flex-1 sm:flex-initial"
                  onClick={handleNextStep}
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              {/* Ministry Information */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Ministry Information
                </h4>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cross_zone">
                      Cross Zone {!allowNoCrossZone && <RequiredTag />}
                    </Label>
                    <Select
                      value={
                        allowNoCrossZone
                          ? values.cross_zone || "__none__"
                          : values.cross_zone ?? ""
                      }
                      onValueChange={(val) =>
                        updateField(
                          "cross_zone",
                          val === "__none__" ? "" : (val as CrossZone)
                        )
                      }
                    >
                      <SelectTrigger id="cross_zone">
                        <SelectValue placeholder="Select zone" />
                      </SelectTrigger>
                      <SelectContent>
                        {allowNoCrossZone && (
                          <SelectItem value="__none__">
                            No Cross Zone
                          </SelectItem>
                        )}
                        {zoneOptions.map((zone) => (
                          <SelectItem key={zone} value={zone}>
                            {zone}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.cross_zone && (
                      <p className="text-xs text-destructive">
                        {errors.cross_zone}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="level">
                      Level <RequiredTag />
                    </Label>
                    <Select
                      value={values.level}
                      disabled={lockLevel}
                      onValueChange={(val) =>
                        updateField("level", val as PersonFormValues["level"])
                      }
                    >
                      <SelectTrigger id="level">
                        <SelectValue placeholder="Select level" />
                      </SelectTrigger>
                      <SelectContent>
                        {LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.level && (
                      <p className="text-xs text-destructive">{errors.level}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="status">
                      Status <RequiredTag />
                    </Label>
                    <Select
                      value={values.status}
                      onValueChange={(val) =>
                        updateField("status", val as PersonFormValues["status"])
                      }
                    >
                      <SelectTrigger id="status">
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.status && (
                      <p className="text-xs text-destructive">
                        {errors.status}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Discipleship Milestones */}
              <div className="space-y-3 border-t border-border pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Discipleship Milestones (Optional)
                </h4>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="regular_attendee_date">
                      Regular Attendee Date
                    </Label>
                    <Input
                      id="regular_attendee_date"
                      type="date"
                      value={values.regular_attendee_date ?? ""}
                      onChange={(e) =>
                        updateField("regular_attendee_date", e.target.value)
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="salvation_shared_date">
                      Gospel Shared Date
                    </Label>
                    <Input
                      id="salvation_shared_date"
                      type="date"
                      value={values.salvation_shared_date ?? ""}
                      onChange={(e) =>
                        updateField("salvation_shared_date", e.target.value)
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="accepted_christ_date">
                      Accepted Christ Date
                    </Label>
                    <Input
                      id="accepted_christ_date"
                      type="date"
                      value={values.accepted_christ_date ?? ""}
                      onChange={(e) =>
                        updateField("accepted_christ_date", e.target.value)
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="current_action_step">
                      Current Action Step
                    </Label>
                    <Select
                      value={values.current_action_step ?? "none"}
                      onValueChange={(val) =>
                        updateField(
                          "current_action_step",
                          val === "none" ? null : (val as ActionStep)
                        )
                      }
                    >
                      <SelectTrigger id="current_action_step">
                        <SelectValue placeholder="Not started" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not started</SelectItem>
                        {ACTION_STEPS.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <DialogFooter className="flex-row justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-initial"
                  onClick={() => setStep(1)}
                  disabled={isSubmitting}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button
                  type="button"
                  className="flex-1 sm:flex-initial"
                  onClick={handleSavePerson}
                  disabled={isSubmitting}
                >
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {isEditing ? "Save Changes" : "Add Person"}
                </Button>
              </DialogFooter>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
