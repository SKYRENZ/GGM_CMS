-- GGM CMS - Utilities Module (Inventory & Car Scheduling)
-- Migration: 052_utilities_module.sql

-- 1. Role check helper supporting single-role, array roles, and normalized profile_roles
CREATE OR REPLACE FUNCTION public.utilities_user_has_any_role(role_names TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.approval_status = 'approved'
      AND p.status = 'Active'
      AND (
        p.role = ANY(role_names)
        OR COALESCE(p.roles, ARRAY[]::TEXT[]) && role_names
        OR EXISTS (
          SELECT 1
          FROM public.profile_roles pr
          JOIN public.roles r ON r.id = pr.role_id
          WHERE pr.profile_id = p.id
            AND r.name = ANY(role_names)
        )
      )
  );
$$;

-- 2. Inventory Items
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other Items',
  description TEXT,
  total_quantity INTEGER NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
  available_quantity INTEGER NOT NULL DEFAULT 0 CHECK (available_quantity >= 0 AND available_quantity <= total_quantity),
  condition TEXT NOT NULL DEFAULT 'Good' CHECK (condition IN ('Good', 'Fair', 'Needs Repair', 'Damaged', 'Retired')),
  storage_location TEXT,
  satellite_church_id UUID REFERENCES public.satellite_churches(id) ON DELETE SET NULL,
  remarks TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_archived ON public.inventory_items(is_archived, name);
CREATE INDEX IF NOT EXISTS idx_inventory_items_church ON public.inventory_items(satellite_church_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_category ON public.inventory_items(category);

-- 3. Inventory Borrowings
CREATE TABLE IF NOT EXISTS public.inventory_borrowings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  returned_quantity INTEGER NOT NULL DEFAULT 0 CHECK (returned_quantity >= 0),
  damaged_quantity INTEGER NOT NULL DEFAULT 0 CHECK (damaged_quantity >= 0),
  missing_quantity INTEGER NOT NULL DEFAULT 0 CHECK (missing_quantity >= 0),
  borrower_name TEXT NOT NULL,
  borrower_contact TEXT,
  borrow_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_return_date DATE NOT NULL,
  actual_return_date DATE,
  status TEXT NOT NULL DEFAULT 'Borrowed' CHECK (status IN ('Borrowed', 'Partially Returned', 'Returned', 'Overdue')),
  remarks TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT inventory_borrowings_accounted_check CHECK (
    returned_quantity + damaged_quantity + missing_quantity <= quantity
  )
);

CREATE INDEX IF NOT EXISTS idx_inventory_borrowings_item ON public.inventory_borrowings(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_borrowings_status ON public.inventory_borrowings(status, expected_return_date);

-- 4. Inventory Returns History
CREATE TABLE IF NOT EXISTS public.inventory_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  borrowing_id UUID NOT NULL REFERENCES public.inventory_borrowings(id) ON DELETE CASCADE,
  returned_quantity INTEGER NOT NULL DEFAULT 0 CHECK (returned_quantity >= 0),
  damaged_quantity INTEGER NOT NULL DEFAULT 0 CHECK (damaged_quantity >= 0),
  missing_quantity INTEGER NOT NULL DEFAULT 0 CHECK (missing_quantity >= 0),
  return_condition TEXT,
  remarks TEXT,
  returned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT inventory_returns_positive_check CHECK (
    returned_quantity + damaged_quantity + missing_quantity > 0
  )
);

CREATE INDEX IF NOT EXISTS idx_inventory_returns_borrowing ON public.inventory_returns(borrowing_id, returned_at DESC);

-- 5. Utility Vehicles
CREATE TABLE IF NOT EXISTS public.utility_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plate_number TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Maintenance', 'Unavailable')),
  assigned_church_id UUID REFERENCES public.satellite_churches(id) ON DELETE SET NULL,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_utility_vehicles_active ON public.utility_vehicles(is_archived, status, name);

-- Seed initial vehicle: Travis (idempotent)
INSERT INTO public.utility_vehicles (name, description, status)
SELECT 'Travis', 'Primary church utility vehicle', 'Available'
WHERE NOT EXISTS (
  SELECT 1 FROM public.utility_vehicles WHERE lower(name) = 'travis'
);

-- 6. Vehicle Reservations
CREATE TABLE IF NOT EXISTS public.vehicle_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES public.utility_vehicles(id) ON DELETE CASCADE,
  reservation_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  driver_name TEXT NOT NULL,
  requested_by_name TEXT NOT NULL,
  requested_by_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  destination TEXT NOT NULL,
  purpose TEXT NOT NULL,
  passenger_count INTEGER CHECK (passenger_count IS NULL OR passenger_count > 0),
  remarks TEXT,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Completed')),
  cancellation_reason TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT vehicle_reservations_time_check CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_reservations_range
  ON public.vehicle_reservations(reservation_date, vehicle_id, status);

-- 7. Trigger to prevent overlapping Approved reservations for the same vehicle
CREATE OR REPLACE FUNCTION public.check_vehicle_reservation_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'Approved' THEN
    IF EXISTS (
      SELECT 1
      FROM public.vehicle_reservations vr
      WHERE vr.vehicle_id = NEW.vehicle_id
        AND vr.reservation_date = NEW.reservation_date
        AND vr.status = 'Approved'
        AND vr.id <> NEW.id
        AND vr.start_time < NEW.end_time
        AND vr.end_time > NEW.start_time
    ) THEN
      RAISE EXCEPTION 'Vehicle already has an approved reservation overlapping this time slot.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_vehicle_reservation_overlap ON public.vehicle_reservations;
CREATE TRIGGER trg_check_vehicle_reservation_overlap
  BEFORE INSERT OR UPDATE ON public.vehicle_reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.check_vehicle_reservation_overlap();

-- 8. Atomic Borrow & Return RPCs
CREATE OR REPLACE FUNCTION public.borrow_inventory_item(
  p_item_id UUID,
  p_quantity INTEGER,
  p_borrower_name TEXT,
  p_borrower_contact TEXT,
  p_borrow_date DATE,
  p_expected_return_date DATE,
  p_remarks TEXT,
  p_recorded_by UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.inventory_items%ROWTYPE;
  v_borrowing_id UUID;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Borrow quantity must be greater than zero.';
  END IF;

  SELECT *
  INTO v_item
  FROM public.inventory_items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found.';
  END IF;

  IF v_item.is_archived THEN
    RAISE EXCEPTION 'Cannot borrow an archived inventory item.';
  END IF;

  IF v_item.available_quantity < p_quantity THEN
    RAISE EXCEPTION 'Insufficient available quantity (available: %, requested: %).', v_item.available_quantity, p_quantity;
  END IF;

  UPDATE public.inventory_items
  SET available_quantity = available_quantity - p_quantity,
      updated_at = now()
  WHERE id = p_item_id;

  INSERT INTO public.inventory_borrowings (
    item_id,
    quantity,
    borrower_name,
    borrower_contact,
    borrow_date,
    expected_return_date,
    status,
    remarks,
    recorded_by
  )
  VALUES (
    p_item_id,
    p_quantity,
    trim(p_borrower_name),
    NULLIF(trim(COALESCE(p_borrower_contact, '')), ''),
    COALESCE(p_borrow_date, CURRENT_DATE),
    p_expected_return_date,
    'Borrowed',
    NULLIF(trim(COALESCE(p_remarks, '')), ''),
    p_recorded_by
  )
  RETURNING id INTO v_borrowing_id;

  RETURN v_borrowing_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.return_inventory_item(
  p_borrowing_id UUID,
  p_good_returned INTEGER,
  p_damaged INTEGER,
  p_missing INTEGER,
  p_return_condition TEXT,
  p_remarks TEXT,
  p_recorded_by UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_borrowing public.inventory_borrowings%ROWTYPE;
  v_good INTEGER := COALESCE(p_good_returned, 0);
  v_damaged INTEGER := COALESCE(p_damaged, 0);
  v_missing INTEGER := COALESCE(p_missing, 0);
  v_total_this_return INTEGER;
  v_remaining INTEGER;
  v_new_returned INTEGER;
  v_new_damaged INTEGER;
  v_new_missing INTEGER;
  v_new_status TEXT;
BEGIN
  IF v_good < 0 OR v_damaged < 0 OR v_missing < 0 THEN
    RAISE EXCEPTION 'Return quantities cannot be negative.';
  END IF;

  v_total_this_return := v_good + v_damaged + v_missing;
  IF v_total_this_return <= 0 THEN
    RAISE EXCEPTION 'At least one returned, damaged, or missing unit must be specified.';
  END IF;

  SELECT *
  INTO v_borrowing
  FROM public.inventory_borrowings
  WHERE id = p_borrowing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Borrowing record not found.';
  END IF;

  v_remaining := v_borrowing.quantity - (v_borrowing.returned_quantity + v_borrowing.damaged_quantity + v_borrowing.missing_quantity);
  IF v_remaining <= 0 THEN
    RAISE EXCEPTION 'This borrowing record has already been fully returned.';
  END IF;

  IF v_total_this_return > v_remaining THEN
    RAISE EXCEPTION 'Return total (%) exceeds remaining borrowed quantity (%).', v_total_this_return, v_remaining;
  END IF;

  -- Lock item row and restore only good returned units to available_quantity
  IF v_good > 0 THEN
    UPDATE public.inventory_items
    SET available_quantity = LEAST(total_quantity, available_quantity + v_good),
        updated_at = now()
    WHERE id = v_borrowing.item_id;
  END IF;

  v_new_returned := v_borrowing.returned_quantity + v_good;
  v_new_damaged := v_borrowing.damaged_quantity + v_damaged;
  v_new_missing := v_borrowing.missing_quantity + v_missing;

  IF (v_new_returned + v_new_damaged + v_new_missing) >= v_borrowing.quantity THEN
    v_new_status := 'Returned';
  ELSE
    v_new_status := 'Partially Returned';
  END IF;

  UPDATE public.inventory_borrowings
  SET returned_quantity = v_new_returned,
      damaged_quantity = v_new_damaged,
      missing_quantity = v_new_missing,
      status = v_new_status,
      actual_return_date = CASE WHEN v_new_status = 'Returned' THEN CURRENT_DATE ELSE actual_return_date END,
      updated_at = now()
  WHERE id = p_borrowing_id;

  INSERT INTO public.inventory_returns (
    borrowing_id,
    returned_quantity,
    damaged_quantity,
    missing_quantity,
    return_condition,
    remarks,
    recorded_by
  )
  VALUES (
    p_borrowing_id,
    v_good,
    v_damaged,
    v_missing,
    NULLIF(trim(COALESCE(p_return_condition, '')), ''),
    NULLIF(trim(COALESCE(p_remarks, '')), ''),
    p_recorded_by
  );
END;
$$;

-- 9. Enable RLS & Policies
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_borrowings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.utility_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_reservations ENABLE ROW LEVEL SECURITY;

-- Inventory Items policies
DROP POLICY IF EXISTS "Approved users can view inventory items" ON public.inventory_items;
CREATE POLICY "Approved users can view inventory items"
  ON public.inventory_items FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Managers can manage inventory items" ON public.inventory_items;
CREATE POLICY "Managers can manage inventory items"
  ON public.inventory_items FOR ALL TO authenticated
  USING (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']))
  WITH CHECK (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']));

-- Inventory Borrowings policies
DROP POLICY IF EXISTS "Approved users can view inventory borrowings" ON public.inventory_borrowings;
CREATE POLICY "Approved users can view inventory borrowings"
  ON public.inventory_borrowings FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized users can create borrowings" ON public.inventory_borrowings;
CREATE POLICY "Authorized users can create borrowings"
  ON public.inventory_borrowings FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_user());

DROP POLICY IF EXISTS "Managers can update inventory borrowings" ON public.inventory_borrowings;
CREATE POLICY "Managers can update inventory borrowings"
  ON public.inventory_borrowings FOR UPDATE TO authenticated
  USING (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']))
  WITH CHECK (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']));

-- Inventory Returns policies
DROP POLICY IF EXISTS "Approved users can view inventory returns" ON public.inventory_returns;
CREATE POLICY "Approved users can view inventory returns"
  ON public.inventory_returns FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Managers can insert inventory returns" ON public.inventory_returns;
CREATE POLICY "Managers can insert inventory returns"
  ON public.inventory_returns FOR INSERT TO authenticated
  WITH CHECK (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']));

-- Utility Vehicles policies
DROP POLICY IF EXISTS "Approved users can view utility vehicles" ON public.utility_vehicles;
CREATE POLICY "Approved users can view utility vehicles"
  ON public.utility_vehicles FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admins and Pastors can manage utility vehicles" ON public.utility_vehicles;
CREATE POLICY "Admins and Pastors can manage utility vehicles"
  ON public.utility_vehicles FOR ALL TO authenticated
  USING (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']))
  WITH CHECK (public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary']));

-- Vehicle Reservations policies
DROP POLICY IF EXISTS "Approved users can view vehicle reservations" ON public.vehicle_reservations;
CREATE POLICY "Approved users can view vehicle reservations"
  ON public.vehicle_reservations FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Approved users can create vehicle reservations" ON public.vehicle_reservations;
CREATE POLICY "Approved users can create vehicle reservations"
  ON public.vehicle_reservations FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_user());

DROP POLICY IF EXISTS "Managers or creators can update vehicle reservations" ON public.vehicle_reservations;
CREATE POLICY "Managers or creators can update vehicle reservations"
  ON public.vehicle_reservations FOR UPDATE TO authenticated
  USING (
    public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary'])
    OR (created_by = auth.uid() AND status = 'Pending')
  )
  WITH CHECK (
    public.utilities_user_has_any_role(ARRAY['admin', 'pastor', 'secretary'])
    OR (created_by = auth.uid() AND status IN ('Pending', 'Cancelled'))
  );

DROP POLICY IF EXISTS "Admins and Pastors can delete vehicle reservations" ON public.vehicle_reservations;
CREATE POLICY "Admins and Pastors can delete vehicle reservations"
  ON public.vehicle_reservations FOR DELETE TO authenticated
  USING (public.utilities_user_has_any_role(ARRAY['admin', 'pastor']));

-- 10. Explicit Table & Function Grants for Supabase Roles
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_items TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_borrowings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_returns TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.utility_vehicles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicle_reservations TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.utilities_user_has_any_role(TEXT[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.borrow_inventory_item(UUID, INTEGER, TEXT, TEXT, DATE, DATE, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.return_inventory_item(UUID, INTEGER, INTEGER, INTEGER, TEXT, TEXT, UUID) TO authenticated, service_role;
