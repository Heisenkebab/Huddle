import { expect, test, type Page } from "@playwright/test";

import en from "@/messages/en.json";

import {
  addGuest,
  cleanUpTrip,
  createUserWithProfile,
  OWNER_NAME,
  SeededTrip,
  seedTripWithInvite,
} from "./support/admin";
import { signInAs } from "./support/auth";

test.describe("trip page", () => {
  let seed: SeededTrip | undefined;

  test.afterEach(async () => {
    if (seed) await cleanUpTrip(seed);
    seed = undefined;
  });

  // KAN-103 AC 6: the invite link is the only way in
  test("a non-member can't open the trip page directly", async ({ page }) => {
    seed = await seedTripWithInvite();
    await page.goto(`/trip/${seed.tripId}`);

    await expect(page).toHaveURL("/");
  });
});

// KAN-129: the sidebar lists the real members from useTrip().people
test.describe("trip page sidebar", () => {
  test.use({ locale: "en-US" });
  test.skip(({ isMobile }) => isMobile, "the sidebar is hidden on mobile");

  let seed: SeededTrip | undefined;

  test.afterEach(async () => {
    if (seed) await cleanUpTrip(seed);
    seed = undefined;
  });

  const travelers = (page: Page) =>
    page.getByRole("complementary").getByRole("listitem");

  // Guests Anna, Anna and Ben join the seeded trip. Nobody adds items, so the
  // list can't come from shopping list authors.
  async function seedTripWithGuests() {
    seed = await seedTripWithInvite();
    const guests = [];
    for (const name of ["Anna", "Anna", "Ben"]) {
      const guest = await createUserWithProfile(name);
      await addGuest(seed.tripId, guest.profileId);
      guests.push(guest);
    }
    return { trip: seed, guests };
  }

  // Me first, the owner last, the other guests in between in no fixed order.
  // The owner is labelled. Each item also holds the avatar initial, so match
  // by substring.
  async function expectAllTravelers(page: Page, me: string) {
    const list = travelers(page);
    await expect(list).toHaveCount(4);
    await expect(list.filter({ hasText: OWNER_NAME })).toHaveCount(1);
    await expect(list.filter({ hasText: "Anna" })).toHaveCount(2);
    await expect(list.filter({ hasText: "Ben" })).toHaveCount(1);
    await expect(list.filter({ hasText: `(${en.trip.you})` })).toHaveCount(1);
    await expect(list.filter({ hasText: `(${en.trip.owner})` })).toHaveCount(1);
    const you = `(${en.trip.you})`;
    const owner = `(${en.trip.owner})`;
    if (me === OWNER_NAME) {
      await expect(list.first()).toContainText(`${me} ${you} ${owner}`);
    } else {
      await expect(list.first()).toContainText(`${me} ${you}`);
      await expect(list.last()).toContainText(`${OWNER_NAME} ${owner}`);
    }
  }

  // The board doesn't load the shopping list, which used to report the authors
  test("a guest sees themselves first and the owner last", async ({
    page,
    context,
    baseURL,
  }) => {
    const { trip, guests } = await seedTripWithGuests();
    await signInAs(context, guests[0], baseURL!);

    await page.goto(`/trip/${trip.tripId}/board`);
    await expectAllTravelers(page, "Anna");
  });

  test("the owner sees themselves first, then all guests", async ({
    page,
    context,
    baseURL,
  }) => {
    const { trip } = await seedTripWithGuests();
    await signInAs(
      context,
      { userId: trip.ownerUserId, email: trip.ownerEmail },
      baseURL!,
    );
    await page.goto(`/trip/${trip.tripId}/board`);
    await expectAllTravelers(page, OWNER_NAME);
  });
});
