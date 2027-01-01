"use server";

import { revalidatePath } from "next/cache";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  canApproveVehicleReservations,
  canManageUtilitiesInventory,
  canManageUtilitiesLogs,
  canManageUtilitiesVehicles,
  canSubmitUtilitiesRequest,
  canViewUtilities,
} from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getCarSchedulingWorkspaceData,
  getInventoryWorkspaceData,
} from "@/lib/supabase/utilities";
import type {
  CarSchedulingWorkspaceData,
  InventoryCondition,
  InventoryWorkspaceData,
  VehicleReservationStatus,
  VehicleStatus,
} from "@/types/utilities";

export interface ActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

export async function fetchInventoryWorkspaceAction(): Promise<
  ActionResult<InventoryWorkspaceData>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewUtilities(profile)) {
      return { success: false, error: "You do not have access to Utilities." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getInventoryWorkspaceData(supabase);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load inventory data.",
    };
  }
}

export interface SaveInventoryItemInput {
  id?: string;
  name: string;
  category: string;
  description?: string | null;
  total_quantity: number;
  condition: InventoryCondition;
  storage_location?: string | null;
  satellite_church_id?: string | null;
  remarks?: string | null;
}

export async function saveInventoryItemAction(
  input: SaveInventoryItemInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageUtilitiesInventory(profile)) {
      return {
        success: false,
        error: "Only Admin or Pastor can add or edit inventory equipment.",
      };
    }

    const name = input.name.trim();
    if (!name) {
      return { success: false, error: "Item name is required." };
    }
    if (!Number.isInteger(input.total_quantity) || input.total_quantity < 0) {
      return {
        success: false,
        error: "Total quantity must be a non-negative whole number.",
      };
    }

    const supabase = await createServerSupabaseClient();

    if (input.id) {
      const { data: existing, error: fetchErr } = await supabase
        .from("inventory_items")
        .select("id, total_quantity, available_quantity")
        .eq("id", input.id)
        .single();

      if (fetchErr || !existing) {
        return { success: false, error: "Inventory item not found." };
      }

      const currentlyOut = Math.max(
        0,
        existing.total_quantity - existing.available_quantity
      );
      if (input.total_quantity < currentlyOut) {
        return {
          success: false,
          error: `Total quantity cannot be less than currently borrowed/unreturned units (${currentlyOut}).`,
        };
      }

      const nextAvailable = input.total_quantity - currentlyOut;

      const { error: updateErr } = await supabase
        .from("inventory_items")
        .update({
          name,
          category: input.category.trim() || "Other Items",
          description: input.description?.trim() || null,
          total_quantity: input.total_quantity,
          available_quantity: nextAvailable,
          condition: input.condition,
          storage_location: input.storage_location?.trim() || null,
          satellite_church_id: input.satellite_church_id || null,
          remarks: input.remarks?.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.id);

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }
    } else {
      const { error: insertErr } = await supabase.from("inventory_items").insert({
        name,
        category: input.category.trim() || "Other Items",
        description: input.description?.trim() || null,
        total_quantity: input.total_quantity,
        available_quantity: input.total_quantity,
        condition: input.condition,
        storage_location: input.storage_location?.trim() || null,
        satellite_church_id: input.satellite_church_id || null,
        remarks: input.remarks?.trim() || null,
        created_by: profile.id,
      });

      if (insertErr) {
        return { success: false, error: insertErr.message };
      }
    }

    revalidatePath("/utilities/inventory");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save inventory item.",
    };
  }
}

export async function archiveInventoryItemAction(
  itemId: string,
  isArchived: boolean
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageUtilitiesInventory(profile)) {
      return {
        success: false,
        error: "Only Admin or Pastor can archive inventory items.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase
      .from("inventory_items")
      .update({
        is_archived: isArchived,
        updated_at: new Date().toISOString(),
      })
      .eq("id", itemId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/utilities/inventory");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to archive item.",
    };
  }
}

export interface BorrowInventoryItemInput {
  item_id: string;
  quantity: number;
  borrower_name: string;
  borrower_contact?: string | null;
  borrow_date: string;
  expected_return_date: string;
  remarks?: string | null;
}

export async function borrowInventoryItemAction(
  input: BorrowInventoryItemInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canSubmitUtilitiesRequest(profile)) {
      return {
        success: false,
        error: "You do not have permission to borrow equipment.",
      };
    }

    if (!input.borrower_name.trim()) {
      return { success: false, error: "Borrower name is required." };
    }
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      return { success: false, error: "Quantity must be greater than zero." };
    }
    if (!input.borrow_date || !input.expected_return_date) {
      return {
        success: false,
        error: "Borrow date and expected return date are required.",
      };
    }
    if (input.expected_return_date < input.borrow_date) {
      return {
        success: false,
        error: "Expected return date cannot be earlier than borrow date.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc("borrow_inventory_item", {
      p_item_id: input.item_id,
      p_quantity: input.quantity,
      p_borrower_name: input.borrower_name.trim(),
      p_borrower_contact: input.borrower_contact?.trim() || null,
      p_borrow_date: input.borrow_date,
      p_expected_return_date: input.expected_return_date,
      p_remarks: input.remarks?.trim() || null,
      p_recorded_by: profile.id,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/utilities/inventory");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to record borrowing.",
    };
  }
}

export interface ReturnInventoryItemInput {
  borrowing_id: string;
  good_returned: number;
  damaged: number;
  missing: number;
  return_condition?: string | null;
  remarks?: string | null;
}

export async function returnInventoryItemAction(
  input: ReturnInventoryItemInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageUtilitiesLogs(profile)) {
      return {
        success: false,
        error: "Only Admin, Pastor, or Secretary can record equipment returns.",
      };
    }

    const total = input.good_returned + input.damaged + input.missing;
    if (
      input.good_returned < 0 ||
      input.damaged < 0 ||
      input.missing < 0 ||
      total <= 0
    ) {
      return {
        success: false,
        error: "Specify at least one returned, damaged, or missing unit.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc("return_inventory_item", {
      p_borrowing_id: input.borrowing_id,
      p_good_returned: input.good_returned,
      p_damaged: input.damaged,
      p_missing: input.missing,
      p_return_condition: input.return_condition?.trim() || null,
      p_remarks: input.remarks?.trim() || null,
      p_recorded_by: profile.id,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/utilities/inventory");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to record return.",
    };
  }
}

export async function fetchCarSchedulingWorkspaceAction(
  year: number,
  month: number
): Promise<ActionResult<CarSchedulingWorkspaceData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewUtilities(profile)) {
      return { success: false, error: "You do not have access to Utilities." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getCarSchedulingWorkspaceData(supabase, year, month);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load car scheduling data.",
    };
  }
}

export interface SaveUtilityVehicleInput {
  id?: string;
  name: string;
  plate_number?: string | null;
  description?: string | null;
  status: VehicleStatus;
  assigned_church_id?: string | null;
}

export async function saveUtilityVehicleAction(
  input: SaveUtilityVehicleInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageUtilitiesVehicles(profile)) {
      return {
        success: false,
        error: "Only Admin or Pastor can manage utility vehicles.",
      };
    }

    const name = input.name.trim();
    if (!name) {
      return { success: false, error: "Vehicle name is required." };
    }

    const supabase = await createServerSupabaseClient();
    if (input.id) {
      const { error } = await supabase
        .from("utility_vehicles")
        .update({
          name,
          plate_number: input.plate_number?.trim() || null,
          description: input.description?.trim() || null,
          status: input.status,
          assigned_church_id: input.assigned_church_id || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.id);

      if (error) {
        return { success: false, error: error.message };
      }
    } else {
      const { error } = await supabase.from("utility_vehicles").insert({
        name,
        plate_number: input.plate_number?.trim() || null,
        description: input.description?.trim() || null,
        status: input.status,
        assigned_church_id: input.assigned_church_id || null,
        created_by: profile.id,
      });

      if (error) {
        return { success: false, error: error.message };
      }
    }

    revalidatePath("/utilities/car-scheduling");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save vehicle.",
    };
  }
}

export async function archiveUtilityVehicleAction(
  vehicleId: string,
  isArchived: boolean
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageUtilitiesVehicles(profile)) {
      return {
        success: false,
        error: "Only Admin or Pastor can archive vehicles.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase
      .from("utility_vehicles")
      .update({
        is_archived: isArchived,
        updated_at: new Date().toISOString(),
      })
      .eq("id", vehicleId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/utilities/car-scheduling");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to archive vehicle.",
    };
  }
}

export interface CreateVehicleReservationInput {
  vehicle_id: string;
  reservation_date: string;
  start_time: string;
  end_time: string;
  driver_name: string;
  requested_by_name: string;
  destination: string;
  purpose: string;
  passenger_count?: number | null;
  remarks?: string | null;
  auto_approve?: boolean;
}

export async function createVehicleReservationAction(
  input: CreateVehicleReservationInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canSubmitUtilitiesRequest(profile)) {
      return {
        success: false,
        error: "You do not have permission to request a vehicle.",
      };
    }

    if (
      !input.vehicle_id ||
      !input.reservation_date ||
      !input.start_time ||
      !input.end_time ||
      !input.driver_name.trim() ||
      !input.requested_by_name.trim() ||
      !input.destination.trim() ||
      !input.purpose.trim()
    ) {
      return {
        success: false,
        error: "Please fill in all required reservation fields.",
      };
    }

    if (input.end_time <= input.start_time) {
      return {
        success: false,
        error: "End time must be after start time.",
      };
    }

    if (
      input.passenger_count !== undefined &&
      input.passenger_count !== null &&
      (!Number.isInteger(input.passenger_count) || input.passenger_count <= 0)
    ) {
      return {
        success: false,
        error: "Passenger count must be a positive whole number.",
      };
    }

    const supabase = await createServerSupabaseClient();

    // Verify vehicle is available
    const { data: vehicle, error: vehicleErr } = await supabase
      .from("utility_vehicles")
      .select("id, name, status, is_archived")
      .eq("id", input.vehicle_id)
      .single();

    if (vehicleErr || !vehicle) {
      return { success: false, error: "Selected vehicle not found." };
    }
    if (vehicle.is_archived || vehicle.status !== "Available") {
      return {
        success: false,
        error: `${vehicle.name} is currently ${vehicle.is_archived ? "archived" : vehicle.status.toLowerCase()} and cannot be reserved.`,
      };
    }

    // Check overlapping Approved reservations
    const { data: conflicts, error: conflictErr } = await supabase
      .from("vehicle_reservations")
      .select("id, start_time, end_time, destination")
      .eq("vehicle_id", input.vehicle_id)
      .eq("reservation_date", input.reservation_date)
      .eq("status", "Approved")
      .lt("start_time", input.end_time)
      .gt("end_time", input.start_time);

    if (conflictErr) {
      return { success: false, error: conflictErr.message };
    }
    if (conflicts && conflicts.length > 0) {
      return {
        success: false,
        error: `${vehicle.name} already has an approved reservation overlapping this time slot.`,
      };
    }

    const canAutoApprove =
      Boolean(input.auto_approve) && canApproveVehicleReservations(profile);
    const status: VehicleReservationStatus = canAutoApprove
      ? "Approved"
      : "Pending";

    const { error: insertErr } = await supabase
      .from("vehicle_reservations")
      .insert({
        vehicle_id: input.vehicle_id,
        reservation_date: input.reservation_date,
        start_time: input.start_time,
        end_time: input.end_time,
        driver_name: input.driver_name.trim(),
        requested_by_name: input.requested_by_name.trim(),
        requested_by_profile_id: profile.id,
        destination: input.destination.trim(),
        purpose: input.purpose.trim(),
        passenger_count: input.passenger_count ?? null,
        remarks: input.remarks?.trim() || null,
        status,
        reviewed_by: canAutoApprove ? profile.id : null,
        reviewed_at: canAutoApprove ? new Date().toISOString() : null,
        created_by: profile.id,
      });

    if (insertErr) {
      return { success: false, error: insertErr.message };
    }

    revalidatePath("/utilities/car-scheduling");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create reservation.",
    };
  }
}

export interface UpdateReservationStatusInput {
  reservation_id: string;
  status: VehicleReservationStatus;
  cancellation_reason?: string | null;
}

export async function updateVehicleReservationStatusAction(
  input: UpdateReservationStatusInput
): Promise<ActionResult> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("vehicle_reservations")
      .select(
        "id, vehicle_id, reservation_date, start_time, end_time, status, created_by"
      )
      .eq("id", input.reservation_id)
      .single();

    if (fetchErr || !existing) {
      return { success: false, error: "Reservation not found." };
    }

    const isManager = canApproveVehicleReservations(profile);
    const isCreatorCancellingPending =
      input.status === "Cancelled" &&
      existing.created_by === profile.id &&
      existing.status === "Pending";

    if (!isManager && !isCreatorCancellingPending) {
      return {
        success: false,
        error: "You do not have permission to update this reservation.",
      };
    }

    if (input.status === "Cancelled" && !input.cancellation_reason?.trim()) {
      return {
        success: false,
        error: "Please provide a reason for cancelling this reservation.",
      };
    }

    if (input.status === "Approved") {
      const { data: conflicts, error: conflictErr } = await supabase
        .from("vehicle_reservations")
        .select("id")
        .eq("vehicle_id", existing.vehicle_id)
        .eq("reservation_date", existing.reservation_date)
        .eq("status", "Approved")
        .neq("id", existing.id)
        .lt("start_time", existing.end_time)
        .gt("end_time", existing.start_time);

      if (conflictErr) {
        return { success: false, error: conflictErr.message };
      }
      if (conflicts && conflicts.length > 0) {
        return {
          success: false,
          error:
            "Cannot approve: another approved reservation overlaps this time slot.",
        };
      }
    }

    const { error: updateErr } = await supabase
      .from("vehicle_reservations")
      .update({
        status: input.status,
        cancellation_reason:
          input.status === "Cancelled"
            ? input.cancellation_reason?.trim() || null
            : null,
        reviewed_by: isManager ? profile.id : null,
        reviewed_at: isManager ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.reservation_id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    revalidatePath("/utilities/car-scheduling");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update reservation status.",
    };
  }
}
