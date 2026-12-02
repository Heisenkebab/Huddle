-- KAN-98: only users the server created (app_metadata.created_by_server) may
-- create trips. Guests can't, also not after they added an email with
-- updateUser(), which makes them no longer anonymous.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Seed: one auth user + profile per case. The JWT claims below decide what the
-- policy sees; the auth.users rows only exist for the profile foreign key.
insert into auth.users (id, email)
values
  ('00000000-0000-0000-0000-00000000a101', 'server-user@huddle.test'),
  ('00000000-0000-0000-0000-00000000a102', 'other-user@huddle.test'),
  ('00000000-0000-0000-0000-00000000a103', null),
  ('00000000-0000-0000-0000-00000000a104', 'upgraded-guest@huddle.test');

insert into public.profile (id, user_id, name, color)
values
  ('00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-00000000a101', 'Server user', '#E0A526'),
  ('00000000-0000-0000-0000-00000000b102', '00000000-0000-0000-0000-00000000a102', 'Other user', '#E0A526'),
  ('00000000-0000-0000-0000-00000000b103', '00000000-0000-0000-0000-00000000a103', 'Guest', '#E0A526'),
  ('00000000-0000-0000-0000-00000000b104', '00000000-0000-0000-0000-00000000a104', 'Upgraded guest', '#E0A526');

-- Acts as the given user for the rest of the transaction, like a request with
-- their access token
create function pg_temp.act_as(p_user_id uuid, p_is_anonymous boolean, p_app_metadata jsonb)
returns void
language sql
as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_user_id,
    'role', 'authenticated',
    'is_anonymous', p_is_anonymous,
    'app_metadata', p_app_metadata
  )::text, true);
$$;

grant execute on function pg_temp.act_as(uuid, boolean, jsonb) to authenticated;
set local role authenticated;

-- Anonymous guest
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103', true, '{"provider": "anonymous"}');
select throws_ok(
  $$ insert into public.trip (owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000b103', 'Guest Trip', '2026-07-01', '2026-07-10') $$,
  '42501',
  null,
  'anonymous guest cannot create a trip'
);

-- Guest who added an email with updateUser(), or a user from
-- admin.createUser() without the flag: not anonymous, but no created_by_server
select pg_temp.act_as('00000000-0000-0000-0000-00000000a104', false, '{"provider": "email"}');
select throws_ok(
  $$ insert into public.trip (owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000b104', 'Upgraded Trip', '2026-07-01', '2026-07-10') $$,
  '42501',
  null,
  'non-anonymous user without created_by_server cannot create a trip'
);

-- created_by_server as a string isn't the flag
select pg_temp.act_as('00000000-0000-0000-0000-00000000a104', false, '{"created_by_server": "true"}');
select throws_ok(
  $$ insert into public.trip (owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000b104', 'String Flag Trip', '2026-07-01', '2026-07-10') $$,
  '42501',
  null,
  'created_by_server as the string "true" cannot create a trip'
);

-- Anonymous wins over the flag
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103', true, '{"created_by_server": true}');
select throws_ok(
  $$ insert into public.trip (owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000b103', 'Flagged Guest Trip', '2026-07-01', '2026-07-10') $$,
  '42501',
  null,
  'anonymous user with created_by_server cannot create a trip'
);

-- Server-created user
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101', false, '{"created_by_server": true}');
select throws_ok(
  $$ insert into public.trip (owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000b102', 'Someone Else''s Trip', '2026-07-01', '2026-07-10') $$,
  '42501',
  null,
  'server-created user cannot create a trip owned by someone else'
);

select lives_ok(
  $$ insert into public.trip (id, owner_id, name, start_date, end_date)
     values ('00000000-0000-0000-0000-00000000c101', '00000000-0000-0000-0000-00000000b101',
             'Server User Trip', '2026-07-01', '2026-07-10') $$,
  'server-created user can create their own trip'
);

-- lives_ok alone would also pass if nothing was written
select is(
  (select count(*) from public.trip where id = '00000000-0000-0000-0000-00000000c101'),
  1::bigint,
  'the trip was actually inserted'
);

select * from finish();
rollback;
