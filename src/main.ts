import { createStore } from './store';
import type { ListPreviewThemesResponse } from './background';
import type { ShopifyTheme } from './renderer/shopify-theme';
import './components/alert-message';
import './components/pagination-controls';
import './components/search-input';
import './components/store-handle-form';
import './components/store-select-input';
import './components/extension-actions';
import './components/theme-actions';
import './components/help-page';
import { render } from './renderer';
import { normalizeCustomDomain } from './custom-domain';
import * as DOMHelper from './dom-helper';
import { requestAdminHostPermission } from './host-permission';

export interface SettingsState {
  intro_screen: boolean;
  theme: 'light' | 'dark';
  store_handles: string[];
  domain_mappings: Record<string, string>;
}

export const settings = createStore<SettingsState>({
  area: 'sync',
  namespace: 'settings',
  defaults: {
    intro_screen: false,
    theme: 'light',
    store_handles: [],
    domain_mappings: {}
  },
});

export interface SessionState {
  active_store: string;
  show_store_form: boolean;
  show_help_page: boolean;
  loading: boolean;
  error_message: string;
  combo_open: boolean;
  combo_active: number;
  search: string;
  current_index: number;
  per_page: number;
  themes: ShopifyTheme[];
}

export const session = createStore<SessionState>({
  area: 'session',
  defaults: {
    active_store: '',
    show_store_form: false,
    show_help_page: false,
    // false: nothing is loading until a store is active (session storage starts empty after a
    // browser restart, so true here left skeleton rows up forever).
    loading: false,
    error_message: '',
    combo_open: false,
    combo_active: -1,
    search: '',
    current_index: 0,
    per_page: 10,
    themes: [],
  },
});

async function initPopup() {
  let settingsState = await settings.getAll();
  let sessionState = await session.getAll();

  if (!settingsState.intro_screen) {
    await settings.set({ intro_screen: true });
    await session.set({ show_help_page: true });
  } else {
    const helpPage = DOMHelper.getStoreHelpPage();
    helpPage.dataset.mode = 'help';
  }

  settings.subscribe((changed) => {
    console.log('Settings state changed:', changed);
    settingsState = { ...settingsState, ...changed };
    render(settingsState, sessionState);
  });

  session.subscribe((changed) => {
    console.log('Session state changed:', changed);
    sessionState = { ...sessionState, ...changed };
    render(settingsState, sessionState);
  });

  if (sessionState.active_store) {
    onActiveStoreChanged(sessionState.active_store);
  }

  // If the user has only one store, make it active automatically so they see its themes right away.
  if (settingsState.store_handles.length === 1) {
    await session.set({ active_store: settingsState.store_handles[0] });
    await getStoreThemes(settingsState.store_handles[0]);
  }

  render(settingsState, sessionState);

  session.watch('active_store', onActiveStoreChanged);
}

/**
 * Explicitly set handler for when the active store changes which initiates the theme fetch promise
 * via a utility method for the handler.
 */
function onActiveStoreChanged(newStore: string) {
  getStoreThemes(newStore)
    .catch(console.warn);
}

async function getStoreThemes(store: string) {
  if (!store) {
    return;
  }

  // Clear the search up front so it's gone while the new store loads, and stays gone if the load
  // fails.
  await session.set({ loading: true, themes: [], error_message: '', search: '', current_index: 0 });

  let res: ListPreviewThemesResponse;
  try {
    res = await chrome.runtime.sendMessage({
      type: 'LIST_PREVIEW_THEMES',
      handle: store,
    });
  } catch (err) {
    // The worker failed or never replied: drop the result if the user has moved on.
    if (await session.get('active_store') === store) {
      await session.set({
        loading: false,
        error_message:
          err instanceof Error ? err.message : String(err)
      });
    }

    return;
  }

  // The user switched stores while this request was in flight: a newer request owns the state.
  if (await session.get('active_store') !== store) {
    return;
  }

  if (!res.ok) {
    await session.set({ loading: false, error_message: res.error ?? 'UNKNOWN_ERROR' });
    return;
  }

  // search/current_index were already reset when loading started. per_page and combo_open are left
  // alone so the user's page size survives reloads and an open dropdown isn't snapped shut.
  await session.set({
    loading: false,
    error_message: '',
    // Most recently updated theme first.
    themes: [...res.themes].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  });
}

/**
 * Event is fired when the user clicks the toggle theme between light and dark style
 * button in the extension-actions component.
 */
function onThemeToggleClick(event: GlobalEventHandlersEventMap['theme-toggled']) {
  settings.set({ theme: event.detail.theme }).catch(console.warn);
}

/**
 * Event is fired when the user clicks the refresh active store themes button in the
 * extension-actions component.
 */
function onThemeRefreshClick(_event: GlobalEventHandlersEventMap['theme-refresh']) {
  session.get('active_store').then(getStoreThemes).catch(console.warn);
}

async function updateStoreHandles(
  newHandle: string,
  customDomain?: string,
  oldHandle?: string
) {
  const state = await settings.getAll();
  const isRename = Boolean(oldHandle) && oldHandle !== newHandle;
  const isNew = !state.store_handles.includes(newHandle);

  // Build the next handles list and mappings from one snapshot, then write them together.
  let storeHandles = state.store_handles;
  if (isRename) {
    // Keep the renamed store in its original position.
    storeHandles = isNew
      ? state.store_handles.map((h) => (h === oldHandle ? newHandle : h))
      : state.store_handles.filter((h) => h !== oldHandle);
  } else if (isNew) {
    storeHandles = [...state.store_handles, newHandle];
  }

  const domainMappings = { ...state.domain_mappings };
  if (isRename && oldHandle) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete domainMappings[oldHandle];
  }

  if (customDomain) {
    domainMappings[newHandle] = customDomain;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete domainMappings[newHandle]; // "Set Domain" unchecked: drop any saved domain
  }

  await settings.set({ store_handles: storeHandles, domain_mappings: domainMappings });

  const activeStore = await session.get('active_store');
  if (isNew || (isRename && activeStore === oldHandle)) {
    await session.set({ active_store: newHandle });
  }

  await session.set({ show_store_form: false });

  if (isRename) {
    return 'renamed';
  }

  return isNew ? 'added' : 'updated';
}

/** User-facing reason a save failed. chrome.storage.sync has small per-item and total quotas. */
function describeSaveError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/QUOTA_BYTES|MAX_WRITE_OPERATIONS/i.test(text)) {
    return 'Chrome\'s synced storage is full or busy. Remove a store or wait a minute, then try '
      + 'again.';
  }

  return 'Something went wrong, please try again in a bit.';
}

async function saveStoreHandle(newHandle: string, customDomain?: string, oldHandle?: string) {
  let verb;
  try {
    verb = await updateStoreHandles(newHandle, customDomain, oldHandle);
  } catch (error) {
    console.warn(error);
    // The form stays open with what the user entered (it only resets when it closes), so the error
    // is visible there too and they can retry without retyping. TODO: Figure out how to handle this
    // as for the customer to see the alert in current state the modal needs to be closed
    const message = describeSaveError(error);
    const alertEl = document.createElement('alert-message');
    alertEl.dataset.type = 'error';
    alertEl.dataset.title = 'Oops, looks like there was an error!';
    alertEl.dataset.closable = 'true';
    alertEl.dataset.fadeTime = '5000';
    alertEl.dataset.message = message;
    DOMHelper.renderAlert(alertEl);

    return;
  }

  const alertEl = document.createElement('alert-message');
  alertEl.dataset.type = 'success';
  alertEl.dataset.title = 'Success';
  alertEl.dataset.closable = 'true';
  alertEl.dataset.fadeTime = '5000';
  alertEl.dataset.message = `You have successfully ${verb} ${newHandle}.`;

  DOMHelper.renderAlert(alertEl);
}

function onAddStoreHandle(event: GlobalEventHandlersEventMap['add-store-handle']) {
  void saveStoreHandle(event.detail.handle, event.detail.domain, event.detail.old_handle);
}

function onShowStoreHandleForm(_event: Event) {
  session
    .set({ combo_open: false, show_store_form: true })
    .catch(console.warn);
}

function onCloseStoreHandleForm(_event: Event) {
  session
    .set({ show_store_form: false })
    .catch(console.warn);
}

async function showStoreThemes(handle: string) {
  const changes: Partial<SessionState> = { combo_open: false, combo_active: -1 };

  // Only when the store actually changes: then the active_store watcher is guaranteed to run and
  // clear loading. Picking the same store again must not set loading, or it would hang (the
  // watcher relies on storage.onChanged, which doesn't fire for an unchanged value).
  if (await session.get('active_store') !== handle) {
    // Clear the old store's themes in the same write, so they never render under the new handle.
    Object.assign(changes, { active_store: handle, loading: true, themes: [] });
  }

  await session.set(changes);
}

function onShowStoreThemes(event: GlobalEventHandlersEventMap['show-store-themes']) {
  showStoreThemes(event.detail.handle)
    .catch(console.warn);
}

function onSelectOpenState(event: GlobalEventHandlersEventMap['select-open-state']) {
  session
    .set({ combo_open: event.detail.open })
    .catch(console.warn);
}

function onSetSearchInput(event: GlobalEventHandlersEventMap['set-search-input']) {
  const newSearch = event.detail.search;
  session
    .set({ search: newSearch, current_index: 0 })
    .catch(console.warn);
}

function onSetPaginationState(event: GlobalEventHandlersEventMap['set-pagination-state']) {
  session
    .set({ current_index: event.detail.new_page, per_page: event.detail.per_page })
    .catch(console.warn);
}

async function getActiveTabUrl(): Promise<URL | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab.url) {
    return null; // no grant, or a page extensions can't access
  }

  try {
    return new URL(tab.url);
  } catch {
    return null;
  }
}

async function buildPreviewThemeUrl(storeHandle: string, themeId: number) {
  const domainMappings = await settings.get('domain_mappings');
  // Normalized again on read, so domains saved before validation existed (trailing slash, path,
  // http://, missing scheme) still match. An unusable saved value falls back to myshopify.com.
  const storeOrigin = normalizeCustomDomain(domainMappings[storeHandle] ?? '')
    ?? `https://${storeHandle}.myshopify.com`;

  const active = await getActiveTabUrl();
  // On the storefront already: keep the page the user is on, with the preview theme applied.
  const url = active?.origin === storeOrigin
    ? new URL(active.pathname, storeOrigin)
    : new URL(storeOrigin);

  url.searchParams.set('preview_theme_id', themeId.toString());

  return url.toString();
}

async function executePreviewThemeAction(
  storeHandle: string,
  previewThemeId: number,
  action: 'copy' | 'new' | 'current' | 'incognito'
) {
  const url = await buildPreviewThemeUrl(storeHandle, previewThemeId);
  switch (action) {
    case 'copy':
      navigator.clipboard
        .writeText(url)
        .catch(console.warn);
      break;
    case 'new':
      chrome.tabs
        .create({ active: true, url: url })
        .catch(console.warn);
      break;
    case 'current':
      chrome.tabs
        .update({ active: true, url: url })
        .catch(console.warn);
      break;
    case 'incognito':
      chrome.windows
        .create({ url: url, incognito: true })
        .catch(console.warn);
      break;
  }
}

function onPreviewThemeAction(event: GlobalEventHandlersEventMap['preview-theme-action']) {
  executePreviewThemeAction(
    event.detail.store_handle,
    parseInt(event.detail.preview_theme_id, 10),
    event.detail.action)
    .catch(console.warn);
}

function onHelpPageClose(_event: GlobalEventHandlersEventMap['help-page-close']) {
  session
    .set({ show_help_page: false })
    .catch(console.warn);
}

function onHelpPageOpen(_event: GlobalEventHandlersEventMap['help-page-open']) {
  session
    .set({ show_help_page: true })
    .catch(console.warn);
}

async function editStoreHandle(handle: string) {
  const state = await settings.getAll();
  const form = DOMHelper.getStoreHandleForm();

  form.dataset.storeHandle = handle;

  if (state.domain_mappings[handle]) {
    form.dataset.storeDomain = state.domain_mappings[handle];
  }

  await session.set({ combo_open: false, show_store_form: true });
}

function onEditStoreHandle(event: GlobalEventHandlersEventMap['edit-store-handle']) {
  editStoreHandle(event.detail.handle)
    .catch(console.error);
}

async function removeStoreHandle(handle: string) {
  const state = await settings.getAll();

  const changes: Partial<SettingsState> = {};

  if (state.store_handles.includes(handle)) {
    changes.store_handles = state.store_handles.filter((h) => h !== handle);
  }

  if (handle in state.domain_mappings) {
    const { [handle]: _removed, ...remainingMappings } = state.domain_mappings;
    changes.domain_mappings = remainingMappings;
  }

  if (Object.keys(changes).length > 0) {
    await settings.set(changes);
  }

  const sessionState = await session.getAll();
  if (sessionState.active_store === handle) {
    await clearActiveStore({ combo_open: false });
    return;
  }

  await session.set({ combo_open: false });
}

/**
 * Unsets the active store and drops everything tied to it, or its themes stay listed with broken
 * links. The active_store watcher then runs with '' and getStoreThemes() returns without fetching.
 */
async function clearActiveStore(extra: Partial<SessionState> = {}) {
  await session.set({
    active_store: '',
    themes: [],
    loading: false,
    error_message: '',
    search: '',
    current_index: 0,
    ...extra,
  });
}

/**
 * Event is fired when the user clicks the clear button in the store-select-input component.
 * combo_open is left alone: the component moves focus to its input, which opens the list
 * so another store can be picked.
 */
function onClearActiveStore(_event: Event) {
  clearActiveStore()
    .catch(console.warn);
}

/**
 * "Allow access" button in the missing-permission alert. The alert's markup lives in its shadow
 * root, so the button is found through the event's composed path rather than event.target.
 *
 * The permission request runs first, synchronously, while the click still counts as a user
 * gesture. Firefox may close the popup while its permission prompt is open: the grant still sticks,
 * and initPopup() fetches the active store again the next time the popup opens.
 */
function onGrantHostPermissionClick(event: MouseEvent) {
  const isGrantButton = event.composedPath()
    .some((el) => el instanceof HTMLElement && el.dataset.action === 'grant-host-permission');
  if (!isGrantButton) {
    return;
  }

  requestAdminHostPermission()
    .then(async (granted) => {
      if (granted) {
        await getStoreThemes(await session.get('active_store'));
      }
    })
    .catch(console.warn);
}

function onRemoveStoreHandle(event: GlobalEventHandlersEventMap['remove-store-handle']) {
  removeStoreHandle(event.detail.handle)
    .catch(console.warn);
}

function onDOMContentLoaded() {
  document.addEventListener('theme-toggled', onThemeToggleClick as EventListener);
  document.addEventListener('theme-refresh', onThemeRefreshClick as EventListener);
  document.addEventListener('add-store-handle', onAddStoreHandle as EventListener);
  document.addEventListener('show-store-themes', onShowStoreThemes as EventListener);
  document.addEventListener('edit-store-handle', onEditStoreHandle as EventListener);
  document.addEventListener('show-store-handle-form', onShowStoreHandleForm);
  document.addEventListener('close-store-handle-form', onCloseStoreHandleForm);
  document.addEventListener('remove-store-handle', onRemoveStoreHandle as EventListener);
  document.addEventListener('clear-active-store', onClearActiveStore);
  document.addEventListener('select-open-state', onSelectOpenState as EventListener);
  document.addEventListener('set-search-input', onSetSearchInput as EventListener);
  document.addEventListener('set-pagination-state', onSetPaginationState as EventListener);
  document.addEventListener('preview-theme-action', onPreviewThemeAction as EventListener);
  document.addEventListener('help-page-close', onHelpPageClose);
  document.addEventListener('help-page-open', onHelpPageOpen);
  document.addEventListener('click', onGrantHostPermissionClick);
}

addEventListener('DOMContentLoaded', onDOMContentLoaded);

void initPopup();