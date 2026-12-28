const PASSWORD_MIN_LENGTH = 8;

/** Limit of Supabase Auth, which counts bytes: "ä" has two */
const PASSWORD_MAX_BYTES = 72;

// One of each is required, same as password_requirements in supabase/config.toml
const PASSWORD_CHARACTERS = [
  /[a-z]/,
  /[A-Z]/,
  /[0-9]/,
  /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/,
];

export type PasswordError =
  | "password_too_short"
  | "password_too_long"
  | "password_has_spaces"
  | "password_too_weak";

/** Rough check for typos; Supabase Auth validates the address itself */
export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

/** Null if the password can be used for a new account */
export function checkPassword(password: unknown): PasswordError | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return "password_too_short";
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "password_too_long";
  }
  if (/\s/.test(password)) return "password_has_spaces";
  if (!PASSWORD_CHARACTERS.every((characters) => characters.test(password))) {
    return "password_too_weak";
  }
  return null;
}
