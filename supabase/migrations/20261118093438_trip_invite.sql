ALTER TABLE public.trip_invite ADD COLUMN revoked_at timestamptz;

-- trip_id lets the invite page send members straight to their trip. Only
-- members get it: a non-member only learns the trip id by joining (join_trip
-- returns it).
CREATE OR REPLACE FUNCTION public.get_trip_details_from_invite_id(
  p_invite_id uuid
)
RETURNS TABLE(
  name text,
  start_date date,
  end_date date,
  owner_name text,
  members jsonb,
  trip_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH invited_trip AS (
    SELECT t.*
    FROM public.trip_invite ti
    JOIN public.trip t ON t.id = ti.trip_id
    WHERE ti.invite_id = p_invite_id
      AND ti.ending_at > now()
      AND ti.revoked_at IS NULL
  ),
  member AS (
    SELECT p.id, p.name, p.color
    FROM invited_trip t
    JOIN public.profile p ON p.id = t.owner_id       -- owner is a member
    UNION
    SELECT p.id, p.name, p.color
    FROM invited_trip t
    JOIN public.guest_trip gt ON gt.trip_id = t.id
    JOIN public.profile p     ON p.id = gt.profile_id
  )
  SELECT
    t.name,
    t.start_date,
    t.end_date,
    owner.name AS owner_name,
    (SELECT jsonb_agg(to_jsonb(m) ORDER BY m.name) FROM member m) AS members,
    -- NULL for anon too: current_profile_id() is NULL without a session
    CASE WHEN public.is_trip_member(t.id) THEN t.id END AS trip_id
  FROM invited_trip t
  JOIN public.profile owner ON owner.id = t.owner_id;
$$;

REVOKE EXECUTE ON FUNCTION public.get_trip_details_from_invite_id(uuid)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_trip_details_from_invite_id(uuid)
  TO anon, authenticated;

-- Joins the current user to the trip behind an invite link and returns its id.
-- SECURITY DEFINER because the joiner can't read trip_invite yet and
-- guest_trip has no insert policy (see 20261014000000_trips.sql).
CREATE OR REPLACE FUNCTION public.join_trip(
  p_invite_id uuid,
  p_name text,
  p_color text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id    uuid := auth.uid();
  v_trip_id    uuid;
  v_owner_id   uuid;
  v_profile_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501', HINT = 'not_authenticated';
  END IF;

  SELECT t.id, t.owner_id
  INTO v_trip_id, v_owner_id
  FROM public.trip_invite ti
  JOIN public.trip t ON t.id = ti.trip_id
  WHERE ti.invite_id = p_invite_id
    AND ti.ending_at > now()
    AND ti.revoked_at IS NULL;

  IF v_trip_id IS NULL THEN
    RAISE EXCEPTION 'invite not found or expired' USING ERRCODE = 'P0002', HINT = 'invite_invalid';
  END IF;

  -- Reuse an existing profile as is; name and color only apply to a new one.
  -- ON CONFLICT covers two joins racing to create the same profile.
  INSERT INTO public.profile (user_id, name, color)
  VALUES (v_user_id, trim(p_name), coalesce(p_color, '#E0A526'))
  ON CONFLICT (user_id) DO NOTHING;

  SELECT id INTO v_profile_id
  FROM public.profile
  WHERE user_id = v_user_id;

  -- The owner is already a member through trip.owner_id
  IF v_profile_id <> v_owner_id THEN
    INSERT INTO public.guest_trip (profile_id, trip_id)
    VALUES (v_profile_id, v_trip_id)
    ON CONFLICT (profile_id, trip_id) DO NOTHING;
  END IF;

  RETURN v_trip_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_trip(uuid, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_trip(uuid, text, text)
  TO authenticated;
