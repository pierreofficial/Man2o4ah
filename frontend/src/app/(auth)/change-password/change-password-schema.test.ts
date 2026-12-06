import { describe, expect, it } from 'vitest';
import {
  PASSWORD_LINE_BREAK_MESSAGE,
  PASSWORD_RULES,
  changePasswordSchema,
  type ChangePasswordValues,
} from '@/lib/validation/auth';

/** Copied from backend/src/modules/accounts/auth/password-rule.ts (PASSWORD_RULE). */
const BACKEND_PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

/**
 * Test passwords are built in code, not written as literals: `letters` ASCII letters followed by
 * `digits` digits, so each case states exactly which rule edge it hits.
 */
function makePassword({
  letters = 0,
  digits = 0,
}: {
  letters?: number;
  digits?: number;
}): string {
  return 'a'.repeat(letters) + '1'.repeat(digits);
}

const valid: ChangePasswordValues = {
  currentPassword: makePassword({ letters: 9, digits: 5 }),
  newPassword: makePassword({ letters: 7, digits: 4 }),
};

function errors(values: Partial<ChangePasswordValues>) {
  const result = changePasswordSchema.safeParse({ ...valid, ...values });
  if (result.success) return {};
  const out: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0]);
    (out[field] ??= []).push(issue.message);
  }
  return out;
}

function message(id: (typeof PASSWORD_RULES)[number]['id']) {
  return PASSWORD_RULES.find((rule) => rule.id === id)!.message;
}

describe('changePasswordSchema (mirrors ChangePasswordDto)', () => {
  it('accepts a current password and a new one that meets the rule', () => {
    expect(errors({})).toEqual({});
  });

  it('asks for both fields when empty', () => {
    expect(errors({ currentPassword: '', newPassword: '' })).toEqual({
      currentPassword: ['Enter your current password.'],
      newPassword: ['Enter a new password.'],
    });
  });

  it('does not apply the password rule to the current password', () => {
    // A temporary or pre-cap password still works: the DTO only needs a non-empty string.
    expect(errors({ currentPassword: makePassword({ letters: 1 }) })).toEqual(
      {},
    );
    expect(errors({ currentPassword: 'a1'.repeat(40) })).toEqual({});
    expect(errors({ currentPassword: ' ' })).toEqual({});
  });

  it('applies every password rule to the new password', () => {
    expect(
      errors({ newPassword: makePassword({ letters: 3, digits: 1 }) })
        .newPassword,
    ).toEqual([message('min-length')]);
    expect(
      errors({ newPassword: makePassword({ letters: 1, digits: 72 }) })
        .newPassword,
    ).toEqual([message('max-length')]);
    expect(
      errors({ newPassword: makePassword({ digits: 8 }) }).newPassword,
    ).toEqual([message('letter')]);
    expect(
      errors({ newPassword: makePassword({ letters: 8 }) }).newPassword,
    ).toEqual([message('digit')]);
    // U+2028 LINE SEPARATOR: the backend regex's `.` does not match it.
    expect(
      errors({
        newPassword: `${makePassword({ letters: 3 })}\u2028${makePassword({ digits: 4 })}`,
      }).newPassword,
    ).toEqual([PASSWORD_LINE_BREAK_MESSAGE]);
  });

  it('does not trim either password', () => {
    const spaced = {
      currentPassword: ` ${makePassword({ letters: 4 })} ${makePassword({ digits: 1 })} `,
      newPassword: ` ${makePassword({ letters: 7 })} ${makePassword({ digits: 4 })} `,
    };
    expect(changePasswordSchema.parse(spaced)).toEqual(spaced);
  });

  it('agrees with the backend rule on the boundaries', () => {
    const samples = [
      makePassword({ letters: 6, digits: 2 }),
      makePassword({ letters: 6, digits: 1 }),
      `a1${'x'.repeat(70)}`,
      `a1${'x'.repeat(71)}`,
      // Non-ASCII letters and digits do not count for the backend.
      '\u00e9\u00e9\u00e9\u00e9\u00e9\u00e912',
      `${makePassword({ letters: 7 })}\u0661`,
      `${makePassword({ letters: 4 })} ${makePassword({ letters: 4 })} ${makePassword({ digits: 1 })}`,
      `${makePassword({ letters: 3 })}\t${makePassword({ letters: 4, digits: 1 })}`,
    ];
    for (const newPassword of samples) {
      expect(
        changePasswordSchema.safeParse({ ...valid, newPassword }).success,
        newPassword,
      ).toBe(BACKEND_PASSWORD_RULE.test(newPassword));
    }
  });
});
