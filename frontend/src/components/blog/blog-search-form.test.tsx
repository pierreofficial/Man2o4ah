import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { blogHref } from './blog';
import { BlogSearchForm } from './blog-search-form';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  push.mockReset();
});

describe('BlogSearchForm', () => {
  it('follows URL criteria changes (back/forward, Clear filters)', () => {
    const { rerender } = render(<BlogSearchForm initialQ="nile" />);
    const input = screen.getByRole('searchbox', { name: 'Search posts' });
    expect(input).toHaveValue('nile');

    rerender(<BlogSearchForm initialQ="luxor" />);
    expect(input).toHaveValue('luxor');

    rerender(<BlogSearchForm initialQ={undefined} />);
    expect(input).toHaveValue('');
  });

  it('shows the server error for an over-limit shared URL', () => {
    const tooLong = 'a'.repeat(151);
    render(
      <BlogSearchForm
        initialQ={tooLong}
        error="Search is limited to 150 characters."
      />,
    );
    expect(screen.getByRole('searchbox', { name: 'Search posts' })).toHaveValue(
      tooLong,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('150');
  });

  it('keeps an over-limit keyword with an inline error instead of navigating', async () => {
    const user = userEvent.setup();
    render(<BlogSearchForm />);
    const input = screen.getByRole('searchbox', { name: 'Search posts' });
    const tooLong = 'a'.repeat(151);

    await user.type(input, tooLong);
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(push).not.toHaveBeenCalled();
    expect(input).toHaveValue(tooLong);
    expect(screen.getByRole('alert')).toHaveTextContent('150');
  });

  it('accepts exactly 150 characters and keeps the tag filter', async () => {
    const user = userEvent.setup();
    render(<BlogSearchForm tag="egypt" />);
    const value = 'a'.repeat(150);

    await user.type(
      screen.getByRole('searchbox', { name: 'Search posts' }),
      value,
    );
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(push).toHaveBeenCalledWith(
      blogHref({ q: value, tag: 'egypt', page: 1 }),
    );
  });
});
