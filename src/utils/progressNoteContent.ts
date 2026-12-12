export function isLegacyHtmlNote(notes: string) {
  return /^<\/?[a-z][a-z0-9-]*(?:\s[^<>]*|\/?)>/i.test(notes.trim());
}

const MARKDOWN_BLOCK_MARKER_PATTERN = /(^|\n)\s{0,3}(#{1,6}\s|>\s|[-*+]\s|\d+\.\s|```)/;

const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const HTML_BLOCK_TYPE_1_PATTERN = /^ {0,3}<(pre|script|style|textarea)(?:[\s>]|$)/i;
const HTML_BLOCK_TYPE_2_PATTERN = /^ {0,3}<!--/;
const HTML_BLOCK_TYPE_3_PATTERN = /^ {0,3}<\?/;
const HTML_BLOCK_TYPE_4_PATTERN = /^ {0,3}<![A-Za-z]/;
const HTML_BLOCK_TYPE_5_PATTERN = /^ {0,3}<!\[CDATA\[/;
const HTML_BLOCK_TYPE_6_PATTERN =
  /^ {0,3}<\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|\/?>|$)/i;
const HTML_BLOCK_TYPE_7_PATTERN =
  /^ {0,3}(?:<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[A-Za-z][A-Za-z0-9-]*\s*>)[ \t]*$/;

const THEMATIC_BREAK_PATTERN = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const LINK_REF_DEF_PATTERN = /^ {0,3}\[[^\]]+\]:[ \t]+\S.*$/;
const INLINE_CODE_SPAN_PATTERN = /(`+)([\s\S]*?)\1/g;
const INLINE_HTML_PATTERN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<![A-Za-z][^>]*>|<\/[A-Za-z][A-Za-z0-9-]*\s*>|<[A-Za-z][A-Za-z0-9-]*(?:\s+[^<>]*?)?\s*\/?>/g;
const MARKDOWN_IMAGE_PATTERN = /!\[[^\]]*\]\([^)]*\)/g;
const MARKDOWN_LINK_PATTERN = /\[([^\]]*)\]\([^)]*\)/g;
const WHITESPACE_ENTITY_PATTERN = /&nbsp;|&#160;|&#x0*a0;/gi;

function stripInlineNonVisible(segment: string): string {
  return segment
    .replace(MARKDOWN_IMAGE_PATTERN, '')
    .replace(MARKDOWN_LINK_PATTERN, '$1')
    .replace(INLINE_HTML_PATTERN, '')
    .replace(WHITESPACE_ENTITY_PATTERN, ' ');
}

function cleanMarkdownLine(line: string): string {
  const withoutPrefixes = line
    .replace(/^ {0,3}(?:>[ \t]?)+/, '')
    .replace(/^ {0,3}#{1,6}(?:[ \t]+|$)/, '')
    .replace(/[ \t]+#+[ \t]*$/, '')
    .replace(/^ {0,3}(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/, '');

  let result = '';
  let lastIndex = 0;

  for (const match of withoutPrefixes.matchAll(INLINE_CODE_SPAN_PATTERN)) {
    const matchIndex = match.index ?? 0;
    result += stripInlineNonVisible(withoutPrefixes.slice(lastIndex, matchIndex));
    result += match[2];
    lastIndex = matchIndex + match[0].length;
  }

  result += stripInlineNonVisible(withoutPrefixes.slice(lastIndex));
  return result.trim();
}

/**
 * Extracts the visible plain text that `MarkdownContent` will render after
 * `react-markdown`'s `skipHtml` and allowed-element filtering.
 */
export function getNotePreview(raw: string) {
  if (!raw || !raw.trim()) {
    return { visibleText: '', hasHiddenHtmlBlock: false };
  }

  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const visibleLines: string[] = [];

  let fence: { char: string; length: number } | null = null;
  let htmlBlockEnd: RegExp | 'blank' | null = null;
  let hasHiddenHtmlBlock = false;
  let inParagraph = false;

  for (const line of lines) {
    if (fence) {
      const closePattern = new RegExp(`^ {0,3}${fence.char}{${fence.length},}[ \\t]*$`);
      if (closePattern.test(line)) {
        fence = null;
      } else if (line.trim()) {
        visibleLines.push(line.trim());
      }
      continue;
    }

    if (htmlBlockEnd) {
      if (htmlBlockEnd === 'blank') {
        if (/^\s*$/.test(line)) {
          htmlBlockEnd = null;
        }
      } else if (htmlBlockEnd.test(line)) {
        htmlBlockEnd = null;
      }
      continue;
    }

    const fenceMatch = line.match(FENCE_OPEN_PATTERN);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const info = fenceMatch[2];
      if (marker[0] === '~' || !info.includes('`')) {
        fence = { char: marker[0], length: marker.length };
        inParagraph = false;
        continue;
      }
    }

    const type1Match = line.match(HTML_BLOCK_TYPE_1_PATTERN);
    if (type1Match) {
      hasHiddenHtmlBlock = true;
      const endPattern = new RegExp(`</${type1Match[1]}>`, 'i');
      if (!endPattern.test(line)) {
        htmlBlockEnd = endPattern;
      }
      inParagraph = false;
      continue;
    }

    if (HTML_BLOCK_TYPE_2_PATTERN.test(line)) {
      if (!/-->/.test(line)) {
        htmlBlockEnd = /-->/;
      }
      inParagraph = false;
      continue;
    }

    if (HTML_BLOCK_TYPE_3_PATTERN.test(line)) {
      if (!/\?>/.test(line)) {
        htmlBlockEnd = /\?>/;
      }
      inParagraph = false;
      continue;
    }

    if (HTML_BLOCK_TYPE_4_PATTERN.test(line)) {
      if (!/>/.test(line)) {
        htmlBlockEnd = />/;
      }
      inParagraph = false;
      continue;
    }

    if (HTML_BLOCK_TYPE_5_PATTERN.test(line)) {
      if (!/\]\]>/.test(line)) {
        htmlBlockEnd = /\]\]>/;
      }
      inParagraph = false;
      continue;
    }

    if (
      HTML_BLOCK_TYPE_6_PATTERN.test(line) ||
      (!inParagraph && HTML_BLOCK_TYPE_7_PATTERN.test(line))
    ) {
      hasHiddenHtmlBlock = true;
      htmlBlockEnd = 'blank';
      inParagraph = false;
      continue;
    }

    if (/^\s*$/.test(line)) {
      inParagraph = false;
      continue;
    }

    if (THEMATIC_BREAK_PATTERN.test(line) || LINK_REF_DEF_PATTERN.test(line)) {
      inParagraph = false;
      continue;
    }

    inParagraph = true;
    const cleaned = cleanMarkdownLine(line);
    if (cleaned) {
      visibleLines.push(cleaned);
    }
  }

  return { visibleText: visibleLines.join('\n').trim(), hasHiddenHtmlBlock };
}

export function extractVisibleNoteText(raw: string): string {
  return getNotePreview(raw).visibleText;
}

/**
 * Returns whether a progress note produces visible text when rendered through
 * `MarkdownContent` (accounting for whitespace, empty HTML tags, and raw HTML
 * stripped by `skipHtml`).
 */
export function hasVisibleNoteContent(raw: string): boolean {
  return extractVisibleNoteText(raw).length > 0;
}

export function toEditorInitial(raw: string): string {
  if (!raw) {
    return raw;
  }

  const normalized = raw.replace(/\r\n?/g, '\n');

  if (MARKDOWN_BLOCK_MARKER_PATTERN.test(normalized)) {
    return normalized;
  }

  return normalized
    .split(/\n{2,}/)
    .map(paragraph => paragraph.replace(/(?<! {2})\n/g, '  \n'))
    .join('\n\n');
}
