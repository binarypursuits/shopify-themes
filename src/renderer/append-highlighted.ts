/**
 * Appends `text` to `parent`, wrapping the first match of `needle` in <mark>.
 */
export function appendHighlighted(parent: HTMLElement, text: string, needle: string): void {
  const at = needle ? text.toLowerCase()
    .indexOf(needle) : -1;
  if (at < 0) {
    parent.append(text);
    return;
  }

  const mark = document.createElement('mark');
  mark.textContent = text.slice(at, at + needle.length);
  parent.append(text.slice(0, at), mark, text.slice(at + needle.length));
}