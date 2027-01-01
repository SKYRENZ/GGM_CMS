export type InventoryCondition =
  | "Good"
  | "Fair"
  | "Needs Repair"
  | "Damaged"
  | "Retired";

export type InventoryBorrowingStatus =
  | "Borrowed"
  | "Partially Returned"
  | "Returned"
  | "Overdue";

export type VehicleStatus = "Available" | "Maintenance" | "Unavailable";

export type VehicleReservationStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Cancelled"
  | "Completed";

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  total_quantity: number;
  available_quantity: number;
  condition: InventoryCondition;
  storage_location: string | null;
  satellite_church_id: string | null;
  satellite_church_name?: string | null;
  satellite_church_is_main?: boolean;
  remarks: string | null;
  is_archived: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // Derived fields from borrowings/returns
  active_borrowed_quantity?: number;
  overdue_count?: number;
  damaged_or_missing_quantity?: number;
}

export interface InventoryReturn {
  id: string;
  borrowing_id: string;
  returned_quantity: number;
  damaged_quantity: number;
  missing_quantity: number;
  return_condition: string | null;
  remarks: string | null;
  returned_at: string;
  recorded_by: string | null;
  recorded_by_name?: string | null;
}

export interface InventoryBorrowing {
  id: string;
  item_id: string;
  item_name?: string;
  item_category?: string;
  quantity: number;
  returned_quantity: number;
  damaged_quantity: number;
  missing_quantity: number;
  borrower_name: string;
  borrower_contact: string | null;
  borrow_date: string;
  expected_return_date: string;
  actual_return_date: string | null;
  status: InventoryBorrowingStatus;
  remarks: string | null;
  recorded_by: string | null;
  recorded_by_name?: string | null;
  created_at: string;
  updated_at: string;
  returns?: InventoryReturn[];
}

export interface InventorySummaryMetrics {
  totalEquipmentCount: number;
  totalUnits: number;
  availableUnits: number;
  borrowedUnits: number;
  overdueBorrowings: number;
  damagedOrMissingUnits: number;
}

export interface InventoryWorkspaceData {
  items: InventoryItem[];
  borrowings: InventoryBorrowing[];
  summary: InventorySummaryMetrics;
  churches: Array<{
    id: string;
    name: string;
    is_main?: boolean;
  }>;
}

export interface UtilityVehicle {
  id: string;
  name: string;
  plate_number: string | null;
  description: string | null;
  status: VehicleStatus;
  assigned_church_id: string | null;
  assigned_church_name?: string | null;
  assigned_church_is_main?: boolean;
  is_archived: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleReservation {
  id: string;
  vehicle_id: string;
  vehicle_name?: string;
  vehicle_plate_number?: string | null;
  reservation_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm:ss or HH:mm
  end_time: string; // HH:mm:ss or HH:mm
  driver_name: string;
  requested_by_name: string;
  requested_by_profile_id: string | null;
  destination: string;
  purpose: string;
  passenger_count: number | null;
  remarks: string | null;
  status: VehicleReservationStatus;
  cancellation_reason: string | null;
  reviewed_by: string | null;
  reviewed_by_name?: string | null;
  reviewed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CarSchedulingSummaryMetrics {
  upcomingReservations: number;
  pendingReservations: number;
  completedTrips: number;
  totalVehicles: number;
}

export interface CarSchedulingWorkspaceData {
  vehicles: UtilityVehicle[];
  reservations: VehicleReservation[];
  summary: CarSchedulingSummaryMetrics;
  churches: Array<{
    id: string;
    name: string;
    is_main?: boolean;
  }>;
}
