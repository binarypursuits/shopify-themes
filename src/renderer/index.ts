import { dataRow } from './data-row';
import { skeletonRows } from './skeleton-rows';
import { filteredRows } from './filtered-rows';
import * as DOMHelper from '../dom-helper';
import { NO_HOST_PERMISSION } from '../host-permission';
import { OFFLINE } from '../error-codes';

/**
 * Apply required DOM updates when the theme is toggled between "light" and "dark" modes. All UX/UI
 * updates cascade of the <body> element's data-theme value.
 */
function renderThemeState(theme: 'light' | 'dark', canRefresh: boolean) {
  document.documentElement.dataset.theme = theme;
  const actionsEl = DOMHelper.getExtensionActions();
  actionsEl.dataset.theme = theme;
  // Refresh stays available after a failed load (e.g. so the user can retry after signing in).
  actionsEl.dataset.canRefresh = canRefresh ? 'true' : 'false';

}

/**
 * Update <help-page> attributes based on whether app state has it open.
 */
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

/**
 * Synced before the early returns below, and always written (even when empty), so removing the last
 * or the active store clears the list and the combobox text instead of leaving stale values. const
 */
function renderStoreSelectInput(comboOpen: boolean, storeHandles: string[], activeStore: string) {
  const selectEl = DOMHelper.getStoreSelectInput();
  selectEl.dataset.selectOpen = comboOpen ? 'true' : 'false';
  selectEl.dataset.storeHandleCsv = storeHandles.join(',');
  selectEl.dataset.selectedStore = activeStore;
}

/**
 * Also before the early returns: the form must open and close whatever else is on screen (e.g.
 * editing a mistyped handle while the sign-in alert shows, or cancelling with no stores). When
 * `editingStore` is set, the form opens filled in with that store's handle and saved domain.
 */
function renderStoreHandleForm(
  showStoreForm: boolean,
  editingStore: string,
  domainMappings: Record<string, string>,
) {
  const form = DOMHelper.getStoreHandleForm();
  if (showStoreForm) {
    // Filled in before data-show flips, so the form opens already showing the store being edited.
    // The form ignores rewrites with an unchanged value, so this doesn't disturb typing.
    form.dataset.storeHandle = editingStore;
    form.dataset.storeDomain = editingStore ? (domainMappings[editingStore] ?? '') : '';
    form.dataset.show = 'true';
  } else {
    form.dataset.storeHandle = '';
    form.dataset.storeDomain = '';
    form.dataset.show = 'false';
    // A save error shown in the form belongs to that attempt only
    removeFormError(form);
  }
}

/**
 * The alert renderAlert() last put in #alert. Tracked so that alert can be cleared once its
 * condition ends (e.g. the sign-in warning after a successful retry) without removing a toast that
 * showToast() put in the same container.
 */
let stateAlert: HTMLElement | null = null;

/** The toast showToast() last put in #alert, so the next toast replaces it. */
let toast: HTMLElement | null = null;

/**
 * Removes the alert renderAlert() put up, if it is still showing. Does nothing when the user
 * already closed it.
 */
function clearStateAlert() {
  if (stateAlert?.isConnected) {
    stateAlert.remove();
  }

  stateAlert = null;
}

/**
 * Renders the passed in alert in the appropriate context.
 */
function renderAlert(alert: HTMLElementTagNameMap['alert-message']) {
  // Clear leftover skeleton/stale rows and the empty-state message so only the alert shows.
  const rowsEl = DOMHelper.getRowsContainer();
  rowsEl.replaceChildren();

  // render() runs on every state change, so the same alert is requested again and again while it
  // stays relevant. #alert is a live region: swapping in a fresh copy would make screen readers
  // announce it again on each unrelated change (opening the dropdown, typing, paging). Keep the
  // copy already showing instead.
  // Only the previous state alert is swapped out: a toast in the same container stays.
  const current = stateAlert?.isConnected ? stateAlert : null;
  if (current && isSameAlert(current, alert)) {
    // Keep the copy already showing
  } else if (current) {
    current.replaceWith(alert);
    stateAlert = alert;
  } else {
    DOMHelper.getAlertContainer().prepend(alert);
    stateAlert = alert;
  }

  // Zero the pagination too, or it keeps showing the previous load's count and pages.
  const paginationEl = DOMHelper.getPaginationControls();
  paginationEl.dataset.totalRows = '0';
  paginationEl.dataset.currentIndex = '0';
}

/**
 * Shows a short-lived notification (e.g. "store saved") under any state alert. Unlike state
 * alerts, it leaves the theme table and pagination alone and fades out after five seconds.
 */
export function showToast(type: 'success' | 'info', title: string, message: string) {
  const alertEl = document.createElement('alert-message');
  alertEl.dataset.type = type;
  alertEl.dataset.title = title;
  alertEl.dataset.message = message;
  alertEl.dataset.closable = 'true';
  alertEl.dataset.fadeTime = '5000';

  if (toast?.isConnected) {
    toast.replaceWith(alertEl);
  } else {
    DOMHelper.getAlertContainer().append(alertEl);
  }

  toast = alertEl;
}

/**
 * Shows why saving failed inside the open store form, where the user is looking, so they can fix
 * it and retry without retyping. Removed when the form closes.
 */
export function showFormError(message: string) {
  const form = DOMHelper.getStoreHandleForm();
  removeFormError(form);

  const alertEl = document.createElement('alert-message');
  alertEl.slot = 'alert';
  alertEl.dataset.type = 'error';
  alertEl.dataset.title = 'Unable to save the store.';
  alertEl.dataset.message = message;
  alertEl.dataset.closable = 'true';
  form.append(alertEl);
}

/**
 * Removes a save error showFormError() put in the form, if there is one.
 */
function removeFormError(form: HTMLElement) {
  for (const el of form.querySelectorAll(':scope > [slot="alert"]')) {
    el.remove();
  }
}

/**
 * True when `current` is an alert-message showing the same content `next` would.
 */
function isSameAlert(current: HTMLElement, next: HTMLElementTagNameMap['alert-message']) {
  return current.localName === 'alert-message'
    && current.dataset.type === next.dataset.type
    && current.dataset.title === next.dataset.title
    && current.dataset.message === next.dataset.message;
}

/**
 * Shows the alert or empty-state message that fits the current state: no stores yet, a failed
 * theme load, or a loaded store with no themes to show. `matchCount` is how many themes pass the
 * current search.
 */
function renderEmptyContainer(storeHandles: string[], session: SessionState, matchCount: number) {
  // Migrate this logic to renderEmptyState method --> start
  // get empty element here and empty contents to remove any stale content from previous renders
  const emptyEl = DOMHelper.getEmptyContainer();
  emptyEl.replaceChildren();

  if (!storeHandles.length && !session.show_store_form) {
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'info';
    alertEl.dataset.title = 'Add a Shopify store handle above to begin viewing your store themes.';
    alertEl.dataset.closable = 'true';
    alertEl.dataset.message = 'Make sure you have an active session of your store\'s ' +
      'administration dashboard open in another tab on the same browser.';

    renderAlert(alertEl);
    emptyEl.hidden = true;

    return;
  }

  // Firefox and Safari let users decline or revoke access to Shopify admin. The button is handled
  // in main.ts (data-action), since requesting a permission needs the click's user gesture.
  if (session.active_store && !session.loading && session.error_message === NO_HOST_PERMISSION) {
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'warning';
    alertEl.dataset.title = 'The extension needs access to Shopify admin.';
    alertEl.dataset.closable = 'true';
    alertEl.dataset.message = 'Your browser hasn\'t allowed this extension to read '
      + 'admin.shopify.com, so it can\'t list your themes.';

    const grantButton = document.createElement('button');
    grantButton.type = 'button';
    grantButton.slot = 'action';
    grantButton.className = 'grant-access';
    grantButton.dataset.action = 'grant-host-permission';
    grantButton.textContent = 'Allow access';
    alertEl.append(grantButton);

    renderAlert(alertEl);
    emptyEl.hidden = true;

    return;
  }

  // Covers both NOT_SIGNED_IN and NOT_SIGNED_IN_OR_ENDPOINT_GONE from the background worker.
  if (session.active_store &&
    !session.loading && session.error_message.startsWith('NOT_SIGNED_IN')) {
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'warning';
    alertEl.dataset.title = 'There is no active session for your Shopify store.';
    alertEl.dataset.closable = 'true';
    // The handle is named in the message so switching between two signed-out stores replaces the
    // alert (and its link) instead of keeping the first store's (see isSameAlert).
    alertEl.dataset.message = `Log in to the Shopify admin for ${session.active_store}, then `
      + 'press refresh.';

    // Encoded and set as a property, so a stored handle can't change the link's host or markup
    const loginLink = document.createElement('a');
    loginLink.slot = 'action';
    loginLink.className = 'login-link';
    loginLink.href = `https://${encodeURIComponent(session.active_store)}.myshopify.com/admin`;
    loginLink.target = '_blank';
    loginLink.rel = 'noopener noreferrer';
    loginLink.textContent = 'Log in';
    alertEl.append(loginLink);

    renderAlert(alertEl);
    emptyEl.hidden = true;

    return;
  }

  // Any other failure: the store handle was rejected, the background worker didn't answer, or
  // something unexpected. Messages here are fixed, user-facing text rather than the raw error code.
  if (session.active_store && !session.loading && session.error_message) {
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'error';
    alertEl.dataset.closable = 'true';
    Object.assign(alertEl.dataset, describeLoadError(session.error_message));
    renderAlert(alertEl);
    emptyEl.hidden = true;

    return;
  }

  // None of the alert conditions above hold any more (signed in, access granted, a store added,
  // or a load in progress), so take down whichever of those alerts is still showing.
  clearStateAlert();

  // Only once a store's themes have loaded and none are left to show: not while loading (the
  // skeleton rows show) and not with no store selected.
  if (!session.active_store || session.loading || matchCount > 0) {
    emptyEl.hidden = true;
    return;
  }

  const search = session.search.trim();
  const strong = document.createElement('strong');
  if (search) {
    strong.textContent = 'No matches. ';
    emptyEl.replaceChildren(strong, `No preview themes match "${search}".`);
  } else {
    strong.textContent = 'No preview themes. ';
    emptyEl.replaceChildren(strong, 'This store has no unpublished themes.');
  }

  emptyEl.hidden = false;
}

/**
 * Title and message for a theme load that failed with an error the alerts above don't cover.
 */
function describeLoadError(errorMessage: string): { title: string; message: string } {
  if (errorMessage === OFFLINE) {
    return {
      title: 'You appear to be offline.',
      message: 'Check your internet connection, then press refresh to try again.',
    };
  }

  if (errorMessage === 'INVALID_HANDLE') {
    return {
      title: 'This store handle isn\'t valid.',
      message: 'Edit the store and check its handle (the part before .myshopify.com).',
    };
  }

  return {
    title: 'Unable to load preview themes.',
    message: 'Something went wrong while loading this store\'s themes. Press refresh to try '
      + 'again.',
  };
}

/**
 * Update <pagination-controls> element attributes to match application state
 */
function renderPaginationControls(rowCount: number, currentIndex: number, perPage: number) {
  const pagination = DOMHelper.getPaginationControls();
  pagination.dataset.totalRows = rowCount.toString();
  pagination.dataset.currentIndex = currentIndex.toString();
  pagination.dataset.perPage = perPage.toString();
}

/**
 * Renders the table rows or skeleton rows based on the application state.
 */
function renderTableRows(
  themes: ShopifyTheme[],
  perPage: number,
  activeStore: string,
  loading: boolean,
  search: string
) {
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

/**
 * Primary render entry point which is called on any settings or session state changes.
 */
export function render(settingsState: SettingsState, sessionState: SessionState) {
  const canRefresh = !!(sessionState.active_store && !sessionState.loading);
  renderThemeState(settingsState.theme, canRefresh);
  renderHelpPage(sessionState.show_help_page);

  // If help page is shown we short circuit
  if (sessionState.show_help_page) {
    return;
  }

  let filteredThemes = filteredRows(sessionState);
  renderStoreSelectInput(sessionState.combo_open, settingsState.store_handles,
    sessionState.active_store);
  renderStoreHandleForm(sessionState.show_store_form, sessionState.editing_store,
    settingsState.domain_mappings);
  renderEmptyContainer(settingsState.store_handles, sessionState, filteredThemes.length);
  renderPaginationControls(filteredThemes.length, sessionState.current_index,
    sessionState.per_page);

  if (filteredThemes.length > sessionState.per_page) {
    const start = sessionState.current_index * sessionState.per_page;
    const end = start + sessionState.per_page;
    filteredThemes = filteredThemes.slice(start, end);
  }

  renderTableRows(filteredThemes, sessionState.per_page, sessionState.active_store,
    sessionState.loading, sessionState.search);
  // Disabled only when the store has no themes at all. Counting the search's matches instead would
  // disable the field as soon as a search matched nothing, leaving no way to change or clear it.
  renderSearchInput(sessionState.search, sessionState.themes.length);
}
