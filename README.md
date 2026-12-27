# Binary Pursuits Shopify Preview Theme Viewer

A browser extension that gives Shopify developers quick access to the unpublished (preview) themes of every store they work on. Pick a store and you see its preview themes. Each one can be opened in a new tab, the current tab or an incognito window, or its preview link can be copied.

Built for Chrome (Manifest V3), with Firefox and Safari builds produced from the same source.

## Features

- **Multiple stores.** Save any number of store handles, switch between them from a dropdown, and edit or remove them.
- **Preview theme list.** Lists each store's unpublished themes with their created and updated dates, in a table you can search and page through.
- **One-click previews.** For each theme you can:
  - copy the preview link;
  - open it in a new tab;
  - open it in the current tab;
  - open it in an incognito window.
- **Keeps your place.** If you're already on the store's storefront, "open in current tab" keeps the page you're on and adds the preview theme to it.
- **Custom domains.** Optionally map a store to its storefront domain (e.g. `shop.example.com`), so preview links use it instead of `<handle>.myshopify.com`.
- **Light and dark themes**, a first-run welcome guide, and in-app help.

## Requirements

- **To use it:** a Chromium-based browser (Chrome 120+), Firefox 128+ or Safari 16+. You also need to be **signed in to the Shopify admin** (`admin.shopify.com`) for each store in the same browser. The extension has no login of its own; it uses your existing admin session.
- **To build it:** Node.js 24 (the version CI uses) and npm.

## Getting started

```sh
npm ci          # install dependencies
npm run build   # typecheck, then build every browser into dist/
```

The build writes one folder per browser:

```
dist/
  chrome/
  firefox/
  safari/
```

### Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose `dist/chrome`.
3. Pin the extension and click its icon to open the popup.

After rebuilding, click the reload icon on the extension's card.

### Load it in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and choose `dist/firefox/manifest.json`.

Before publishing to Firefox Add-ons, replace the placeholder `gecko.id` in [build.mjs](build.mjs).

### Load it in Safari

Safari extensions ship inside a macOS or iOS app. Generate an Xcode project from the build with Apple's converter, then run it from Xcode:

```sh
xcrun safari-web-extension-converter dist/safari
```

## Using the extension

1. Open the popup and click **Add Store**.
2. Enter the store handle: the `<handle>` in `<handle>.myshopify.com`. You can also paste a `myshopify.com` address or an `admin.shopify.com/store/<handle>` link, and the handle is taken from it.
3. Optionally tick **Set Domain** and enter the store's custom storefront domain.
4. Pick the store from the dropdown to load its preview themes.

If the list doesn't load with a sign-in message, sign in to the store's admin in another tab and press **Refresh**.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Typecheck, then build all browsers into `dist/` |
| `npm run dev` | Rebuild on file changes (all browsers) |
| `npm run dev -- --browser=chrome` | Rebuild on changes, Chrome only |
| `npm run typecheck` | Run the TypeScript compiler without emitting |
| `npm run lint` / `npm run lint:fix` | ESLint |
| `npm run lint:css` / `npm run lint:css:fix` | Stylelint |
| `npm run lint:spell` | Spell check code, styles and docs |

The build clears `dist/` first. A single-browser build such as `--browser=chrome` therefore removes the other browsers' folders. Run `npm run build` again to get all three back.

## Project structure

```
manifest.base.json     Shared manifest; build.mjs adds per-browser overrides
build.mjs              esbuild + PostCSS build (bundles TS and component CSS/HTML)
public/                Static files copied as-is (popup index.html, icons)
src/
  main.ts              Popup entry: state, event handlers, preview link building
  main.css             Global styles and the light/dark color palette
  background.ts        Service worker: fetches a store's themes from the Shopify admin
  store.ts             Typed wrapper around chrome.storage (get/set/subscribe/watch)
  store-handle.ts      Store handle validation and normalization
  custom-domain.ts     Custom domain normalization
  renderer/            Renders state into the table, alerts and controls
  <component>/         Web components (index.ts + index.html + index.css each):
                       store-select-input, store-handle-form, search-input,
                       pagination-controls, extension-actions, theme-actions,
                       alert-message, help-page, toast-stack
types/                 Module declarations for importing .css and .html as strings
```

## How it works

- **Popup UI.** The popup is built from plain Web Components with Shadow DOM, without a framework. Components talk to `main.ts` through bubbling, composed `CustomEvent`s. `main.ts` updates state, and the renderer pushes state back into components through `data-*` attributes.
- **State** lives in `chrome.storage`:
  - **`sync` (settings):** store handles, custom domains, the light/dark theme and whether the intro has been seen. These follow you across signed-in browsers.
  - **`session` (UI state):** active store, loaded themes, search, pagination and loading/error state. Cleared when the browser closes.
- **Loading themes.** When a store is selected, the popup asks the background service worker for its themes. The worker requests `https://admin.shopify.com/store/<handle>/themes.json` with your browser's cookies, keeps only unpublished themes and returns them. If you aren't signed in, the request fails and the popup shows a sign-in prompt.
- **Preview links** have the form `https://<handle>.myshopify.com/?preview_theme_id=<id>`, or use the store's custom domain if one is set.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Saves your stores, settings and popup state |
| `activeTab` | Reads the current tab's address when you open the popup, so "open in current tab" can keep the page you're on |
| `https://admin.shopify.com/*` | Fetches each store's theme list using your existing admin session |

## Privacy

The extension sends no data anywhere except Shopify's own admin, and only to fetch the theme list for a store you selected. Store handles and domains are kept in your browser's extension storage (synced by your browser if sync is on). There is no analytics or tracking.

## Known limitations

- **Undocumented endpoint.** The theme list comes from the Shopify admin's `themes.json` endpoint, which isn't a documented public API. If Shopify changes or removes it, loading themes will fail. The extension shows the same sign-in message in that case, because it can't tell the two apart.
- **One session per browser.** You must already be signed in to the admin for a store. The extension can't sign in for you.

## Continuous integration

GitHub Actions ([.github/workflows](.github/workflows)):

- **Pull requests** run ESLint, Stylelint and the spell check.
- **Pushes to `master`** run the same checks, then a full build.

The spell check uses American English. Add project-specific words to `ignoreWords` in [.vscode/cspell.json](.vscode/cspell.json).

## Versioning

The version users see is `version` in [manifest.base.json](manifest.base.json). Bump it for each release. The `version` in `package.json` isn't used by the extension.

## License

ISC, as declared in `package.json`.
