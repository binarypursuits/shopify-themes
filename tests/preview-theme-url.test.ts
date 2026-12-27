/**
 * Preview links opened from a theme row: they must still open when the active tab can't be read,
 * and keep the user's page when they are already on the store's storefront.
 *
 * @packageDocumentation
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chromeMock, resetChromeMock } from './helpers/chrome-mock.ts';
import { executePreviewThemeAction, settings } from '../src/data-store/index.ts';

/**
 * Opens theme 42 of "shop" in a new tab and returns the URL it was opened with.
 */
async function openPreview(): Promise<string | undefined> {
  let opened: string | undefined;
  chromeMock().tabs.create = (props) => {
    opened = props.url;
    return Promise.resolve({});
  };

  await executePreviewThemeAction('shop', 42, 'new');
  return opened;
}

describe('executePreviewThemeAction', () => {
  beforeEach(() => {
    resetChromeMock();
  });

  it('still opens the preview when the active tab query comes back empty', async () => {
    chromeMock().tabs.query = () => Promise.resolve([]);

    assert.equal(await openPreview(), 'https://shop.myshopify.com/?preview_theme_id=42');
  });

  it('still opens the preview when the active tab\'s URL is not readable', async () => {
    chromeMock().tabs.query = () => Promise.resolve([{}]);

    assert.equal(await openPreview(), 'https://shop.myshopify.com/?preview_theme_id=42');
  });

  it('keeps the storefront page the user is on', async () => {
    await settings.set({ domain_mappings: { shop: 'https://shop.example.com' } });
    chromeMock().tabs.query = () =>
      Promise.resolve([{ url: 'https://shop.example.com/products/hat?variant=1' }]);

    assert.equal(
      await openPreview(),
      'https://shop.example.com/products/hat?preview_theme_id=42',
    );
  });
});
