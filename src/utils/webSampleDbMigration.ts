const WEB_DB_NAME = 'penguin_sampler';
const LEGACY_WEB_DB_NAME = 'sp404_sampler';
const WEB_STORE_NAME = 'samples';

function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(WEB_STORE_NAME)) {
        request.result.createObjectStore(WEB_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

function readAllSamples(db: IDBDatabase): Promise<Array<{ key: IDBValidKey; blob: Blob }>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_STORE_NAME, 'readonly');
    const store = tx.objectStore(WEB_STORE_NAME);
    const request = store.getAll();
    const keysRequest = store.getAllKeys();

    tx.onerror = () => reject(tx.error);

    Promise.all([
      new Promise<Blob[]>((res, rej) => {
        request.onsuccess = () => res(request.result as Blob[]);
        request.onerror = () => rej(request.error);
      }),
      new Promise<IDBValidKey[]>((res, rej) => {
        keysRequest.onsuccess = () => res(keysRequest.result);
        keysRequest.onerror = () => rej(keysRequest.error);
      }),
    ])
      .then(([blobs, keys]) => {
        resolve(keys.map((key, i) => ({ key, blob: blobs[i] })));
      })
      .catch(reject);
  });
}

function writeSample(
  db: IDBDatabase,
  key: IDBValidKey,
  blob: Blob
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_STORE_NAME, 'readwrite');
    tx.objectStore(WEB_STORE_NAME).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function deleteLegacyDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(LEGACY_WEB_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

let migrationPromise: Promise<void> | null = null;

export function migrateWebSampleDb(): Promise<void> {
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    if (typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      if (!dbs.some((db) => db.name === LEGACY_WEB_DB_NAME)) return;
    }

    let legacyDb: IDBDatabase | null = null;
    try {
      legacyDb = await openDb(LEGACY_WEB_DB_NAME);
    } catch {
      return;
    }

    try {
      const entries = await readAllSamples(legacyDb);
      if (entries.length === 0) {
        await deleteLegacyDb();
        return;
      }

      const newDb = await openDb(WEB_DB_NAME);
      try {
        const existing = await readAllSamples(newDb);
        if (existing.length > 0) return;

        for (const { key, blob } of entries) {
          if (blob) await writeSample(newDb, key, blob);
        }
        await deleteLegacyDb();
      } finally {
        newDb.close();
      }
    } finally {
      legacyDb.close();
    }
  })();

  return migrationPromise;
}

export { WEB_DB_NAME, WEB_STORE_NAME };
