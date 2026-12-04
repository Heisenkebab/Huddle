-- Explicit grants for the Data API roles. The hosted project has
-- auto_expose_new_tables off, so the default grants the earlier migrations
-- relied on don't exist there. Everything is revoked first so local and
-- hosted end up identical.
REVOKE ALL ON
  public.profile,
  public.trip,
  public.trip_invite,
  public.guest_trip,
  public.shopping_list_item,
  public.shopping_list_history
FROM PUBLIC, anon, authenticated, service_role;

-- Visitors without a session (anon) may only SELECT. No policy is for anon,
-- so they get no rows instead of an error (test/integration/rls.int.test.ts).
-- Anonymous *sign-ins* use the authenticated role.
GRANT SELECT ON
  public.profile,
  public.trip,
  public.trip_invite,
  public.guest_trip,
  public.shopping_list_item,
  public.shopping_list_history
TO anon;

-- No DELETE: the profile is deleted with the auth account (cascade)
GRANT SELECT, INSERT, UPDATE ON public.profile TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip TO authenticated;

-- Clients only pick the trip; invite_id and ending_at come from the defaults.
-- No UPDATE: regenerating the link is delete + insert.
GRANT SELECT, DELETE ON public.trip_invite TO authenticated;
GRANT INSERT (trip_id) ON public.trip_invite TO authenticated;

-- Guests are added by join_trip()
GRANT SELECT, DELETE ON public.guest_trip TO authenticated;

-- Read-only: all writes go through the RPCs. SELECT is also what Realtime
-- needs to deliver changes to members.
GRANT SELECT ON public.shopping_list_item, public.shopping_list_history
  TO authenticated;

-- Server-side admin client (tests, e2e, manual fixes); bypasses RLS
GRANT ALL ON
  public.profile,
  public.trip,
  public.trip_invite,
  public.guest_trip,
  public.shopping_list_item,
  public.shopping_list_history
TO service_role;

-- Functions -------------------------------------------------------------------
-- The RPCs and policy helpers with their own REVOKE/GRANT are fine. These had
-- none and only worked through the default grants.

-- lib/trip-access.ts uses its NULL to detect visitors who aren't signed in
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO anon, authenticated;

-- Used by the trip insert policy
GRANT EXECUTE ON FUNCTION public.is_anonymous_user() TO authenticated;

-- Shopping list page (SECURITY INVOKER, so RLS still applies)
GRANT EXECUTE ON FUNCTION public.get_all_active_shopping_list_items(uuid)
  TO authenticated;

-- Used by the shopping_list_history amount CHECK
GRANT EXECUTE ON FUNCTION
  public.is_valid_amount(public.unit, numeric),
  public.unit_group(public.unit),
  public.unit_factor(public.unit)
TO authenticated, service_role;
