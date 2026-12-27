import { isValidStoreHandle } from './store-handle';
import { hasAdminHostPermission, NO_HOST_PERMISSION } from './host-permission';
import { ensureStorageReady, purgeLegacyStorage } from './data-store/store';
import { OFFLINE } from './error-codes';

interface ThemesResponse {
  themes: ShopifyThemeResponse[];
}

async function listPreviewThemes(rawHandle: string): Promise<ShopifyTheme[]> {
  // The handle goes into a credentialed admin URL: never let it carry "/", "..", "?" or "#".
  // Lowercased first so handles saved before validation existed (e.g. "My-Store") still work.
  const handle = rawHandle.trim().toLowerCase();
  if (!isValidStoreHandle(handle)) {
    throw new Error('INVALID_HANDLE');
  }

  // Checked first so a declined or revoked grant isn't reported as a signed-out session.
  if (!(await hasAdminHostPermission())) {
    throw new Error(NO_HOST_PERMISSION);
  }

  let res: Response;
  try {
    res = await fetch(`https://admin.shopify.com/store/${handle}/themes.json`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // fetch() also rejects with no connection, which must not be reported as signed out
    if (!navigator.onLine) {
      throw new Error(OFFLINE);
    }

    throw new Error('NOT_SIGNED_IN'); // redirect to accounts.shopify.com fails CORS
  }
  if (!res.ok || !res.headers.get('content-type')
    ?.includes('json')) {
    throw new Error('NOT_SIGNED_IN_OR_ENDPOINT_GONE');
  }

  const { themes } = (await res.json()) as ThemesResponse;
  return themes
    .filter((t) => t.role === 'unpublished')
    .map((t) => ({
      id: t.id,
      name: t.name,
      created_at: t.created_at,
      updated_at: t.updated_at,
      role: t.role
    }));
}

function isListPreviewThemesMessage(msg: unknown): msg is ListPreviewThemesMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as Record<string, unknown>).type === 'LIST_PREVIEW_THEMES' &&
    typeof (msg as Record<string, unknown>).handle === 'string'
  );
}

/**
 * Removes storage written by versions <= 0.1.11. The one-time purge in ensureStorageReady() runs
 * once per device, but another device still on an old version can sync its legacy keys back here
 * afterwards, where they would sit in storage.sync and count against its small quota. So sync is
 * swept again each time the browser starts and whenever the extension is installed or updated.
 */
async function purgeLegacySyncStorage() {
  // Runs the one-time full purge first if this device hasn't had it yet
  await ensureStorageReady();
  await purgeLegacyStorage(['sync']);
}

/**
 * Starts the legacy sync purge from a lifecycle event. Failures are only logged: leftover legacy
 * keys don't break anything, and the next startup tries again.
 */
function onLifecycleEvent() {
  purgeLegacySyncStorage().catch(console.warn);
}

// Registered at the top level so Chrome can wake the worker for these events
chrome.runtime.onStartup.addListener(onLifecycleEvent);
chrome.runtime.onInstalled.addListener(onLifecycleEvent);

chrome.runtime.onMessage.addListener(
  (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: ListPreviewThemesResponse) => void,
  ): boolean => {
    if (!isListPreviewThemesMessage(message)) { return false; }

    listPreviewThemes(message.handle)
      .then((themes) => { sendResponse({ ok: true, themes }); })
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          themes: []
        });
      },
      );

    return true; // keep the message channel open for the async sendResponse
  },
);