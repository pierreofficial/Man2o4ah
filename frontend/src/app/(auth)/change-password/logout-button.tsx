'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api/client';
import { changePasswordErrorMessage } from './change-password';
import styles from './change-password.module.css';

/**
 * The page's only way out (no menu, FE-13). POST /api/auth/logout is idempotent and clears both
 * cookies even for an expired session (ACC-06), so only a network or server failure stays here.
 * Same pattern as the login form: the browser call lets the Set-Cookie headers land (frontend.md section 5).
 */
export function LogoutButton({ email }: { email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onLogout() {
    setPending(true);
    setError(null);
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } catch (e) {
      setError(changePasswordErrorMessage(e));
      setPending(false);
      return;
    }
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className={styles.account}>
      <p className={`${styles.signedIn} type-body-sm`}>
        Signed in as <span className={styles.email}>{email}</span>
      </p>
      <Button
        type="button"
        variant="secondary"
        size="compact"
        loading={pending}
        onClick={onLogout}
      >
        Log out
      </Button>
      {error && (
        <p role="alert" className={`${styles.error} type-body-sm`}>
          {error}
        </p>
      )}
    </div>
  );
}
