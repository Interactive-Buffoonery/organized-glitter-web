import { describe, expect, it } from 'vitest';
import { summarizeColoringBookDetails } from './coloringBookDetailData';

describe('summarizeColoringBookDetails', () => {
  it.each([
    {
      items: [
        { label: 'Theme', value: 'Black holes and astronomy' },
        { label: 'Language', value: 'English' },
        { label: 'Format', value: 'PDF' },
        {
          label: 'Source link',
          value: 'https://science.nasa.gov/black-holes/',
          href: 'https://science.nasa.gov/black-holes/',
        },
      ],
      summary: 'Black holes and astronomy · English · PDF · science.nasa.gov',
    },
    {
      items: [{ label: 'Publication year', value: 2024 }],
      summary: '2024',
    },
    {
      items: [
        { label: 'Publisher', value: '  ' },
        { label: 'Theme', value: undefined },
      ],
      summary: '',
    },
  ])('summarizes the saved values as "$summary"', ({ items, summary }) => {
    expect(summarizeColoringBookDetails(items)).toBe(summary);
  });
});
