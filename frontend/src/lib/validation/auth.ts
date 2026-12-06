// Form schemas for the accounts pages (frontend.md §7). UX only: the backend validates again (GEN-13).
import { z } from 'zod';
import isEmail from 'validator/lib/isEmail';

/**
 * Uses the same validator.js defaults as LoginDto's @IsEmail(), including Unicode
 * and quoted local parts. Login accepts any non-empty
 * password (auth.md §4), so the password rule is not applied here.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .pipe(z.string().refine(isEmail, 'Enter a valid email address.')),
  password: z.string().min(1, 'Enter your password.'),
});

export type LoginValues = z.infer<typeof loginSchema>;

/**
 * The password rule (ACC-01), mirroring backend/src/modules/accounts/auth/password-rule.ts:
 * PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/. Lengths count UTF-16 code units, as that
 * regex does (no `u` flag), and only ASCII letters and digits count.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

export type PasswordRule = {
  id: 'min-length' | 'max-length' | 'letter' | 'digit';
  /** The live hint under the field. */
  label: string;
  /** The field error when the rule fails on submit. */
  message: string;
  test: (password: string) => boolean;
};

/** The one list both the live hints and registerSchema use. */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'min-length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    message: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'max-length',
    label: `No more than ${PASSWORD_MAX_LENGTH} characters`,
    message: `Use no more than ${PASSWORD_MAX_LENGTH} characters.`,
    test: (password) => password.length <= PASSWORD_MAX_LENGTH,
  },
  {
    id: 'letter',
    label: 'At least one letter (A to Z)',
    message: 'Add at least one letter (A to Z).',
    test: (password) => /[A-Za-z]/.test(password),
  },
  {
    id: 'digit',
    label: 'At least one digit (0 to 9)',
    message: 'Add at least one digit (0 to 9).',
    test: (password) => /[0-9]/.test(password),
  },
];

/**
 * The backend regex's `.` does not match line terminators. A password input strips
 * new lines, but U+2028 and U+2029 can still be pasted, so the schema refuses them too.
 */
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/;
export const PASSWORD_LINE_BREAK_MESSAGE =
  'Remove line breaks from the password.';

/**
 * A new password checked against PASSWORD_RULES and the line-break rule (registration and
 * password change). Not trimmed: the backend checks the password exactly as typed.
 */
function newPasswordSchema(emptyMessage: string) {
  return z.string().superRefine((password, context) => {
    if (password === '') {
      context.addIssue({ code: 'custom', message: emptyMessage });
      return;
    }
    for (const rule of PASSWORD_RULES) {
      if (!rule.test(password))
        context.addIssue({ code: 'custom', message: rule.message });
    }
    if (LINE_TERMINATOR.test(password))
      context.addIssue({
        code: 'custom',
        message: PASSWORD_LINE_BREAK_MESSAGE,
      });
  });
}

/**
 * The name limit. RegisterDto checks @MinLength(1) and @MaxLength(100) with validator.js isLength
 * (an emoji counts once); the User schema then checks `maxlength: 100` on the UTF-16 length
 * (an emoji counts twice). Registration must pass both. A non-empty string always has an isLength
 * of at least 1, so the minimum is a plain non-empty check and the maximum is the stricter UTF-16 length.
 */
export const NAME_MAX_LENGTH = 100;

/**
 * backend/src/modules/accounts/schemas/user.schema.ts `EMAIL`, checked after lowercasing when
 * the account is saved. Registration must pass it as well as RegisterDto's @IsEmail().
 */
export const USER_SCHEMA_EMAIL =
  /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export const TERMS_REQUIRED_MESSAGE =
  'Agree to the Terms and Privacy Policy to create an account.';

/**
 * The create account form (FE-12, ACC-01), mirroring what POST /api/auth/register accepts:
 * RegisterDto, then the User schema it saves to.
 */
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name.')
    .refine(
      (name) => name.length <= NAME_MAX_LENGTH,
      `Use no more than ${NAME_MAX_LENGTH} characters.`,
    ),
  // Both RegisterDto and the User schema trim and lowercase the email before checking it.
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .transform((email) => email.toLowerCase())
    .pipe(
      z
        .string()
        .refine(
          (email) => isEmail(email) && USER_SCHEMA_EMAIL.test(email),
          'Enter a valid email address.',
        ),
    ),
  password: newPasswordSchema('Enter a password.'),
  acceptTerms: z
    .boolean()
    .refine((accepted) => accepted, TERMS_REQUIRED_MESSAGE),
});

export type RegisterValues = z.infer<typeof registerSchema>;

/**
 * The set a new password form (FE-13, ACC-08, ACC-07a), mirroring ChangePasswordDto:
 * `currentPassword` only has to be non-empty (the rule isn't applied, so a temporary password
 * or one stored before the 72-character cap still works); `newPassword` follows the password rule.
 * Neither is trimmed. Whether the new password differs from a temporary one is checked only by
 * the backend, against the stored hash.
 */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: newPasswordSchema('Enter a new password.'),
});

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
