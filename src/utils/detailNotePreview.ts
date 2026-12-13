import { getNotePreview, isLegacyHtmlNote } from './progressNoteContent';

function legacyNoteText(notes: string) {
  // Template contents stay inert. Only text ever leaves the fragment.
  const template = document.createElement('template');
  // Keep Markdown autolinks from being parsed as empty HTML elements.
  template.innerHTML = notes.replace(/<(https?:\/\/[^<>\s]+)>/gi, '&lt;$1&gt;');
  const fragment = template.content;
  fragment
    .querySelectorAll('script,style,noscript,iframe,object,svg,math,template,head,title,[hidden]')
    .forEach(element => element.remove());
  fragment
    .querySelectorAll('br,div,p,li,blockquote,pre,h1,h2,h3,h4,h5,h6,tr')
    .forEach(element => element.after('\n'));
  return (fragment.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export function getDetailNotePreview(notes: string, maxLength: number) {
  const { visibleText, hasHiddenHtmlBlock } = getNotePreview(notes);
  const legacy = hasHiddenHtmlBlock || isLegacyHtmlNote(notes);
  const content = legacy ? legacyNoteText(notes) : notes;
  const length = legacy ? content.length : visibleText.length;
  return {
    legacy,
    content,
    long: length > maxLength || content.split('\n').length > 5,
  };
}
