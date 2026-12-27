/**
 * Store handles end up in a credentialed admin URL, so these pin down which inputs become a handle
 * and which are rejected.
 *
 * @packageDocumentation
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidStoreHandle, normalizeStoreHandle } from '../src/store-handle.ts';

describe('isValidStoreHandle', () => {
  it('accepts lowercase letters, digits and inner hyphens', () => {
    for (const handle of ['a', 'my-store', 'store123', '1-2-3', 'a'.repeat(63)]) {
      assert.equal(isValidStoreHandle(handle), true, handle);
    }
  });

  it('rejects anything that could change the admin URL or is not a subdomain label', () => {
    const rejected = [
      '', 'My-Store', '-store', 'store-', 'a'.repeat(64), 'my_store', 'my store',
      'my.store', '../store', 'store/themes', 'store?x=1', 'store#x', 'störe',
    ];
    for (const handle of rejected) {
      assert.equal(isValidStoreHandle(handle), false, JSON.stringify(handle));
    }
  });
});

describe('normalizeStoreHandle', () => {
  it('reduces what users type or paste to the bare handle', () => {
    const cases: [string, string][] = [
      ['my-store', 'my-store'],
      ['  My-Store  ', 'my-store'],
      ['my-store.myshopify.com', 'my-store'],
      ['https://my-store.myshopify.com', 'my-store'],
      ['https://my-store.myshopify.com/admin/themes?x=1#top', 'my-store'],
      ['http://MY-STORE.myshopify.com/', 'my-store'],
      ['https://admin.shopify.com/store/my-store', 'my-store'],
      ['https://admin.shopify.com/store/my-store/themes', 'my-store'],
      ['admin.shopify.com/store/my-store?tab=1', 'my-store'],
    ];
    for (const [input, expected] of cases) {
      assert.equal(normalizeStoreHandle(input), expected, input);
    }
  });

  it('returns null when what is left is not a valid handle', () => {
    const rejected = [
      '', '   ', 'my store', 'https://shop.example.com', 'my_store.myshopify.com',
      'https://admin.shopify.com/store/', 'https://admin.shopify.com/store/..', '-store',
    ];
    for (const input of rejected) {
      assert.equal(normalizeStoreHandle(input), null, JSON.stringify(input));
    }
  });
});
