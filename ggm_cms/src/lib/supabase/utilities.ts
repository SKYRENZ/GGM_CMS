import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CarSchedulingSummaryMetrics,
  CarSchedulingWorkspaceData,
  InventoryBorrowing,
  InventoryBorrowingStatus,
  InventoryItem,
  InventoryReturn,
  InventorySummaryMetrics,
  InventoryWorkspaceData,
  UtilityVehicle,
  VehicleReservation,
} from "@/types/utilities";

interface ChurchRow {
  id: string;
  name: string;
  is_main?: boolean | null;
}

interface ProfileNameRow {
  id: string;
  full_name: string | null;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthGridDateBounds(year: number, month: number): {
  startDate: string;
  endDate: string;
} {
  // Include 7 days before and after to cover leading/trailing calendar grid cells
  const start = new Date(year, month - 1, 1);
  start.setDate(start.getDate() - 7);
  const end = new Date(year, month, 0);
  end.setDate(end.getDate() + 7);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  return {
    startDate: fmt(start),
    endDate: fmt(end),
  };
}

export async function getInventoryWorkspaceData(
  supabase: SupabaseClient
): Promise<InventoryWorkspaceData> {
  const [itemsRes, borrowingsRes, returnsRes, churchesRes] = await Promise.all([
    supabase
      .from("inventory_items")
      .select(
        "id, name, category, description, total_quantity, available_quantity, condition, storage_location, satellite_church_id, remarks, is_archived, created_by, created_at, updated_at"
      )
      .order("is_archived", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("inventory_borrowings")
      .select(
        "id, item_id, quantity, returned_quantity, damaged_quantity, missing_quantity, borrower_name, borrower_contact, borrow_date, expected_return_date, actual_return_date, status, remarks, recorded_by, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("inventory_returns")
      .select(
        "id, borrowing_id, returned_quantity, damaged_quantity, missing_quantity, return_condition, remarks, returned_at, recorded_by"
      )
      .order("returned_at", { ascending: false })
      .limit(500),
    supabase
      .from("satellite_churches")
      .select("id, name, is_main")
      .order("is_main", { ascending: false })
      .order("name", { ascending: true }),
  ]);

  if (itemsRes.error) {
    throw new Error(`Failed to load inventory items: ${itemsRes.error.message}`);
  }
  if (borrowingsRes.error) {
    throw new Error(
      `Failed to load inventory borrowings: ${borrowingsRes.error.message}`
    );
  }
  if (returnsRes.error) {
    throw new Error(
      `Failed to load inventory returns: ${returnsRes.error.message}`
    );
  }

  const churches = ((churchesRes.data ?? []) as ChurchRow[]).map((c) => ({
    id: c.id,
    name: c.name,
    is_main: Boolean(c.is_main),
  }));
  const churchMap = new Map(churches.map((c) => [c.id, c]));

  const rawItems = (itemsRes.data ?? []) as InventoryItem[];
  const rawBorrowings = (borrowingsRes.data ?? []) as InventoryBorrowing[];
  const rawReturns = (returnsRes.data ?? []) as InventoryReturn[];

  // Collect profile IDs for batch name resolution
  const profileIds = new Set<string>();
  for (const b of rawBorrowings) {
    if (b.recorded_by) profileIds.add(b.recorded_by);
  }
  for (const r of rawReturns) {
    if (r.recorded_by) profileIds.add(r.recorded_by);
  }

  const profileMap = new Map<string, string>();
  if (profileIds.size > 0) {
    const { data: profilesData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", Array.from(profileIds));

    for (const p of (profilesData ?? []) as ProfileNameRow[]) {
      if (p.full_name) {
        profileMap.set(p.id, p.full_name);
      }
    }
  }

  const returnsByBorrowing = new Map<string, InventoryReturn[]>();
  for (const ret of rawReturns) {
    const enriched: InventoryReturn = {
      ...ret,
      recorded_by_name: ret.recorded_by
        ? profileMap.get(ret.recorded_by) ?? null
        : null,
    };
    const list = returnsByBorrowing.get(ret.borrowing_id) ?? [];
    list.push(enriched);
    returnsByBorrowing.set(ret.borrowing_id, list);
  }

  const itemMap = new Map<string, InventoryItem>();
  for (const item of rawItems) {
    itemMap.set(item.id, item);
  }

  const today = getTodayIsoDate();
  const activeBorrowedByItem = new Map<string, number>();
  const overdueByItem = new Map<string, number>();
  const damagedMissingByItem = new Map<string, number>();

  let overdueBorrowings = 0;
  let damagedOrMissingUnits = 0;

  const borrowings: InventoryBorrowing[] = rawBorrowings.map((b) => {
    const accounted =
      b.returned_quantity + b.damaged_quantity + b.missing_quantity;
    const remaining = Math.max(0, b.quantity - accounted);
    const isOverdue =
      remaining > 0 && b.expected_return_date < today;
    const effectiveStatus: InventoryBorrowingStatus = isOverdue
      ? "Overdue"
      : b.status;

    if (isOverdue) {
      overdueBorrowings += 1;
      overdueByItem.set(b.item_id, (overdueByItem.get(b.item_id) ?? 0) + 1);
    }

    if (remaining > 0) {
      activeBorrowedByItem.set(
        b.item_id,
        (activeBorrowedByItem.get(b.item_id) ?? 0) + remaining
      );
    }

    const dm = b.damaged_quantity + b.missing_quantity;
    if (dm > 0) {
      damagedOrMissingUnits += dm;
      damagedMissingByItem.set(
        b.item_id,
        (damagedMissingByItem.get(b.item_id) ?? 0) + dm
      );
    }

    const item = itemMap.get(b.item_id);
    return {
      ...b,
      status: effectiveStatus,
      item_name: item?.name ?? "Unknown Item",
      item_category: item?.category ?? "Other Items",
      recorded_by_name: b.recorded_by
        ? profileMap.get(b.recorded_by) ?? null
        : null,
      returns: returnsByBorrowing.get(b.id) ?? [],
    };
  });

  let totalEquipmentCount = 0;
  let totalUnits = 0;
  let availableUnits = 0;
  let borrowedUnits = 0;

  const items: InventoryItem[] = rawItems.map((item) => {
    const church = item.satellite_church_id
      ? churchMap.get(item.satellite_church_id)
      : undefined;
    const activeBorrowed = activeBorrowedByItem.get(item.id) ?? 0;

    if (!item.is_archived) {
      totalEquipmentCount += 1;
      totalUnits += item.total_quantity;
      availableUnits += item.available_quantity;
      borrowedUnits += Math.max(0, item.total_quantity - item.available_quantity);
    }

    return {
      ...item,
      satellite_church_name: church?.name ?? null,
      satellite_church_is_main: church?.is_main ?? false,
      active_borrowed_quantity: activeBorrowed,
      overdue_count: overdueByItem.get(item.id) ?? 0,
      damaged_or_missing_quantity: damagedMissingByItem.get(item.id) ?? 0,
    };
  });

  const summary: InventorySummaryMetrics = {
    totalEquipmentCount,
    totalUnits,
    availableUnits,
    borrowedUnits,
    overdueBorrowings,
    damagedOrMissingUnits,
  };

  return {
    items,
    borrowings,
    summary,
    churches,
  };
}

export async function getCarSchedulingWorkspaceData(
  supabase: SupabaseClient,
  year: number,
  month: number
): Promise<CarSchedulingWorkspaceData> {
  const { startDate, endDate } = getMonthGridDateBounds(year, month);
  const today = getTodayIsoDate();

  const [
    vehiclesRes,
    reservationsRes,
    churchesRes,
    upcomingRes,
    pendingRes,
    completedRes,
  ] = await Promise.all([
    supabase
      .from("utility_vehicles")
      .select(
        "id, name, plate_number, description, status, assigned_church_id, is_archived, created_by, created_at, updated_at"
      )
      .order("is_archived", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("vehicle_reservations")
      .select(
        "id, vehicle_id, reservation_date, start_time, end_time, driver_name, requested_by_name, requested_by_profile_id, destination, purpose, passenger_count, remarks, status, cancellation_reason, reviewed_by, reviewed_at, created_by, created_at, updated_at"
      )
      .gte("reservation_date", startDate)
      .lte("reservation_date", endDate)
      .order("reservation_date", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("satellite_churches")
      .select("id, name, is_main")
      .order("is_main", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("vehicle_reservations")
      .select("id", { count: "exact", head: true })
      .eq("status", "Approved")
      .gte("reservation_date", today),
    supabase
      .from("vehicle_reservations")
      .select("id", { count: "exact", head: true })
      .eq("status", "Pending")
      .gte("reservation_date", today),
    supabase
      .from("vehicle_reservations")
      .select("id", { count: "exact", head: true })
      .eq("status", "Completed"),
  ]);

  if (vehiclesRes.error) {
    throw new Error(
      `Failed to load utility vehicles: ${vehiclesRes.error.message}`
    );
  }
  if (reservationsRes.error) {
    throw new Error(
      `Failed to load vehicle reservations: ${reservationsRes.error.message}`
    );
  }

  const churches = ((churchesRes.data ?? []) as ChurchRow[]).map((c) => ({
    id: c.id,
    name: c.name,
    is_main: Boolean(c.is_main),
  }));
  const churchMap = new Map(churches.map((c) => [c.id, c]));

  const rawVehicles = (vehiclesRes.data ?? []) as UtilityVehicle[];
  const vehicleMap = new Map(rawVehicles.map((v) => [v.id, v]));

  const vehicles: UtilityVehicle[] = rawVehicles.map((v) => {
    const church = v.assigned_church_id
      ? churchMap.get(v.assigned_church_id)
      : undefined;
    return {
      ...v,
      assigned_church_name: church?.name ?? null,
      assigned_church_is_main: church?.is_main ?? false,
    };
  });

  const rawReservations = (reservationsRes.data ?? []) as VehicleReservation[];
  const reviewerIds = new Set<string>();
  for (const r of rawReservations) {
    if (r.reviewed_by) reviewerIds.add(r.reviewed_by);
  }

  const reviewerMap = new Map<string, string>();
  if (reviewerIds.size > 0) {
    const { data: reviewersData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", Array.from(reviewerIds));

    for (const p of (reviewersData ?? []) as ProfileNameRow[]) {
      if (p.full_name) {
        reviewerMap.set(p.id, p.full_name);
      }
    }
  }

  const reservations: VehicleReservation[] = rawReservations.map((r) => {
    const vehicle = vehicleMap.get(r.vehicle_id);
    return {
      ...r,
      vehicle_name: vehicle?.name ?? "Unknown Vehicle",
      vehicle_plate_number: vehicle?.plate_number ?? null,
      reviewed_by_name: r.reviewed_by
        ? reviewerMap.get(r.reviewed_by) ?? null
        : null,
    };
  });

  const summary: CarSchedulingSummaryMetrics = {
    upcomingReservations: upcomingRes.count ?? 0,
    pendingReservations: pendingRes.count ?? 0,
    completedTrips: completedRes.count ?? 0,
    totalVehicles: vehicles.filter((v) => !v.is_archived).length,
  };

  return {
    vehicles,
    reservations,
    summary,
    churches,
  };
}
