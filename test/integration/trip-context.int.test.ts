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

const adminClient = createAdminClient();

// KAN-129: the members query behind useTrip().people
describe("trip context", () => {
  let owner: TestUser;
  let guest: TestUser;
  // Same name as guest, separate profile
  let namesake: TestUser;
  let otherGuest: TestUser;
  let outsider: TestUser;
  let tripId: string;
  const anonTrips: string[] = [];
  const anonUsers: Pick<TestUser, "userId">[] = [];

  beforeAll(async () => {
    owner = await createTestUser("Owner");
    guest = await createTestUser("Anna");
    namesake = await createTestUser("Anna");
    otherGuest = await createTestUser("Ben");
    outsider = await createTestUser("Outsider");
    tripId = await createTestTrip(owner, [guest, namesake, otherGuest]);
  });

  afterEach(() => {
    signOut();
  });

  afterAll(async () => {
    await cleanUp(
      [tripId, ...anonTrips],
      [owner, guest, namesake, otherGuest, outsider, ...anonUsers],
    );
  });

  const withAnon = (id: string) =>
    [guest, namesake, otherGuest]
      .map((u) => u.profileId)
      .concat(id)
      .sort();

  async function membersAs(user: TestUser, tripId: string) {
    await signInAs(user.email, TEST_PASSWORD);
    const result = await getTripMembers(tripId);
    assert(result.success, "getTripMembers failed");
    assert(result.data, `${user.email} can't see the trip`);
    return result.data;
  }

  async function joinTripAsAnonymous() {
    const tripId = await createTestTrip(owner, [guest, namesake, otherGuest]);
    const inviteId = await createTestInvite(tripId);
    // Create own anonymous user so you get the id
    const { userId } = await signInAnonymously(inviteId);

    anonTrips.push(tripId);
    anonUsers.push({ userId });

    const joined = await joinTrip(inviteId, "test");

    assert(
      joined.success,
      `joinTrip failed: ${!joined.success && joined.error}`,
    );

    const { data: profile } = await adminClient
      .from("profile")
      .select("id")
      .eq("user_id", userId)
      .single();

    assert(profile, "could not create profile");

    return { tripId, userId, profileId: profile.id };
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
      expect(members.guests.map((g) => g.id).sort()).toEqual(
        [guest, namesake, otherGuest].map((u) => u.profileId).sort(),
      );
      expect(members.guests.filter((g) => g.name === "Anna")).toHaveLength(2);
    },
  );

  test("an anonymous guest gets the owner and all guests, themselves included", async () => {
    const anon = await joinTripAsAnonymous();
    try {
      const result = await getTripMembers(anon.tripId);

      assert(result.success, "getTripMembers failed");
      assert(result.data, `anonymous can't see the trip`);

      expect(result.data.owner.id).toBe(owner.profileId);
      expect(result.data.guests.map((g) => g.id).sort()).toEqual(
        withAnon(anon.profileId),
      );
    } finally {
      await cleanUp([anon.tripId], [anon]);
    }
  });

  test("members see an anonymous guest in the guests", async () => {
    const anon = await joinTripAsAnonymous();
    try {
      signOut();

      const members = await membersAs(guest, anon.tripId);

      expect(members.owner.id).toBe(owner.profileId);
      expect(members.guests.map((g) => g.id).sort()).toEqual(
        withAnon(anon.profileId),
      );
    } finally {
      await cleanUp([anon.tripId], [anon]);
    }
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
