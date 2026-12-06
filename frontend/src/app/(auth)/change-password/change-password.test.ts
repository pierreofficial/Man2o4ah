import { describe, expect, it } from 'vitest';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../login/login';
import {
  changePasswordErrorMessage,
  changePasswordFieldErrors,
} from './change-password';

function validationError(details: { field: string; message: string }[]) {
  return new ApiError({
    statusCode: 400,
    code: ErrorCode.ValidationFailed,
    message: details[0]?.message ?? 'Validation failed',
    details,
  });
}

describe('changePasswordFieldErrors', () => {
  it('puts a wrong current password under the current password field', () => {
    const error = validationError([
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
    expect(changePasswordFieldErrors(error)).toEqual({
      currentPassword: 'Current password is incorrect',
    });
  });

  it('puts a reused temporary password under the new password field', () => {
    const error = validationError([
      {
        field: 'newPassword',
        message: 'New password must be different from the temporary password',
      },
    ]);
    expect(changePasswordFieldErrors(error)).toEqual({
      newPassword: 'New password must be different from the temporary password',
    });
  });

  it('keeps the first message per field and ignores unknown fields', () => {
    const error = validationError([
      { field: 'newPassword', message: 'first' },
      { field: 'newPassword', message: 'second' },
      { field: 'email', message: 'property email should not exist' },
    ]);
    expect(changePasswordFieldErrors(error)).toEqual({ newPassword: 'first' });
  });

  it('returns no fields for other errors', () => {
    expect(changePasswordFieldErrors(new Error('boom'))).toEqual({});
    expect(
      changePasswordFieldErrors(
        new ApiError({
          statusCode: 403,
          code: ErrorCode.PasswordChangeRequired,
          message: 'Change your password first',
          details: [{ field: 'currentPassword', message: 'not a field error' }],
        }),
      ),
    ).toEqual({});
  });
});

describe('changePasswordErrorMessage', () => {
  it('names a network failure', () => {
    const error = new ApiError({
      statusCode: 0,
      code: ErrorCode.NetworkError,
      message: 'Failed to fetch',
    });
    expect(changePasswordErrorMessage(error)).toBe(NETWORK_MESSAGE);
  });

  it('uses the generic message for anything else', () => {
    expect(changePasswordErrorMessage(new Error('boom'))).toBe(UNKNOWN_MESSAGE);
    expect(
      changePasswordErrorMessage(
        new ApiError({
          statusCode: 500,
          code: ErrorCode.InternalError,
          message: 'Internal server error',
        }),
      ),
    ).toBe(UNKNOWN_MESSAGE);
  });
});
