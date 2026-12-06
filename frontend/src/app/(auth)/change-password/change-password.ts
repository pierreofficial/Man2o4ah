// Browser-safe helpers for the set a new password page (FE-13): API error mapping and messages.
import { ErrorCode, isApiError } from '@/lib/api/errors';
import type { ChangePasswordValues } from '@/lib/validation/auth';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../login/login';

export type ChangePasswordField = keyof ChangePasswordValues;

/** In form order, so the first field with an error gets the focus. */
export const CHANGE_PASSWORD_FIELDS: readonly ChangePasswordField[] = [
  'currentPassword',
  'newPassword',
];

/**
 * The API errors that belong under a field (GEN-02). PATCH /api/auth/change-password answers
 * 400 VALIDATION_FAILED with `details` on `currentPassword` for a wrong current password, and on
 * `newPassword` for a rule break or, during a forced change, the temporary password reused
 * (auth.md section 4). The backend's messages are shown as sent. Anything else returns no fields.
 */
export function changePasswordFieldErrors(
  error: unknown,
): Partial<Record<ChangePasswordField, string>> {
  if (!isApiError(error, ErrorCode.ValidationFailed)) return {};
  const details = error.fieldErrors();
  const fields: Partial<Record<ChangePasswordField, string>> = {};
  for (const field of CHANGE_PASSWORD_FIELDS) {
    if (Object.hasOwn(details, field)) fields[field] = details[field];
  }
  return fields;
}

/** The form-level banner text for an error with no field to show it under. */
export function changePasswordErrorMessage(error: unknown): string {
  return isApiError(error, ErrorCode.NetworkError)
    ? NETWORK_MESSAGE
    : UNKNOWN_MESSAGE;
}
