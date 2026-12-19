import { appendDateTime } from './append-date-time';
import { appendHighlighted } from './append-highlighted';
import type { ShopifyTheme } from './shopify-theme';

export function dataRow(theme: ShopifyTheme, storeHandle: string, needle: string): HTMLTableRowElement {
  const tr = document.createElement('tr');

  const name = document.createElement('td');
  name.title = theme.name;
  appendHighlighted(name, theme.name, needle);

  const updated = document.createElement('td');
  updated.className = 'num date';
  appendDateTime(updated, theme.updated_at);
  updated.title = formatDate(theme.updated_at, fullDate);

  const created = document.createElement('td');
  created.className = 'num date';
  appendDateTime(created, theme.created_at);
  created.title = formatDate(theme.created_at, fullDate);

  const act = document.createElement('td');
  act.className = 'num act';

  const actions = document.createElement('preview-theme-actions');
  actions.dataset.previewThemeId = theme.id.toString();
  actions.dataset.storeHandle = storeHandle;
  actions.dataset.themeName = theme.name;
  act.appendChild(actions);

  tr.append(name, updated, created, act);
  return tr;
}

const fullDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  hourCycle: 'h23'
});

function formatDate(iso: string, fmt: Intl.DateTimeFormat): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : fmt.format(d);
}