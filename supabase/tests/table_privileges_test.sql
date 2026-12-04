-- Table privileges of the Data API roles (see
-- 20261204203000_explicit_table_grants.sql). The hosted project has no
-- default grants, so a table without explicit grants works locally but fails
-- in production with "permission denied for table".
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- authenticated: what the RLS policies allow, nothing more
select table_privs_are('public', 'profile', 'authenticated',
  array['SELECT', 'INSERT', 'UPDATE'], 'authenticated on profile');
select table_privs_are('public', 'trip', 'authenticated',
  array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'authenticated on trip');
select table_privs_are('public', 'trip_invite', 'authenticated',
  array['SELECT', 'DELETE'], 'authenticated on trip_invite');
select column_privs_are('public', 'trip_invite', 'trip_id', 'authenticated',
  array['SELECT', 'INSERT'], 'authenticated may only insert trip_id into trip_invite');
select column_privs_are('public', 'trip_invite', 'invite_id', 'authenticated',
  array['SELECT'], 'authenticated may not pick invite_id');
select table_privs_are('public', 'guest_trip', 'authenticated',
  array['SELECT', 'DELETE'], 'authenticated on guest_trip');
select table_privs_are('public', 'shopping_list_item', 'authenticated',
  array['SELECT'], 'authenticated on shopping_list_item');
select table_privs_are('public', 'shopping_list_history', 'authenticated',
  array['SELECT'], 'authenticated on shopping_list_history');

-- anon: read only (RLS gives them no rows)
select table_privs_are('public', t, 'anon', array['SELECT'], 'anon on ' || t)
from unnest(array[
  'profile', 'trip', 'trip_invite', 'guest_trip',
  'shopping_list_item', 'shopping_list_history'
]) as t;

-- service_role: everything
select table_privs_are('public', t, 'service_role',
  array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'],
  'service_role on ' || t)
from unnest(array[
  'profile', 'trip', 'trip_invite', 'guest_trip',
  'shopping_list_item', 'shopping_list_history'
]) as t;

-- Functions that only worked through the default grants
select function_privs_are('public', 'current_profile_id', array[]::text[], 'anon',
  array['EXECUTE'], 'anon can execute current_profile_id');

select * from finish();
rollback;
