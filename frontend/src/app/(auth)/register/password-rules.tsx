'use client';

import { useState } from 'react';
import { Circle, CircleCheck } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { PASSWORD_RULES } from '@/lib/validation/auth';
import styles from './register.module.css';

type PasswordRulesProps = {
  /** The list's id, for the password input's aria-describedby. */
  id: string;
  password: string;
};

/** "At least 8 characters: met." for each rule whose state changed. */
function changeMessage(
  previous: readonly boolean[],
  current: readonly boolean[],
) {
  const parts: string[] = [];
  PASSWORD_RULES.forEach((rule, i) => {
    if (previous[i] !== current[i])
      parts.push(`${rule.label}: ${current[i] ? 'met' : 'not met'}.`);
  });
  return parts.join(' ');
}

/**
 * Live password rule hints (FE-12, ACC-01), built from the same PASSWORD_RULES as registerSchema.
 * Each rule shows its state with an icon shape and text, not colour alone (DESIGN.md section 3.3).
 * A polite live region announces only the rules that flipped, not every keystroke.
 */
export function PasswordRules({ id, password }: PasswordRulesProps) {
  const results = PASSWORD_RULES.map((rule) => rule.test(password));
  const key = results.map((met) => (met ? '1' : '0')).join('');

  // Compare with the last render's states while rendering (no effect needed).
  const [previousKey, setPreviousKey] = useState(key);
  const [announcement, setAnnouncement] = useState('');
  if (previousKey !== key) {
    setPreviousKey(key);
    setAnnouncement(
      changeMessage(
        [...previousKey].map((c) => c === '1'),
        results,
      ),
    );
  }

  return (
    <>
      {/* No aria-label: the input's description must read the rules themselves. */}
      <ul id={id} className={styles.rules}>
        {PASSWORD_RULES.map((rule, i) => (
          <li
            key={rule.id}
            className={`${styles.rule} type-body-sm`}
            data-met={results[i]}
          >
            <span className={styles.ruleIcon}>
              <Icon icon={results[i] ? CircleCheck : Circle} size={16} />
            </span>
            <span>
              {rule.label}
              <span className="visually-hidden">
                {results[i] ? ': met' : ': not met'}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="visually-hidden">
        {announcement}
      </p>
    </>
  );
}
