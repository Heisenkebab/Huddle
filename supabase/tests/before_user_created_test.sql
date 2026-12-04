-- KAN-98: the before-user-created hook only lets through anonymous guests with a
-- valid invite and users the server created (app_metadata.created_by_server).
-- Calls the function directly; account-creation.int.test.ts checks that Supabase
-- Auth actually runs it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Seed: an owner with a trip and one valid, expired and revoked invite each.
-- Inserting into auth.users directly skips the hook.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000a001', 'hook-owner@huddle.test');

insert into public.profile (id, user_id, name, color)
values (
  '00000000-0000-0000-0000-00000000b001',
  '00000000-0000-0000-0000-00000000a001',
  'Owner',
  '#E0A526'
);

insert into public.trip (id, owner_id, name, start_date, end_date)
values (
  '00000000-0000-0000-0000-00000000c001',
  '00000000-0000-0000-0000-00000000b001',
  'Hook Test Trip',
  '2026-07-01',
  '2026-07-10'
);

insert into public.trip_invite (trip_id, invite_id, ending_at, revoked_at)
values
  -- valid
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d001',
   now() + interval '1 day', null),
  -- expired
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d002',
   now() - interval '1 day', null),
  -- revoked
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d003',
   now() + interval '1 day', now());

-- Builds the event Supabase Auth passes to the hook
create function pg_temp.event(p_user jsonb)
returns jsonb
language sql
as $$ select jsonb_build_object('user', p_user) $$;

create function pg_temp.anonymous_with_invite(p_invite_id text)
returns jsonb
language sql
as $$
  select pg_temp.event(jsonb_build_object(
    'is_anonymous', true,
    'user_metadata', jsonb_build_object('invite_id', p_invite_id)
  ))
$$;

-- Anonymous guests ------------------------------------------------------------

select is(
  public.before_user_created(pg_temp.event('{"is_anonymous": true}')) -> 'error' ->> 'message',
  'invite_invalid',
  'anonymous without invite_id is rejected'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite('not-a-uuid')) -> 'error' ->> 'message',
  'invite_invalid',
  'anonymous with an invite_id that is not a uuid is rejected without a cast error'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite(gen_random_uuid()::text)) -> 'error' ->> 'message',
  'invite_invalid',
  'anonymous with an unknown invite_id is rejected'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite('00000000-0000-0000-0000-00000000d002')) -> 'error' ->> 'message',
  'invite_invalid',
  'anonymous with an expired invite is rejected'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite('00000000-0000-0000-0000-00000000d003')) -> 'error' ->> 'message',
  'invite_invalid',
  'anonymous with a revoked invite is rejected'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite('00000000-0000-0000-0000-00000000d001')),
  '{}'::jsonb,
  'anonymous with a valid invite is allowed'
);

select is(
  public.before_user_created(pg_temp.anonymous_with_invite('00000000-0000-0000-0000-00000000d001')) -> 'error' -> 'http_code',
  null,
  'a valid invite returns no error object'
);

-- Everyone else -----------------------------------------------------------------

select is(
  public.before_user_created(pg_temp.event('{"email": "a@huddle.test"}')) -> 'error' ->> 'message',
  'signup_not_allowed',
  'sign-up without created_by_server is rejected'
);

select is(
  public.before_user_created(pg_temp.event(
    '{"email": "a@huddle.test", "user_metadata": {"created_by_server": true}}'
  )) -> 'error' ->> 'message',
  'signup_not_allowed',
  'created_by_server in user_metadata (set by the client) is rejected'
);

select is(
  public.before_user_created(pg_temp.event(
    '{"email": "a@huddle.test", "app_metadata": {"created_by_server": "true"}}'
  )) -> 'error' ->> 'message',
  'signup_not_allowed',
  'created_by_server as the string "true" is rejected'
);

select is(
  public.before_user_created(pg_temp.event(
    '{"email": "a@huddle.test", "app_metadata": {"created_by_server": true}}'
  )),
  '{}'::jsonb,
  'created_by_server = true in app_metadata is allowed'
);

-- Privileges --------------------------------------------------------------------
-- Through the API the hook would tell anyone whether an invite is valid

select function_privs_are(
  'public', 'before_user_created', array['jsonb'], 'anon', array[]::text[],
  'anon cannot execute before_user_created'
);

select function_privs_are(
  'public', 'before_user_created', array['jsonb'], 'authenticated', array[]::text[],
  'authenticated cannot execute before_user_created'
);

select function_privs_are(
  'public', 'before_user_created', array['jsonb'], 'supabase_auth_admin', array['EXECUTE'],
  'supabase_auth_admin can execute before_user_created'
);

select * from finish();
rollback;
