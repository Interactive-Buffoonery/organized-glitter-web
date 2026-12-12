import { describe, expect, it } from 'vitest';

import { hasVisibleNoteContent, toEditorInitial } from '../progressNoteContent';

describe('toEditorInitial', () => {
  it('leaves Markdown-looking content unchanged', () => {
    expect(toEditorInitial('### Heading\n\nA **bold** note')).toBe(
      '### Heading\n\nA **bold** note'
    );
  });

  it('normalizes Windows CRLF line endings to LF', () => {
    expect(toEditorInitial('First line\r\nSecond line')).toBe('First line  \nSecond line');
  });
});

describe('hasVisibleNoteContent', () => {
  it.each([
    ['empty string', ''],
    ['spaces and newlines', '   \n\t  '],
    ['empty paragraph tag', '<p></p>'],
    ['paragraph with line break', '<p><br></p>'],
    ['paragraph with self-closing line break', '<p><br /></p>'],
    ['paragraph with whitespace', '<p>   </p>'],
    ['paragraph with non-breaking space entity', '<p>&nbsp;</p>'],
    ['standalone non-breaking space entity', '&nbsp;'],
    ['block HTML paragraph stripped by MarkdownContent', '<p>Fake local progress note.</p>'],
    ['indented block HTML paragraph', '  <p>Indented block html</p>'],
    ['multiple HTML paragraphs', '<p>Line 1</p>\n<p>Line 2</p>'],
    ['block HTML followed by continuation line', '<p>Para 1</p>\nSecond line without blank line'],
    ['block div HTML', '<div>Some text</div>'],
    ['block list HTML', '<ul><li>item</li></ul>'],
    ['HTML comment', '<!-- comment only -->'],
    ['script tag block', '<script>alert(1)</script>'],
    ['style tag block', '<style>.note { color: red; }</style>'],
    ['standalone void HTML tag', '<img src=x onerror=alert(1)>'],
    ['standalone br tag', '<br>'],
    ['thematic break dashes', '---'],
    ['thematic break asterisks', '***'],
    ['markdown image disallowed by MarkdownContent', '![alt](https://example.com/img.png)'],
    ['empty markdown link', '[](https://example.com)'],
    ['link reference definition', '[ref]: https://example.com'],
    ['empty heading marker', '###   '],
    ['empty list item marker', '-   '],
    ['empty blockquote marker', '>   '],
  ])('returns false when rendered output has no visible text (%s)', (_label, input) => {
    expect(hasVisibleNoteContent(input)).toBe(false);
  });

  it.each([
    ['plain text', 'Plain text'],
    ['bold markdown', '**Bold**'],
    ['heading markdown', '### Heading'],
    ['list markdown', '- List item'],
    ['sanitized unsafe link keeps label', '[Bad link](javascript:alert(1))'],
    ['inline HTML followed by visible text', '<img src=x onerror=alert(1)>Safe text'],
    ['inline span wrapping text', '<span>Inline text</span>'],
    ['inline anchor wrapping text', '<a href="https://example.test">Saved kit details</a>'],
    ['block HTML followed by blank line and markdown', '<p>Legacy</p>\n\nVisible markdown'],
    ['text followed by block HTML', 'Visible text\n<p>Block after text</p>'],
    ['heart emoticon angle bracket', '<3'],
    ['math comparison', '3 < 5 and 7 > 4'],
    ['empty angle brackets', '<>'],
    ['numeric angle brackets', '<123>'],
    ['inline code containing HTML tag', '`<p>literal</p>`'],
    ['fenced code block containing HTML tag', '```html\n<p>code</p>\n```'],
  ])('returns true when rendered output has visible text (%s)', (_label, input) => {
    expect(hasVisibleNoteContent(input)).toBe(true);
  });
});
