import { render, screen } from '@testing-library/react';
import { Plus } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { Button } from './button';

const Dot = () => <span />;

// Static markup skips effects: a mark added later would animate the padding on screen.
it('marks icon buttons in their first render', () => {
  const marked = (button: React.ReactElement) =>
    renderToStaticMarkup(button).includes('data-has-icon=""');

  expect({
    icon: marked(
      <Button>
        <Plus /> Add
      </Button>
    ),
    fragment: marked(
      <Button>
        <>{[<Plus key="a" />]}</>
      </Button>
    ),
    link: marked(
      <Button asChild>
        <a href="/">
          <Plus /> Add
        </a>
      </Button>
    ),
    text: marked(<Button>Add</Button>),
    nested: marked(
      <Button>
        <span>
          <Plus />
        </span>
      </Button>
    ),
  }).toEqual({ icon: true, fragment: true, link: true, text: false, nested: false });
});

it('follows the rendered element when an icon comes and goes or is not an svg', () => {
  const { rerender } = render(<Button>Save</Button>);
  const button = screen.getByRole('button');
  rerender(
    <Button>
      <Plus /> Save
    </Button>
  );
  expect(button).toHaveAttribute('data-has-icon');
  rerender(
    <Button>
      <Dot /> Save
    </Button>
  );
  expect(button).not.toHaveAttribute('data-has-icon');
});
