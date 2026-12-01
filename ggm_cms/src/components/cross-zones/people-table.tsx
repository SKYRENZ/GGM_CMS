"use client";

import { Eye, Pencil, Trash2, Users } from "lucide-react";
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
}

export function PeopleTable({
  people,
  isLoading,
  canEditPerson,
  onView,
  onEdit,
  onDelete,
}: PeopleTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="hidden h-5 w-28 sm:block" />
            <Skeleton className="ml-auto h-8 w-24" />
          </div>
        ))}
      </div>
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
      {/* Mobile-first Card List */}
      <div className="grid gap-3 md:hidden">
        {people.map((person) => (
          <div
            key={person.id}
            className="rounded-xl border border-border bg-card p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-semibold leading-snug">
                  {person.full_name}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {person.age} yrs &bull; {person.gender}
                </p>
              </div>
              <StatusBadge status={person.status} />
            </div>

            <div className="mt-3 space-y-1 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Level</span>
                <LevelBadge level={person.level} />
              </div>
              <div className="flex items-center justify-between">
                <span>Current Action Step</span>
                <ActionStepBadge step={person.current_action_step} />
              </div>
              <div className="flex items-center justify-between">
                <span>Mobile</span>
                <span className="font-medium text-foreground">
                  {person.mobile_number || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Social Media</span>
                <span className="max-w-[170px] truncate font-medium text-foreground">
                  {person.social_media || "—"}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-border pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onView(person)}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
              {canEditPerson(person) && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(person)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onDelete(person)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop / Tablet Responsive Table */}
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
            {people.map((person) => (
              <TableRow key={person.id}>
                <TableCell className="font-medium">{person.full_name}</TableCell>
                <TableCell className="tabular-nums">{person.age}</TableCell>
                <TableCell>{person.gender}</TableCell>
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
                    {canEditPerson(person) && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEdit(person)}
                          title="Edit person"
                          aria-label={`Edit ${person.full_name}`}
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
          </TableBody>
        </Table>
      </div>
    </>
  );
}
