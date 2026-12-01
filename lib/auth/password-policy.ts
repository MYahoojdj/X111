/** Shared app-level password floor for registration and recovery. */
export const MIN_PASSWORD_LENGTH = 4;
const AUTH_PROVIDER_MIN_PASSWORD_LENGTH = 6;

/**
 * Supabase enforces six characters internally. Nex11 accepts four and expands
 * only those short passwords consistently at every provider boundary. The
 * player always enters the original password.
 */
export function passwordForAuthProvider(password: string) {
  return password.length >= AUTH_PROVIDER_MIN_PASSWORD_LENGTH
    ? password
    : `n11:${password}`;
}

export function passwordLengthError() {
  return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
}
