// KAN-98: accounts can only be created with a valid invite or by the server.
// Covers the before-user-created hook, the trip insert policy and securing a
// guest account with the instance password (KAN-91).
import { randomUUID } from "node:crypto";
import { AuthResponse, createClient } from "@supabase/supabase-js";
import {
  afterAll,
  afterEach,
  assert,
  beforeAll,
  describe,
  expect,
  inject,
  test,
  vi,
} from "vitest";

import { PROFILE_COLORS } from "@/lib/profile";
import { Database } from "@/types/database.types";

import { createAdminClient } from "./admin-client";
import {
  cleanUp,
  createTestInvite,
  createTestTrip,
  createTestUser,
  inDays,
  TEST_TRIP,
  TestUser,
} from "./fixtures";
import { signOut } from "./session";

const admin = createAdminClient();

const TEST_INSTANCE_PASSWORD = "instance-password-123";

let owner: TestUser;
let tripId: string;
// Valid invite for tripId; tests that need an expired one create their own
let inviteId: string;
// Auth users created by the code under test, deleted after each test. They may
// have no profile, so cleanUp() (which takes TestUsers) doesn't fit.
const createdUserIds: string[] = [];

// Publishable key without a session: what anyone on the internet can call.
// Signing in stores the session on the client, so use a new one per user and
// never sign in on admin, which would lose its secret-key access.
function createPublicClient() {
  return createClient<Database>(
    inject("supabaseUrl"),
    inject("supabasePublishableKey"),
    { auth: { persistSession: false } },
  );
}

function uniqueEmail() {
  return `${randomUUID()}@huddle.test`;
}

// Registers the created user for deletion. Wrap rejected sign-ups too, so a
// user that gets through by mistake doesn't stay behind.
function track(response: AuthResponse) {
  if (response.data.user) createdUserIds.push(response.data.user.id);
  return response;
}

// A rejected sign-up gets the hook's message, which joinTrip() passes on to the
// UI. When the before-user-created hook returns an error, Supabase Auth doesn't
// create the user, so auth.users isn't checked.
function expectReject({ data, error }: AuthResponse, message: string) {
  expect(error?.message).toBe(message);
  expect(data.user).toBe(null);
}

async function signInAnonymously(inviteId?: string) {
  return track(
    await createPublicClient().auth.signInAnonymously(
      inviteId ? { options: { data: { invite_id: inviteId } } } : undefined,
    ),
  );
}

async function signUp(data?: Record<string, unknown>) {
  return track(
    await createPublicClient().auth.signUp({
      email: uniqueEmail(),
      password: "12345678901112",
      options: { data },
    }),
  );
}

// Returns the guest's own client, so RLS applies to them
async function createAnonymousUserAndJoinTrip() {
  const client = createPublicClient();
  const { data: signInData, error: signInError } = track(
    await client.auth.signInAnonymously({
      options: { data: { invite_id: inviteId } },
    }),
  );
  expect(signInError).toBe(null);
  assert(signInData.user, "User Data missing");

  const { data, error } = await client.rpc("join_trip", {
    p_invite_id: inviteId,
    p_name: "test",
    p_color: PROFILE_COLORS.blue,
  });
  expect(error).toBe(null);
  expect(data).toBe(tripId);

  const { data: profile, error: profileError } = await admin
    .from("profile")
    .select("id")
    .eq("user_id", signInData.user.id)
    .single();
  if (profileError) throw profileError;

  return { client, profileId: profile.id };
}

async function deleteCreatedUser(userId: string) {
  const { data: profile, error: profileError } = await admin
    .from("profile")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;

  if (profile) {
    // These reference the profile without ON DELETE CASCADE and would block
    // deleting the user
    const { error: guestError } = await admin
      .from("guest_trip")
      .delete()
      .eq("profile_id", profile.id);
    if (guestError) throw guestError;
    const { error: tripError } = await admin
      .from("trip")
      .delete()
      .eq("owner_id", profile.id);
    if (tripError) throw tripError;
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
}

beforeAll(async () => {
  owner = await createTestUser("Owner");
  tripId = await createTestTrip(owner);
  inviteId = await createTestInvite(tripId);
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  signOut();
  for (const userId of createdUserIds.splice(0)) {
    await deleteCreatedUser(userId);
  }
});

afterAll(async () => {
  await cleanUp([tripId], [owner]);
});

// The hook's rules (revoked, malformed invites, ...) are covered in
// supabase/tests/before_user_created_test.sql. These check that Supabase Auth
// runs the hook and passes its answer on.
describe("anonymous sign-in", () => {
  test("without invite token is rejected", async () => {
    expectReject(await signInAnonymously(), "invite_invalid");
  });
  test("with made-up invite token is rejected", async () => {
    expectReject(await signInAnonymously(randomUUID()), "invite_invalid");
  });
  test("with an invite token that is not a uuid is rejected", async () => {
    expectReject(await signInAnonymously("not-a-uuid"), "invite_invalid");
  });
  test("with expired invite token is rejected", async () => {
    const expiredInviteId = await createTestInvite(tripId, {
      endingAt: inDays(-1),
    });

    expectReject(await signInAnonymously(expiredInviteId), "invite_invalid");
  });
  test("with valid invite token succeeds", async () => {
    const { data, error } = await signInAnonymously(inviteId);

    expect(error).toBe(null);
    expect(data.user?.is_anonymous).toBe(true);
  });
});

describe("email sign-up with the publishable key", () => {
  test("signUp() is rejected", async () => {
    expectReject(await signUp(), "signup_not_allowed");
  });
  // options.data ends up in user_metadata, which the hook ignores
  test("signUp() with options.data.created_by_server = true is rejected", async () => {
    expectReject(
      await signUp({ created_by_server: true }),
      "signup_not_allowed",
    );
  });
});

describe("account created by the server", () => {
  test("admin.createUser with app_metadata.created_by_server succeeds", async () => {
    const email = uniqueEmail();

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: "12345678901112",
      email_confirm: true,
      app_metadata: { created_by_server: true },
    });
    if (data.user) createdUserIds.push(data.user.id);

    expect(error).toBe(null);
    expect(data.user?.email).toBe(email);
    expect(data.user?.app_metadata.created_by_server).toBe(true);
  });
  // createUser() skips the before-user-created hook, so forgetting the flag
  // can't be rejected there. The user must still not get full-user rights.
  test("admin.createUser without app_metadata.created_by_server creates a user that can't create trips", async () => {
    const email = uniqueEmail();
    const password = "12345678901112";

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (data.user) createdUserIds.push(data.user.id);
    expect(error).toBe(null);
    assert(data.user, "User Data missing");

    const { data: profile, error: profileError } = await admin
      .from("profile")
      .insert({ user_id: data.user.id, name: "test", color: "#E0A526" })
      .select("id")
      .single();
    if (profileError) throw profileError;

    const client = createPublicClient();
    const { error: signInError } = await client.auth.signInWithPassword({
      email,
      password,
    });
    expect(signInError).toBe(null);

    const { error: tripError } = await client.from("trip").insert({
      ...TEST_TRIP,
      owner_id: profile.id,
    });
    expect(tripError?.code).toBe("42501");
  });
});

describe("creating a trip", () => {
  test("anonymous guest is blocked by RLS", async () => {
    const { client, profileId } = await createAnonymousUserAndJoinTrip();

    const { error: tripError } = await client.from("trip").insert({
      owner_id: profileId,
      name: "Demo Trip",
      start_date: "2026-07-01",
      end_date: "2026-09-01",
    });

    expect(tripError?.code).toBe("42501");
  });
  test("guest who upgraded via updateUser directly is still blocked", async () => {
    const { client, profileId } = await createAnonymousUserAndJoinTrip();

    const { error } = await client.auth.updateUser({
      email: uniqueEmail(),
    });

    expect(error).toBe(null);

    // Until then the token still says is_anonymous, which is blocked anyway
    const { data: refreshed, error: refreshError } =
      await client.auth.refreshSession();
    expect(refreshError).toBe(null);
    expect(refreshed.user?.is_anonymous).toBe(false);

    const { error: tripError } = await client.from("trip").insert({
      owner_id: profileId,
      name: "Demo Trip",
      start_date: "2026-07-01",
      end_date: "2026-09-01",
    });
    expect(tripError?.code).toBe("42501");
  });
});

describe("securing a guest account", () => {
  // vi.stubEnv("INSTANCE_PASSWORD", TEST_INSTANCE_PASSWORD) where needed
  test.todo("without instance password is rejected");
  test.todo(
    "with instance password succeeds, keeps user id and entries, and can create a trip",
  );
});
