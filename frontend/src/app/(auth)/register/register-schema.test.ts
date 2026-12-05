import isEmail from 'validator/lib/isEmail';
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

/** Copied from backend/src/modules/accounts/schemas/user.schema.ts (EMAIL). */
const BACKEND_USER_EMAIL =
  /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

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

  it('limits the trimmed name to 100 UTF-16 units, as the User schema maxlength does', () => {
    expect(errors({ name: 'a'.repeat(100) })).toEqual({});
    expect(errors({ name: ` ${'a'.repeat(100)} ` })).toEqual({});
    expect(errors({ name: 'a'.repeat(101) })).toEqual({
      name: ['Use no more than 100 characters.'],
    });
    // RegisterDto's isLength counts an emoji once, but the User schema counts its two UTF-16 units.
    expect(errors({ name: '🌍'.repeat(50) })).toEqual({});
    expect(errors({ name: '🌍'.repeat(51) })).toEqual({
      name: ['Use no more than 100 characters.'],
    });
  });

  it('accepts any one-character name, as RegisterDto @MinLength(1) does', () => {
    // validator.js isLength counts even a lone variation selector as one character.
    expect(errors({ name: String.fromCharCode(0xfe0f) })).toEqual({});
    expect(errors({ name: 'A' })).toEqual({});
  });

  it.each([
    'sara@example.com',
    'sara.ali+trips@mail.example.co',
    'SARA_ALI%1@Example-Mail.COM',
  ])(
    'accepts the email %j that RegisterDto and the User schema accept',
    (email) => {
      expect(errors({ email })).toEqual({});
    },
  );

  // RegisterDto's @IsEmail() accepts these, but the User schema's EMAIL refuses them on save.
  it.each([
    'jos' + String.fromCharCode(0xe9) + '@example.com',
    '"sara smith"@example.com',
    "o'brien@example.com",
    'sara@example.c0m',
  ])('rejects the email %j that the User schema refuses', (email) => {
    expect(errors({ email })).toEqual({
      email: ['Enter a valid email address.'],
    });
  });

  it.each([
    'sara@example.com',
    ' Sara@Example.COM ',
    'a..b@example.com',
    '.sara@example.com',
    'sara@-example.com',
    'sara@example..com',
    'sara@localhost',
    'sara@127.0.0.1',
    'sara@[127.0.0.1]',
    'sara@example.travel',
    'sara@sub.example.co.uk',
    'jos' + String.fromCharCode(0xe9) + '@example.com',
    'sara@exämple.com',
    `${'a'.repeat(64)}@example.com`,
    `${'a'.repeat(65)}@example.com`,
  ])(
    'agrees with RegisterDto plus the User schema for the email %j',
    (email) => {
      const normalized = email.trim().toLowerCase();
      const backendAccepts =
        isEmail(normalized) && BACKEND_USER_EMAIL.test(normalized);
      expect(!('email' in errors({ email }))).toBe(backendAccepts);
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
