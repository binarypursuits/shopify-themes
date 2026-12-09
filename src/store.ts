/**
 * Typed state store for a Manifest V3 Chrome extension.
 *
 * chrome.storage is the single source of truth, so state survives the
 * service worker being shut down and is shared by every context (service
 * worker, popup, options page, content scripts). chrome.storage.onChanged
 * is the change feed, so every context stays in sync without messaging.
 */

export type StorageAreaName = 'local' | 'session' | 'sync';

export interface StoreOptions<T> {
  /** Every key of the state with its initial value. Defines the schema. */
  defaults: T;
  /** local: persistent. session: in-memory, cleared on browser restart. sync: roams with the account. */
  area?: StorageAreaName;
  /** Prefix for storage keys, so several stores can share one area. */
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

  const toStorageKey = (key: keyof T & string) =>
    namespace ? `${namespace}:${key}` : key;
  const fromStorageKey = new Map(keys.map((key) => [toStorageKey(key), key]));

  // Serializes writes made from this context so update() calls can't interleave.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <R>(task: () => Promise<R>): Promise<R> => {
    const run = queue.then(task, task);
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
    const raw: Record<string, unknown> = await storage.get(
      keys.map(toStorageKey),
    );
    const state = { ...defaults };
    for (const key of keys) {
      const value = raw[toStorageKey(key)];
      if (value !== undefined) state[key] = value as T[typeof key];
    }
    return state;
  };

  const get = async <K extends keyof T>(key: K): Promise<T[K]> => {
    const storageKey = toStorageKey(key as keyof T & string);
    const raw: Record<string, unknown> = await storage.get(storageKey);
    const value = raw[storageKey];
    return value === undefined ? defaults[key] : (value as T[K]);
  };

  const subscribe = (listener: (changed: Partial<T>) => void) => {
    const handler = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== area) return;
      const changed: Partial<T> = {};
      let any = false;
      for (const [storageKey, change] of Object.entries(changes)) {
        const key = fromStorageKey.get(storageKey);
        if (!key) continue;
        // A removed key falls back to its default.
        changed[key] =
          change.newValue === undefined
            ? defaults[key]
            : (change.newValue as T[typeof key]);
        any = true;
      }
      if (any) listener(changed);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => {
      chrome.storage.onChanged.removeListener(handler);
    }
  };

  return {
    getAll,
    get,

    set: (patch) => enqueue(() => storage.set(toStorageShape(patch))),

    update: (key, fn) =>
      enqueue(async () => {
        const next = fn(await get(key));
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
        if (areaName !== area || !(storageKey in changes)) return;
        const { newValue, oldValue } = changes[storageKey];
        listener(
          newValue === undefined ? defaults[key] : (newValue as T[typeof key]),
          oldValue === undefined ? defaults[key] : (oldValue as T[typeof key]),
        );
      };
      chrome.storage.onChanged.addListener(handler);
      return () => {
        chrome.storage.onChanged.removeListener(handler);
      }
    },
  };
}