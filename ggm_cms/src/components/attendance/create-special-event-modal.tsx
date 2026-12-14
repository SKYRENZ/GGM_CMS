"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { getAllowedSpecialEventScopes } from "@/lib/auth/permissions";
import {
  SPECIAL_EVENT_STATUSES,
  SPECIAL_EVENT_TYPES,
  type SpecialEventScope,
  type SpecialEventStatus,
} from "@/types/attendance";
import type { UserRole } from "@/types/auth";
import { LEVELS } from "@/types/people";

export interface CreateSpecialEventFormValues {
  title: string;
  specialEventType: string;
  eventScope: SpecialEventScope;
  eventOwner: string;
  eventDate: string;
  status: SpecialEventStatus;
}

interface CreateSpecialEventModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDate: string;
  churches: string[];
  crossZones: string[];
  userRole?: UserRole;
  assignedCrossZone?: string | null;
  assignedMinistry?: string | null;
  assignedLevel?: string | null;
  isSubmitting: boolean;
  onSubmit: (values: CreateSpecialEventFormValues) => Promise<void> | void;
}

const CHURCH_LEVEL_OWNER_OPTIONS = [
  ...LEVELS,
  "Adult & Young Adult",
] as const;

export function CreateSpecialEventModal({
  open,
  onOpenChange,
  initialDate,
  churches,
  crossZones,
  userRole = "admin",
  assignedCrossZone = null,
  assignedMinistry = null,
  assignedLevel = null,
  isSubmitting,
  onSubmit,
}: CreateSpecialEventModalProps) {
  const allowedScopes = React.useMemo(
    () => getAllowedSpecialEventScopes(userRole),
    [userRole]
  );
  const defaultScope: SpecialEventScope = allowedScopes[0] ?? "Church-wide";
  const isLevelLocked =
    userRole === "level_pastor" || userRole === "level_head";
  const isZoneLocked = userRole === "cross_zone_leader";
  const lockedLevelOwner = assignedMinistry || assignedLevel || "Youth";
  const lockedZoneOwner = assignedCrossZone || crossZones[0] || "";

  const [title, setTitle] = React.useState("");
  const [eventTypeOption, setEventTypeOption] =
    React.useState<string>("Christmas Party");
  const [customEventType, setCustomEventType] = React.useState("");
  const [eventScope, setEventScope] =
    React.useState<SpecialEventScope>(defaultScope);
  const [eventOwner, setEventOwner] = React.useState(() => {
    if (defaultScope === "Church-wide") return "All Churches";
    if (defaultScope === "Church") return churches[0] ?? "";
    if (defaultScope === "Cross Zone") return lockedZoneOwner;
    return lockedLevelOwner;
  });
  const [eventDate, setEventDate] = React.useState(initialDate);
  const [status, setStatus] = React.useState<SpecialEventStatus>("Open");

  function handleScopeChange(nextScope: SpecialEventScope) {
    setEventScope(nextScope);
    if (nextScope === "Church-wide") {
      setEventOwner("All Churches");
    } else if (nextScope === "Church") {
      setEventOwner(churches[0] ?? "");
    } else if (nextScope === "Cross Zone") {
      setEventOwner(crossZones[0] ?? "");
    } else if (nextScope === "Church Level") {
      setEventOwner("Youth");
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const resolvedType =
      eventTypeOption === "Other"
        ? customEventType.trim()
        : eventTypeOption.trim();
    await onSubmit({
      title: title.trim(),
      specialEventType: resolvedType,
      eventScope,
      eventOwner: eventOwner.trim(),
      eventDate,
      status,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Special Event</DialogTitle>
          <DialogDescription>
            Configure scope, event type, owner, date, and status for long-term
            organization.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* Event Name */}
          <div className="space-y-1.5">
            <Label htmlFor="special-event-title" className="text-xs">
              Event Name
            </Label>
            <Input
              id="special-event-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                eventScope === "Church-wide"
                  ? "e.g. Christmas Party 2026"
                  : eventScope === "Church"
                    ? "e.g. GGM Towerville Christmas Party"
                    : eventScope === "Cross Zone"
                      ? "e.g. Bethel Christmas Party"
                      : "e.g. Youth Christmas Party"
              }
              required
            />
          </div>

          {/* Event Type & Scope */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="special-event-type" className="text-xs">
                Event Type
              </Label>
              <Select
                value={eventTypeOption}
                onValueChange={setEventTypeOption}
              >
                <SelectTrigger id="special-event-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPECIAL_EVENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="special-event-scope" className="text-xs">
                Scope
              </Label>
              <Select
                value={eventScope}
                disabled={allowedScopes.length <= 1}
                onValueChange={(val) =>
                  handleScopeChange(val as SpecialEventScope)
                }
              >
                <SelectTrigger id="special-event-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allowedScopes.map((scope) => (
                    <SelectItem key={scope} value={scope}>
                      {scope}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {eventTypeOption === "Other" && (
            <div className="space-y-1.5">
              <Label htmlFor="special-event-custom-type" className="text-xs">
                Custom Event Type
              </Label>
              <Input
                id="special-event-custom-type"
                value={customEventType}
                onChange={(e) => setCustomEventType(e.target.value)}
                placeholder="e.g. Thanksgiving Service"
                required
              />
            </div>
          )}

          {/* Owner */}
          <div className="space-y-1.5">
            <Label htmlFor="special-event-owner" className="text-xs">
              Owner
            </Label>
            {eventScope === "Church-wide" ? (
              <Input
                id="special-event-owner"
                value={eventOwner}
                onChange={(e) => setEventOwner(e.target.value)}
                placeholder="e.g. All Churches"
              />
            ) : eventScope === "Church" ? (
              churches.length > 0 ? (
                <Select value={eventOwner} onValueChange={setEventOwner}>
                  <SelectTrigger id="special-event-owner">
                    <SelectValue placeholder="Select Church" />
                  </SelectTrigger>
                  <SelectContent>
                    {churches.map((church) => (
                      <SelectItem key={church} value={church}>
                        {church}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="special-event-owner"
                  value={eventOwner}
                  onChange={(e) => setEventOwner(e.target.value)}
                  placeholder="e.g. GGM Towerville"
                  required
                />
              )
            ) : eventScope === "Cross Zone" ? (
              isZoneLocked ? (
                <Input
                  id="special-event-owner"
                  value={eventOwner}
                  disabled
                  readOnly
                />
              ) : crossZones.length > 0 ? (
                <Select value={eventOwner} onValueChange={setEventOwner}>
                  <SelectTrigger id="special-event-owner">
                    <SelectValue placeholder="Select Cross Zone" />
                  </SelectTrigger>
                  <SelectContent>
                    {crossZones.map((zone) => (
                      <SelectItem key={zone} value={zone}>
                        {zone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="special-event-owner"
                  value={eventOwner}
                  onChange={(e) => setEventOwner(e.target.value)}
                  placeholder="e.g. Bethel"
                  required
                />
              )
            ) : isLevelLocked ? (
              <Input
                id="special-event-owner"
                value={eventOwner}
                disabled
                readOnly
              />
            ) : (
              <Select value={eventOwner} onValueChange={setEventOwner}>
                <SelectTrigger id="special-event-owner">
                  <SelectValue placeholder="Select Church Level" />
                </SelectTrigger>
                <SelectContent>
                  {CHURCH_LEVEL_OWNER_OPTIONS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {lvl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Date & Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="special-event-date" className="text-xs">
                Date
              </Label>
              <Input
                id="special-event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="special-event-status" className="text-xs">
                Status
              </Label>
              <Select
                value={status}
                onValueChange={(val) => setStatus(val as SpecialEventStatus)}
              >
                <SelectTrigger id="special-event-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPECIAL_EVENT_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Event
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
