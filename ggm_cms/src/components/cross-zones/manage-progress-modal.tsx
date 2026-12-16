"use client";

import * as React from "react";
import { ArrowRight, Loader2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { managePersonProgressAction } from "@/app/(dashboard)/cross-zones/actions";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CROSS_ZONES,
  LEVELS,
  STATUSES,
  type CrossZone,
  type Level,
  type Person,
  type PersonStatus,
} from "@/types/people";

interface ManageProgressModalProps {
  person: Person | null;
  crossZones?: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function ManageProgressModal({
  person,
  crossZones,
  open,
  onOpenChange,
  onSuccess,
}: ManageProgressModalProps) {
  const { isSandboxMode, updateSandboxPerson } = useTutorial();

  const [status, setStatus] = React.useState<PersonStatus>(
    person?.status ?? "Community"
  );
  const [level, setLevel] = React.useState<Level>(person?.level ?? "Youth");
  const [crossZone, setCrossZone] = React.useState<CrossZone>(
    person?.cross_zone ?? CROSS_ZONES[0]
  );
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

    if (isSandboxMode) {
      updateSandboxPerson(person.id, {
        status,
        engagement_stage: status,
        level,
        cross_zone: crossZone,
      });
      emitTutorialAction("cz:progress_saved");
      toast.success(
        `Tutorial Sandbox: Updated progress for ${person.full_name} (no account created).`
      );
      onOpenChange(false);
      onSuccess?.();
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await managePersonProgressAction({
        personId: person.id,
        status,
        level,
        cross_zone: crossZone,
      });
      if (!res.success) {
        toast.error(res.error ?? "Failed to update progress.");
        return;
      }
      toast.success(`Updated progress for ${person.full_name}.`);
      emitTutorialAction("cz:progress_saved");
      onOpenChange(false);
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Manage Progress
          </DialogTitle>
          <DialogDescription>
            Update spiritual journey, personal life stage, or Cross Zone
            assignment for{" "}
            <span className="font-semibold text-foreground">
              {person.full_name}
            </span>
            . This updates People records only and does not create a system
            account.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <Badge variant="outline">{person.status}</Badge>
            <Badge variant="secondary">{person.level}</Badge>
            <span className="text-muted-foreground">
              {person.cross_zone ?? "No Cross Zone"}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mp-journey">Journey Progress</Label>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span>Community</span>
              <ArrowRight className="h-3 w-3" />
              <span>Person of Peace</span>
              <ArrowRight className="h-3 w-3" />
              <span>Member</span>
            </p>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as PersonStatus)}
            >
              <SelectTrigger id="mp-journey">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mp-level">Personal Level Progress</Label>
            <p className="text-[11px] text-muted-foreground">
              Kids → Bridging → Youth → Singles → Adult &amp; Young Adult
            </p>
            <Select
              value={level}
              onValueChange={(v) => setLevel(v as Level)}
            >
              <SelectTrigger id="mp-level">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mp-zone">Cross Zone Transfer</Label>
            <Select value={crossZone} onValueChange={setCrossZone}>
              <SelectTrigger id="mp-zone">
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
              Save Progress
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
