/**
 * The message contract between the popup and the background worker: which messages the worker
 * answers, the request it makes to Shopify admin, and the response and error codes it sends back.
 * The popup's renderer branches on those error codes, so they are part of the contract.
 *
 * @packageDocumentation
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chromeMock, resetChromeMock } from './helpers/chrome-mock.ts';

// Importing the worker registers its onMessage listener on the mock
await import('../src/background.ts');
const [listener] = chromeMock().__test.messageListeners;

interface FetchCall {
  url: string;
  init?: RequestInit;
}

const realFetch = globalThis.fetch;
let fetchCalls: FetchCall[] = [];

/**
 * Replaces fetch with a stub that records its calls and answers with `respond`.
 */
function stubFetch(respond: () => Promise<Response>) {
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    fetchCalls.push({ url: input instanceof Request ? input.url : input.toString(), init });
    return respond();
  };
}

/**
 * A JSON response like Shopify admin's themes.json.
 */
function themesResponse(themes: unknown[]) {
  return Promise.resolve(new Response(JSON.stringify({ themes }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  }));
}

/**
 * Sends `message` to the worker's listener the way chrome.runtime does, and resolves with what
 * the worker passes to sendResponse.
 */
function send(message: unknown): Promise<{ returned: unknown; response: unknown }> {
  return new Promise((resolve) => {
    const returned = listener(message, {}, (response) => {
      resolve({ returned, response });
    });
  });
}

/**
 * Waits for fire-and-forget work started by a listener to finish, by letting pending callbacks
 * run until `done()` holds or a bounded number of turns has passed.
 */
async function settle(done: () => boolean) {
  for (let turn = 0; turn < 50 && !done(); turn++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe('background legacy sync purge', () => {
  beforeEach(() => {
    resetChromeMock();
  });

  for (const event of ['startupListeners', 'installedListeners'] as const) {
    it(`removes legacy keys from storage.sync on ${event.replace('Listeners', '')}`, async () => {
      const { data } = chromeMock().__test;
      // A device still on <= 0.1.11 synced its old key back after this one already migrated
      data.sync.set('BPST', { stores: ['old-store'] });
      data.sync.set('BPST_V2:settings:store_handles', ['current-store']);
      data.local.set('BPST_V2:__schema', 2);

      const listeners = chromeMock().__test[event];
      assert.equal(listeners.length, 1);
      listeners[0]();
      await settle(() => !data.sync.has('BPST'));

      assert.equal(data.sync.has('BPST'), false);
      assert.deepEqual(data.sync.get('BPST_V2:settings:store_handles'), ['current-store']);
    });
  }
});

describe('background LIST_PREVIEW_THEMES', () => {
  beforeEach(() => {
    resetChromeMock();
    fetchCalls = [];
    stubFetch(() => themesResponse([]));
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('registers exactly one message listener', () => {
    assert.equal(chromeMock().__test.messageListeners.length, 1);
  });

  it('ignores messages that are not LIST_PREVIEW_THEMES requests', () => {
    const ignored = [
      undefined, null, 'LIST_PREVIEW_THEMES', { type: 'OTHER', handle: 'shop' },
      { type: 'LIST_PREVIEW_THEMES' }, { type: 'LIST_PREVIEW_THEMES', handle: 42 },
    ];
    for (const message of ignored) {
      let responded = false;
      const returned = listener(message, {}, () => {
        responded = true;
      });
      assert.equal(returned, false, JSON.stringify(message));
      assert.equal(responded, false, JSON.stringify(message));
    }

    assert.equal(fetchCalls.length, 0);
  });

  it('fetches the store\'s themes with the user\'s admin session', async () => {
    const { returned } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'my-store' });

    // true keeps the channel open for the asynchronous sendResponse
    assert.equal(returned, true);
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, 'https://admin.shopify.com/store/my-store/themes.json');
    assert.equal(fetchCalls[0].init?.credentials, 'include');
  });

  it('lowercases and trims handles saved before validation existed', async () => {
    await send({ type: 'LIST_PREVIEW_THEMES', handle: '  My-Store ' });

    assert.equal(fetchCalls[0].url, 'https://admin.shopify.com/store/my-store/themes.json');
  });

  it('responds with only the unpublished themes and only the fields the popup uses', async () => {
    stubFetch(() => themesResponse([
      {
        id: 1, name: 'Live', role: 'main',
        created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z',
      },
      {
        id: 2, name: 'Draft', role: 'unpublished', previewable: true, theme_store_id: null,
        created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-02T00:00:00Z',
      },
      {
        id: 3, name: 'Dev', role: 'development',
        created_at: '2026-03-01T00:00:00Z', updated_at: '2026-03-02T00:00:00Z',
      },
    ]));

    const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'shop' });

    assert.deepEqual(response, {
      ok: true,
      themes: [{
        id: 2, name: 'Draft', role: 'unpublished',
        created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-02T00:00:00Z',
      }],
    });
  });

  it('rejects handles that would change the admin URL, without fetching', async () => {
    for (const handle of ['', '../x', 'shop/other', 'shop?x=1', 'shop#x', 'shop.com']) {
      const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle });
      assert.deepEqual(response, { ok: false, error: 'INVALID_HANDLE', themes: [] }, handle);
    }

    assert.equal(fetchCalls.length, 0);
  });

  it('reports a withheld host permission as such, without fetching', async () => {
    chromeMock().permissions.contains = () => Promise.resolve(false);

    const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'shop' });

    assert.deepEqual(response, { ok: false, error: 'NO_HOST_PERMISSION', themes: [] });
    assert.equal(fetchCalls.length, 0);
  });

  it('reports a failed request (the sign-in redirect fails CORS) as NOT_SIGNED_IN', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'shop' });

    assert.deepEqual(response, { ok: false, error: 'NOT_SIGNED_IN', themes: [] });
  });

  it('reports a failed request with no network connection as OFFLINE', async (t) => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    t.after(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    });
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'shop' });

    assert.deepEqual(response, { ok: false, error: 'OFFLINE', themes: [] });
  });

  it('reports an error status or a non-JSON page as NOT_SIGNED_IN_OR_ENDPOINT_GONE', async () => {
    const responses = [
      () => Promise.resolve(new Response('Not found', { status: 404 })),
      () => Promise.resolve(new Response('<html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })),
    ];
    for (const respond of responses) {
      stubFetch(respond);
      const { response } = await send({ type: 'LIST_PREVIEW_THEMES', handle: 'shop' });
      assert.deepEqual(response, {
        ok: false,
        error: 'NOT_SIGNED_IN_OR_ENDPOINT_GONE',
        themes: [],
      });
    }
  });
});
