import { execSync } from "node:child_process";

// Reads the URL and keys of the running local Supabase stack, like
// test/integration/global-setup.ts (vitest's inject() isn't available here)
function supabaseEnv(): Record<string, string> {
  let output: string;
  try {
    output = execSync("npx supabase status -o env", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error(
      "Local Supabase is not running. Start it with `npx supabase start`.",
    );
  }

  return Object.fromEntries(
    output
      .split("\n")
      .map((line) => line.match(/^(\w+)="(.*)"$/))
      .filter((match) => match !== null)
      .map(([, key, value]) => [key, value]),
  );
}

export const env = supabaseEnv();

// The web server that Playwright starts asks for this on sign-up. A dev server
// that was already running may not ask for any
export const TEST_INSTANCE_PASSWORD = "open sesame";

// Second web server in CI, without an instance password
export const PUBLIC_INSTANCE_URL = "http://localhost:3001";
