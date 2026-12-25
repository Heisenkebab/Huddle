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

  // Guests Ben, Änne, Anna and Anna join the seeded trip in that order, so
  // join order differs from name order and "Ä" must sort next to "A". Nobody
  // adds items, so the list can't come from shopping list authors.
  async function seedTripWithGuests() {
    seed = await seedTripWithInvite();
    const guests = [];
    for (const name of ["Ben", "Änne", "Anna", "Anna"]) {
      const guest = await createUserWithProfile(name);
      await addGuest(seed.tripId, guest.profileId);
      guests.push(guest);
    }
    return { trip: seed, guests };
  }

  const you = `(${en.trip.you})`;
  const owner = `(${en.trip.owner})`;

  // Me first, then the owner, then the other guests by name. Each item also
  // holds the avatar initial, so match by substring.
  async function expectTravelers(page: Page, expected: string[]) {
    const list = travelers(page);
    await expect(list).toHaveCount(expected.length);
    await expect(list).toContainText(expected);
    await expect(list.filter({ hasText: you })).toHaveCount(1);
    await expect(list.filter({ hasText: owner })).toHaveCount(1);
  }

  // The board doesn't load the shopping list, which used to report the authors
  test("a guest sees themselves first, then the owner, then the others by name", async ({
    page,
    context,
    baseURL,
  }) => {
    const { trip, guests } = await seedTripWithGuests();
    await signInAs(context, guests[0], baseURL!);

    await page.goto(`/trip/${trip.tripId}/board`);
    await expectTravelers(page, [
      `Ben ${you}`,
      `${OWNER_NAME} ${owner}`,
      "Anna",
      "Anna",
      "Änne",
    ]);
  });

  test("the owner sees themselves first, then all guests by name", async ({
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
    await expectTravelers(page, [
      `${OWNER_NAME} ${you} ${owner}`,
      "Anna",
      "Anna",
      "Änne",
      "Ben",
    ]);
  });
});
