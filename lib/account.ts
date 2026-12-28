export const PASSWORD_MIN_LENGTH = 8;

/** Limit of Supabase Auth, which counts bytes: "ä" has two */
const PASSWORD_MAX_BYTES = 72;

/** Rough check for typos; Supabase Auth validates the address itself */
export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= PASSWORD_MIN_LENGTH;
}

export function isPasswordTooLong(password: string): boolean {
  return new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES;
}
