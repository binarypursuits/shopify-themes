/**
 * Access to Shopify admin, needed to fetch a store's themes with the user's session cookies.
 *
 * Chrome grants manifest host_permissions at install, but Firefox and Safari let the user decline
 * or revoke them, so check before fetching: without access the request fails the same way a
 * signed-out session does, and the user would be told to sign in when that isn't the problem.
 *
 * @packageDocumentation
 */

/** The admin origin the extension fetches themes from, as a permissions request. */
export const ADMIN_HOST_PERMISSION: chrome.permissions.Permissions = {
  origins: ['https://admin.shopify.com/*'],
};

/** Error code the background worker returns when access to Shopify admin isn't granted. */
export const NO_HOST_PERMISSION = 'NO_HOST_PERMISSION';

/**
 * Checks whether the browser currently allows the extension to read Shopify admin, so a missing
 * grant can be reported as such instead of as a signed-out session.
 */
export function hasAdminHostPermission(): Promise<boolean> {
  return chrome.permissions.contains(ADMIN_HOST_PERMISSION);
}

/**
 * Asks the user for access to Shopify admin. Must be called synchronously from a user gesture
 * (a click handler), with no await before it, or the browser rejects the request.
 */
export function requestAdminHostPermission(): Promise<boolean> {
  return chrome.permissions.request(ADMIN_HOST_PERMISSION);
}
