import type { Metadata } from 'next';
import { ShieldX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { requireUser } from '@/lib/auth';
import type { Role } from '@/lib/api/types';
import { landingFor, ROLES } from '@/lib/routes';
import styles from './no-access.module.css';

export const metadata: Metadata = {
  title: 'No access | Voyara',
  robots: { index: false, follow: false },
};

/** How each role is named in the message (DESIGN.md section 14: plain and specific). */
const ROLE_LABEL: Record<Role, string> = {
  user: 'travellers',
  admin: 'administrators',
  airline_moderator: 'airline moderators',
  hotel_moderator: 'hotel moderators',
};

/** `/no-access?role=admin,hotel_moderator` → the known roles, ignoring anything else. */
function parseRoles(value: string | string[] | undefined): Role[] {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '');
  const roles: Role[] = [];
  for (const part of raw.split(',')) {
    const role = part.trim();
    if ((ROLES as readonly string[]).includes(role)) roles.push(role as Role);
  }
  return roles;
}

/**
 * FE-50: a signed-in user opened a page that belongs to another role.
 * requireRole redirects here with the page's role(s); the user gets a way back
 * to their own landing page (GEN-16: understandable error and recovery).
 */
export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireUser();
  const roles = parseRoles((await searchParams).role);
  const forRoles = roles.length
    ? roles.map((role) => ROLE_LABEL[role]).join(' or ')
    : 'another part of the site';

  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">No access</h1>
      <EmptyState
        icon={ShieldX}
        title={`This page is for ${forRoles}`}
        description="Your account doesn't have access to this page. Go back to the part of Voyara that belongs to your account."
        action={
          <Button
            variant="primary"
            href={landingFor(me.role)}
            prefetch={false}
          >
            Go to your home
          </Button>
        }
      />
    </main>
  );
}
