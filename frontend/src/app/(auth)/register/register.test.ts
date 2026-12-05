import { describe, expect, it } from 'vitest';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../login/login';
import {
  EMAIL_TAKEN_MESSAGE,
  loginHref,
  registerErrorMessage,
  registerFieldErrors,
} from './register';

describe('registerFieldErrors', () => {
  it('puts a duplicate email (409 EMAIL_TAKEN) under the email field', () => {
    const error = new ApiError({
      statusCode: 409,
      code: ErrorCode.EmailTaken,
      message: 'This email is already registered',
      details: [
        { field: 'email', message: 'This email is already registered' },
      ],
    });
    expect(registerFieldErrors(error)).toEqual({ email: EMAIL_TAKEN_MESSAGE });
  });

  it('maps validation details for the form fields and ignores others', () => {
    const error = new ApiError({
      statusCode: 400,
      code: ErrorCode.ValidationFailed,
      message: 'Validation failed',
      details: [
        {
          field: 'name',
          message: 'name must be shorter than or equal to 100 characters',
        },
        { field: 'password', message: 'password must have 8 to 72 characters' },
        { field: 'acceptTerms', message: 'acceptTerms must be true' },
        { field: 'role', message: 'property role should not exist' },
      ],
    });
    expect(registerFieldErrors(error)).toEqual({
      name: 'name must be shorter than or equal to 100 characters',
      password: 'password must have 8 to 72 characters',
      acceptTerms: 'acceptTerms must be true',
    });
  });

  it('returns no fields for other errors', () => {
    expect(registerFieldErrors(new Error('boom'))).toEqual({});
    expect(
      registerFieldErrors(
        new ApiError({
          statusCode: 500,
          code: ErrorCode.InternalError,
          message: 'x',
          details: [{ field: 'email', message: 'x' }],
        }),
      ),
    ).toEqual({});
  });
});

describe('registerErrorMessage', () => {
  it('explains a network failure and falls back to a generic message', () => {
    expect(registerErrorMessage(ApiError.network(new Error('down')))).toBe(
      NETWORK_MESSAGE,
    );
    expect(registerErrorMessage(new Error('boom'))).toBe(UNKNOWN_MESSAGE);
  });
});

describe('loginHref', () => {
  it('keeps a safe next, encoded', () => {
    expect(loginHref('/flights/f1?cabin=economy')).toBe(
      '/login?next=%2Fflights%2Ff1%3Fcabin%3Deconomy',
    );
  });

  it.each([
    null,
    '',
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    'javascript:alert(1)',
    '/login',
    '/register',
  ])('drops the unsafe next %j', (next) => {
    expect(loginHref(next)).toBe('/login');
  });
});
