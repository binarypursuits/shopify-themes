/**
 * Normalizes a store's custom storefront domain to a bare HTTPS origin.
 *
 * Accepts what users tend to type or paste:
 *   "shop.example.com", "https://Shop.Example.com/", "http://shop.example.com/products/x?y=1"
 * and returns "https://shop.example.com" for all of them.
 *
 * Returns null for anything that isn't a plain web domain: other schemes (javascript:, ftp:, …),
 * embedded credentials, custom ports, single-label hosts ("localhost") and IP addresses.
 */
export function normalizeCustomDomain(input: string): string | null {
  const value = input.trim();
  if (!value) {
    return null;
  }

  // No scheme typed: assume https. Anything with a scheme is parsed as given and checked below.
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  // Shopify storefronts are always served over HTTPS, so an http:// paste is upgraded, not rejected.
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null;
  }

  if (url.username || url.password || url.port) {
    return null;
  }

  const host = url.hostname; // already lowercased and punycode-encoded by URL
  const isIpAddress = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');
  if (!host.includes('.') || isIpAddress) {
    return null;
  }

  return `https://${host}`;
}
