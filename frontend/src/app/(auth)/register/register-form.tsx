'use client';

import { useEffect, useId, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { CheckboxRow } from '@/components/ui/checkbox-row';
import { ErrorBanner } from '@/components/ui/error-banner';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import type { Me, Schemas } from '@/lib/api/types';
import { registerSchema, type RegisterValues } from '@/lib/validation/auth';
import { destinationForLoggedIn } from '../login/login';
import loginStyles from '../login/login.module.css';
import { PasswordRules } from './password-rules';
import styles from './register.module.css';
import {
  ACCOUNT_CREATED_MESSAGE,
  REGISTER_FIELDS,
  loginHref,
  registerErrorMessage,
  registerFieldErrors,
} from './register';

/**
 * Name, email, password and terms consent (FE-12, ACC-01). Registering does not log in:
 * on success it shows a toast and sends the guest to the login page, keeping a safe `next`.
 */
export function RegisterForm() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');

  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', acceptTerms: false },
  });
  const password = useWatch({ control, name: 'password' });
  const [formError, setFormError] = useState<string | null>(null);
  // Counts failed attempts so the same message is announced again on a repeat failure.
  const [attempt, setAttempt] = useState(0);
  // After success the page navigates away: keep the button disabled until it does.
  const [leaving, setLeaving] = useState(false);
  const formErrorId = `${useId()}-form-error`;
  const rulesId = `${useId()}-password-rules`;

  // Guests only, checked the same way as the login page (FE-11): the shell is static and
  // proxy.ts makes no role decisions, so a logged-in user is sent on from here. For a guest,
  // GET /api/auth/me and the client's refresh retry both answer 401, which is expected.
  useEffect(() => {
    let cancelled = false;
    apiFetch<Me>('/auth/me')
      .then((me) => {
        if (!cancelled) router.replace(destinationForLoggedIn(me));
      })
      .catch(() => {
        // A guest (401) or the backend is unreachable: keep showing the form.
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onValid(values: RegisterValues) {
    setFormError(null);
    const body: Schemas['RegisterDto'] = {
      name: values.name,
      email: values.email,
      password: values.password,
      acceptTerms: true,
    };
    try {
      await apiFetch<Schemas['AuthUserResponseDto']>('/auth/register', {
        method: 'POST',
        json: body,
      });
      // No auto-login (ACC-01): no login call and no session; the user logs in next.
      setLeaving(true);
      toast.success(ACCOUNT_CREATED_MESSAGE);
      router.replace(loginHref(next));
    } catch (error) {
      // Keep the name, email and consent; clear only the password, as the login form does (GEN-16).
      setValue('password', '');
      setAttempt((n) => n + 1);
      const fields = registerFieldErrors(error);
      const failed = REGISTER_FIELDS.filter((field) => fields[field]);
      if (failed.length > 0) {
        for (const field of failed) setError(field, { message: fields[field] });
        setFocus(failed[0]);
        return;
      }
      setFormError(registerErrorMessage(error));
      setFocus('password');
    }
  }

  return (
    <>
      <form
        noValidate
        onSubmit={handleSubmit(onValid)}
        className={loginStyles.form}
      >
        {formError && (
          <ErrorBanner key={attempt} id={formErrorId} message={formError} />
        )}
        <TextField
          label="Name"
          autoComplete="name"
          required
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.password?.message}
          aria-describedby={formError ? `${formErrorId} ${rulesId}` : rulesId}
          {...register('password')}
        />
        <PasswordRules id={rulesId} password={password} />
        <CheckboxRow
          label={
            <>
              I agree to the{' '}
              {/* No prefetch until the legal page (P49) exists. */}
              <TextLink
                href="/legal"
                prefetch={false}
                className={styles.termsLink}
              >
                Terms and Privacy Policy
              </TextLink>
            </>
          }
          required
          error={errors.acceptTerms?.message}
          {...register('acceptTerms')}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={isSubmitting || leaving}
        >
          Create account
        </Button>
      </form>
      <p className={`${loginStyles.switch} type-body-sm`}>
        Already have an account?{' '}
        <TextLink href={loginHref(next)}>Log in</TextLink>
      </p>
    </>
  );
}
