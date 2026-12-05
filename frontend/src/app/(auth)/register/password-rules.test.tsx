import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PASSWORD_RULES } from '@/lib/validation/auth';
import { PasswordRules } from './password-rules';

function states() {
  return within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
}

describe('PasswordRules', () => {
  it('lists every schema rule with its state as text, not colour alone', () => {
    const { container } = render(<PasswordRules id="rules" password="" />);
    expect(screen.getByRole('list')).toHaveAttribute('id', 'rules');
    expect(states()).toEqual([
      'At least 8 characters: not met',
      'No more than 72 characters: met',
      'At least one letter (A to Z): not met',
      'At least one digit (0 to 9): not met',
    ]);
    expect(screen.getAllByRole('listitem')).toHaveLength(PASSWORD_RULES.length);
    // The icon shape changes with the state too (check vs empty circle), hidden from screen readers.
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(
      4,
    );
    expect(container.querySelectorAll('.lucide-circle-check')).toHaveLength(1);
  });

  it('announces nothing until a rule changes', () => {
    render(<PasswordRules id="rules" password="" />);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('announces only the rules that flipped', () => {
    const { rerender } = render(<PasswordRules id="rules" password="" />);
    rerender(<PasswordRules id="rules" password="a" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'At least one letter (A to Z): met.',
    );
    // A keystroke that changes no rule keeps the last message instead of announcing again.
    rerender(<PasswordRules id="rules" password="ab" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'At least one letter (A to Z): met.',
    );
    rerender(<PasswordRules id="rules" password="" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'At least one letter (A to Z): not met.',
    );
  });

  it('flips the maximum rule above 72 characters', () => {
    const { rerender } = render(
      <PasswordRules id="rules" password={`a1${'x'.repeat(70)}`} />,
    );
    expect(states()[1]).toBe('No more than 72 characters: met');
    rerender(<PasswordRules id="rules" password={`a1${'x'.repeat(71)}`} />);
    expect(states()[1]).toBe('No more than 72 characters: not met');
    expect(screen.getByRole('status')).toHaveTextContent(
      'No more than 72 characters: not met.',
    );
  });
});
