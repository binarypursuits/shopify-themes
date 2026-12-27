/**
 * Error codes the background worker returns for a failed theme load, shared with the popup's
 * renderer, which picks the alert to show from them.
 *
 * @packageDocumentation
 */

/** The request to Shopify admin failed while the browser reported no network connection. */
export const OFFLINE = 'OFFLINE';
