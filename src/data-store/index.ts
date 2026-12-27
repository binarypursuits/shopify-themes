import { createStore } from './store';
import { normalizeCustomDomain } from './custom-domain';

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

export const session = createStore<SessionState>({
  area: 'session',
  defaults: {
    active_store: '',
    show_store_form: false,
    // Handle of the store the form is editing; '' when the form adds a new store
    editing_store: '',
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

/**
 * Responsible for emitting the message for the background service to fetch the themes for the
 * active store.
 */
export async function getStoreThemes(store: string) {
  // No active store (e.g. just cleared): nothing to fetch, and the worker would reject '' anyway.
  if (!store) {
    return;
  }

  // Clear the search up front so it's gone while the new store loads, and stays gone if the load
  // fails.
  await session.set({
    loading: true,
    themes: [],
    error_message: '',
    search: '',
    current_index: 0
  });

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
 * Update the user's stored Shopify store handles.
 */
export async function updateStoreHandles(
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

  await session.set({ show_store_form: false, editing_store: '' });

  if (isRename) {
    return 'renamed';
  }

  return isNew ? 'added' : 'updated';
}

/** 
 * User-facing reason a save failed. chrome.storage.sync has small per-item and total quotas.
 */
function describeSaveError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/QUOTA_BYTES|MAX_WRITE_OPERATIONS/i.test(text)) {
    return 'Chrome\'s synced storage is full or busy. Remove a store or wait a minute, then try '
      + 'again.';
  }

  return 'Something went wrong, please try again in a bit.';
}

/** Outcome of saving a store from the form, for the popup to report to the user. */
export type SaveStoreResult =
  | { ok: true; verb: 'added' | 'renamed' | 'updated'; handle: string }
  | { ok: false; message: string };

/**
 * Saves a store from the add/edit form and reports how it went. Nothing is shown here: the popup
 * turns the result into a success toast or an error inside the form.
 */
export async function saveStoreHandle(
  newHandle: string,
  customDomain?: string,
  oldHandle?: string,
): Promise<SaveStoreResult> {
  try {
    const verb = await updateStoreHandles(newHandle, customDomain, oldHandle);
    return { ok: true, verb, handle: newHandle };
  } catch (error) {
    console.warn(error);
    return { ok: false, message: describeSaveError(error) };
  }
}

export async function showStoreThemes(handle: string) {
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

/**
 * URL of the page in the active tab, or null when there is none the extension can read. Used to
 * keep the user on the storefront page they are viewing when opening a preview.
 */
async function getActiveTabUrl(): Promise<URL | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  // at() because the query can come back empty (e.g. the popup's window has no focused tab);
  // url is unset without the activeTab grant or on a page extensions can't access.
  const url = tabs.at(0)?.url;
  if (!url) {
    return null;
  }

  try {
    return new URL(url);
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

export async function executePreviewThemeAction(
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

/**
 * Opens the store form to edit `handle`. The renderer fills in the handle and its saved domain
 * from state, so the edit survives the popup closing and reopening.
 */
export async function editStoreHandle(handle: string) {
  await session.set({ combo_open: false, editing_store: handle, show_store_form: true });
}

export async function removeStoreHandle(handle: string) {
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
export async function clearActiveStore(extra: Partial<SessionState> = {}) {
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