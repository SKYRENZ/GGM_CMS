"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Calendar as CalendarIcon,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Settings2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  formatTime12h,
  ResponsiveDatePicker,
  ResponsiveTimePicker,
} from "@/components/calendar/calendar-date-time-pickers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { UtilitiesSubnav } from "@/components/utilities/utilities-subnav";
import {
  createVehicleReservationAction,
  fetchCarSchedulingWorkspaceAction,
  saveUtilityVehicleAction,
  updateVehicleReservationStatusAction,
} from "@/app/(dashboard)/utilities/actions";
import { queryKeys } from "@/lib/queries/keys";
import { cn } from "@/lib/utils";
import type {
  CarSchedulingWorkspaceData,
  UtilityVehicle,
  VehicleReservation,
  VehicleReservationStatus,
  VehicleStatus,
} from "@/types/utilities";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function reservationStatusClass(status: VehicleReservationStatus): string {
  switch (status) {
    case "Approved":
      return "border-sky-500/35 bg-sky-500/15 text-sky-400";
    case "Pending":
      return "border-amber-500/35 bg-amber-500/15 text-amber-400";
    case "Completed":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-400";
    case "Rejected":
    case "Cancelled":
      return "border-rose-500/30 bg-rose-500/10 text-rose-400 line-through opacity-75";
  }
}

function vehicleStatusBadgeClass(status: VehicleStatus): string {
  switch (status) {
    case "Available":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
    case "Maintenance":
      return "border-amber-500/30 bg-amber-500/10 text-amber-400";
    case "Unavailable":
      return "border-rose-500/30 bg-rose-500/10 text-rose-400";
  }
}

interface CarSchedulingWorkspaceProps {
  initialData: CarSchedulingWorkspaceData;
  initialYear: number;
  initialMonth: number;
  scopeKey: string;
  canApproveReservations: boolean;
  canManageVehicles: boolean;
  currentUserId: string;
  currentUserName: string;
}

export function CarSchedulingWorkspace({
  initialData,
  initialYear,
  initialMonth,
  scopeKey,
  canApproveReservations,
  canManageVehicles,
  currentUserId,
  currentUserName,
}: CarSchedulingWorkspaceProps) {
  const queryClient = useQueryClient();

  const [viewYear, setViewYear] = React.useState(initialYear);
  const [viewMonth, setViewMonth] = React.useState(initialMonth);
  const [vehicleFilter, setVehicleFilter] = React.useState<string>("all");

  const { data } = useQuery({
    queryKey: queryKeys.utilities.carScheduling(viewYear, viewMonth, scopeKey),
    queryFn: async () => {
      const res = await fetchCarSchedulingWorkspaceAction(viewYear, viewMonth);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load car scheduling.");
      }
      return res.data;
    },
    initialData:
      viewYear === initialYear && viewMonth === initialMonth
        ? initialData
        : undefined,
    placeholderData: (prev) => prev ?? initialData,
    staleTime: 60_000,
  });

  const activeData = data ?? initialData;

  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [requestDialogOpen, setRequestDialogOpen] = React.useState(false);
  const [vehicleDialogOpen, setVehicleDialogOpen] = React.useState(false);
  const [editingVehicle, setEditingVehicle] =
    React.useState<UtilityVehicle | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<VehicleReservation | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  // Reservation Form State
  const availableVehicles = React.useMemo(
    () =>
      activeData.vehicles.filter(
        (v) => !v.is_archived && v.status === "Available"
      ),
    [activeData.vehicles]
  );

  const [resVehicleId, setResVehicleId] = React.useState<string>(
    availableVehicles[0]?.id ?? ""
  );
  const [resDate, setResDate] = React.useState<string>(() =>
    toIsoDate(new Date())
  );
  const [resStartTime, setResStartTime] = React.useState("08:00");
  const [resEndTime, setResEndTime] = React.useState("12:00");
  const [resDriverName, setResDriverName] = React.useState("");
  const [resRequestedBy, setResRequestedBy] = React.useState(currentUserName);
  const [resDestination, setResDestination] = React.useState("");
  const [resPurpose, setResPurpose] = React.useState("");
  const [resPassengers, setResPassengers] = React.useState("");
  const [resRemarks, setResRemarks] = React.useState("");
  const [resAutoApprove, setResAutoApprove] = React.useState(false);

  // Vehicle Form State
  const [vehName, setVehName] = React.useState("");
  const [vehPlate, setVehPlate] = React.useState("");
  const [vehDesc, setVehDesc] = React.useState("");
  const [vehStatus, setVehStatus] = React.useState<VehicleStatus>("Available");
  const [vehChurchId, setVehChurchId] = React.useState<string>("none");

  const invalidateCarScheduling = React.useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.utilities.all,
    });
  }, [queryClient]);

  const calendarDays = React.useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth - 1, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(viewYear, viewMonth - 1, 1 - startOffset);

    const lastOfMonth = new Date(viewYear, viewMonth, 0);
    const totalCells =
      startOffset + lastOfMonth.getDate() > 35 ? 42 : 35;

    const cells: Array<{
      date: Date;
      iso: string;
      inCurrentMonth: boolean;
    }> = [];

    for (let i = 0; i < totalCells; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        date: d,
        iso: toIsoDate(d),
        inCurrentMonth: d.getMonth() === viewMonth - 1,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const filteredReservations = React.useMemo(() => {
    if (vehicleFilter === "all") return activeData.reservations;
    return activeData.reservations.filter(
      (r) => r.vehicle_id === vehicleFilter
    );
  }, [activeData.reservations, vehicleFilter]);

  const reservationsByDate = React.useMemo(() => {
    const map = new Map<string, VehicleReservation[]>();
    for (const r of filteredReservations) {
      const list = map.get(r.reservation_date) ?? [];
      list.push(r);
      map.set(r.reservation_date, list);
    }
    return map;
  }, [filteredReservations]);

  const selectedDateReservations = React.useMemo(() => {
    if (!selectedDate) return [];
    return reservationsByDate.get(selectedDate) ?? [];
  }, [reservationsByDate, selectedDate]);

  const todayIso = toIsoDate(new Date());

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth() + 1);
  };

  const openRequestDialog = (dateIso?: string) => {
    setResVehicleId(availableVehicles[0]?.id ?? "");
    setResDate(dateIso ?? toIsoDate(new Date()));
    setResStartTime("08:00");
    setResEndTime("12:00");
    setResDriverName("");
    setResRequestedBy(currentUserName);
    setResDestination("");
    setResPurpose("");
    setResPassengers("");
    setResRemarks("");
    setResAutoApprove(canApproveReservations);
    setRequestDialogOpen(true);
  };

  const openAddVehicleDialog = () => {
    setEditingVehicle(null);
    setVehName("");
    setVehPlate("");
    setVehDesc("");
    setVehStatus("Available");
    setVehChurchId("none");
    setVehicleDialogOpen(true);
  };

  const openEditVehicleDialog = (vehicle: UtilityVehicle) => {
    setEditingVehicle(vehicle);
    setVehName(vehicle.name);
    setVehPlate(vehicle.plate_number ?? "");
    setVehDesc(vehicle.description ?? "");
    setVehStatus(vehicle.status);
    setVehChurchId(vehicle.assigned_church_id ?? "none");
    setVehicleDialogOpen(true);
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resVehicleId) {
      toast.error("Please select an available vehicle.");
      return;
    }
    if (resEndTime <= resStartTime) {
      toast.error("End time must be after start time.");
      return;
    }

    const parsedPassengers = resPassengers.trim()
      ? Number.parseInt(resPassengers, 10)
      : null;

    setIsSaving(true);
    try {
      const res = await createVehicleReservationAction({
        vehicle_id: resVehicleId,
        reservation_date: resDate,
        start_time: resStartTime,
        end_time: resEndTime,
        driver_name: resDriverName,
        requested_by_name: resRequestedBy,
        destination: resDestination,
        purpose: resPurpose,
        passenger_count: parsedPassengers,
        remarks: resRemarks || null,
        auto_approve: resAutoApprove,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to create reservation.");
        return;
      }

      toast.success(
        resAutoApprove
          ? "Vehicle reservation approved and scheduled."
          : "Vehicle reservation request submitted."
      );
      setRequestDialogOpen(false);
      await invalidateCarScheduling();
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusUpdate = async (
    reservationId: string,
    status: VehicleReservationStatus,
    reason?: string
  ) => {
    setIsSaving(true);
    try {
      const res = await updateVehicleReservationStatusAction({
        reservation_id: reservationId,
        status,
        cancellation_reason: reason ?? null,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to update reservation.");
        return;
      }

      toast.success(`Reservation marked as ${status}.`);
      setCancelTarget(null);
      setCancelReason("");
      await invalidateCarScheduling();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await saveUtilityVehicleAction({
        id: editingVehicle?.id,
        name: vehName,
        plate_number: vehPlate || null,
        description: vehDesc || null,
        status: vehStatus,
        assigned_church_id: vehChurchId === "none" ? null : vehChurchId,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to save vehicle.");
        return;
      }

      toast.success(editingVehicle ? "Vehicle updated." : "Vehicle added.");
      setVehicleDialogOpen(false);
      await invalidateCarScheduling();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-8">
      <UtilitiesSubnav />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Car Scheduling
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Reserve church vehicles, prevent overlapping trips, and track usage
            history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageVehicles && (
            <Button
              variant="outline"
              size="sm"
              onClick={openAddVehicleDialog}
              className="gap-1.5"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Add Vehicle
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => openRequestDialog()}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Request Vehicle
          </Button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
            <CalendarIcon className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Upcoming Approved
            </p>
            <p className="text-base font-bold">
              {activeData.summary.upcomingReservations}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Pending Requests
            </p>
            <p className="text-base font-bold">
              {activeData.summary.pendingReservations}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Completed Trips
            </p>
            <p className="text-base font-bold">
              {activeData.summary.completedTrips}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Car className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Active Fleet
            </p>
            <p className="text-base font-bold">
              {activeData.summary.totalVehicles}
            </p>
          </div>
        </Card>
      </div>

      {/* Fleet Strip & Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {activeData.vehicles
            .filter((v) => !v.is_archived)
            .map((v) => (
              <div
                key={v.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-card/80 px-2.5 py-1.5 text-xs"
              >
                <Car className="h-3.5 w-3.5 text-primary" />
                <span className="font-semibold">{v.name}</span>
                {v.plate_number && (
                  <span className="text-muted-foreground">
                    ({v.plate_number})
                  </span>
                )}
                <Badge
                  variant="outline"
                  className={cn("text-[10px]", vehicleStatusBadgeClass(v.status))}
                >
                  {v.status}
                </Badge>
                {canManageVehicles && (
                  <button
                    type="button"
                    onClick={() => openEditVehicleDialog(v)}
                    className="ml-1 text-muted-foreground hover:text-foreground"
                    title={`Edit ${v.name}`}
                  >
                    <Settings2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={vehicleFilter} onValueChange={setVehicleFilter}>
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue placeholder="All Vehicles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Vehicles</SelectItem>
              {activeData.vehicles
                .filter((v) => !v.is_archived)
                .map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-card/80 p-0.5">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={handlePrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-28 text-center text-xs font-semibold">
              {MONTH_NAMES[viewMonth - 1]} {viewYear}
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={handleNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={handleToday}
          >
            Today
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
          Reserved (Approved)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          Pending Request
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          Completed Trip
        </span>
      </div>

      {/* Monthly Calendar Grid */}
      <Card className="overflow-hidden border-border/60 bg-card/80">
        <div className="grid grid-cols-7 border-b border-border/60 bg-muted/30">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {calendarDays.map((cell) => {
            const dayReservations = reservationsByDate.get(cell.iso) ?? [];
            const isToday = cell.iso === todayIso;
            const visibleItems = dayReservations.slice(0, 3);
            const overflowCount = dayReservations.length - visibleItems.length;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDate(cell.iso)}
                className={cn(
                  "flex min-h-20 flex-col items-stretch border-b border-r border-border/40 p-1.5 text-left transition-colors hover:bg-muted/30 sm:min-h-24 sm:p-2",
                  !cell.inCurrentMonth && "bg-muted/15 opacity-55",
                  isToday && "bg-primary/5 ring-1 ring-inset ring-primary/40"
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold sm:h-6 sm:w-6",
                      isToday
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground"
                    )}
                  >
                    {cell.date.getDate()}
                  </span>
                  {dayReservations.length === 0 && cell.inCurrentMonth && (
                    <span className="hidden text-[10px] text-emerald-500/70 sm:inline">
                      Open
                    </span>
                  )}
                </div>

                {/* Desktop / Tablet labels */}
                <div className="mt-1 hidden flex-col gap-1 sm:flex">
                  {visibleItems.map((res) => (
                    <div
                      key={res.id}
                      className={cn(
                        "truncate rounded border px-1.5 py-0.5 text-[10px] font-medium",
                        reservationStatusClass(res.status)
                      )}
                    >
                      {formatTime12h(res.start_time)} • {res.vehicle_name}
                    </div>
                  ))}
                  {overflowCount > 0 && (
                    <span className="px-1 text-[10px] font-medium text-muted-foreground">
                      +{overflowCount} more
                    </span>
                  )}
                </div>

                {/* Mobile indicators */}
                {dayReservations.length > 0 && (
                  <div className="mt-auto flex flex-wrap gap-1 pt-1 sm:hidden">
                    {dayReservations.slice(0, 4).map((res) => (
                      <span
                        key={res.id}
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          res.status === "Approved" && "bg-sky-400",
                          res.status === "Pending" && "bg-amber-400",
                          res.status === "Completed" && "bg-emerald-400",
                          (res.status === "Rejected" ||
                            res.status === "Cancelled") &&
                            "bg-rose-400"
                        )}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Day Reservations Drawer / Bottom Sheet */}
      {selectedDate && (
        <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setSelectedDate(null)}
            aria-hidden="true"
          />
          <div className="themed-scrollbar relative z-10 flex max-h-[85dvh] w-full flex-col overflow-y-auto rounded-t-2xl border-t border-border bg-card shadow-2xl md:h-full md:max-h-none md:max-w-md md:rounded-none md:border-l md:border-t-0">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card/95 px-5 py-4 backdrop-blur">
              <div>
                <h2 className="text-base font-bold">
                  {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                    undefined,
                    {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    }
                  )}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selectedDateReservations.length} reservation(s)
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setSelectedDate(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-1 flex-col gap-3 p-5">
              <Button
                size="sm"
                onClick={() => openRequestDialog(selectedDate)}
                className="w-full gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Request Vehicle for This Date
              </Button>

              {selectedDateReservations.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
                  All active vehicles are available on this date.
                </div>
              ) : (
                selectedDateReservations.map((res) => {
                  const canCancelOwnPending =
                    res.created_by === currentUserId &&
                    res.status === "Pending";

                  return (
                    <Card
                      key={res.id}
                      className="border-border/60 bg-muted/20 p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Car className="h-3.5 w-3.5 text-primary" />
                            <span className="font-bold text-foreground">
                              {res.vehicle_name}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatTime12h(res.start_time)} –{" "}
                            {formatTime12h(res.end_time)}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            reservationStatusClass(res.status)
                          )}
                        >
                          {res.status}
                        </Badge>
                      </div>

                      <div className="mt-2.5 space-y-1 text-[11px]">
                        <p className="flex items-center gap-1.5 text-foreground">
                          <MapPin className="h-3 w-3 text-muted-foreground" />
                          <span>
                            <strong>Destination:</strong> {res.destination}
                          </span>
                        </p>
                        <p className="text-muted-foreground">
                          <strong>Purpose:</strong> {res.purpose}
                        </p>
                        <p className="text-muted-foreground">
                          <strong>Driver:</strong> {res.driver_name} •{" "}
                          <strong>Requested By:</strong> {res.requested_by_name}
                        </p>
                        {res.passenger_count && (
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <Users className="h-3 w-3" />
                            {res.passenger_count} passenger(s)
                          </p>
                        )}
                        {res.remarks && (
                          <p className="text-muted-foreground">
                            <strong>Remarks:</strong> {res.remarks}
                          </p>
                        )}
                        {res.cancellation_reason && (
                          <p className="text-rose-400">
                            <strong>Cancellation Reason:</strong>{" "}
                            {res.cancellation_reason}
                          </p>
                        )}
                      </div>

                      {(canApproveReservations || canCancelOwnPending) &&
                        (res.status === "Pending" ||
                          res.status === "Approved") && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/40 pt-2.5">
                            {canApproveReservations &&
                              res.status === "Pending" && (
                                <>
                                  <Button
                                    size="sm"
                                    className="h-7 gap-1 px-2.5 text-[11px]"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleStatusUpdate(res.id, "Approved")
                                    }
                                  >
                                    <Check className="h-3 w-3" />
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1 px-2.5 text-[11px] text-rose-400 hover:text-rose-300"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleStatusUpdate(res.id, "Rejected")
                                    }
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Reject
                                  </Button>
                                </>
                              )}

                            {canApproveReservations &&
                              res.status === "Approved" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 gap-1 px-2.5 text-[11px] text-emerald-400"
                                  disabled={isSaving}
                                  onClick={() =>
                                    handleStatusUpdate(res.id, "Completed")
                                  }
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Mark Completed
                                </Button>
                              )}

                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-rose-400"
                              disabled={isSaving}
                              onClick={() => {
                                setCancelTarget(res);
                                setCancelReason("");
                              }}
                            >
                              <Ban className="h-3 w-3" />
                              Cancel
                            </Button>
                          </div>
                        )}
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Request Vehicle Reservation Dialog */}
      <Dialog open={requestDialogOpen} onOpenChange={setRequestDialogOpen}>
        <DialogContent className="themed-scrollbar max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Request Vehicle Reservation</DialogTitle>
            <DialogDescription>
              Schedule a church vehicle with driver and trip details.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateReservation} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Vehicle</Label>
                <Select value={resVehicleId} onValueChange={setResVehicleId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableVehicles.length === 0 ? (
                      <SelectItem value="__none" disabled>
                        No available vehicles
                      </SelectItem>
                    ) : (
                      availableVehicles.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.name}
                          {v.plate_number ? ` (${v.plate_number})` : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Date</Label>
                <ResponsiveDatePicker value={resDate} onChange={setResDate} />
              </div>

              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <ResponsiveTimePicker
                  value={resStartTime}
                  onChange={setResStartTime}
                />
              </div>

              <div className="space-y-1.5">
                <Label>End Time</Label>
                <ResponsiveTimePicker
                  value={resEndTime}
                  onChange={setResEndTime}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="res-driver">Driver</Label>
                <Input
                  id="res-driver"
                  required
                  value={resDriverName}
                  onChange={(e) => setResDriverName(e.target.value)}
                  placeholder="Assigned driver name"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="res-req-by">Requested By</Label>
                <Input
                  id="res-req-by"
                  required
                  value={resRequestedBy}
                  onChange={(e) => setResRequestedBy(e.target.value)}
                  placeholder="Requester name"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="res-dest">Destination</Label>
                <Input
                  id="res-dest"
                  required
                  value={resDestination}
                  onChange={(e) => setResDestination(e.target.value)}
                  placeholder="e.g., GGM Towerville / Bulacan Sector"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="res-purpose">Purpose</Label>
                <Input
                  id="res-purpose"
                  required
                  value={resPurpose}
                  onChange={(e) => setResPurpose(e.target.value)}
                  placeholder="e.g., Ministry visitation / Equipment transport"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="res-passengers">Passengers (Optional)</Label>
                <Input
                  id="res-passengers"
                  type="number"
                  min={1}
                  value={resPassengers}
                  onChange={(e) => setResPassengers(e.target.value)}
                  placeholder="Count"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="res-remarks">Remarks (Optional)</Label>
                <Input
                  id="res-remarks"
                  value={resRemarks}
                  onChange={(e) => setResRemarks(e.target.value)}
                  placeholder="Additional notes"
                />
              </div>

              {canApproveReservations && (
                <label className="flex cursor-pointer items-center gap-2 text-xs sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={resAutoApprove}
                    onChange={(e) => setResAutoApprove(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  <span>Approve reservation immediately</span>
                </label>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRequestDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving || availableVehicles.length === 0}
              >
                {isSaving ? "Submitting..." : "Submit Reservation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cancel Reason Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Reservation</DialogTitle>
            <DialogDescription>
              Provide a reason for cancelling this reservation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel-reason">Cancellation Reason</Label>
            <Input
              id="cancel-reason"
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Event rescheduled"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelTarget(null)}
            >
              Keep Reservation
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSaving || !cancelReason.trim()}
              onClick={() =>
                cancelTarget &&
                handleStatusUpdate(cancelTarget.id, "Cancelled", cancelReason)
              }
            >
              {isSaving ? "Cancelling..." : "Confirm Cancel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Vehicle Dialog */}
      <Dialog open={vehicleDialogOpen} onOpenChange={setVehicleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingVehicle ? "Edit Vehicle" : "Add Vehicle"}
            </DialogTitle>
            <DialogDescription>
              Manage church utility vehicles and their availability.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveVehicle} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="veh-name">Vehicle Name</Label>
              <Input
                id="veh-name"
                required
                value={vehName}
                onChange={(e) => setVehName(e.target.value)}
                placeholder="e.g., Travis"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="veh-plate">Plate Number</Label>
                <Input
                  id="veh-plate"
                  value={vehPlate}
                  onChange={(e) => setVehPlate(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={vehStatus}
                  onValueChange={(v) => setVehStatus(v as VehicleStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Available">Available</SelectItem>
                    <SelectItem value="Maintenance">Maintenance</SelectItem>
                    <SelectItem value="Unavailable">Unavailable</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Assigned Church</Label>
              <Select value={vehChurchId} onValueChange={setVehChurchId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Church-wide / Unassigned</SelectItem>
                  {activeData.churches.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="veh-desc">Description</Label>
              <Input
                id="veh-desc"
                value={vehDesc}
                onChange={(e) => setVehDesc(e.target.value)}
                placeholder="Optional notes..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setVehicleDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save Vehicle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
