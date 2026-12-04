-- Accounts can only be created with a valid invite (anonymous guests) or by the
-- server (everyone else).

-- Called by Supabase Auth before it inserts into auth.users; returning an error
-- rejects the sign-up. Enabled in config.toml ([auth.hook.before_user_created]);
-- on a hosted project it has to be enabled under Authentication -> Hooks (see
-- the README for the steps and a check).
-- SECURITY DEFINER because supabase_auth_admin can't read trip_invite.
CREATE OR REPLACE FUNCTION public.before_user_created(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user      jsonb := event -> 'user';
  v_invite_id text  := v_user -> 'user_metadata' ->> 'invite_id';
  v_invite_uuid uuid;
BEGIN
  IF coalesce((v_user ->> 'is_anonymous')::boolean, false) THEN
    -- The client picks invite_id, so it may not be a uuid. Cast in its own
    -- step: inside the query, neither AND nor CASE stops the planner from
    -- constant-folding the cast and raising an error. NULL matches no invite.
    -- pg_input_is_valid needs Postgres 16+; on 15 the hook fails at sign-in.
    IF pg_catalog.pg_input_is_valid(v_invite_id, 'uuid') THEN
      v_invite_uuid := v_invite_id::uuid;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.trip_invite
      WHERE invite_id = v_invite_uuid
        AND ending_at > now()
        AND revoked_at IS NULL
    ) THEN
      RETURN '{}'::jsonb;
    END IF;

    -- Same key as the hint of join_trip; joinTrip() passes it on to the UI
    RETURN jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'invite_invalid'
    ));
  END IF;

  -- auth.admin.createUser() doesn't run this hook at all, so a server call
  -- without the flag still creates the user; is_created_by_server() then
  -- keeps them from creating trips. Only the secret key can set app_metadata.
  -- Never check user_metadata here: it is whatever the client passes as
  -- options.data.
  IF v_user -> 'app_metadata' -> 'created_by_server' = 'true'::jsonb THEN
    RETURN '{}'::jsonb;
  END IF;

  RETURN jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'signup_not_allowed'
  ));
END;
$$;

-- Through the API it would tell anyone whether an invite is valid
REVOKE EXECUTE ON FUNCTION public.before_user_created(jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.before_user_created(jsonb)
  TO supabase_auth_admin;

-- The hook doesn't run when a guest adds an email with updateUser(), which also
-- makes them no longer anonymous. So being a full user depends on the flag only
-- the server can set, not just on is_anonymous.
CREATE OR REPLACE FUNCTION public.is_created_by_server()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(
    auth.jwt() -> 'app_metadata' -> 'created_by_server' = 'true'::jsonb,
    false
  );
$$;

-- Like the other policy helpers: the policy only runs for authenticated, so
-- anon doesn't need it.
REVOKE EXECUTE ON FUNCTION public.is_created_by_server() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_created_by_server() TO authenticated;

-- Guests, upgraded or not, can only join trips
ALTER POLICY "users create trips they own"
  ON public.trip
  WITH CHECK (
    owner_id = public.current_profile_id()
    AND NOT public.is_anonymous_user()
    AND public.is_created_by_server()
  );
