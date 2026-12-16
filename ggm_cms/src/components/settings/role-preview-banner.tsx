"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, Loader2, Lock, LogOut } from "lucide-react";
import { toast } from "sonner";
import { exitRolePreviewAction } from "@/app/(dashboard)/settings/preview-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getDemoScopeForRole,
  type RolePreviewState,
} from "@/lib/auth/preview";
import { ROLE_LABELS } from "@/types/auth";

interface RolePreviewBannerProps {
  preview: RolePreviewState | null;
}

const MUTATION_BUTTON_KEYWORDS = [
  "add person",
  "new person",
  "add minister",
  "add existing",
  "save",
  "submit",
  "delete",
  "remove",
  "approve",
  "reject",
  "deactivate",
  "activate",
  "promote",
  "mark present",
  "finish attendance",
  "apply update",
  "transfer",
  "complete profile",
  "create ",
  "edit pins",
  "reopen",
  "archive",
  "restore",
];

export function RolePreviewBanner({ preview }: RolePreviewBannerProps) {
  const router = useRouter();
  const [isExiting, setIsExiting] = React.useState(false);

  // Enforce read-only safety guard in Preview Mode (blocks data-modifying actions)
  React.useEffect(() => {
    if (!preview) {
      document.body.dataset.rolePreview = "false";
      return;
    }

    document.body.dataset.rolePreview = "true";

    const handleMutationClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-preview-banner]")) return;

      const btn = target.closest("button, [role='button']") as HTMLElement | null;
      if (!btn) return;
      if (btn.closest("[data-preview-banner]")) return;

      const label = (
        btn.getAttribute("aria-label") ||
        btn.getAttribute("title") ||
        btn.textContent ||
        ""
      )
        .trim()
        .toLowerCase();

      if (
        MUTATION_BUTTON_KEYWORDS.some((kw) => label.includes(kw))
      ) {
        e.preventDefault();
        e.stopPropagation();
        toast.info(
          "Preview Mode is read-only — Exit Preview to modify or save data."
        );
      }
    };

    const handleFormSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (!form) return;
      // Allow pure search/filter forms if any, block data-modifying forms
      if (form.dataset.allowInPreview === "true") return;
      e.preventDefault();
      e.stopPropagation();
      toast.info(
        "Preview Mode is read-only — Exit Preview to submit changes."
      );
    };

    document.addEventListener("click", handleMutationClick, true);
    document.addEventListener("submit", handleFormSubmit, true);
    return () => {
      document.body.dataset.rolePreview = "false";
      document.removeEventListener("click", handleMutationClick, true);
      document.removeEventListener("submit", handleFormSubmit, true);
    };
  }, [preview]);

  if (!preview) return null;

  const roleLabel = ROLE_LABELS[preview.role];
  const scopeText =
    preview.mode === "user"
      ? `@${preview.username ?? "user"} · ${
          preview.assignedMinistry ??
          preview.assignedLevel ??
          preview.assignedCrossZone
        }`
      : getDemoScopeForRole(preview.role).scopeSummary;

  async function handleExitPreview() {
    setIsExiting(true);
    try {
      const res = await exitRolePreviewAction();
      if (!res.success) {
        toast.error(res.error ?? "Failed to exit Preview Mode.");
        return;
      }
      toast.success("Exited Preview Mode. Admin permissions restored.");
      router.push("/settings");
      router.refresh();
    } finally {
      setIsExiting(false);
    }
  }

  return (
    <div
      role="status"
      data-preview-banner="true"
      className="sticky top-0 z-[1045] flex flex-wrap items-center justify-between gap-2 border-b border-blue-500/40 bg-blue-600 px-4 py-2 text-xs text-white shadow-md"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Eye className="h-4 w-4 shrink-0" />
        <span className="font-semibold">
          PREVIEW MODE — You are viewing the system as:{" "}
          <span className="underline decoration-white/60 underline-offset-2">
            {roleLabel}
          </span>
        </span>
        <Badge
          variant="secondary"
          className="border-white/25 bg-white/15 text-[10px] text-white"
        >
          {scopeText}
        </Badge>
        <Badge
          variant="secondary"
          className="gap-1 border-white/25 bg-white/15 text-[10px] text-white"
        >
          <Lock className="h-2.5 w-2.5" />
          Read-Only
        </Badge>
      </div>

      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={isExiting}
        onClick={() => void handleExitPreview()}
        className="h-7 gap-1.5 bg-white text-xs font-semibold text-blue-700 hover:bg-blue-50"
      >
        {isExiting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <LogOut className="h-3.5 w-3.5" />
        )}
        Exit Preview
      </Button>
    </div>
  );
}
