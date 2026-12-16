"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Person } from "@/types/people";
import { deletePersonAction } from "@/app/(dashboard)/cross-zones/actions";

interface DeletePersonDialogProps {
  person: Person | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  isAdmin?: boolean;
}

export function DeletePersonDialog({
  person,
  open,
  onOpenChange,
  onSuccess,
  isAdmin = false,
}: DeletePersonDialogProps) {
  const [isDeleting, setIsDeleting] = React.useState(false);

  async function handleDelete() {
    if (!person) return;

    setIsDeleting(true);
    try {
      const result = await deletePersonAction(person.id);
      if (!result.success) {
        toast.error(result.error ?? "Failed to delete person.");
        return;
      }

      toast.success(`${person.full_name} has been removed.`);
      onOpenChange(false);
      onSuccess();
    } catch {
      toast.error("An unexpected error occurred while deleting.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Person Record?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to remove{" "}
            <span className="font-semibold text-foreground">
              {person?.full_name}
            </span>{" "}
            from{" "}
            <span className="font-semibold text-foreground">
              {person?.cross_zone}
            </span>
            {isAdmin
              ? "? This will permanently delete this person and all related records (action steps, attendance records, and gathering memberships)."
              : "? This record will be archived and hidden from active lists."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={isDeleting}
          >
            {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
