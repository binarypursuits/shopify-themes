import type { SessionState, SettingsState } from '../main';
import { dataRow } from './data-row';
import { skeletonRows } from './skeleton-rows';
import { filteredRows } from './filtered-rows';

export function render(settingsState: SettingsState, sessionState: SessionState) {
  document.documentElement.dataset.theme = settingsState.theme;
  const actionsEl = document.querySelector('extension-actions');
  if (!actionsEl) {
    return;
  }

  actionsEl.dataset.theme = settingsState.theme;
  // Refresh stays available after a failed load (e.g. so the user can retry after signing in).
  actionsEl.dataset.canRefresh = sessionState.active_store && !sessionState.loading ? 'true' : 'false';

  const helpPageEl = document.querySelector('help-page');
  if (!helpPageEl) {
    return;
  }

  const appEl = document.querySelector('#app');
  if (!appEl) {
    return;
  }

  if (sessionState.show_help_page) {
    helpPageEl.dataset.show = 'true';
    appEl.setAttribute('hidden', 'true');
    document.documentElement.dataset.page = 'help-page';
    return;
  }

  document.documentElement.dataset.page = 'main';
  helpPageEl.dataset.show = 'false';
  appEl.removeAttribute('hidden');

  // Synced before the early returns below, and always written (even when empty), so removing the
  // last or the active store clears the list and the combobox text instead of leaving stale values.
  const selectEl = document.querySelector('store-select-input');
  if (selectEl) {
    selectEl.dataset.selectOpen = sessionState.combo_open ? 'true' : 'false';
    selectEl.dataset.storeHandleCsv = settingsState.store_handles.join(',');
    selectEl.dataset.selectedStore = sessionState.active_store;
  }

  // Also before the early returns: the form must open and close whatever else is on screen
  // (e.g. editing a mistyped handle while the sign-in alert shows, or cancelling with no stores).
  const form = document.querySelector('store-handle-form');
  if (form) {
    if (sessionState.show_store_form) {
      form.dataset.show = 'true';
    } else {
      form.dataset.storeHandle = '';
      form.dataset.storeDomain = '';
      form.dataset.show = 'false';
    }
  }

  const alert = document.querySelector<HTMLElement>('#no-stores-alert');
  if (!alert) {
    console.error('Unable to find <alert-message> element.');
    return;
  }

  if (!settingsState.store_handles.length && !sessionState.show_store_form) {
    alert.dataset.show = 'true';
    alert.setAttribute('aria-hidden', 'false');
    return;
  }

  alert.dataset.show = 'false';
  alert.setAttribute('aria-hidden', 'true');
  const authAlert = document.querySelector<HTMLElementTagNameMap['alert-message']>('alert-message#no-auth-alert');
  if (!authAlert) {
    return;
  }

  // Covers both NOT_SIGNED_IN and NOT_SIGNED_IN_OR_ENDPOINT_GONE from the background worker.
  if (sessionState.active_store && !sessionState.loading && sessionState.error_message.startsWith('NOT_SIGNED_IN')) {
    const loginEl = authAlert.querySelector('a.login-link') as HTMLAnchorElement;
    loginEl.href = `https://${sessionState.active_store}.myshopify.com/admin`;
    authAlert.setAttribute('data-show', 'true');
    authAlert.setAttribute('aria-hidden', 'false');
    // Clear leftover skeleton/stale rows and the empty-state message so only the alert shows.
    document.getElementById('rows')
      ?.replaceChildren();
    const emptyEl = document.getElementById('empty');
    if (emptyEl) {
      emptyEl.hidden = true;
    }

    // Zero the pagination too, or it keeps showing the previous load's count and pages.
    const paginationEl = document.querySelector('pagination-controls');
    if (paginationEl) {
      paginationEl.dataset.totalRows = '0';
      paginationEl.dataset.currentIndex = '0';
    }

    return;
  }

  authAlert.setAttribute('data-show', 'false');
  authAlert.setAttribute('aria-hidden', 'true');

  let filteredThemes = filteredRows(sessionState);
  const rowsEl = document.getElementById('rows');
  if (!rowsEl) {
    console.error('Unable to find #rows element.');
    return;
  }

  const pagination = document.querySelector('pagination-controls');
  if (!pagination) {
    console.error('Unable to find pagination-controls element.');
    return;
  }

  pagination.dataset.totalRows = filteredThemes.length.toString();
  pagination.dataset.currentIndex = sessionState.current_index.toString();
  pagination.dataset.perPage = sessionState.per_page.toString();

  if (filteredThemes.length > sessionState.per_page) {
    const start = sessionState.current_index * sessionState.per_page;
    const end = start + sessionState.per_page;
    filteredThemes = filteredThemes.slice(start, end);
  }

  let newRows: HTMLElement[] = [];
  if (!sessionState.active_store) {
    // No store selected: nothing to show, whatever loading/themes say.
  } else if (sessionState.loading) {
    newRows = skeletonRows(sessionState.per_page);
  } else {
    for (const theme of filteredThemes) {
      const row = dataRow(theme, sessionState.active_store, sessionState.search.toLocaleLowerCase());
      newRows.push(row);
    }
  }

  rowsEl.replaceChildren(...newRows);
  renderEmptyState(sessionState, newRows.length === 0);

  const actions = document.querySelector('extension-actions');
  if (!actions) {
    return;
  }

  const searchEl = document.querySelector('search-input');
  if (!searchEl) {
    return;
  }

  searchEl.dataset.search = sessionState.search;

  if (sessionState.themes.length === 0) {
    searchEl.setAttribute('data-disabled', 'true');
    return;
  }

  searchEl.removeAttribute('data-disabled');
}

/** Shows #empty with the reason the table has no rows: a load error, no search matches, or no preview themes. */
function renderEmptyState(sessionState: SessionState, tableIsEmpty: boolean) {
  const emptyEl = document.getElementById('empty');
  if (!emptyEl) {
    return;
  }

  if (!tableIsEmpty || !sessionState.active_store || sessionState.loading) {
    emptyEl.hidden = true;
    return;
  }

  const strong = document.createElement('strong');
  if (sessionState.error_message === 'INVALID_HANDLE') {
    strong.textContent = 'Invalid store handle.';
    emptyEl.replaceChildren(strong, ` Edit "${sessionState.active_store}" to use the handle from your myshopify.com address.`);
  } else if (sessionState.error_message) {
    strong.textContent = 'Unable to load themes.';
    emptyEl.replaceChildren(strong, ' Check your connection and press Refresh to try again.');
  } else if (sessionState.search.trim()) {
    strong.textContent = 'No matching themes.';
    emptyEl.replaceChildren(strong, ` No preview themes match "${sessionState.search.trim()}".`);
  } else {
    strong.textContent = 'No preview themes.';
    emptyEl.replaceChildren(strong, ` ${sessionState.active_store} has no unpublished themes.`);
  }

  emptyEl.hidden = false;
}
