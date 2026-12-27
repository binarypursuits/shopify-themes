/* eslint-disable @stylistic/max-len */

export function svg(markup: string): SVGSVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup.trim(); // static, trusted markup only
  return tpl.content.firstElementChild as SVGSVGElement;
}

export const ICON_CHECK =
  '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.25L5 8.75 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_PLUS =
  '<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M4 1v6M1 4h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const ICON_MORE =
  '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.25" fill="currentColor"/><circle cx="8" cy="8" r="1.25" fill="currentColor"/><circle cx="12.5" cy="8" r="1.25" fill="currentColor"/></svg>';
export const ICON_EDIT =
  '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.75l2.75 2.75L6 12.75l-3.25.5.5-3.25z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 4.25l2.75 2.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
export const ICON_DELETE =
  '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.75 4.25h10.5M6.25 4.25v-1.5h3.5v1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 4.25l.6 8.6a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.6M6.75 6.75v4.5M9.25 6.75v4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
