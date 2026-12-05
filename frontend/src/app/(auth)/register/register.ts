// Browser-safe helpers for the create account page (FE-12): messages, API error mapping and links.
import { ErrorCode, isApiError } from '@/lib/api/errors';
import { loginUrl } from '@/lib/routes';
import type { RegisterValues } from '@/lib/validation/auth';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../login/login';

/** The toast after a successful registration. The user is not logged in (ACC-01). */
export const ACCOUNT_CREATED_MESSAGE = 'Account created, please log in';

export const EMAIL_TAKEN_MESSAGE = 'This email is already registered.';

export type RegisterField = keyof RegisterValues;

/** In form order, so the first field with an error gets the focus. */
export const REGISTER_FIELDS: readonly RegisterField[] = [
  'name',
  'email',
  'password',
  'acceptTerms',
];

/**
 * The API errors that belong under a field (GEN-02): 409 EMAIL_TAKEN under the email, and
 * 400 VALIDATION_FAILED details for the form's own fields. Anything else returns no fields.
 */
export function registerFieldErrors(
  error: unknown,
): Partial<Record<RegisterField, string>> {
  if (!isApiError(error)) return {};
  if (error.code === ErrorCode.EmailTaken)
    return { email: EMAIL_TAKEN_MESSAGE };
  if (error.code !== ErrorCode.ValidationFailed) return {};
  const details = error.fieldErrors();
  const fields: Partial<Record<RegisterField, string>> = {};
  for (const field of REGISTER_FIELDS) {
    if (Object.hasOwn(details, field)) fields[field] = details[field];
  }
  return fields;
}

/** The form-level banner text for an error with no field to show it under. */
export function registerErrorMessage(error: unknown): string {
  return isApiError(error, ErrorCode.NetworkError)
    ? NETWORK_MESSAGE
    : UNKNOWN_MESSAGE;
}

/**
 * Where to go after registering, and the "Log in" link: `/login`, keeping `next` only when
 * safeNext accepts it (same-site relative path, not an auth page).
 */
export function loginHref(next: string | null): string {
  return loginUrl(next);
}
