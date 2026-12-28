import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  expectTranslatedError,
  signedInUser,
} from "@/test/integration/account";
import { createAdminClient } from "@/test/integration/admin-client";
import {
  cleanUp,
  createTestInvite,
  createTestTrip,
  createTestUser,
  TEST_TRIP,
} from "@/test/integration/fixtures";
import {
  createServerSessionClient,
  signInAnonymously,
  signInAs,
  signOut,
} from "@/test/integration/session";

import { createAccount } from "./create-account";

const PASSWORD = "Correct-horse-1";
const INSTANCE_PASSWORD = "open sesame";

const admin = createAdminClient();

describe("createAccount", () => {
  // Every email handed to createAccount, so its account is deleted afterwards
  let emails: string[] = [];

  function newEmail() {
    const email = `${randomUUID()}@huddle.test`;
    emails.push(email);
    return email;
  }

  async function createdUserIds() {
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;
    // Auth stores emails in lower case
    const lowerCased = emails.map((email) => email.toLowerCase());
    return data.users
      .filter((user) => user.email && lowerCased.includes(user.email))
      .map((user) => user.id);
  }

  async function ownedTripIds(userIds: string[]) {
    const { data, error } = await admin
      .from("trip")
      .select("id, owner:profile!inner(user_id)")
      .in("owner.user_id", userIds);
    if (error) throw error;
    return data.map((trip) => trip.id);
  }

  async function expectNoAccountAndNobodySignedIn() {
    expect(await createdUserIds()).toEqual([]);
    expect(await signedInUser()).toBeNull();
  }

  beforeEach(() => {
    signOut();
    vi.stubEnv("INSTANCE_PASSWORD", undefined);
  });

  afterEach(async () => {
    const userIds = await createdUserIds();
    await cleanUp(
      await ownedTripIds(userIds),
      userIds.map((userId) => ({ userId })),
    );
    emails = [];
  });

  test("creates an account that can be signed in to with its email and password", async () => {
    const email = newEmail();

    expect(await createAccount(email, PASSWORD)).toMatchObject({
      success: true,
    });

    await signInAs(email, PASSWORD);
    expect((await signedInUser())?.email).toBe(email);
  });

  test("leaves signing in to the browser", async () => {
    expect(await createAccount(newEmail(), PASSWORD)).toMatchObject({
      success: true,
    });

    expect(await signedInUser()).toBeNull();
  });

  test("rejects an anonymous guest, who keeps their session", async () => {
    const owner = await createTestUser();
    const tripId = await createTestTrip(owner);
    const guest = await signInAnonymously(await createTestInvite(tripId));

    try {
      expectTranslatedError(
        await createAccount(newEmail(), PASSWORD),
        "guest_session",
      );

      expect(await createdUserIds()).toEqual([]);
      expect(await signedInUser()).toMatchObject({
        id: guest.userId,
        is_anonymous: true,
      });
    } finally {
      await cleanUp([tripId], [owner, guest]);
    }
  });

  // Supabase Auth takes at most 72 bytes, and an umlaut has two
  test.each([
    ["73 characters", "Aa1!".padEnd(73, "a")],
    ["39 characters, 35 of them umlauts", "Aa1!".padEnd(39, "ä")],
  ])("rejects a password that is too long: %s", async (_, password) => {
    expectTranslatedError(
      await createAccount(newEmail(), password),
      "password_too_long",
    );
    await expectNoAccountAndNobodySignedIn();
  });

  test("accepts a password with exactly 72 bytes", async () => {
    expect(
      await createAccount(newEmail(), "Aa1!".padEnd(72, "a")),
    ).toMatchObject({
      success: true,
    });
  });

  test("confirms the email without sending a mail", async () => {
    const email = newEmail();

    await createAccount(email, PASSWORD);

    await signInAs(email, PASSWORD);
    expect((await signedInUser())?.email_confirmed_at).toEqual(
      expect.any(String),
    );
  });

  test("lets the new user create a trip once they have a profile", async () => {
    const email = newEmail();
    await createAccount(email, PASSWORD);

    await signInAs(email, PASSWORD);
    const user = await signedInUser();
    expect(user).not.toBeNull();
    const client = await createServerSessionClient();
    const { data: profile, error: profileError } = await client
      .from("profile")
      .insert({ user_id: user!.id, name: "Owner", color: "#E0A526" })
      .select("id")
      .single();
    expect(profileError).toBeNull();

    const { error: tripError } = await client
      .from("trip")
      .insert({ ...TEST_TRIP, owner_id: profile!.id });
    expect(tripError).toBeNull();

    const { data: trips } = await client.from("trip").select("name");
    expect(trips).toEqual([{ name: "Testreise" }]);
  });

  test.each([
    "",
    "   ",
    "not-an-email",
    "missing-domain@",
    "@huddle.test",
    "two words@huddle.test",
  ])("rejects the invalid email %j", async (email) => {
    emails.push(email);

    expectTranslatedError(
      await createAccount(email, PASSWORD),
      "email_invalid",
    );

    await expectNoAccountAndNobodySignedIn();
  });

  test.each(["", "Abc12!x"])(
    "rejects the password %j for having fewer than 8 characters",
    async (password) => {
      expectTranslatedError(
        await createAccount(newEmail(), password),
        "password_too_short",
      );

      await expectNoAccountAndNobodySignedIn();
    },
  );

  test("accepts a password with exactly 8 characters", async () => {
    const email = newEmail();

    expect(await createAccount(email, "Passw0r!")).toMatchObject({
      success: true,
    });

    await signInAs(email, "Passw0r!");
    expect((await signedInUser())?.email).toBe(email);
  });

  test.each([
    ["before it", " Correct-horse-1"],
    ["after it", "Correct-horse-1 "],
    ["inside it", "Correct horse-1"],
    ["as a tab", "Correct\thorse-1"],
  ])("rejects a password with a space %s", async (_, password) => {
    expectTranslatedError(
      await createAccount(newEmail(), password),
      "password_has_spaces",
    );
    await expectNoAccountAndNobodySignedIn();
  });

  test.each([
    ["a lowercase letter", "CORRECT-HORSE-1"],
    ["an uppercase letter", "correct-horse-1"],
    ["a digit", "Correct-horse-x"],
    ["a symbol", "Correcthorse1"],
    // Supabase doesn't count these as symbols
    ["one of the allowed symbols", "Correcthorse1§€"],
  ])("rejects a password without %s", async (_, password) => {
    expectTranslatedError(
      await createAccount(newEmail(), password),
      "password_too_weak",
    );
    await expectNoAccountAndNobodySignedIn();
  });

  test.each([..."!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~"])(
    "accepts %s as the symbol",
    async (symbol) => {
      expect(
        await createAccount(newEmail(), `Correcthorse1${symbol}`),
      ).toMatchObject({ success: true });
    },
  );

  describe("with an email that is already in use", () => {
    const sameEmail = (email: string) => email;
    const upperCased = (email: string) => email.toUpperCase();

    test.each([
      ["the same spelling", sameEmail],
      ["different case", upperCased],
    ])("rejects %s and keeps the first account", async (_, respell) => {
      // The prefix guarantees a letter, so upper-casing always changes it
      const email = `first-${newEmail()}`;
      emails.push(email);
      await createAccount(email, PASSWORD);
      const firstAccount = await createdUserIds();
      expect(firstAccount).toHaveLength(1);

      expectTranslatedError(
        await createAccount(respell(email), "Another-horse-2"),
        "email_taken",
      );

      expect(await createdUserIds()).toEqual(firstAccount);
      expect(await signedInUser()).toBeNull();
      // Throws if the second attempt had replaced the password
      await signInAs(email, PASSWORD);
    });
  });

  describe("when the instance has a password", () => {
    beforeEach(() => {
      vi.stubEnv("INSTANCE_PASSWORD", INSTANCE_PASSWORD);
    });

    test.each([
      ["a wrong", "open barley"],
      ["an empty", ""],
      ["a missing", undefined],
    ])("rejects %s instance password", async (_, instancePassword) => {
      expectTranslatedError(
        await createAccount(newEmail(), PASSWORD, instancePassword),
        "instance_password_invalid",
      );

      await expectNoAccountAndNobodySignedIn();
    });

    // Otherwise outsiders could find out which emails are registered
    test("rejects a wrong instance password the same way for a registered email", async () => {
      const email = newEmail();
      await createAccount(email, PASSWORD, INSTANCE_PASSWORD);
      expect(await createdUserIds()).toHaveLength(1);

      expectTranslatedError(
        await createAccount(email, PASSWORD, "open barley"),
        "instance_password_invalid",
      );
    });

    test("creates the account with the right instance password", async () => {
      const email = newEmail();

      expect(
        await createAccount(email, PASSWORD, INSTANCE_PASSWORD),
      ).toMatchObject({ success: true });

      await signInAs(email, PASSWORD);
      expect((await signedInUser())?.email).toBe(email);
    });
  });

  test("needs no instance password when the instance has none", async () => {
    const email = newEmail();

    expect(await createAccount(email, PASSWORD)).toMatchObject({
      success: true,
    });

    await signInAs(email, PASSWORD);
    expect((await signedInUser())?.email).toBe(email);
  });
});
