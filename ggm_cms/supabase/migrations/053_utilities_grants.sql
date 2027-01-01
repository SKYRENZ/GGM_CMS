-- GGM CMS - Utilities Module Table & Function Grants
-- Migration: 053_utilities_grants.sql
-- Fixes PostgreSQL "permission denied for table inventory_items" when tables are queried by authenticated users.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_items TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_borrowings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_returns TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.utility_vehicles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicle_reservations TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.utilities_user_has_any_role(TEXT[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.borrow_inventory_item(UUID, INTEGER, TEXT, TEXT, DATE, DATE, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.return_inventory_item(UUID, INTEGER, INTEGER, INTEGER, TEXT, TEXT, UUID) TO authenticated, service_role;
