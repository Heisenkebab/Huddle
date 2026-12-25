import { expect, test, type Page } from "@playwright/test";

import {
  addGuest,
  cleanUpTrip,
  createUserWithProfile,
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
    return { seed, guests };
  }

  // Expected: Anna (you), Anna, Ben, Owner (owner)
  test("a guest sees themselves first and the owner last", async ({
    page,
    context,
    baseURL,
  }) => {
    const { seed, guests } = await seedTripWithGuests();
    await signInAs(context, guests[0], baseURL!);
    await page.goto(`/trip/${seed.tripId}/board`);
    await expect(travelers(page)).toHaveText([
      "Anna (you)",
      "Anna",
      "Ben",
      "Owner (owner)",
    ]);
    await expect(travelers(page)).toHaveCount(4);
  });

  // Expected: Owner (you), Anna, Anna, Ben
  test("the owner sees themselves first, then the guests", async ({
    page,
    context,
    baseURL,
  }) => {
    const { seed } = await seedTripWithGuests();
    await signInAs(
      context,
      { userId: seed.ownerUserId, email: seed.ownerEmail },
      baseURL!,
    );
    await page.goto(`/trip/${seed.tripId}/board`);
    await expect(travelers(page)).toHaveText([
      "Owner (you)",
      "Anna",
      "Anna",
      "Ben",
    ]);
    await expect(travelers(page)).toHaveCount(4);
  });

  test("two guests with the same name are listed twice", async ({
    page,
    context,
    baseURL,
  }) => {
    const { seed, guests } = await seedTripWithGuests();
    await signInAs(context, guests[2], baseURL!);
    await page.goto(`/trip/${seed.tripId}/board`);
    await expect(travelers(page)).toHaveText([
      "Ben (you)",
      "Anna",
      "Anna",
      "Owner (owner)",
    ]);
    await expect(travelers(page)).toHaveCount(4);
  });
});
