import { createHash, timingSafeEqual } from "node:crypto";

// timingSafeEqual throws on different lengths, digests always match in length
function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/** False on a public instance, where anyone can create an account */
export function isInstancePasswordRequired(): boolean {
  return Boolean(process.env.INSTANCE_PASSWORD);
}

/** Only ask this if isInstancePasswordRequired, otherwise nothing is correct */
export function isInstancePasswordCorrect(input: unknown): boolean {
  const expected = process.env.INSTANCE_PASSWORD;
  if (!expected) return false;
  return (
    typeof input === "string" &&
    timingSafeEqual(digest(input), digest(expected))
  );
}
