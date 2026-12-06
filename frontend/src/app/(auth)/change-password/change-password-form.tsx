'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { TextField } from '@/components/ui/text-field';
import { apiFetch } from '@/lib/api/client';
import type { Role, Schemas } from '@/lib/api/types';
import { landingFor, loginUrl } from '@/lib/routes';
import {
  changePasswordSchema,
  type ChangePasswordValues,
} from '@/lib/validation/auth';
import { destinationAfterLogin } from '../login/login';
import loginStyles from '../login/login.module.css';
import { PasswordRules } from '../register/password-rules';
import {
  CHANGE_PASSWORD_FIELDS,
  changePasswordErrorMessage,
  changePasswordFieldErrors,
} from './change-password';

type ChangePasswordFormProps = {
  /** The signed-in account's email: logs in again after the change, and fills the username hint. */
  email: string;
  role: Role;
  /** True while the account has a temporary password (`mustChangePassword`). */
  forced: boolean;
};

/**
 * Current and new password (FE-13, ACC-08, ACC-07a, ACC-13). PATCH /api/auth/change-password
 * clears `mustChangePassword` but also ends every session and clears both cookies (auth.md
 * section 4: "log in again with the new password"). So on success the form logs in again with
 * the email and the new password, which sets fresh cookies, and goes to the role's landing page.
 * The guards read the user from GET /api/auth/me on each server render, so the refreshed render
 * sees the cleared flag. No toast (the ticket lists none).
 */
export function ChangePasswordForm({
  email,
  role,
  forced,
}: ChangePasswordFormProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const newPassword = useWatch({ control, name: 'newPassword' });
  const [formError, setFormError] = useState<string | null>(null);
  // Counts failed attempts so the same message is announced again on a repeat failure.
  const [attempt, setAttempt] = useState(0);
  // After success the page navigates away: keep the button disabled until it does.
  const [leaving, setLeaving] = useState(false);
  const formErrorId = `${useId()}-form-error`;
  const rulesId = `${useId()}-password-rules`;

  async function onValid(values: ChangePasswordValues) {
    setFormError(null);
    try {
      await apiFetch<void>('/auth/change-password', {
        method: 'PATCH',
        json: values satisfies Schemas['ChangePasswordDto'],
      });
    } catch (error) {
      setAttempt((n) => n + 1);
      const fields = changePasswordFieldErrors(error);
      const failed = CHANGE_PASSWORD_FIELDS.filter((field) => fields[field]);
      if (failed.length > 0) {
        // A wrong current password has to be typed again; the new one is kept (GEN-16).
        if (fields.currentPassword) setValue('currentPassword', '');
        for (const field of failed) setError(field, { message: fields[field] });
        setFocus(failed[0]);
        return;
      }
      setFormError(changePasswordErrorMessage(error));
      setFocus('currentPassword');
      return;
    }

    // The password is changed and the old session is gone: log in again with the new one.
    setLeaving(true);
    try {
      const { user } = await apiFetch<Schemas['AuthUserResponseDto']>(
        '/auth/login',
        {
          method: 'POST',
          json: {
            email,
            password: values.newPassword,
          } satisfies Schemas['LoginDto'],
        },
      );
      router.replace(destinationAfterLogin(user, null));
    } catch {
      // Rare (the backend is unreachable): the password is already changed, so log in by hand.
      router.replace(loginUrl(landingFor(role)));
    }
    router.refresh();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onValid)}
      className={loginStyles.form}
    >
      {formError && (
        <ErrorBanner key={attempt} id={formErrorId} message={formError} />
      )}
      {/* Tells password managers which account the new password belongs to. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <TextField
        label="Current password"
        hint={forced ? 'The temporary password you were given.' : undefined}
        type="password"
        autoComplete="current-password"
        required
        error={errors.currentPassword?.message}
        aria-describedby={formError ? formErrorId : undefined}
        {...register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        error={errors.newPassword?.message}
        aria-describedby={rulesId}
        {...register('newPassword')}
      />
      <PasswordRules id={rulesId} password={newPassword} />
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={isSubmitting || leaving}
      >
        Set new password
      </Button>
    </form>
  );
}
