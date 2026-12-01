import { Badge } from "@/components/ui/badge";
import type { Level, PersonStatus } from "@/types/people";

const STATUS_VARIANTS: Record<PersonStatus, "info" | "warning"> = {
  Community: "info",
  "Person of Peace": "warning",
};

export function StatusBadge({ status }: { status: PersonStatus }) {
  return <Badge variant={STATUS_VARIANTS[status] ?? "info"}>{status}</Badge>;
}

export function LevelBadge({ level }: { level: Level }) {
  return <Badge variant="secondary">{level}</Badge>;
}
