import { createHash, timingSafeEqual } from "node:crypto";

// timingSafeEqual throws on different lengths, digests always match in length
function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/** Always true on a public instance, where INSTANCE_PASSWORD isn't set */
export function isInstancePasswordCorrect(input: unknown): boolean {
  const expected = process.env.INSTANCE_PASSWORD;
  if (!expected) return true;
  return (
    typeof input === "string" &&
    timingSafeEqual(digest(input), digest(expected))
  );
}
