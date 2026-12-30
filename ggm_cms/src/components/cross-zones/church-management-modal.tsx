"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Building2,
  Check,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import {
  archiveChurchAction,
  archiveCrossZoneAction,
  assignCrossZoneLeaderAction,
  createChurchAction,
  createCrossZoneAction,
  deleteCrossZoneAction,
  fetchChurchesWithZonesAction,
  fetchCrossZoneImpactAction,
  fetchCrossZoneLeaderCandidatesAction,
  setMainChurchAction,
  transferCrossZoneAction,
  updateChurchAction,
  updateCrossZoneAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { canSetMainChurch } from "@/lib/auth/permissions";
import type { CrossZoneLeaderCandidate } from "@/lib/supabase/churches";
import { ROLE_LABELS, type UserRole } from "@/types/auth";
import type {
  CrossZoneImpactSummary,
  CrossZoneRecord,
  SatelliteChurchWithZones,
} from "@/types/people";

interface ChurchManagementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => Promise<void> | void;
  userRole?: UserRole;
}

export function ChurchManagementModal({
  open,
  onOpenChange,
  onChanged,
  userRole,
}: ChurchManagementModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Church &amp; Cross Zone Management
          </DialogTitle>
          <DialogDescription>
            Create, edit, or archive Satellite Churches, and safely manage,
            transfer, archive, restore, or delete Cross Zones.
          </DialogDescription>
        </DialogHeader>
        <ChurchManagementContent
          open={open}
          onChanged={onChanged}
          userRole={userRole}
        />
      </DialogContent>
    </Dialog>
  );
}

interface ChurchManagementContentProps {
  open?: boolean;
  activeSection?: "churches" | "zones";
  onChanged?: () => Promise<void> | void;
  userRole?: UserRole;
}

export function ChurchManagementContent({
  open = true,
  activeSection,
  onChanged,
  userRole = "pastor",
}: ChurchManagementContentProps) {
  const [internalTab, setInternalTab] = React.useState<"churches" | "zones">(
    activeSection ?? "churches"
  );
  const activeTab = activeSection ?? internalTab;
  const [churches, setChurches] = React.useState<SatelliteChurchWithZones[]>(
    []
  );
  const [leaderCandidates, setLeaderCandidates] = React.useState<
    CrossZoneLeaderCandidate[]
  >([]);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  // Create church form
  const [newChurchName, setNewChurchName] = React.useState("");
  const [newChurchLocation, setNewChurchLocation] = React.useState("");

  // Edit church inline state
  const [editingChurchId, setEditingChurchId] = React.useState<string | null>(
    null
  );
  const [editChurchName, setEditChurchName] = React.useState("");
  const [editChurchLocation, setEditChurchLocation] = React.useState("");

  // Create cross zone form
  const [newZoneName, setNewZoneName] = React.useState("");
  const [newZoneChurchId, setNewZoneChurchId] = React.useState("");

  // Edit cross zone inline state
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(null);
  const [editZoneName, setEditZoneName] = React.useState("");

  // Transfer cross zone state
  const [transferringZone, setTransferringZone] = React.useState<{
    zone: CrossZoneRecord;
    currentChurchName: string;
  } | null>(null);
  const [transferTargetChurchId, setTransferTargetChurchId] =
    React.useState("");
  const [transferReason, setTransferReason] = React.useState("");

  // Archive / Hard Delete lifecycle confirmation state
  const [lifecycleZone, setLifecycleZone] = React.useState<{
    zone: CrossZoneRecord;
    churchName: string;
  } | null>(null);
  const [impactSummary, setImpactSummary] =
    React.useState<CrossZoneImpactSummary | null>(null);
  const [isLoadingImpact, setIsLoadingImpact] = React.useState(false);
  const [lifecycleReason, setLifecycleReason] = React.useState("");

  const refreshData = React.useCallback(async () => {
    const res = await fetchChurchesWithZonesAction(true);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load churches.");
      setHasLoaded(true);
      return;
    }
    setChurches(res.data);
    setNewZoneChurchId((prev) => {
      if (prev && res.data!.some((c) => c.id === prev && c.is_active)) {
        return prev;
      }
      return res.data!.find((c) => c.is_active)?.id ?? "";
    });
    setHasLoaded(true);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function run() {
      const [res, candRes] = await Promise.all([
        fetchChurchesWithZonesAction(true),
        fetchCrossZoneLeaderCandidatesAction(),
      ]);
      if (cancelled) return;
      if (candRes.success && candRes.data) {
        setLeaderCandidates(candRes.data);
      }
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load churches.");
        setHasLoaded(true);
        return;
      }
      setChurches(res.data);
      setNewZoneChurchId((prev) => {
        if (prev && res.data!.some((c) => c.id === prev && c.is_active)) {
          return prev;
        }
        return res.data!.find((c) => c.is_active)?.id ?? "";
      });
      setHasLoaded(true);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function handleAssignZoneLeader(zoneId: string, value: string) {
    const leaderId = value === "__none__" ? null : value;
    setIsBusy(true);
    const res = await assignCrossZoneLeaderAction(zoneId, leaderId);
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update Cross Zone Leader.");
      return;
    }
    toast.success(
      leaderId
        ? `Assigned ${res.data?.leader_name ?? "leader"} as Cross Zone Leader.`
        : "Removed Cross Zone Leader."
    );
    await refreshData();
    await onChanged?.();
  }

  const isLoading = open && !hasLoaded;

  const activeChurches = React.useMemo(
    () => churches.filter((c) => c.is_active),
    [churches]
  );

  async function openLifecyclePanel(
    zone: CrossZoneRecord,
    churchName: string
  ) {
    setTransferringZone(null);
    setLifecycleZone({ zone, churchName });
    setImpactSummary(null);
    setLifecycleReason("");
    setIsLoadingImpact(true);
    const res = await fetchCrossZoneImpactAction(zone.id);
    setIsLoadingImpact(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load Cross Zone impact.");
      return;
    }
    setImpactSummary(res.data);
  }

  async function handleCreateChurch(e: React.FormEvent) {
    e.preventDefault();
    if (!newChurchName.trim()) {
      toast.error("Church name is required.");
      return;
    }
    setIsBusy(true);
    const res = await createChurchAction({
      name: newChurchName,
      location: newChurchLocation,
    });
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create church.");
      return;
    }
    toast.success(`Created ${res.data?.name ?? "church"}.`);
    setNewChurchName("");
    setNewChurchLocation("");
    await refreshData();
    await onChanged?.();
  }

  async function handleSaveChurchEdit(id: string) {
    if (!editChurchName.trim()) {
      toast.error("Church name cannot be empty.");
      return;
    }
    setIsBusy(true);
    const res = await updateChurchAction(id, {
      name: editChurchName,
      location: editChurchLocation,
    });
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update church.");
      return;
    }
    toast.success("Church updated.");
    setEditingChurchId(null);
    await refreshData();
    await onChanged?.();
  }

  async function handleToggleArchiveChurch(
    church: SatelliteChurchWithZones
  ) {
    setIsBusy(true);
    const nextActive = !church.is_active;
    const res = await archiveChurchAction(church.id, nextActive);
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update church status.");
      return;
    }
    toast.success(
      nextActive ? `Restored ${church.name}.` : `Archived ${church.name}.`
    );
    await refreshData();
    await onChanged?.();
  }

  async function handleSetMainChurch(church: SatelliteChurchWithZones) {
    setIsBusy(true);
    const res = await setMainChurchAction(church.id);
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update main church designation.");
      return;
    }
    toast.success(`${church.name} is now designated as the Main Church.`);
    await refreshData();
    await onChanged?.();
  }

  async function handleCreateZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newZoneName.trim()) {
      toast.error("Cross Zone name is required.");
      return;
    }
    if (!newZoneChurchId) {
      toast.error("Please select a Satellite Church.");
      return;
    }
    setIsBusy(true);
    const res = await createCrossZoneAction({
      name: newZoneName,
      satellite_church_id: newZoneChurchId,
    });
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create Cross Zone.");
      return;
    }
    toast.success(`Created Cross Zone ${res.data?.name ?? ""}.`);
    setNewZoneName("");
    await refreshData();
    await onChanged?.();
  }

  async function handleSaveZoneEdit(id: string) {
    if (!editZoneName.trim()) {
      toast.error("Cross Zone name cannot be empty.");
      return;
    }
    setIsBusy(true);
    const res = await updateCrossZoneAction(id, { name: editZoneName });
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update Cross Zone.");
      return;
    }
    toast.success("Cross Zone updated.");
    setEditingZoneId(null);
    await refreshData();
    await onChanged?.();
  }

  async function handleConfirmTransfer() {
    if (!transferringZone || !transferTargetChurchId) return;
    if (transferTargetChurchId === transferringZone.zone.satellite_church_id) {
      toast.error("Select a different Satellite Church to transfer to.");
      return;
    }
    setIsBusy(true);
    const res = await transferCrossZoneAction(
      transferringZone.zone.id,
      transferTargetChurchId,
      transferReason
    );
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to transfer Cross Zone.");
      return;
    }
    const targetName =
      churches.find((c) => c.id === transferTargetChurchId)?.name ??
      "new church";
    toast.success(
      `Transferred ${transferringZone.zone.name} to ${targetName}. All People, Action Steps, Monthly Summaries, Reports, and Audit Logs were preserved.`
    );
    setTransferringZone(null);
    setTransferTargetChurchId("");
    setTransferReason("");
    await refreshData();
    await onChanged?.();
  }

  async function handleArchiveZone() {
    if (!lifecycleZone) return;
    setIsBusy(true);
    const res = await archiveCrossZoneAction(
      lifecycleZone.zone.id,
      false,
      lifecycleReason
    );
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to archive Cross Zone.");
      return;
    }
    toast.success(
      `Archived ${lifecycleZone.zone.name}. All history and records are preserved and can be restored anytime.`
    );
    setLifecycleZone(null);
    setImpactSummary(null);
    setLifecycleReason("");
    await refreshData();
    await onChanged?.();
  }

  async function handleRestoreZone(zone: CrossZoneRecord) {
    setIsBusy(true);
    const res = await archiveCrossZoneAction(zone.id, true);
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to restore Cross Zone.");
      return;
    }
    toast.success(`Restored ${zone.name}.`);
    await refreshData();
    await onChanged?.();
  }

  async function handleHardDeleteZone() {
    if (!lifecycleZone || !impactSummary?.can_hard_delete) return;
    setIsBusy(true);
    const res = await deleteCrossZoneAction(
      lifecycleZone.zone.id,
      lifecycleReason
    );
    setIsBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to delete Cross Zone.");
      return;
    }
    toast.success(`Permanently deleted empty Cross Zone ${lifecycleZone.zone.name}.`);
    setLifecycleZone(null);
    setImpactSummary(null);
    setLifecycleReason("");
    await refreshData();
    await onChanged?.();
  }

  return (
    <div className="space-y-4">
      {/* Sub-tabs (hidden when controlled by Administration page) */}
      {!activeSection && (
        <div className="flex gap-2 border-b border-border pb-2">
          <Button
            type="button"
            variant={activeTab === "churches" ? "default" : "ghost"}
            size="sm"
            onClick={() => setInternalTab("churches")}
          >
            <Building2 className="h-4 w-4" />
            Satellite Churches ({churches.length})
          </Button>
          <Button
            type="button"
            variant={activeTab === "zones" ? "default" : "ghost"}
            size="sm"
            onClick={() => setInternalTab("zones")}
          >
            <MapPin className="h-4 w-4" />
            Cross Zones &amp; Lifecycle
          </Button>
        </div>
      )}

        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading church structure...
          </div>
        ) : activeTab === "churches" ? (
          <div className="space-y-5">
            {/* Create Church Form */}
            <form
              onSubmit={handleCreateChurch}
              className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div className="space-y-1">
                <Label htmlFor="new-church-name" className="text-xs">
                  New Satellite Church
                </Label>
                <Input
                  id="new-church-name"
                  placeholder="e.g. GGM Bulacan"
                  value={newChurchName}
                  onChange={(e) => setNewChurchName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-church-location" className="text-xs">
                  Location
                </Label>
                <Input
                  id="new-church-location"
                  placeholder="City / Province"
                  value={newChurchLocation}
                  onChange={(e) => setNewChurchLocation(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm" disabled={isBusy}>
                <Plus className="h-4 w-4" />
                Add Church
              </Button>
            </form>

            {/* Churches List */}
            <div className="max-h-[45dvh] space-y-2 overflow-y-auto pr-1">
              {churches.map((church) => {
                const isEditing = editingChurchId === church.id;
                return (
                  <div
                    key={church.id}
                    className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {isEditing ? (
                      <div className="grid flex-1 gap-2 sm:grid-cols-2">
                        <Input
                          value={editChurchName}
                          onChange={(e) => setEditChurchName(e.target.value)}
                          placeholder="Church name"
                          aria-label="Edit church name"
                        />
                        <Input
                          value={editChurchLocation}
                          onChange={(e) =>
                            setEditChurchLocation(e.target.value)
                          }
                          placeholder="Location"
                          aria-label="Edit church location"
                        />
                      </div>
                    ) : (
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">
                            {church.name}
                          </span>
                          {church.is_main && <MainChurchBadge />}
                          {!church.is_active && (
                            <Badge variant="outline" className="text-[11px]">
                              Archived
                            </Badge>
                          )}
                          <Badge variant="secondary" className="text-[11px]">
                            {church.cross_zones.length}{" "}
                            {church.cross_zones.length === 1 ? "zone" : "zones"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {church.location || "No location specified"}
                        </p>
                      </div>
                    )}

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isEditing ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleSaveChurchEdit(church.id)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setEditingChurchId(null)}
                            aria-label="Cancel edit"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          {canSetMainChurch(userRole) &&
                            church.is_active &&
                            !church.is_main && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleSetMainChurch(church)}
                                title="Set as Main Church"
                              >
                                Set Main
                              </Button>
                            )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingChurchId(church.id);
                              setEditChurchName(church.name);
                              setEditChurchLocation(church.location ?? "");
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleArchiveChurch(church)
                            }
                          >
                            {church.is_active ? (
                              <>
                                <Archive className="h-3.5 w-3.5" />
                                Archive
                              </>
                            ) : (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5" />
                                Restore
                              </>
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Create Cross Zone Form */}
            <form
              onSubmit={handleCreateZone}
              className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div className="space-y-1">
                <Label htmlFor="new-zone-name" className="text-xs">
                  New Cross Zone
                </Label>
                <Input
                  id="new-zone-name"
                  placeholder="e.g. Galilee"
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-zone-church" className="text-xs">
                  Parent Satellite Church
                </Label>
                <Select
                  value={newZoneChurchId}
                  onValueChange={setNewZoneChurchId}
                >
                  <SelectTrigger id="new-zone-church">
                    <SelectValue placeholder="Select church" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeChurches.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" size="sm" disabled={isBusy}>
                <Plus className="h-4 w-4" />
                Add Zone
              </Button>
            </form>

            {/* Transfer Confirmation Box */}
            {transferringZone && (
              <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">
                      Transfer Cross Zone: {transferringZone.zone.name}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      From:{" "}
                      <span className="font-medium text-foreground">
                        {transferringZone.currentChurchName}
                      </span>
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setTransferringZone(null)}
                    aria-label="Cancel transfer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="transfer-target-church" className="text-xs">
                      To (Destination Church)
                    </Label>
                    <Select
                      value={transferTargetChurchId}
                      onValueChange={setTransferTargetChurchId}
                    >
                      <SelectTrigger id="transfer-target-church">
                        <SelectValue placeholder="Select destination church" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeChurches
                          .filter(
                            (c) =>
                              c.id !== transferringZone.zone.satellite_church_id
                          )
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="transfer-reason" className="text-xs">
                      Reason (Audit Log)
                    </Label>
                    <Input
                      id="transfer-reason"
                      placeholder="Optional reason for transfer"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">
                    Preserves People, Action Steps, Monthly Summaries, Reports,
                    and Audit Logs.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isBusy || !transferTargetChurchId}
                    onClick={() => void handleConfirmTransfer()}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Confirm Transfer
                  </Button>
                </div>
              </div>
            )}

            {/* Archive / Hard Delete Confirmation Box */}
            {lifecycleZone && (
              <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                      <ShieldAlert className="h-4 w-4 text-amber-500" />
                      Archive or Delete: {lifecycleZone.zone.name}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Parent Church: {lifecycleZone.churchName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setLifecycleZone(null)}
                    aria-label="Close lifecycle panel"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {isLoadingImpact ? (
                  <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking impact summary...
                  </div>
                ) : impactSummary ? (
                  <>
                    <div className="rounded-lg border border-border bg-background p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        {impactSummary.cross_zone_name} contains:
                      </p>
                      <ul className="mt-1.5 grid grid-cols-2 gap-1.5 text-muted-foreground sm:grid-cols-3">
                        <li>
                          <span className="font-semibold text-foreground">
                            {impactSummary.people_count}
                          </span>{" "}
                          People
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">
                            {impactSummary.action_steps_count}
                          </span>{" "}
                          Action Steps
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">
                            {impactSummary.monthly_summaries_count}
                          </span>{" "}
                          Monthly Summaries
                        </li>
                      </ul>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Archiving hides the zone from normal lists while
                        preserving all records. Archived zones can be restored
                        later.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="lifecycle-reason" className="text-xs">
                        Reason (Audit Log)
                      </Label>
                      <Input
                        id="lifecycle-reason"
                        placeholder="Optional reason for archive or deletion"
                        value={lifecycleReason}
                        onChange={(e) => setLifecycleReason(e.target.value)}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isBusy || !impactSummary.can_hard_delete}
                          onClick={() => void handleHardDeleteZone()}
                          title={
                            impactSummary.can_hard_delete
                              ? "Permanently delete empty Cross Zone"
                              : "Cannot delete: zone has existing records"
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hard Delete
                        </Button>
                        {!impactSummary.can_hard_delete && (
                          <span className="text-[11px] text-muted-foreground">
                            Delete disabled (zone has records)
                          </span>
                        )}
                      </div>

                      {lifecycleZone.zone.is_active && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleArchiveZone()}
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive Zone
                        </Button>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* Grouped Cross Zones List */}
            <div className="max-h-[40dvh] space-y-4 overflow-y-auto pr-1">
              {churches.map((church) => (
                <div key={church.id} className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <span>{church.name}</span>
                    {!church.is_active && (
                      <Badge variant="outline" className="text-[10px]">
                        Archived
                      </Badge>
                    )}
                  </div>

                  {church.cross_zones.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs italic text-muted-foreground">
                      No Cross Zones assigned yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {church.cross_zones.map((zone) => {
                        const isEditing = editingZoneId === zone.id;
                        return (
                          <div
                            key={zone.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2"
                          >
                            {isEditing ? (
                              <div className="flex flex-1 items-center gap-2">
                                <Input
                                  value={editZoneName}
                                  onChange={(e) =>
                                    setEditZoneName(e.target.value)
                                  }
                                  className="h-8 text-sm"
                                  aria-label="Edit cross zone name"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleSaveZoneEdit(zone.id)
                                  }
                                >
                                  Save
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setEditingZoneId(null)}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium">
                                      {zone.name}
                                    </span>
                                    {!zone.is_active && (
                                      <Badge
                                        variant="outline"
                                        className="text-[10px]"
                                      >
                                        Archived
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <span>Cross Zone Leader:</span>
                                    <Select
                                      value={zone.leader_id ?? "__none__"}
                                      disabled={isBusy}
                                      onValueChange={(v) =>
                                        void handleAssignZoneLeader(zone.id, v)
                                      }
                                    >
                                      <SelectTrigger
                                        className="h-7 w-52 text-xs"
                                        aria-label={`Cross Zone Leader for ${zone.name}`}
                                      >
                                        <SelectValue placeholder="Unassigned" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="__none__">
                                          Unassigned
                                        </SelectItem>
                                        {leaderCandidates.map((cand) => {
                                          const name =
                                            cand.full_name?.trim() ||
                                            cand.username;
                                          const roleLabel =
                                            ROLE_LABELS[
                                              cand.role as UserRole
                                            ] ?? cand.role;
                                          return (
                                            <SelectItem
                                              key={cand.id}
                                              value={cand.id}
                                            >
                                              {name} ({roleLabel})
                                            </SelectItem>
                                          );
                                        })}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setEditingZoneId(zone.id);
                                      setEditZoneName(zone.name);
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setLifecycleZone(null);
                                      setTransferringZone({
                                        zone,
                                        currentChurchName: church.name,
                                      });
                                      setTransferTargetChurchId("");
                                      setTransferReason("");
                                    }}
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    Transfer
                                  </Button>
                                  {zone.is_active ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        void openLifecyclePanel(
                                          zone,
                                          church.name
                                        )
                                      }
                                    >
                                      <Archive className="h-3.5 w-3.5" />
                                      Archive / Delete
                                    </Button>
                                  ) : (
                                    <>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleRestoreZone(zone)
                                        }
                                      >
                                        <ArchiveRestore className="h-3.5 w-3.5" />
                                        Restore
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() =>
                                          void openLifecyclePanel(
                                            zone,
                                            church.name
                                          )
                                        }
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Delete
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}
