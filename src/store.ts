/**
 * Typed state store for a Manifest V3 Chrome extension.
 *
 * chrome.storage is the single source of truth, so state survives the
 * service worker being shut down and is shared by every context (service
 * worker, popup, options page, content scripts). chrome.storage.onChanged
 * is the change feed, so every context stays in sync without messaging.
 *
 * Versioning: every key this module writes lives under the `BPST_V2:` root.
 * Anything else in the extension's storage areas is treated as legacy data
 * (versions <= 0.1.11 used the `BPST` key) and is purged the first time any
 * context touches the store. All store operations wait for that purge, so no
 * caller can ever see or race with legacy data.
 */

export type StorageAreaName = 'local' | 'session' | 'sync';

/** Root prefix for every key written by this version of the extension. */
export const STORAGE_ROOT = 'BPST_V2';

/** Bump to force another full purge of everything outside the current schema. */
const SCHEMA_VERSION = 2;

/** Marker kept in storage.local once this device's storage has been purged. */
const SCHEMA_KEY = `${STORAGE_ROOT}:__schema`;

const ROOT_PREFIX = `${STORAGE_ROOT}:`;
const ALL_AREAS: StorageAreaName[] = ['local', 'sync', 'session'];

const isCurrentKey = (storageKey: string) => storageKey.startsWith(ROOT_PREFIX);

/**
 * Remove every key outside the `BPST_V2:` root from the given areas.
 *
 * Idempotent and safe to run from several contexts at once: it never touches
 * current keys. An area this context can't reach (storage.session in a content
 * script, or an area the browser doesn't implement) is skipped.
 *
 * Call it with ['sync'] from the service worker on each startup as well:
 * another device still running <= 0.1.11 can sync the old keys back here.
 */
export async function purgeLegacyStorage(
  areas: StorageAreaName[] = ALL_AREAS,
): Promise<void> {
  await Promise.all(
    areas.map(async (name) => {
      const area = chrome.storage[name] as chrome.storage.StorageArea | undefined;
<<<<<<< HEAD
      if (!area) { return; }

      try {
        const all: Record<string, unknown> = await area.get(null);
        const legacy = Object.keys(all).filter((key) => !isCurrentKey(key));
        if (legacy.length) { await area.remove(legacy); }
=======
      if (!area) return;
      try {
        const all: Record<string, unknown> = await area.get(null);
        const legacy = Object.keys(all).filter((key) => !isCurrentKey(key));
        if (legacy.length) await area.remove(legacy);
>>>>>>> fd79c3b (feat: added logic to account of legacy store values and key, updated cspell.json)
      } catch (error) {
        // Most likely an area that this context isn't allowed to access.
        // Another context (normally the service worker) will purge it.
        console.debug(`[store] skipped legacy purge of storage.${name}`, error);
      }
    }),
  );
}

let ready: Promise<void> | undefined;

/**
 * Resolves once legacy data is gone. Every store operation awaits this, so
 * calling it yourself is only needed to start the work early (for example at
 * the top level of the service worker). It runs once per context. If it fails,
 * the next call tries again.
 */
export function ensureStorageReady(): Promise<void> {
  ready ??= (async () => {
    const marker: Record<string, unknown> = await chrome.storage.local.get(SCHEMA_KEY);
<<<<<<< HEAD
    if (marker[SCHEMA_KEY] === SCHEMA_VERSION) { return; }

=======
    if (marker[SCHEMA_KEY] === SCHEMA_VERSION) return;
>>>>>>> fd79c3b (feat: added logic to account of legacy store values and key, updated cspell.json)
    await purgeLegacyStorage();
    // Written last, so an interrupted purge runs again next time.
    await chrome.storage.local.set({ [SCHEMA_KEY]: SCHEMA_VERSION });
  })().catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export interface StoreOptions<T> {
  /** Every key of the state with its initial value. Defines the schema. */
  defaults: T;
  /** local: persistent. session: in-memory, cleared on browser restart. sync: roams with the account. */
  area?: StorageAreaName;
  /** Prefix for storage keys, so several stores can share one area. Nested under `BPST_V2:`. */
  namespace?: string;
}

export interface Store<T> {
  /** Read the whole state, with defaults filled in for unset keys. */
  getAll(): Promise<T>;
  /** Read one key. */
  get<K extends keyof T>(key: K): Promise<T[K]>;
  /** Write one or more keys. */
  set(patch: Partial<T>): Promise<void>;
  /** Read-modify-write one key. Serialized within this context. */
  update<K extends keyof T>(key: K, fn: (prev: T[K]) => T[K]): Promise<T[K]>;
  /** Reset keys (or everything) back to defaults. */
  reset(...keys: (keyof T)[]): Promise<void>;
  /** Fires with the changed keys whenever any context writes. Returns unsubscribe. */
  subscribe(listener: (changed: Partial<T>) => void): () => void;
  /** Fires when one key changes. Returns unsubscribe. */
  watch<K extends keyof T>(
    key: K,
    listener: (value: T[K], previous: T[K]) => void,
  ): () => void;
}

export function createStore<T extends object>(
  options: StoreOptions<T>,
): Store<T> {
  const { defaults, area = 'local', namespace } = options;
  const storage = chrome.storage[area];
  const keys = Object.keys(defaults) as (keyof T & string)[];

  const keyPrefix = namespace ? `${ROOT_PREFIX}${namespace}:` : ROOT_PREFIX;
  const toStorageKey = (key: keyof T & string) => `${keyPrefix}${key}`;
  const fromStorageKey = new Map(keys.map((key) => [toStorageKey(key), key]));

  // Serializes writes made from this context so update() calls can't interleave.
  // Every queued task waits for the legacy purge first.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <R>(task: () => Promise<R>): Promise<R> => {
    const gated = () => ensureStorageReady().then(task);
    const run = queue.then(gated, gated);
    queue = run.catch(() => undefined);
    return run;
  };

  const toStorageShape = (patch: Partial<T>) => {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      if (key in patch && patch[key] !== undefined) {
        out[toStorageKey(key)] = patch[key];
      }
    }
    return out;
  };

  const getAll = async (): Promise<T> => {
    await ensureStorageReady();
    const raw: Record<string, unknown> = await storage.get(
      keys.map(toStorageKey),
    );
    const state = { ...defaults };
    for (const key of keys) {
      const value = raw[toStorageKey(key)];
      if (value !== undefined) { state[key] = value as T[typeof key]; }
    }
    return state;
  };

  const get = async <K extends keyof T>(key: K): Promise<T[K]> => {
    await ensureStorageReady();
    const storageKey = toStorageKey(key as keyof T & string);
    const raw: Record<string, unknown> = await storage.get(storageKey);
    const value = raw[storageKey];
    return value === undefined ? defaults[key] : (value as T[K]);
  };

  // Listeners only map keys under this store's prefix, so the onChanged events
  // fired while legacy keys are being purged are ignored.
  const subscribe = (listener: (changed: Partial<T>) => void) => {
    const handler = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== area) { return; }

      const changed: Partial<T> = {};
      let any = false;
      for (const [storageKey, change] of Object.entries(changes)) {
        const key = fromStorageKey.get(storageKey);
        if (!key) { continue; }

        // A removed key falls back to its default.
        changed[key] =
          change.newValue === undefined
            ? defaults[key]
            : (change.newValue as T[typeof key]);
        any = true;
      }
      if (any) { listener(changed); }
    };
    chrome.storage.onChanged.addListener(handler);
    return () => {
      chrome.storage.onChanged.removeListener(handler);
    };
  };

  return {
    getAll,
    get,

    set: (patch) => enqueue(() => storage.set(toStorageShape(patch))),

    update: (key, fn) =>
      enqueue(async () => {
        const storageKey = toStorageKey(key as keyof T & string);
        const raw: Record<string, unknown> = await storage.get(storageKey);
        const prev = raw[storageKey] === undefined ? defaults[key] : (raw[storageKey] as T[typeof key]);
        const next = fn(prev);
        await storage.set(toStorageShape({ [key]: next } as unknown as Partial<T>));
        return next;
      }),

    reset: (...resetKeys) =>
      enqueue(() =>
        storage.remove(
          (resetKeys.length ? (resetKeys as (keyof T & string)[]) : keys).map(
            toStorageKey,
          ),
        ),
      ),

    subscribe,

    watch: (key, listener) => {
      const storageKey = toStorageKey(key as keyof T & string);
      const handler = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string,
      ) => {
        if (areaName !== area || !(storageKey in changes)) { return; }

        const { newValue, oldValue } = changes[storageKey];
        listener(
          newValue === undefined ? defaults[key] : (newValue as T[typeof key]),
          oldValue === undefined ? defaults[key] : (oldValue as T[typeof key]),
        );
      };
      chrome.storage.onChanged.addListener(handler);
      return () => {
        chrome.storage.onChanged.removeListener(handler);
      };
    },
  };
}