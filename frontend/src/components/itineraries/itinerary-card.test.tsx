import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { ItineraryCard } from './itinerary-card';

describe('ItineraryCard', () => {
  it('links the whole card to the public itinerary page', () => {
    render(
      <ItineraryCard
        id="abc123"
        title="Classic Nile & Red Sea"
        authorName="Aisha Rawahi"
        countries={['Egypt']}
        dayCount={5}
      />,
    );
    const link = screen.getByRole('link', { name: 'Classic Nile & Red Sea' });
    expect(link).toHaveAttribute('href', '/explore/abc123');
    expect(link).toHaveAccessibleDescription(
      'by Aisha Rawahi · Egypt · 5 days',
    );
  });

  it('exposes the heading level so a list never skips one', () => {
    render(
      <ItineraryCard id="x" title="Nile trip" dayCount={2} titleAs="h2" />,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'Nile trip' }),
    ).toBeInTheDocument();
  });

  it('formats a one-day itinerary in the singular', () => {
    render(<ItineraryCard id="x" title="Cairo weekend" dayCount={1} />);
    expect(
      screen.getByRole('link', { name: 'Cairo weekend' }),
    ).toHaveAccessibleDescription('1 day');
  });

  it('without a cover renders the shared placeholder, never a broken img', async () => {
    const { container } = render(
      <ItineraryCard id="x" title="No cover" dayCount={3} />,
    );
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('photo-card-placeholder')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders the cover when one is supplied', () => {
    render(
      <ItineraryCard
        id="x"
        title="With cover"
        dayCount={2}
        coverSrc="/dev/sample-photo.svg"
      />,
    );
    expect(screen.getByRole('img', { name: 'With cover' })).toHaveAttribute(
      'src',
      '/dev/sample-photo.svg',
    );
  });

  it('omits an empty caption instead of a dangling separator', () => {
    render(<ItineraryCard id="x" title="Solo" dayCount={4} />);
    expect(
      screen.getByRole('link', { name: 'Solo' }),
    ).toHaveAccessibleDescription('4 days');
  });
});
