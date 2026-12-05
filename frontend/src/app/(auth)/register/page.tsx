import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Logo } from '@/components/ui/logo';
import { Skeleton } from '@/components/ui/skeleton';
import loginStyles from '../login/login.module.css';
import { RegisterForm } from './register-form';

export const metadata: Metadata = {
  title: 'Create account | Voyara',
  description:
    'Create a Voyara account to book trips, plan itineraries and write posts.',
};

/** Shown until the client form reads `next` from the URL. */
function RegisterFormSkeleton() {
  return (
    <div aria-busy="true" className={loginStyles.form}>
      <Skeleton variant="block" height={68} />
      <Skeleton variant="block" height={68} />
      <Skeleton variant="block" height={68} />
      <Skeleton variant="block" height={52} />
    </div>
  );
}

/**
 * Create account page (FE-12, ACC-01). A static shell like the login page: nothing is read on
 * the server, so the page is prerendered; the client form reads `?next` and sends a logged-in
 * user on (DESIGN.md section 16, "Auth & Account Settings").
 */
export default function RegisterPage() {
  return (
    <main id="main" className={loginStyles.page}>
      <Logo href="/" />
      <section aria-labelledby="register-title" className={loginStyles.box}>
        <h1 id="register-title" className="type-box-title">
          Create account
        </h1>
        <Suspense fallback={<RegisterFormSkeleton />}>
          <RegisterForm />
        </Suspense>
      </section>
    </main>
  );
}
