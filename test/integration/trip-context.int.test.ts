import {
  afterAll,
  afterEach,
  assert,
  beforeAll,
  describe,
  expect,
  test,
} from "vitest";

import { joinTrip } from "@/app/invite/[invite_id]/_actions/join-trip";
import { getTripMembers } from "@/app/trip/[id]/_actions/get-trip-members";

import { createAdminClient } from "./admin-client";
import {
  cleanUp,
  createTestInvite,
  createTestTrip,
  createTestUser,
  TEST_PASSWORD,
  TestUser,
} from "./fixtures";
import { signInAnonymously, signInAs, signOut } from "./session";

const admin = createAdminClient();

// KAN-129: the members query behind useTrip().people
describe("trip context", () => {
  let owner: TestUser;
  let guest: TestUser;
  // Same name as guest, separate profile
  let namesake: TestUser;
  let otherGuest: TestUser;
  let guests: TestUser[];
  let outsider: TestUser;
  let tripId: string;
  // Filled by joinTripAsAnonymous, deleted in afterAll
  const anonTrips: string[] = [];
  const anonUsers: Pick<TestUser, "userId">[] = [];

  beforeAll(async () => {
    owner = await createTestUser("Owner");
    guest = await createTestUser("Anna");
    namesake = await createTestUser("Anna");
    otherGuest = await createTestUser("Ben");
    guests = [guest, namesake, otherGuest];
    outsider = await createTestUser("Outsider");
    tripId = await createTestTrip(owner, guests);
  });

  afterEach(() => {
    signOut();
  });

  afterAll(async () => {
    await cleanUp(
      [tripId, ...anonTrips],
      [owner, ...guests, outsider, ...anonUsers],
    );
  });

  // The query doesn't order the guests, so compare sorted ids
  const idsOf = (profiles: { id: string }[]) =>
    profiles.map((p) => p.id).sort();
  const guestIdsPlus = (...extra: string[]) =>
    guests
      .map((u) => u.profileId)
      .concat(extra)
      .sort();

  async function membersOf(id: string) {
    const result = await getTripMembers(id);
    assert(result.success, "getTripMembers failed");
    assert(result.data, "can't see the trip");
    return result.data;
  }

  async function membersAs(user: TestUser, id: string) {
    await signInAs(user.email, TEST_PASSWORD);
    return membersOf(id);
  }

  // Leaves the anonymous user signed in
  async function joinTripAsAnonymous() {
    const anonTripId = await createTestTrip(owner, guests);
    const inviteId = await createTestInvite(anonTripId);
    // Create own anonymous user so you get the id
    const { userId } = await signInAnonymously(inviteId);

    anonTrips.push(anonTripId);
    anonUsers.push({ userId });

    const joined = await joinTrip(inviteId, "test");

    assert(
      joined.success,
      `joinTrip failed: ${!joined.success && joined.error}`,
    );

    const { data: profile } = await admin
      .from("profile")
      .select("id")
      .eq("user_id", userId)
      .single();

    assert(profile, "joinTrip created no profile");

    return { tripId: anonTripId, profileId: profile.id };
  }

  // Nobody adds shopping list items, so this also covers members without items
  test.each([
    { who: "the owner", user: () => owner },
    { who: "a guest", user: () => guest },
  ])(
    "$who gets the owner and all guests, namesakes included",
    async ({ user }) => {
      const members = await membersAs(user(), tripId);
      expect(members.owner.id).toBe(owner.profileId);
      expect(idsOf(members.guests)).toEqual(guestIdsPlus());
      expect(members.guests.filter((g) => g.name === "Anna")).toHaveLength(2);
    },
  );

  test("an anonymous guest gets the owner and all guests, themselves included", async () => {
    const anon = await joinTripAsAnonymous();

    const members = await membersOf(anon.tripId);

    expect(members.owner.id).toBe(owner.profileId);
    expect(idsOf(members.guests)).toEqual(guestIdsPlus(anon.profileId));
  });

  test("members see an anonymous guest in the guests", async () => {
    const anon = await joinTripAsAnonymous();

    const members = await membersAs(guest, anon.tripId);

    expect(members.owner.id).toBe(owner.profileId);
    expect(idsOf(members.guests)).toEqual(guestIdsPlus(anon.profileId));
  });

  test.each([
    {
      who: "a non-member",
      signIn: () => signInAs(outsider.email, TEST_PASSWORD),
    },
    { who: "a signed-out visitor", signIn: async () => {} },
  ])("$who gets nothing", async ({ signIn }) => {
    await signIn();
    const result = await getTripMembers(tripId);
    assert(result.success, "getTripMembers failed");
    expect(result.data).toBeNull();
  });

  test("a trip that doesn't exist gets nothing", async () => {
    await signInAs(owner.email, TEST_PASSWORD);
    const result = await getTripMembers(crypto.randomUUID());
    assert(result.success, "getTripMembers failed");
    expect(result.data).toBeNull();
  });
});
