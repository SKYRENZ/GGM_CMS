import { Badge } from "@/components/ui/badge";
import type { ActionStep, Level, PersonStatus } from "@/types/people";

const STATUS_VARIANTS: Record<PersonStatus, "info" | "warning" | "success"> = {
  Community: "info",
  "Person of Peace": "warning",
  Member: "success",
};

export function StatusBadge({ status }: { status: PersonStatus }) {
  return <Badge variant={STATUS_VARIANTS[status] ?? "info"}>{status}</Badge>;
}

export function LevelBadge({ level }: { level: Level }) {
  return <Badge variant="secondary">{level}</Badge>;
}

export function ActionStepBadge({ step }: { step: ActionStep | null }) {
  if (!step) {
    return (
      <span className="text-xs text-muted-foreground">Not started</span>
    );
  }
  return <Badge variant="outline">{step}</Badge>;
}
