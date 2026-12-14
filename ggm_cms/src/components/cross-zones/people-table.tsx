import * as React from "react";
import { Eye, Pencil, Phone, ShieldPlus, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ActionStepBadge,
  LevelBadge,
  StatusBadge,
} from "@/components/cross-zones/status-badge";
import type { Person } from "@/types/people";

interface PeopleTableProps {
  people: Person[];
  isLoading: boolean;
  canEditPerson: (person: Person) => boolean;
  onView: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (person: Person) => void;
  onPromote?: (person: Person) => void;
}

export const PeopleTable = React.memo(function PeopleTable({
  people,
  isLoading,
  canEditPerson,
  onView,
  onEdit,
  onDelete,
  onPromote,
}: PeopleTableProps) {
  const levelGroups = React.useMemo(() => {
    const groups: Array<{ level: Person["level"]; items: Person[] }> = [];
    for (const person of people) {
      const last = groups[groups.length - 1];
      if (last && last.level === person.level) {
        last.items.push(person);
      } else {
        groups.push({ level: person.level, items: [person] });
      }
    }
    return groups;
  }, [people]);

  if (isLoading) {
    return (
      <>
        {/* Mobile Card Skeletons */}
        <div className="grid gap-2.5 md:hidden">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5"
            >
              <div className="space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-8 w-16 rounded-lg" />
            </div>
          ))}
        </div>

        {/* Desktop Table Skeletons */}
        <div className="hidden space-y-3 rounded-xl border border-border bg-card p-4 md:block">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-1">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-10" />
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="ml-auto h-8 w-24" />
            </div>
          ))}
        </div>
      </>
    );
  }

  if (people.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Users className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold">No people found</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          No records match the selected Cross Zone or filters. Try adjusting
          your search or add a new person.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Compact Cards (Grouped by Level) */}
      <div className="space-y-4 md:hidden">
        {levelGroups.map((group) => (
          <div key={group.level} className="space-y-2">
            <div className="flex items-center justify-between border-b border-border pb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.level}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                {group.items.length}
              </span>
            </div>
            <div className="grid gap-2.5">
              {group.items.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-semibold leading-snug">
                        {person.full_name}
                      </h4>
                      <StatusBadge status={person.status} />
                      {person.is_pending_profile && (
                        <Badge
                          variant="outline"
                          className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                        >
                          Pending Profile
                        </Badge>
                      )}
                    </div>

                    <p className="truncate text-xs text-muted-foreground">
                      {person.level}
                      {person.current_action_step
                        ? ` • ${person.current_action_step}`
                        : ""}
                    </p>

                    {person.mobile_number && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span>{person.mobile_number}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {onPromote && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onPromote(person)}
                        title="Promote & Create Account"
                      >
                        <ShieldPlus className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onView(person)}
                    >
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop / Tablet Responsive Table (Grouped by Level) */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-xs md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Full Name</TableHead>
              <TableHead>Age</TableHead>
              <TableHead>Gender</TableHead>
              <TableHead>Mobile Number</TableHead>
              <TableHead>Social Media</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Current Action Step</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {levelGroups.map((group) => (
              <React.Fragment key={group.level}>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableCell
                    colSpan={9}
                    className="py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {group.level}{" "}
                    <span className="ml-1.5 rounded-full bg-background px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                      {group.items.length}
                    </span>
                  </TableCell>
                </TableRow>
                {group.items.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{person.full_name}</span>
                        {person.is_pending_profile && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            Pending Profile
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {person.age ?? "—"}
                    </TableCell>
                    <TableCell>{person.gender ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {person.mobile_number || "—"}
                    </TableCell>
                    <TableCell className="max-w-[160px] truncate text-muted-foreground">
                      {person.social_media || "—"}
                    </TableCell>
                    <TableCell>
                      <LevelBadge level={person.level} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={person.status} />
                    </TableCell>
                    <TableCell>
                      <ActionStepBadge step={person.current_action_step} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onView(person)}
                          title="View details"
                          aria-label={`View ${person.full_name}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {onPromote && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPromote(person)}
                            title="Promote & Create Account"
                            aria-label={`Promote ${person.full_name}`}
                          >
                            <ShieldPlus className="h-4 w-4 text-primary" />
                          </Button>
                        )}
                        {canEditPerson(person) && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEdit(person)}
                              title={
                                person.is_pending_profile
                                  ? "Complete Profile"
                                  : "Edit person"
                              }
                              aria-label={
                                person.is_pending_profile
                                  ? `Complete Profile for ${person.full_name}`
                                  : `Edit ${person.full_name}`
                              }
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => onDelete(person)}
                              title="Delete person"
                              aria-label={`Delete ${person.full_name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
});
