"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  MapPin,
  Package,
  Plus,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ResponsiveDatePicker } from "@/components/calendar/calendar-date-time-pickers";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UtilitiesSubnav } from "@/components/utilities/utilities-subnav";
import {
  archiveInventoryItemAction,
  borrowInventoryItemAction,
  fetchInventoryWorkspaceAction,
  returnInventoryItemAction,
  saveInventoryItemAction,
} from "@/app/(dashboard)/utilities/actions";
import { queryKeys } from "@/lib/queries/keys";
import { cn } from "@/lib/utils";
import type {
  InventoryBorrowing,
  InventoryCondition,
  InventoryItem,
  InventoryWorkspaceData,
} from "@/types/utilities";

const INVENTORY_CATEGORIES = [
  "Chairs",
  "Electric Fans",
  "Printers",
  "Tables",
  "Sound Equipment",
  "Other Items",
] as const;

const INVENTORY_CONDITIONS: InventoryCondition[] = [
  "Good",
  "Fair",
  "Needs Repair",
  "Damaged",
  "Retired",
];

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getDefaultReturnIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function conditionBadgeClass(condition: InventoryCondition): string {
  switch (condition) {
    case "Good":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
    case "Fair":
      return "border-sky-500/30 bg-sky-500/10 text-sky-400";
    case "Needs Repair":
      return "border-amber-500/30 bg-amber-500/10 text-amber-400";
    case "Damaged":
    case "Retired":
      return "border-rose-500/30 bg-rose-500/10 text-rose-400";
  }
}

function borrowingStatusBadgeClass(status: InventoryBorrowing["status"]): string {
  switch (status) {
    case "Borrowed":
      return "border-sky-500/30 bg-sky-500/10 text-sky-400";
    case "Partially Returned":
      return "border-amber-500/30 bg-amber-500/10 text-amber-400";
    case "Overdue":
      return "border-rose-500/30 bg-rose-500/10 text-rose-400";
    case "Returned":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
  }
}

interface InventoryWorkspaceProps {
  initialData: InventoryWorkspaceData;
  scopeKey: string;
  canManageInventory: boolean;
  canManageLogs: boolean;
  currentUserName: string;
}

export function InventoryWorkspace({
  initialData,
  scopeKey,
  canManageInventory,
  canManageLogs,
  currentUserName,
}: InventoryWorkspaceProps) {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: queryKeys.utilities.inventory(scopeKey),
    queryFn: async () => {
      const res = await fetchInventoryWorkspaceAction();
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load inventory.");
      }
      return res.data;
    },
    initialData,
    staleTime: 60_000,
  });

  const [searchQuery, setSearchQuery] = React.useState("");
  const deferredSearchQuery = React.useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [churchFilter, setChurchFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("active");

  // Drawer & Dialog States
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(
    null
  );
  const [itemDialogOpen, setItemDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<InventoryItem | null>(
    null
  );
  const [borrowItem, setBorrowItem] = React.useState<InventoryItem | null>(
    null
  );
  const [returnBorrowing, setReturnBorrowing] =
    React.useState<InventoryBorrowing | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  // Item Form State
  const [itemName, setItemName] = React.useState("");
  const [itemCategory, setItemCategory] = React.useState<string>("Chairs");
  const [itemDescription, setItemDescription] = React.useState("");
  const [itemTotalQty, setItemTotalQty] = React.useState("1");
  const [itemCondition, setItemCondition] =
    React.useState<InventoryCondition>("Good");
  const [itemLocation, setItemLocation] = React.useState("");
  const [itemChurchId, setItemChurchId] = React.useState<string>("none");
  const [itemRemarks, setItemRemarks] = React.useState("");

  // Borrow Form State
  const [borrowQty, setBorrowQty] = React.useState("1");
  const [borrowerName, setBorrowerName] = React.useState("");
  const [borrowerContact, setBorrowerContact] = React.useState("");
  const [borrowDate, setBorrowDate] = React.useState(getTodayIso);
  const [expectedReturnDate, setExpectedReturnDate] = React.useState(
    getDefaultReturnIso
  );
  const [borrowRemarks, setBorrowRemarks] = React.useState("");

  // Return Form State
  const [goodReturnedQty, setGoodReturnedQty] = React.useState("1");
  const [damagedQty, setDamagedQty] = React.useState("0");
  const [missingQty, setMissingQty] = React.useState("0");
  const [returnCondition, setReturnCondition] = React.useState("Good");
  const [returnRemarks, setReturnRemarks] = React.useState("");

  const invalidateInventory = React.useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.utilities.inventory(scopeKey),
    });
  }, [queryClient, scopeKey]);

  const selectedItem = React.useMemo(
    () => data.items.find((i) => i.id === selectedItemId) ?? null,
    [data.items, selectedItemId]
  );

  const selectedItemBorrowings = React.useMemo(() => {
    if (!selectedItemId) return [];
    return data.borrowings.filter((b) => b.item_id === selectedItemId);
  }, [data.borrowings, selectedItemId]);

  const filteredItems = React.useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (statusFilter === "archived" && !item.is_archived) return false;
      if (statusFilter !== "archived" && item.is_archived) return false;

      if (statusFilter === "available" && item.available_quantity <= 0)
        return false;
      if (statusFilter === "borrowed" && (item.active_borrowed_quantity ?? 0) <= 0)
        return false;
      if (statusFilter === "overdue" && (item.overdue_count ?? 0) <= 0)
        return false;

      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (
        churchFilter !== "all" &&
        (item.satellite_church_id ?? "none") !== churchFilter
      ) {
        return false;
      }

      if (q) {
        const hay = [
          item.name,
          item.category,
          item.description ?? "",
          item.storage_location ?? "",
          item.satellite_church_name ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [data.items, deferredSearchQuery, categoryFilter, churchFilter, statusFilter]);

  const openAddItemDialog = () => {
    setEditingItem(null);
    setItemName("");
    setItemCategory("Chairs");
    setItemDescription("");
    setItemTotalQty("1");
    setItemCondition("Good");
    setItemLocation("");
    setItemChurchId(data.churches[0]?.id ?? "none");
    setItemRemarks("");
    setItemDialogOpen(true);
  };

  const openEditItemDialog = (item: InventoryItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemDescription(item.description ?? "");
    setItemTotalQty(String(item.total_quantity));
    setItemCondition(item.condition);
    setItemLocation(item.storage_location ?? "");
    setItemChurchId(item.satellite_church_id ?? "none");
    setItemRemarks(item.remarks ?? "");
    setItemDialogOpen(true);
  };

  const openBorrowDialog = (item: InventoryItem) => {
    setBorrowItem(item);
    setBorrowQty("1");
    setBorrowerName(currentUserName || "");
    setBorrowerContact("");
    setBorrowDate(getTodayIso());
    setExpectedReturnDate(getDefaultReturnIso());
    setBorrowRemarks("");
  };

  const openReturnDialog = (borrowing: InventoryBorrowing) => {
    const remaining = Math.max(
      0,
      borrowing.quantity -
        (borrowing.returned_quantity +
          borrowing.damaged_quantity +
          borrowing.missing_quantity)
    );
    setReturnBorrowing(borrowing);
    setGoodReturnedQty(String(remaining));
    setDamagedQty("0");
    setMissingQty("0");
    setReturnCondition("Good");
    setReturnRemarks("");
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number.parseInt(itemTotalQty, 10);
    if (Number.isNaN(qty) || qty < 0) {
      toast.error("Please enter a valid total quantity.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await saveInventoryItemAction({
        id: editingItem?.id,
        name: itemName,
        category: itemCategory,
        description: itemDescription || null,
        total_quantity: qty,
        condition: itemCondition,
        storage_location: itemLocation || null,
        satellite_church_id: itemChurchId === "none" ? null : itemChurchId,
        remarks: itemRemarks || null,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to save item.");
        return;
      }

      toast.success(
        editingItem ? "Equipment updated." : "Equipment added to inventory."
      );
      setItemDialogOpen(false);
      await invalidateInventory();
    } finally {
      setIsSaving(false);
    }
  };

  const handleArchiveToggle = async (item: InventoryItem) => {
    setIsSaving(true);
    try {
      const res = await archiveInventoryItemAction(item.id, !item.is_archived);
      if (!res.success) {
        toast.error(res.error ?? "Failed to update archive status.");
        return;
      }
      toast.success(
        item.is_archived ? "Equipment restored." : "Equipment archived."
      );
      if (selectedItemId === item.id && !item.is_archived) {
        setSelectedItemId(null);
      }
      await invalidateInventory();
    } finally {
      setIsSaving(false);
    }
  };

  const handleBorrowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!borrowItem) return;

    const qty = Number.parseInt(borrowQty, 10);
    if (Number.isNaN(qty) || qty <= 0) {
      toast.error("Quantity must be greater than zero.");
      return;
    }
    if (qty > borrowItem.available_quantity) {
      toast.error(
        `Cannot borrow more than available quantity (${borrowItem.available_quantity}).`
      );
      return;
    }

    setIsSaving(true);
    try {
      const res = await borrowInventoryItemAction({
        item_id: borrowItem.id,
        quantity: qty,
        borrower_name: borrowerName,
        borrower_contact: borrowerContact || null,
        borrow_date: borrowDate,
        expected_return_date: expectedReturnDate,
        remarks: borrowRemarks || null,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to borrow equipment.");
        return;
      }

      toast.success(`Borrowed ${qty} × ${borrowItem.name}.`);
      setBorrowItem(null);
      await invalidateInventory();
    } finally {
      setIsSaving(false);
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnBorrowing) return;

    const good = Number.parseInt(goodReturnedQty, 10) || 0;
    const damaged = Number.parseInt(damagedQty, 10) || 0;
    const missing = Number.parseInt(missingQty, 10) || 0;
    const remaining = Math.max(
      0,
      returnBorrowing.quantity -
        (returnBorrowing.returned_quantity +
          returnBorrowing.damaged_quantity +
          returnBorrowing.missing_quantity)
    );

    if (good < 0 || damaged < 0 || missing < 0 || good + damaged + missing <= 0) {
      toast.error("Enter at least one returned, damaged, or missing unit.");
      return;
    }
    if (good + damaged + missing > remaining) {
      toast.error(
        `Total accounted (${good + damaged + missing}) exceeds remaining (${remaining}).`
      );
      return;
    }

    setIsSaving(true);
    try {
      const res = await returnInventoryItemAction({
        borrowing_id: returnBorrowing.id,
        good_returned: good,
        damaged,
        missing,
        return_condition: returnCondition || null,
        remarks: returnRemarks || null,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to record return.");
        return;
      }

      toast.success("Equipment return recorded.");
      setReturnBorrowing(null);
      await invalidateInventory();
    } finally {
      setIsSaving(false);
    }
  };

  const remainingToReturn = returnBorrowing
    ? Math.max(
        0,
        returnBorrowing.quantity -
          (returnBorrowing.returned_quantity +
            returnBorrowing.damaged_quantity +
            returnBorrowing.missing_quantity)
      )
    : 0;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-8">
      <UtilitiesSubnav />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Equipment Inventory
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Track church equipment stock, borrowing logs, partial returns, and
            overdue items.
          </p>
        </div>
        {canManageInventory && (
          <Button onClick={openAddItemDialog} className="gap-2 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Add Equipment
          </Button>
        )}
      </div>

      {/* Compact Summary Bar */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Package className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              Total Equipment
            </p>
            <p className="text-base font-bold leading-tight">
              {data.summary.totalEquipmentCount}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({data.summary.totalUnits} units)
              </span>
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              Available Units
            </p>
            <p className="text-base font-bold leading-tight">
              {data.summary.availableUnits}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
            <ArrowUpRight className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              Borrowed Units
            </p>
            <p className="text-base font-bold leading-tight">
              {data.summary.borrowedUnits}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 border-border/60 bg-card/80 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-400">
            <Clock className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              Overdue Loans
            </p>
            <p className="text-base font-bold leading-tight">
              {data.summary.overdueBorrowings}
            </p>
          </div>
        </Card>

        <Card className="col-span-2 flex items-center gap-3 border-border/60 bg-card/80 p-3 sm:col-span-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              Damaged / Missing
            </p>
            <p className="text-base font-bold leading-tight">
              {data.summary.damagedOrMissingUnits}
            </p>
          </div>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card className="border-border/60 bg-card/80 p-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search equipment, location, or church..."
              className="h-9 pl-9 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:items-center">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="h-9 w-full text-xs lg:w-40">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {INVENTORY_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={churchFilter} onValueChange={setChurchFilter}>
              <SelectTrigger className="h-9 w-full text-xs lg:w-44">
                <SelectValue placeholder="Church" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Churches</SelectItem>
                {data.churches.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="col-span-2 h-9 w-full text-xs sm:col-span-1 lg:w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active Items</SelectItem>
                <SelectItem value="available">Available Only</SelectItem>
                <SelectItem value="borrowed">With Active Loans</SelectItem>
                <SelectItem value="overdue">Overdue Loans</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Desktop Table */}
      <Card className="hidden overflow-hidden border-border/60 bg-card/80 md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Equipment</TableHead>
              <TableHead>Church &amp; Storage</TableHead>
              <TableHead className="text-center">Available / Total</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Borrowing Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-28 text-center text-sm text-muted-foreground"
                >
                  No equipment items match your filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => (
                <TableRow
                  key={item.id}
                  onClick={() => setSelectedItemId(item.id)}
                  className="cursor-pointer transition-colors hover:bg-muted/40"
                >
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">
                        {item.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.category}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span>{item.satellite_church_name ?? "Unassigned"}</span>
                        {item.satellite_church_is_main && <MainChurchBadge />}
                      </div>
                      {item.storage_location && (
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {item.storage_location}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold",
                        item.available_quantity > 0
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-rose-500/10 text-rose-400"
                      )}
                    >
                      {item.available_quantity} / {item.total_quantity}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn("text-[11px]", conditionBadgeClass(item.condition))}
                    >
                      {item.condition}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(item.active_borrowed_quantity ?? 0) > 0 ? (
                        <Badge
                          variant="outline"
                          className="border-sky-500/30 bg-sky-500/10 text-[11px] text-sky-400"
                        >
                          {item.active_borrowed_quantity} borrowed
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">All in stock</span>
                      )}
                      {(item.overdue_count ?? 0) > 0 && (
                        <Badge
                          variant="outline"
                          className="border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-400"
                        >
                          {item.overdue_count} overdue
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      {!item.is_archived && item.available_quantity > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() => openBorrowDialog(item)}
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          Borrow
                        </Button>
                      )}
                      {canManageInventory && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => openEditItemDialog(item)}
                          title="Edit Equipment"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Mobile Cards */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {filteredItems.length === 0 ? (
          <Card className="border-border/60 bg-card/80 p-6 text-center text-sm text-muted-foreground">
            No equipment items match your filters.
          </Card>
        ) : (
          filteredItems.map((item) => (
            <Card
              key={item.id}
              onClick={() => setSelectedItemId(item.id)}
              className="cursor-pointer border-border/60 bg-card/80 p-3.5 transition-colors active:bg-muted/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold">
                      {item.name}
                    </h3>
                    {(item.overdue_count ?? 0) > 0 && (
                      <Badge
                        variant="outline"
                        className="border-rose-500/30 bg-rose-500/10 px-1.5 py-0 text-[10px] text-rose-400"
                      >
                        Overdue
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.category}
                    {item.satellite_church_name
                      ? ` • ${item.satellite_church_name}`
                      : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold",
                    item.available_quantity > 0
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "bg-rose-500/10 text-rose-400"
                  )}
                >
                  {item.available_quantity} / {item.total_quantity}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <Badge
                  variant="outline"
                  className={cn("text-[10px]", conditionBadgeClass(item.condition))}
                >
                  {item.condition}
                </Badge>
                <div
                  className="flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!item.is_archived && item.available_quantity > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2.5 text-xs"
                      onClick={() => openBorrowDialog(item)}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Borrow
                    </Button>
                  )}
                  {canManageInventory && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => openEditItemDialog(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Item Details Drawer (Desktop right-side drawer / Mobile bottom sheet) */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setSelectedItemId(null)}
            aria-hidden="true"
          />
          <div className="themed-scrollbar relative z-10 flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-2xl border-t border-border bg-card shadow-2xl md:h-full md:max-h-none md:max-w-lg md:rounded-none md:border-l md:border-t-0">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card/95 px-5 py-4 backdrop-blur">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Box className="h-4 w-4 shrink-0 text-primary" />
                  <h2 className="truncate text-base font-bold">
                    {selectedItem.name}
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {selectedItem.category} •{" "}
                  {selectedItem.satellite_church_name ?? "No church assigned"}
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0"
                onClick={() => setSelectedItemId(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-col gap-5 p-5">
              {/* Stock & Condition Summary */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Available</p>
                  <p className="text-lg font-bold text-emerald-400">
                    {selectedItem.available_quantity}
                  </p>
                </div>
                <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Total</p>
                  <p className="text-lg font-bold">
                    {selectedItem.total_quantity}
                  </p>
                </div>
                <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Condition</p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 text-[10px]",
                      conditionBadgeClass(selectedItem.condition)
                    )}
                  >
                    {selectedItem.condition}
                  </Badge>
                </div>
              </div>

              {/* Specs */}
              <div className="space-y-2 text-xs">
                {selectedItem.storage_location && (
                  <div className="flex items-center justify-between border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground">Storage Location</span>
                    <span className="font-medium">
                      {selectedItem.storage_location}
                    </span>
                  </div>
                )}
                {selectedItem.description && (
                  <div className="space-y-1 border-b border-border/40 pb-2">
                    <span className="text-muted-foreground">Description</span>
                    <p className="text-foreground">{selectedItem.description}</p>
                  </div>
                )}
                {selectedItem.remarks && (
                  <div className="space-y-1 border-b border-border/40 pb-2">
                    <span className="text-muted-foreground">Remarks</span>
                    <p className="text-foreground">{selectedItem.remarks}</p>
                  </div>
                )}
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2">
                {!selectedItem.is_archived &&
                  selectedItem.available_quantity > 0 && (
                    <Button
                      size="sm"
                      onClick={() => openBorrowDialog(selectedItem)}
                      className="gap-1.5"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Borrow Equipment
                    </Button>
                  )}
                {canManageInventory && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditItemDialog(selectedItem)}
                      className="gap-1.5"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => handleArchiveToggle(selectedItem)}
                      className="gap-1.5"
                    >
                      {selectedItem.is_archived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </Button>
                  </>
                )}
              </div>

              {/* Borrowing History */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">Borrowing History</h3>
                </div>

                {selectedItemBorrowings.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground">
                    No borrowing records yet for this item.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedItemBorrowings.map((b) => {
                      const accounted =
                        b.returned_quantity +
                        b.damaged_quantity +
                        b.missing_quantity;
                      const remaining = Math.max(0, b.quantity - accounted);
                      return (
                        <div
                          key={b.id}
                          className="rounded-lg border border-border/60 bg-muted/20 p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-foreground">
                                {b.borrower_name}{" "}
                                <span className="font-normal text-muted-foreground">
                                  ({b.quantity} borrowed)
                                </span>
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                Borrowed: {b.borrow_date} • Due:{" "}
                                {b.expected_return_date}
                              </p>
                            </div>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px]",
                                borrowingStatusBadgeClass(b.status)
                              )}
                            >
                              {b.status}
                            </Badge>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                            <span>Returned: {b.returned_quantity}</span>
                            {b.damaged_quantity > 0 && (
                              <span className="text-amber-400">
                                Damaged: {b.damaged_quantity}
                              </span>
                            )}
                            {b.missing_quantity > 0 && (
                              <span className="text-rose-400">
                                Missing: {b.missing_quantity}
                              </span>
                            )}
                            {remaining > 0 && (
                              <span className="font-medium text-foreground">
                                Remaining: {remaining}
                              </span>
                            )}
                          </div>

                          {b.remarks && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              Note: {b.remarks}
                            </p>
                          )}

                          {remaining > 0 && canManageLogs && (
                            <div className="mt-2.5 flex justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 px-2.5 text-xs"
                                onClick={() => openReturnDialog(b)}
                              >
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                                Record Return
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Dialog */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent className="themed-scrollbar max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? "Edit Equipment" : "Add Equipment"}
            </DialogTitle>
            <DialogDescription>
              {editingItem
                ? "Update equipment details, stock count, or storage location."
                : "Register new church equipment in the inventory."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveItem} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="inv-name">Item Name</Label>
                <Input
                  id="inv-name"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Monoblock Chairs"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={itemCategory} onValueChange={setItemCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVENTORY_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inv-qty">Total Quantity</Label>
                <Input
                  id="inv-qty"
                  type="number"
                  min={0}
                  required
                  value={itemTotalQty}
                  onChange={(e) => setItemTotalQty(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Condition</Label>
                <Select
                  value={itemCondition}
                  onValueChange={(v) =>
                    setItemCondition(v as InventoryCondition)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVENTORY_CONDITIONS.map((cond) => (
                      <SelectItem key={cond} value={cond}>
                        {cond}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Satellite Church</Label>
                <Select value={itemChurchId} onValueChange={setItemChurchId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {data.churches.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="inv-location">Storage Location</Label>
                <Input
                  id="inv-location"
                  value={itemLocation}
                  onChange={(e) => setItemLocation(e.target.value)}
                  placeholder="e.g., Main Hall Stockroom"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="inv-desc">Description</Label>
                <Input
                  id="inv-desc"
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder="Optional details..."
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="inv-remarks">Remarks</Label>
                <Input
                  id="inv-remarks"
                  value={itemRemarks}
                  onChange={(e) => setItemRemarks(e.target.value)}
                  placeholder="Optional notes..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setItemDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Saving..."
                  : editingItem
                    ? "Save Changes"
                    : "Add Equipment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Borrow Equipment Dialog */}
      <Dialog
        open={Boolean(borrowItem)}
        onOpenChange={(open) => !open && setBorrowItem(null)}
      >
        <DialogContent className="themed-scrollbar max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Borrow Equipment</DialogTitle>
            <DialogDescription>
              {borrowItem
                ? `${borrowItem.name} (${borrowItem.available_quantity} available)`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBorrowSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="borrow-qty">Quantity</Label>
                <Input
                  id="borrow-qty"
                  type="number"
                  min={1}
                  max={borrowItem?.available_quantity ?? 1}
                  required
                  value={borrowQty}
                  onChange={(e) => setBorrowQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="borrower-contact">Contact (Optional)</Label>
                <Input
                  id="borrower-contact"
                  value={borrowerContact}
                  onChange={(e) => setBorrowerContact(e.target.value)}
                  placeholder="Phone or ministry"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="borrower-name">Borrower Name</Label>
                <Input
                  id="borrower-name"
                  required
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder="Full name of borrower"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Borrow Date</Label>
                <ResponsiveDatePicker
                  value={borrowDate}
                  onChange={setBorrowDate}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Expected Return</Label>
                <ResponsiveDatePicker
                  value={expectedReturnDate}
                  onChange={setExpectedReturnDate}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="borrow-remarks">Remarks</Label>
                <Input
                  id="borrow-remarks"
                  value={borrowRemarks}
                  onChange={(e) => setBorrowRemarks(e.target.value)}
                  placeholder="Event or purpose..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBorrowItem(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Recording..." : "Confirm Borrow"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Return Equipment Dialog */}
      <Dialog
        open={Boolean(returnBorrowing)}
        onOpenChange={(open) => !open && setReturnBorrowing(null)}
      >
        <DialogContent className="themed-scrollbar max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Equipment Return</DialogTitle>
            <DialogDescription>
              {returnBorrowing
                ? `${returnBorrowing.borrower_name} • ${remainingToReturn} remaining to account for`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReturnSubmit} className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="ret-good">Good</Label>
                <Input
                  id="ret-good"
                  type="number"
                  min={0}
                  max={remainingToReturn}
                  value={goodReturnedQty}
                  onChange={(e) => setGoodReturnedQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ret-damaged">Damaged</Label>
                <Input
                  id="ret-damaged"
                  type="number"
                  min={0}
                  max={remainingToReturn}
                  value={damagedQty}
                  onChange={(e) => setDamagedQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ret-missing">Missing</Label>
                <Input
                  id="ret-missing"
                  type="number"
                  min={0}
                  max={remainingToReturn}
                  value={missingQty}
                  onChange={(e) => setMissingQty(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ret-cond">Return Condition</Label>
              <Input
                id="ret-cond"
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value)}
                placeholder="Good, Fair, Needs cleaning..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ret-remarks">Remarks</Label>
              <Input
                id="ret-remarks"
                value={returnRemarks}
                onChange={(e) => setReturnRemarks(e.target.value)}
                placeholder="Notes on damaged/missing items..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReturnBorrowing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save Return"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
