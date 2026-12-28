export const PASSWORD_MIN_LENGTH = 8;

/** Rough check for typos; Supabase Auth validates the address itself */
export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= PASSWORD_MIN_LENGTH;
}
