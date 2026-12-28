import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  cleanUpTrip,
  createUser,
  deleteUsers,
  deleteUsersByEmail,
  SeededTrip,
  seedTripWithInvite,
  TEST_PASSWORD,
  TEST_TRIP,
} from "./support/admin";
import { signInAs } from "./support/auth";
import { TEST_INSTANCE_PASSWORD } from "./support/env";

// The app picks the language from Accept-Language, so pin it to English
test.use({ locale: "en-US" });

const emailField = (page: Page) => page.getByLabel("Email", { exact: true });
const passwordField = (page: Page) =>
  page.getByLabel("Password", { exact: true });
const instancePasswordField = (page: Page) =>
  page.getByLabel("Instance password", { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });

async function openPage(
  page: Page,
  path: "/signup" | "/login",
  heading: "Create account" | "Sign in",
) {
  // Input typed before React has hydrated the form can get lost
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
}

const openSignUp = (page: Page) => openPage(page, "/signup", "Create account");
const openSignIn = (page: Page) => openPage(page, "/login", "Sign in");

async function submitSignUp(
  page: Page,
  email: string,
  instancePassword: string,
) {
  await emailField(page).fill(email);
  await passwordField(page).fill(TEST_PASSWORD);
  await instancePasswordField(page).fill(instancePassword);
  await button(page, "Create account").click();
}

async function submitSignIn(page: Page, email: string, password: string) {
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await button(page, "Sign in").click();
}

// Only signed-in users are sent from the login page to the home page
async function expectSignedIn(page: Page) {
  await test.step(
    "is signed in",
    async () => {
      await expect(page).toHaveURL("/");
      await page.goto("/login");
      await expect(page).toHaveURL("/");
    },
    { box: true },
  );
}

async function expectFieldError(field: Locator, message: RegExp) {
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription(message);
}

async function expectToggles(
  page: Page,
  field: Locator,
  show: string,
  hide: string,
) {
  await field.fill("correct horse");
  await expect(field).toHaveAttribute("type", "password");

  await button(page, show).click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveValue("correct horse");

  await button(page, hide).click();
  await expect(field).toHaveAttribute("type", "password");
}

// The local stack doesn't limit password sign-ins, so answer for it.
// auth-js only reads `code` when the version header is there
async function limitSignIns(page: Page) {
  await page.route("**/auth/v1/token*", (route) =>
    route.fulfill({
      status: 429,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "X-Supabase-Api-Version",
        "X-Supabase-Api-Version": "2024-01-01",
      },
      json: {
        code: "over_request_rate_limit",
        message: "Request rate limit reached",
      },
    }),
  );
}

// KAN-104: permanent account with email and password
test.describe("account", () => {
  let seed: SeededTrip | undefined;
  const userIds: string[] = [];
  // Emails typed into the sign-up form
  const emails: string[] = [];

  function newEmail() {
    const email = `${randomUUID()}@huddle.test`;
    emails.push(email);
    return email;
  }

  async function newUser() {
    const user = await createUser();
    userIds.push(user.userId);
    return user;
  }

  test.afterEach(async () => {
    if (seed) await cleanUpTrip(seed);
    seed = undefined;
    await deleteUsers(userIds.splice(0));
    await deleteUsersByEmail(emails.splice(0));
  });

  test("creates an account that also works on a second device without the instance password", async ({
    page,
    browser,
  }) => {
    const email = newEmail();
    await openSignUp(page);
    await submitSignUp(page, email, TEST_INSTANCE_PASSWORD);
    await expectSignedIn(page);

    const secondDevice = await browser.newContext();
    try {
      const secondPage = await secondDevice.newPage();
      await openSignIn(secondPage);
      await expect(instancePasswordField(secondPage)).toHaveCount(0);
      await submitSignIn(secondPage, email, TEST_PASSWORD);
      await expectSignedIn(secondPage);
    } finally {
      await secondDevice.close();
    }
  });

  test("shows the same trip after signing in on a second device", async ({
    page,
    context,
    browser,
    baseURL,
  }) => {
    seed = await seedTripWithInvite();
    const tripUrl = new RegExp(`/trip/${seed.tripId}`);
    await signInAs(
      context,
      { userId: seed.ownerUserId, email: seed.ownerEmail },
      baseURL!,
    );
    await page.goto(`/trip/${seed.tripId}`);
    await expect(page).toHaveURL(tripUrl);
    await expect(page.getByText(TEST_TRIP.name).first()).toBeAttached();

    const secondDevice = await browser.newContext();
    try {
      const secondPage = await secondDevice.newPage();
      await openSignIn(secondPage);
      await submitSignIn(secondPage, seed.ownerEmail, TEST_PASSWORD);
      await expect(secondPage).toHaveURL("/");

      await secondPage.goto(`/trip/${seed.tripId}`);
      await expect(secondPage).toHaveURL(tripUrl);
      await expect(secondPage.getByText(TEST_TRIP.name).first()).toBeAttached();
    } finally {
      await secondDevice.close();
    }
  });

  test("enables Create account only once every field is valid", async ({
    page,
  }) => {
    const submit = button(page, "Create account");
    await openSignUp(page);
    await expect(submit).toBeDisabled();

    await emailField(page).fill("lena@huddle.test");
    await passwordField(page).fill("12345678");
    await expect(submit).toBeDisabled();

    await instancePasswordField(page).fill("anything");
    await expect(submit).toBeEnabled();

    await passwordField(page).fill("1234567");
    await expect(submit).toBeDisabled();
    await passwordField(page).fill("12345678");
    await expect(submit).toBeEnabled();

    await emailField(page).fill("not-an-email");
    await expect(submit).toBeDisabled();
  });

  test("shows on the email field that the email is taken, ignoring case", async ({
    page,
  }) => {
    const user = await newUser();
    await openSignUp(page);
    await submitSignUp(page, user.email.toUpperCase(), TEST_INSTANCE_PASSWORD);

    await expectFieldError(
      emailField(page),
      /There is already an account with this email\./,
    );
    await expect(instancePasswordField(page)).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page).toHaveURL("/signup");
  });

  test("shows on the instance password field that it is wrong", async ({
    page,
  }) => {
    await openSignUp(page);
    await submitSignUp(page, newEmail(), "open barley");

    await expectFieldError(
      instancePasswordField(page),
      /The instance password is wrong\./,
    );
    await expect(emailField(page)).not.toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL("/signup");
  });

  test("shows an error for a wrong password and stays on the login page", async ({
    page,
  }) => {
    const user = await newUser();
    await openSignIn(page);
    await submitSignIn(page, user.email, "wrong password");

    await expect(
      page.getByText("The email or password is wrong."),
    ).toBeVisible();
    await expect(page).toHaveURL("/login");
  });

  test("asks to wait when Supabase limits the sign-in attempts", async ({
    page,
  }) => {
    await page.clock.install();
    await limitSignIns(page);
    await openSignIn(page);
    await submitSignIn(page, "lena@huddle.test", TEST_PASSWORD);

    await expect(
      page.getByText("Too many attempts. Wait a few minutes, then try again."),
    ).toBeVisible();
    await expect(page).toHaveURL("/login");

    // Waiting is enough, without editing a field
    await expect(button(page, "Sign in")).toBeDisabled();
    await page.clock.fastForward("01:00");
    await expect(button(page, "Sign in")).toBeEnabled();
  });

  test("says that the account exists when signing in to it fails", async ({
    page,
  }) => {
    await limitSignIns(page);
    await openSignUp(page);
    await submitSignUp(page, newEmail(), TEST_INSTANCE_PASSWORD);

    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByText("Your account is ready. Sign in with it now."),
    ).toBeVisible();
  });

  test("keeps what was filled in on sign-up before the page is interactive", async ({
    page,
  }) => {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto("/signup", { waitUntil: "commit" });
    await emailField(page).fill("lena@huddle.test");
    await passwordField(page).fill(TEST_PASSWORD);
    await instancePasswordField(page).fill("anything");
    release();

    await expect(button(page, "Create account")).toBeEnabled();
    await expect(emailField(page)).toHaveValue("lena@huddle.test");
  });

  test("tells password managers what to fill in on sign-up", async ({
    page,
  }) => {
    await openSignUp(page);

    await expect(emailField(page)).toHaveAttribute("type", "email");
    await expect(emailField(page)).toHaveAttribute("autocomplete", "username");
    await expect(passwordField(page)).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    await expect(instancePasswordField(page)).toHaveAttribute(
      "autocomplete",
      "off",
    );
  });

  test("tells password managers what to fill in on sign-in", async ({
    page,
  }) => {
    await openSignIn(page);

    await expect(emailField(page)).toHaveAttribute("type", "email");
    await expect(emailField(page)).toHaveAttribute("autocomplete", "username");
    await expect(passwordField(page)).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });

  test("shows and hides each password on sign-up", async ({ page }) => {
    await openSignUp(page);

    await expectToggles(
      page,
      passwordField(page),
      "Show password",
      "Hide password",
    );
    await expectToggles(
      page,
      instancePasswordField(page),
      "Show instance password",
      "Hide instance password",
    );
  });

  test("shows and hides the password on sign-in", async ({ page }) => {
    await openSignIn(page);

    await expectToggles(
      page,
      passwordField(page),
      "Show password",
      "Hide password",
    );
  });

  // There is no mail server to send a reset link with
  test("offers no password reset", async ({ page }) => {
    await openSignIn(page);

    await expect(page.getByText(/forgot|reset/i)).toHaveCount(0);
  });

  test("leads visitors from the home page to sign-in, sign-up and back", async ({
    page,
  }) => {
    await page.goto("/");
    await link(page, "Sign in").click();
    await expect(page).toHaveURL("/login");

    await link(page, "Create account").click();
    await expect(page).toHaveURL("/signup");

    await link(page, "Sign in").click();
    await expect(page).toHaveURL("/login");
  });

  test("sends signed-in users to the home page, which has no Sign in link", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, await newUser(), baseURL!);

    for (const path of ["/login", "/signup"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/");
    }
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(link(page, "Sign in")).toHaveCount(0);
  });

  // KAN-105: signing up would cost guests their guest account until then
  test("keeps guests away from sign-up", async ({ page }) => {
    seed = await seedTripWithInvite();
    await page.goto(`/invite/${seed.inviteId}`);
    await button(page, "Join").click();
    await page.getByLabel(/name/i).fill("Lena");
    await button(page, "Join").click();
    await expect(page).toHaveURL(new RegExp(`/trip/${seed.tripId}`));

    await page.goto("/signup");
    await expect(page).toHaveURL("/");

    await openSignIn(page);
    await expect(link(page, "Create account")).toHaveCount(0);
  });
});
