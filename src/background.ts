import type { ShopifyTheme } from './renderer/shopify-theme';
import { isValidStoreHandle } from './store-handle';
import { hasAdminHostPermission, NO_HOST_PERMISSION } from './host-permission';

/** Shape of a theme as returned by Shopify's admin themes.json endpoint (fields we use). */
interface ShopifyThemeResponse {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  role: 'main' | 'unpublished';
}

interface ThemesResponse {
  themes: ShopifyThemeResponse[];
}

export interface ListPreviewThemesMessage {
  type: 'LIST_PREVIEW_THEMES';
  handle: string; // the myshopify subdomain
}

export interface ListPreviewThemesResponse {
  ok: boolean;
  error?: string;
  themes: ShopifyTheme[];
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