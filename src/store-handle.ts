/**
 * Shopify store handles (the "<handle>.myshopify.com" subdomain): lowercase letters, digits and
 * hyphens, 1–63 characters, not starting or ending with a hyphen.
 */
const STORE_HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isValidStoreHandle(handle: string): boolean {
  return STORE_HANDLE_PATTERN.test(handle);
}

/**
 * Turns what users tend to type or paste into a bare store handle, or null if it isn't one.
 *
 * Accepts: "My-Store", " my-store ", "my-store.myshopify.com", "https://my-store.myshopify.com/admin",
 * "https://admin.shopify.com/store/my-store/themes" — all become "my-store".
 */
export function normalizeStoreHandle(input: string): string | null {
  let value = input.trim().toLowerCase();

  const adminMatch = /^(?:https?:\/\/)?admin\.shopify\.com\/store\/([^/?#]+)/.exec(value);
  if (adminMatch) {
    value = adminMatch[1];
  } else {
    value = value
      .replace(/^https?:\/\//, '')
      .replace(/[/?#].*$/, '')
      .replace(/\.myshopify\.com$/, '');
  }

  return isValidStoreHandle(value) ? value : null;
}
