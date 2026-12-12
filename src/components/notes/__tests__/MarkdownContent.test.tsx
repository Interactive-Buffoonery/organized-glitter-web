import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import MarkdownContent from '../MarkdownContent';

describe('MarkdownContent', () => {
  it('allows long download URLs to wrap within a narrow column', () => {
    const { container } = render(
      <MarkdownContent content={'https://example.com/' + 'a'.repeat(300)} />
    );
    expect(container.firstElementChild).toHaveClass('[overflow-wrap:anywhere]');
  });

  it('does not render raw HTML from note content', () => {
    render(<MarkdownContent content={'<img src=x onerror=alert(1)>Safe text'} />);

    expect(screen.getByText(/Safe text/)).toBeInTheDocument();
    expect(document.querySelector('img')).not.toBeInTheDocument();
  });

  it('removes unsafe link destinations', () => {
    render(<MarkdownContent content="[Bad link](javascript:alert(1))" />);

    const linkText = screen.getByText('Bad link');

    expect(linkText.closest('a')).toBeNull();
  });

  it.each([
    '<p></p>',
    '<p><br></p>',
    '<p>Fake local progress note for app testing.</p>',
    '<!-- hidden comment -->',
  ])('returns null when raw HTML stripping leaves no visible text: %s', content => {
    const { container } = render(<MarkdownContent content={content} />);

    expect(container.firstChild).toBeNull();
  });

  it('renders visible Markdown that follows a stripped HTML block after a blank line', () => {
    render(<MarkdownContent content={'<p>Legacy paragraph</p>\n\nVisible markdown note'} />);

    expect(screen.getByText('Visible markdown note')).toBeInTheDocument();
    expect(screen.queryByText(/Legacy paragraph/)).not.toBeInTheDocument();
  });
});
