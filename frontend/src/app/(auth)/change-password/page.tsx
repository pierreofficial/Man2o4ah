import type { Metadata } from 'next';
import { Logo } from '@/components/ui/logo';
import { requireUser } from '@/lib/auth';
import loginStyles from '../login/login.module.css';
import { ChangePasswordForm } from './change-password-form';
import { LogoutButton } from './logout-button';
import styles from './change-password.module.css';

export const metadata: Metadata = {
  title: 'Set a new password | Voyara',
  robots: { index: false, follow: false },
};

/**
 * P13 Set a new password (FE-13, ACC-07a, ACC-08, ACC-13). Logged in only, rendered on the
 * server: requireUser reads GET /api/auth/me with the request's cookies and sends a guest to
 * `/login?next=/change-password`. `allowPasswordChange` lets an account with a temporary
 * password stay here, while every other protected page sends it here (lib/auth.ts).
 * No menu: the logo is not a link and the only other control is log out.
 */
export default async function ChangePasswordPage() {
  const me = await requireUser({ allowPasswordChange: true });

  return (
    <main id="main" className={loginStyles.page}>
      <Logo />
      <section
        aria-labelledby="change-password-title"
        className={loginStyles.box}
      >
        <h1 id="change-password-title" className="type-box-title">
          Set a new password
        </h1>
        {me.mustChangePassword && (
          <p className={`${styles.intro} type-body-sm`}>
            Your account has a temporary password. Set a new password to
            continue.
          </p>
        )}
        <ChangePasswordForm
          email={me.email}
          role={me.role}
          forced={me.mustChangePassword}
        />
        <LogoutButton email={me.email} />
      </section>
    </main>
  );
}
