/**
 * Adding, editing and renaming saved stores: list order, duplicates, custom domain mappings and
 * which store ends up active. Runs the real data store against the in-memory chrome.storage mock.
 *
 * @packageDocumentation
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chromeMock, resetChromeMock } from './helpers/chrome-mock.ts';
import {
  getStoreThemes,
  session,
  settings,
  updateStoreHandles,
} from '../src/data-store/index.ts';

/**
 * Saves the given stores, domains and active store as the starting state of a test.
 */
async function seed(
  storeHandles: string[],
  domainMappings: Record<string, string> = {},
  activeStore = '',
) {
  await settings.set({ store_handles: storeHandles, domain_mappings: domainMappings });
  await session.set({ active_store: activeStore, show_store_form: true });
}

describe('updateStoreHandles', () => {
  beforeEach(() => {
    resetChromeMock();
  });

  it('appends a new store, makes it active and closes the form', async () => {
    await seed(['first'], {}, 'first');

    const verb = await updateStoreHandles('second');

    assert.equal(verb, 'added');
    assert.deepEqual(await settings.get('store_handles'), ['first', 'second']);
    assert.equal(await session.get('active_store'), 'second');
    assert.equal(await session.get('show_store_form'), false);
  });

  it('saves the custom domain of a new store', async () => {
    await seed([]);

    await updateStoreHandles('shop', 'https://shop.example.com');

    assert.deepEqual(await settings.get('domain_mappings'), { shop: 'https://shop.example.com' });
  });

  it('updates an existing store in place without duplicating it or switching stores', async () => {
    await seed(['first', 'second'], {}, 'first');

    const verb = await updateStoreHandles('second', 'https://second.example.com', 'second');

    assert.equal(verb, 'updated');
    assert.deepEqual(await settings.get('store_handles'), ['first', 'second']);
    assert.deepEqual(await settings.get('domain_mappings'), {
      second: 'https://second.example.com',
    });
    assert.equal(await session.get('active_store'), 'first');
  });

  it('re-adding a saved handle through "Add Store" does not duplicate it', async () => {
    await seed(['first', 'second'], {}, 'first');

    const verb = await updateStoreHandles('second');

    assert.equal(verb, 'updated');
    assert.deepEqual(await settings.get('store_handles'), ['first', 'second']);
    assert.equal(await session.get('active_store'), 'first');
  });

  it('drops the saved domain when the store is saved without one', async () => {
    await seed(['shop'], { shop: 'https://shop.example.com' }, 'shop');

    await updateStoreHandles('shop', undefined, 'shop');

    assert.deepEqual(await settings.get('domain_mappings'), {});
  });

  it('renames a store in its original position and moves its domain', async () => {
    await seed(['a', 'old', 'c'], { old: 'https://old.example.com' }, 'a');

    const verb = await updateStoreHandles('new', 'https://old.example.com', 'old');

    assert.equal(verb, 'renamed');
    assert.deepEqual(await settings.get('store_handles'), ['a', 'new', 'c']);
    assert.deepEqual(await settings.get('domain_mappings'), { new: 'https://old.example.com' });
  });

  it('keeps the renamed store active when it was the active one', async () => {
    await seed(['a', 'old'], {}, 'old');

    await updateStoreHandles('new', undefined, 'old');

    assert.equal(await session.get('active_store'), 'new');
  });

  it('renaming onto an already saved handle merges them instead of duplicating', async () => {
    await seed(['a', 'old', 'b'], { old: 'https://old.example.com' }, 'a');

    const verb = await updateStoreHandles('b', undefined, 'old');

    assert.equal(verb, 'renamed');
    assert.deepEqual(await settings.get('store_handles'), ['a', 'b']);
    assert.deepEqual(await settings.get('domain_mappings'), {});
    assert.equal(await session.get('active_store'), 'a');
  });
});

describe('getStoreThemes', () => {
  beforeEach(() => {
    resetChromeMock();
  });

  it('does nothing when no store is active', async () => {
    let sent = 0;
    chromeMock().runtime.sendMessage = () => {
      sent++;
      return Promise.resolve({ ok: true, themes: [] });
    };
    await session.set({ loading: false, error_message: '' });

    await getStoreThemes('');

    assert.equal(sent, 0);
    assert.equal(await session.get('loading'), false);
    assert.equal(await session.get('error_message'), '');
  });
});
