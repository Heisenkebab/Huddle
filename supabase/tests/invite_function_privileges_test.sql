-- Privileges of the invite functions: guests on the invite page (anon) and
-- signed-in users may call get_trip_details_from_invite_id, nobody else.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

-- Has no grants of its own, so it only gets what PUBLIC has
create role pgtap_no_grants nologin;

select function_privs_are(
  'public', 'get_trip_details_from_invite_id', array['uuid'], 'anon', array['EXECUTE'],
  'anon can execute get_trip_details_from_invite_id'
);

select function_privs_are(
  'public', 'get_trip_details_from_invite_id', array['uuid'], 'authenticated', array['EXECUTE'],
  'authenticated can execute get_trip_details_from_invite_id'
);

select function_privs_are(
  'public', 'get_trip_details_from_invite_id', array['uuid'], 'pgtap_no_grants', array[]::text[],
  'PUBLIC cannot execute get_trip_details_from_invite_id'
);

select * from finish();
rollback;
