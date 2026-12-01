"use client";

import { Calendar, Globe, MapPin, Pencil, Phone, User } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LevelBadge, StatusBadge } from "@/components/cross-zones/status-badge";
import type { Person } from "@/types/people";

interface ViewPersonModalProps {
  person: Person | null;
  open: boolean;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (person: Person) => void;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ViewPersonModal({
  person,
  open,
  canEdit,
  onOpenChange,
  onEdit,
}: ViewPersonModalProps) {
  if (!person) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>{person.full_name}</DialogTitle>
              <DialogDescription>
                {person.age} yrs old &bull; {person.gender}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={person.status} />
            <LevelBadge level={person.level} />
          </div>

          <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4" />
                Cross Zone
              </span>
              <span className="font-medium">{person.cross_zone}</span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4" />
                Mobile Number
              </span>
              <span className="font-medium">
                {person.mobile_number || "Not provided"}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Globe className="h-4 w-4" />
                Social Media
              </span>
              <span className="max-w-[180px] truncate font-medium">
                {person.social_media || "Not provided"}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-4 w-4" />
                Added On
              </span>
              <span className="font-medium">{formatDate(person.created_at)}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canEdit && (
            <Button
              onClick={() => {
                onOpenChange(false);
                onEdit(person);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit Person
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
