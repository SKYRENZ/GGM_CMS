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
import type { UserProfile } from "@/types/auth";
import { toggleMinisterStatusAction } from "@/app/(dashboard)/ministers/actions";

interface ToggleMinisterStatusDialogProps {
  minister: UserProfile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ToggleMinisterStatusDialog({
  minister,
  open,
  onOpenChange,
  onSuccess,
}: ToggleMinisterStatusDialogProps) {
  const [isUpdating, setIsUpdating] = React.useState(false);

  const isDeactivating = minister?.status === "Active";
  const nextStatus = isDeactivating ? "Inactive" : "Active";
  const displayName = minister?.full_name || minister?.username;

  async function handleConfirm() {
    if (!minister) return;

    setIsUpdating(true);
    try {
      const result = await toggleMinisterStatusAction(minister.id, nextStatus);
      if (!result.success) {
        toast.error(result.error ?? "Failed to update account status.");
        return;
      }

      toast.success(`${displayName} is now marked as ${nextStatus}.`);
      onOpenChange(false);
      onSuccess();
    } catch {
      toast.error("An unexpected error occurred.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isDeactivating ? "Deactivate Account?" : "Activate Account?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isDeactivating ? (
              <>
                Are you sure you want to deactivate{" "}
                <span className="font-semibold text-foreground">
                  {displayName}
                </span>
                ? They will not be able to access GGM CMS while inactive.
              </>
            ) : (
              <>
                Reactivate{" "}
                <span className="font-semibold text-foreground">
                  {displayName}
                </span>{" "}
                so they can access GGM CMS again?
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isUpdating}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
            disabled={isUpdating}
          >
            {isUpdating && <Loader2 className="h-4 w-4 animate-spin" />}
            {isDeactivating ? "Deactivate" : "Activate"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
