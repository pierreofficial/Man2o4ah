import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { PostCard } from './post-card';

describe('PostCard', () => {
  it('links the whole card to the post and exposes excerpt, likes and comments as its description', async () => {
    const { container } = render(
      <PostCard
        id="post1"
        title="Three days in Cairo"
        authorName="Aisha Rawahi"
        publishedAt="2026-11-15T12:00:00.000Z"
        excerpt="Start at the pyramids early in the morning."
        likeCount={3}
        commentCount={1}
      />,
    );
    const link = screen.getByRole('link', { name: 'Three days in Cairo' });
    expect(link).toHaveAttribute('href', '/blog/post1');
    expect(link).toHaveAccessibleDescription(
      /Start at the pyramids early in the morning\./,
    );
    expect(link).toHaveAccessibleDescription(/3 likes/);
    expect(link).toHaveAccessibleDescription(/1 comment(?!s)/);
    expect(screen.getByText('Nov 15, 2026')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('uses singular and plural labels for the counts', () => {
    const { rerender } = render(
      <PostCard id="p" title="One" likeCount={1} commentCount={1} />,
    );
    expect(screen.getByText('like')).toBeInTheDocument();
    expect(screen.getByText('comment')).toBeInTheDocument();

    rerender(<PostCard id="p" title="Many" likeCount={4} commentCount={2} />);
    expect(screen.getByText('likes')).toBeInTheDocument();
    expect(screen.getByText('comments')).toBeInTheDocument();
  });

  it('without a cover renders the placeholder, never a broken img', async () => {
    const { container } = render(
      <PostCard id="p" title="No cover" likeCount={0} commentCount={0} />,
    );
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('post-card-placeholder')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders the cover when one is supplied', () => {
    render(
      <PostCard
        id="p"
        title="With cover"
        imageSrc="/dev/sample-photo.svg"
        imageAlt="Cairo at dusk"
        likeCount={0}
        commentCount={0}
      />,
    );
    expect(screen.getByRole('img', { name: 'Cairo at dusk' })).toHaveAttribute(
      'src',
      '/dev/sample-photo.svg',
    );
  });

  it('a missing author falls back to a neutral label', () => {
    render(
      <PostCard
        id="p"
        title="No author"
        authorName={null}
        likeCount={2}
        commentCount={0}
      />,
    );
    const link = screen.getByRole('link', { name: 'No author' });
    expect(screen.getByText('Unknown author')).toBeInTheDocument();
    expect(link).toHaveAccessibleDescription(/2 likes/);
    expect(link).toHaveAccessibleDescription(/0 comments/);
  });
});
