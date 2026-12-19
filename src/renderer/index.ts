import { type SessionState, type SettingsState } from '../main';
import { dataRow } from './data-row';
import { skeletonRows } from './skeleton-rows';
import { filteredRows } from './filtered-rows';
import * as DOMHelper from '../dom-helper';
import type { ShopifyTheme } from './shopify-theme';

function renderThemeState(theme: 'light' | 'dark', canRefresh: boolean) {
  document.documentElement.dataset.theme = theme;
  const actionsEl = DOMHelper.getExtensionActions();
  actionsEl.dataset.theme = theme;
  // Refresh stays available after a failed load (e.g. so the user can retry after signing in).
  actionsEl.dataset.canRefresh = canRefresh ? 'true' : 'false';

}

function renderHelpPage(showHelpPage: boolean) {
  const helpPageEl = DOMHelper.getStoreHelpPage();
  const appEl = DOMHelper.getAppContainer();

  if (showHelpPage) {
    helpPageEl.dataset.show = 'true';
    appEl.setAttribute('hidden', 'true');
    document.documentElement.dataset.page = 'help-page';
    return;
  }

  document.documentElement.dataset.page = 'main';
  helpPageEl.dataset.show = 'false';
  appEl.removeAttribute('hidden');
}

function renderStoreSelectInput(comboOpen: boolean, storeHandles: string[], activeStore: string) {
  // Synced before the early returns below, and always written (even when empty), so removing the
  // last or the active store clears the list and the combobox text instead of leaving stale values.
  const selectEl = DOMHelper.getStoreSelectInput();
  selectEl.dataset.selectOpen = comboOpen ? 'true' : 'false';
  selectEl.dataset.storeHandleCsv = storeHandles.join(',');
  selectEl.dataset.selectedStore = activeStore;
}

function renderStoreHandleForm(showStoreForm: boolean) {
  // Also before the early returns: the form must open and close whatever else is on screen
  // (e.g. editing a mistyped handle while the sign-in alert shows, or cancelling with no stores).
  const form = DOMHelper.getStoreHandleForm();
  if (showStoreForm) {
    form.dataset.show = 'true';
  } else {
    form.dataset.storeHandle = '';
    form.dataset.storeDomain = '';
    form.dataset.show = 'false';
  }
}


/** Shows #empty with the reason the table has no rows: a load error, no search matches, or no preview themes. */
function renderEmptyState(alertMessage?: HTMLElementTagNameMap['alert-message']) {
  // Clear leftover skeleton/stale rows and the empty-state message so only the alert shows.
  const rowsEl = DOMHelper.getRowsContainer();
  rowsEl.replaceChildren();

  const emptyEl = DOMHelper.getEmptyContainer();
  const strong = document.createElement('strong');
  if (alertMessage) {
    emptyEl.appendChild(alertMessage);
  } else {
    strong.textContent = 'No preview themes.';
    emptyEl.replaceChildren(strong, 'Unable to find unpublished themes.');
  }

  // Zero the pagination too, or it keeps showing the previous load's count and pages.
  const paginationEl = DOMHelper.getPaginationControls();
  paginationEl.dataset.totalRows = '0';
  paginationEl.dataset.currentIndex = '0';
  emptyEl.hidden = false;
}

function renderEmptyContainer(storeHandles: string[], session: SessionState) {
  // Migrate this logic to renderEmptyState method --> start
  // get empty element here and empty contents to remove any stale content from previous renders
  const emptyEl = DOMHelper.getEmptyContainer();
  emptyEl.replaceChildren();

  if (!storeHandles.length && !session.show_store_form) {
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'warning';
    alertEl.dataset.title = 'Please add a Shopify store handle below to begin viewing your store themes.';
    alertEl.dataset.closable = 'true';
    alertEl.dataset.fadeTime = '0';
    alertEl.dataset.message = 'Make sure you have an active session of your store\'s administration dashboard open in a tab on the same browser.';

    alertEl.setAttribute('aria-hidden', 'false');
    renderEmptyState(alertEl);

    return;
  }

  // Covers both NOT_SIGNED_IN and NOT_SIGNED_IN_OR_ENDPOINT_GONE from the background worker.
  if (session.active_store && !session.loading && session.error_message.startsWith('NOT_SIGNED_IN')) {
    const message = `Please <a href="https://${session.active_store}.myshopify.com/admin" target="_blank" class="login-link">login</a> into Shopify and retry.</p>`;
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'error';
    alertEl.dataset.title = 'There is no active session for your Shopify store.';
    alertEl.dataset.closable = 'true';
    alertEl.dataset.fadeTime = '0';
    alertEl.dataset.message = message;
    alertEl.setAttribute('aria-hidden', 'false');
    renderEmptyState(alertEl);

    return;
  }

  emptyEl.hidden = true;
}

function renderPaginationControls(rowCount: number, currentIndex: number, perPage: number) {
  const pagination = DOMHelper.getPaginationControls();
  pagination.dataset.totalRows = rowCount.toString();
  pagination.dataset.currentIndex = currentIndex.toString();
  pagination.dataset.perPage = perPage.toString();
}

function renderTableRows(themes: ShopifyTheme[], perPage: number, currentIndex: number, activeStore: string, loading: boolean, search: string) {
  if (themes.length > perPage) {
    const start = currentIndex * perPage;
    const end = start + perPage;
    return themes.slice(start, end);
  }

  let newRows: HTMLElement[] = [];
  if (!activeStore) {
    // No store selected: nothing to show, whatever loading/themes say.
  } else if (loading) {
    newRows = skeletonRows(perPage);
  } else {
    for (const theme of themes) {
      const row = dataRow(theme, activeStore, search.toLocaleLowerCase());
      newRows.push(row);
    }
  }

  const rowsEl = DOMHelper.getRowsContainer();
  rowsEl.replaceChildren(...newRows);
}

/**
 * Updates the table search-input element
 * 
 * @todo ensure aria updates are also applied
 */
function renderSearchInput(searchText: string, count: number) {
  const searchEl = DOMHelper.getSearchInput();
  searchEl.dataset.search = searchText;

  if (count === 0) {
    searchEl.setAttribute('data-disabled', 'true');
    return;
  }

  searchEl.removeAttribute('data-disabled');
}

export function render(settingsState: SettingsState, sessionState: SessionState) {
  const canRefresh = !!(sessionState.active_store && !sessionState.loading);
  renderThemeState(settingsState.theme, canRefresh);
  renderHelpPage(sessionState.show_help_page);

  // If help page is shown we short circuit
  if (sessionState.show_help_page) {
    return;
  }

  let filteredThemes = filteredRows(sessionState);
  renderStoreSelectInput(sessionState.combo_open, settingsState.store_handles, sessionState.active_store);
  renderStoreHandleForm(sessionState.show_store_form);
  renderEmptyContainer(settingsState.store_handles, sessionState);
  renderPaginationControls(filteredThemes.length, sessionState.current_index, sessionState.per_page);

  if (filteredThemes.length > sessionState.per_page) {
    const start = sessionState.current_index * sessionState.per_page;
    const end = start + sessionState.per_page;
    filteredThemes = filteredThemes.slice(start, end);
  }

  renderTableRows(filteredThemes, sessionState.per_page, sessionState.current_index, sessionState.active_store, sessionState.loading, sessionState.search);
  renderSearchInput(sessionState.search, filteredThemes.length);
}
