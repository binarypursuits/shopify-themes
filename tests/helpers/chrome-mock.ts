/**
 * A small in-memory stand-in for the parts of the `chrome` extension API the source uses:
 * `storage` (local, sync, session and `onChanged`), `runtime` messaging and `permissions`.
 *
 * Storage behaves like the real API where the source depends on it: values are copied in and out
 * as JSON, and `onChanged` fires only for keys whose value actually changed. Tests call
 * `resetChromeMock()` between cases to start from empty storage and default responses.
 *
 * @packageDocumentation
 */

type AreaName = 'local' | 'sync' | 'session';
type ChangeListener = (
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  areaName: AreaName,
) => void;
type MessageListener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

// Round-trips through JSON like Chrome does; undefined (an unset key) stays undefined
const clone = <T>(value: T): T =>
  value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;

/**
 * Builds the mock `chrome` object. Installed once as `globalThis.chrome` by tests/setup.ts.
 */
export function createChromeMock() {
  const data: Record<AreaName, Map<string, unknown>> = {
    local: new Map(),
    sync: new Map(),
    session: new Map(),
  };
  const changeListeners = new Set<ChangeListener>();
  const messageListeners: MessageListener[] = [];
  const startupListeners: (() => void)[] = [];
  const installedListeners: (() => void)[] = [];

  const emit = (
    areaName: AreaName,
    changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  ) => {
    if (Object.keys(changes).length === 0) {
      return;
    }

    for (const listener of changeListeners) {
      listener(changes, areaName);
    }
  };

  const area = (name: AreaName) => ({
    get(keys?: string | string[] | null): Promise<Record<string, unknown>> {
      const store = data[name];
      const wanted = keys === null || keys === undefined
        ? [...store.keys()]
        : Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of wanted) {
        if (store.has(key)) {
          out[key] = clone(store.get(key));
        }
      }

      return Promise.resolve(out);
    },

    set(items: Record<string, unknown>): Promise<void> {
      const store = data[name];
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [key, value] of Object.entries(items)) {
        const oldValue = store.get(key);
        // Like Chrome, an unchanged value is stored but not reported to onChanged
        if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
          changes[key] = { oldValue: clone(oldValue), newValue: clone(value) };
        }

        store.set(key, clone(value));
      }

      emit(name, changes);
      return Promise.resolve();
    },

    remove(keys: string | string[]): Promise<void> {
      const store = data[name];
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        if (store.has(key)) {
          changes[key] = { oldValue: clone(store.get(key)) };
          store.delete(key);
        }
      }

      emit(name, changes);
      return Promise.resolve();
    },
  });

  const mock = {
    storage: {
      local: area('local'),
      sync: area('sync'),
      session: area('session'),
      onChanged: {
        addListener: (listener: ChangeListener) => changeListeners.add(listener),
        removeListener: (listener: ChangeListener) => changeListeners.delete(listener),
      },
    },
    runtime: {
      onStartup: {
        addListener: (listener: () => void) => startupListeners.push(listener),
      },
      onInstalled: {
        addListener: (listener: () => void) => installedListeners.push(listener),
      },
      onMessage: {
        addListener: (listener: MessageListener) => messageListeners.push(listener),
      },
      // Replaced per test to stand in for the background worker's reply
      sendMessage: (_message: unknown): Promise<unknown> =>
        Promise.reject(new Error('runtime.sendMessage not mocked')),
    },
    tabs: {
      // Replaced per test to control which tab the popup sees as active
      query: (_query: unknown): Promise<{ url?: string }[]> => Promise.resolve([]),
      create: (_props: { url?: string; active?: boolean }): Promise<unknown> =>
        Promise.resolve({}),
    },
    permissions: {
      // Replaced per test to simulate a granted or withheld host permission
      contains: (_permissions: unknown): Promise<boolean> => Promise.resolve(true),
    },
    // Test-only access to the mock's internals
    __test: {
      data,
      messageListeners,
      startupListeners,
      installedListeners,
      reset() {
        for (const store of Object.values(data)) {
          store.clear();
        }

        // Keep listeners registered at module load (the store watchers, the background
        // worker's runtime events); only the per-test stubs go back to their defaults.
        mock.runtime.sendMessage = () =>
          Promise.reject(new Error('runtime.sendMessage not mocked'));
        mock.permissions.contains = () => Promise.resolve(true);
        mock.tabs.query = () => Promise.resolve([]);
        mock.tabs.create = () => Promise.resolve({});
      },
    },
  };

  return mock;
}

export type ChromeMock = ReturnType<typeof createChromeMock>;

/**
 * The installed mock, typed with its test-only internals.
 */
export function chromeMock(): ChromeMock {
  return globalThis.chrome as unknown as ChromeMock;
}

/**
 * Empties every storage area and restores the default runtime and permission stubs.
 */
export function resetChromeMock() {
  chromeMock().__test.reset();
}
