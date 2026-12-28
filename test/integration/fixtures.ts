import { randomUUID } from "node:crypto";

import { createAdminClient } from "./admin-client";

const admin = createAdminClient();

export const TEST_PASSWORD = "Password-123";

// Required trip columns, so inserts only fail for the reason a test checks
export const TEST_TRIP = {
  name: "Testreise",
  start_date: "2026-07-01",
  end_date: "2026-07-08",
};

export type TestUser = { userId: string; profileId: string; email: string };

// Creates an auth user with a profile. Uses the admin client, so RLS is skipped.
export async function createTestUser(name = "Test"): Promise<TestUser> {
  const email = `${randomUUID()}@huddle.test`;
  const user = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    // Same flag the server sets. createUser() skips the before-user-created
    // hook; the flag is what is_created_by_server() checks for full-user rights.
    app_metadata: { created_by_server: true },
  });
  if (user.error) throw user.error;

  const { data: profile, error } = await admin
    .from("profile")
    .insert({ user_id: user.data.user.id, name, color: "#E0A526" })
    .select("id")
    .single();
  if (error) throw error;

  return { userId: user.data.user.id, profileId: profile.id, email };
}

export async function createTestTrip(owner: TestUser, guests: TestUser[] = []) {
  const { data: trip, error } = await admin
    .from("trip")
    .insert({ ...TEST_TRIP, owner_id: owner.profileId })
    .select("id")
    .single();
  if (error) throw error;

  if (guests.length > 0) {
    const { error: guestError } = await admin.from("guest_trip").insert(
      guests.map((guest) => ({
        profile_id: guest.profileId,
        trip_id: trip.id,
      })),
    );
    if (guestError) throw guestError;
  }

  return trip.id as string;
}

// Creates an invite for a trip and returns its public invite_id. ending_at
// defaults to the DB's (now + 7 days) unless overridden.
export async function createTestInvite(
  tripId: string,
  { endingAt, revoked = false }: { endingAt?: string; revoked?: boolean } = {},
) {
  const { data, error } = await admin
    .from("trip_invite")
    .insert({
      trip_id: tripId,
      ...(endingAt ? { ending_at: endingAt } : {}),
      ...(revoked ? { revoked_at: new Date().toISOString() } : {}),
    })
    .select("invite_id")
    .single();
  if (error) throw error;
  return data.invite_id as string;
}

// Deletes the trips with everything in them, then the users (and through
// ON DELETE CASCADE their profiles)
export async function cleanUp(
  tripIds: string[],
  users: Pick<TestUser, "userId">[],
) {
  const { data: items } = await admin
    .from("shopping_list_item")
    .select("id")
    .in("trip_id", tripIds);
  const itemIds = (items ?? []).map((row) => row.id);

  await admin
    .from("shopping_list_history")
    .delete()
    .in("shopping_list_item_id", itemIds);
  await admin.from("shopping_list_item").delete().in("id", itemIds);
  await admin.from("trip_invite").delete().in("trip_id", tripIds);
  await admin.from("guest_trip").delete().in("trip_id", tripIds);
  await admin.from("trip").delete().in("id", tripIds);

  for (const user of users) {
    await admin.auth.admin.deleteUser(user.userId);
  }
}

// ISO timestamp the given number of days from now; negative for the past
export function inDays(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
