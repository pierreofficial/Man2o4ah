import { describe, expect, it } from 'vitest';
import {
  PASSWORD_LINE_BREAK_MESSAGE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RULES,
  TERMS_REQUIRED_MESSAGE,
  registerSchema,
  type RegisterValues,
} from '@/lib/validation/auth';

/** Copied from backend/src/modules/accounts/auth/password-rule.ts (PASSWORD_RULE). */
const BACKEND_PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

const valid: RegisterValues = {
  name: 'Sara Ali',
  email: 'sara@example.com',
  password: 'Journey2027',
  acceptTerms: true,
};

function errors(values: Partial<RegisterValues>) {
  const result = registerSchema.safeParse({ ...valid, ...values });
  if (result.success) return {};
  const out: Record<string, string[]> = {};
  for (const issue of result.error.issues)
    (out[String(issue.path[0])] ??= []).push(issue.message);
  return out;
}

describe('registerSchema', () => {
  it('accepts a valid form, trimming the name and trimming and lowercasing the email like RegisterDto', () => {
    expect(
      registerSchema.parse({
        ...valid,
        name: '  Sara Ali ',
        email: ' Sara@Example.COM ',
      }),
    ).toEqual({
      name: 'Sara Ali',
      email: 'sara@example.com',
      password: 'Journey2027',
      acceptTerms: true,
    });
  });

  it('keeps the password exactly as typed (the backend does not trim it)', () => {
    expect(
      registerSchema.parse({ ...valid, password: ' Journey2027 ' }),
    ).toHaveProperty('password', ' Journey2027 ');
  });

  it('asks for missing values and the consent', () => {
    expect(
      errors({ name: '  ', email: '', password: '', acceptTerms: false }),
    ).toEqual({
      name: ['Enter your name.'],
      email: ['Enter your email address.'],
      password: ['Enter a password.'],
      acceptTerms: [TERMS_REQUIRED_MESSAGE],
    });
  });

  it('limits the name to 100 characters after trimming, counting like validator.js isLength', () => {
    expect(errors({ name: 'a'.repeat(100) })).toEqual({});
    expect(errors({ name: ` ${'a'.repeat(100)} ` })).toEqual({});
    expect(errors({ name: 'a'.repeat(101) })).toEqual({
      name: ['Use no more than 100 characters.'],
    });
    // An emoji is one character for isLength (a surrogate pair counts once).
    expect(errors({ name: '🌍'.repeat(100) })).toEqual({});
    expect(errors({ name: '🌍'.repeat(101) })).toHaveProperty('name');
  });

  it.each(['josé@example.com', '"sara smith"@example.com'])(
    'accepts the backend-valid email %j',
    (email) => {
      expect(errors({ email })).toEqual({});
    },
  );

  it.each(['sara', 'sara@', 'sara@example', '@example.com'])(
    'rejects the malformed email %j',
    (email) => {
      expect(errors({ email })).toEqual({
        email: ['Enter a valid email address.'],
      });
    },
  );

  it('reports every broken password rule with the rule message', () => {
    expect(errors({ password: 'abc' })).toEqual({
      password: [
        'Use at least 8 characters.',
        'Add at least one digit (0 to 9).',
      ],
    });
    expect(errors({ password: '12345678' })).toEqual({
      password: ['Add at least one letter (A to Z).'],
    });
    expect(errors({ password: `a1${'x'.repeat(71)}` })).toEqual({
      password: ['Use no more than 72 characters.'],
    });
  });

  it('accepts the length boundaries 8 and 72', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(72);
    expect(errors({ password: 'abcdefg1' })).toEqual({});
    expect(errors({ password: 'abcdef1' })).toHaveProperty('password');
    expect(errors({ password: `a1${'x'.repeat(70)}` })).toEqual({});
  });

  it('refuses a pasted line separator, as the backend regex does', () => {
    expect(errors({ password: 'Journey2027\u2028' })).toEqual({
      password: [PASSWORD_LINE_BREAK_MESSAGE],
    });
  });

  it.each([
    '',
    'a',
    'abcdefg1',
    'abcdef1',
    '12345678',
    'abcdefgh',
    'ABCDEFG1',
    'pass word 1',
    'pässwörd1',
    'ééééééé1',
    'éééééééé1',
    '١٢٣٤٥٦٧٨a',
    '𝟏𝟐𝟑𝟒abcd',
    'abc😀😀1',
    `a1${'x'.repeat(70)}`,
    `a1${'x'.repeat(71)}`,
    `a1${'😀'.repeat(35)}`,
    `a1${'😀'.repeat(36)}`,
    'Journey2027\n',
    'Journey2027\r',
    'Journey\u20282027',
    'Journey\u20292027',
    'Journey\t2027',
  ])('agrees with the backend password regex for %j', (password) => {
    const schemaAccepts = !('password' in errors({ password }));
    expect(schemaAccepts).toBe(BACKEND_PASSWORD_RULE.test(password));
  });

  it('builds the live hints from the same rules', () => {
    expect(PASSWORD_RULES.map((rule) => rule.label)).toEqual([
      'At least 8 characters',
      'No more than 72 characters',
      'At least one letter (A to Z)',
      'At least one digit (0 to 9)',
    ]);
  });
});
