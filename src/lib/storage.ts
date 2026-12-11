import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ShirubeDocument } from '@/types/shirube';
import type { FsDirectoryHandleLike } from './fsSync';
import { migrateDocument } from './migrations';

export interface DirectoryBindingRecord {
  docId: string;
  dirName: string;
  handle: FsDirectoryHandleLike;
  liveSyncEnabled: boolean;
  updatedAt: string;
}

interface ShirubeDocsDB extends DBSchema {
  documents: {
    key: string;
    value: ShirubeDocument;
    indexes: { 'by-updated': string };
  };
}

interface ShirubeBindingsDB extends DBSchema {
  dir_bindings: {
    key: string;
    value: DirectoryBindingRecord;
  };
}

const DOCS_DB_NAME = 'shirube-trees-db';
const BINDINGS_DB_NAME = 'shirube-dir-bindings-db';
const FALLBACK_STORAGE_KEY = 'shirube-docs-fallback-v1';
const IDB_TIMEOUT_MS = 1000;

let docsDbPromise: Promise<IDBPDatabase<ShirubeDocsDB> | null> | null = null;
let bindingsDbPromise: Promise<IDBPDatabase<ShirubeBindingsDB> | null> | null = null;
let idbDegraded = false;

function readFallbackMap(): Record<string, ShirubeDocument> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ShirubeDocument>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeFallbackMap(map: Record<string, ShirubeDocument>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('IndexedDB timeout')), ms)
    ),
  ]);
}

/**
 * Opens `shirube-trees-db` with a strict timeout.
 * If IndexedDB is blocked/hung (e.g. by another tab or browser profile), it latches
 * `idbDegraded = true` and transparently falls back to localStorage so the UI NEVER freezes.
 */
function getDocsDb(): Promise<IDBPDatabase<ShirubeDocsDB> | null> {
  if (idbDegraded || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!docsDbPromise) {
    docsDbPromise = withTimeout(
      openDB<ShirubeDocsDB>(DOCS_DB_NAME, undefined, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('documents')) {
            const store = db.createObjectStore('documents', { keyPath: 'id' });
            store.createIndex('by-updated', 'updatedAt');
          }
        },
        blocking(_cur, _next, event) {
          (event.target as IDBDatabase | null)?.close();
          docsDbPromise = null;
        },
        terminated() {
          docsDbPromise = null;
        },
      }),
      IDB_TIMEOUT_MS
    ).catch(() => {
      idbDegraded = true;
      docsDbPromise = null;
      return null;
    });
  }
  return docsDbPromise;
}

function getBindingsDb(): Promise<IDBPDatabase<ShirubeBindingsDB> | null> {
  if (idbDegraded || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!bindingsDbPromise) {
    bindingsDbPromise = withTimeout(
      openDB<ShirubeBindingsDB>(BINDINGS_DB_NAME, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('dir_bindings')) {
            db.createObjectStore('dir_bindings', { keyPath: 'docId' });
          }
        },
        blocking(_cur, _next, event) {
          (event.target as IDBDatabase | null)?.close();
          bindingsDbPromise = null;
        },
        terminated() {
          bindingsDbPromise = null;
        },
      }),
      IDB_TIMEOUT_MS
    ).catch(() => {
      bindingsDbPromise = null;
      return null;
    });
  }
  return bindingsDbPromise;
}

export async function listDocuments(): Promise<ShirubeDocument[]> {
  const db = await getDocsDb();
  if (db && db.objectStoreNames.contains('documents')) {
    try {
      const all = await withTimeout(db.getAll('documents'), IDB_TIMEOUT_MS);
      return all
        .map((d) => migrateDocument(d))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      idbDegraded = true;
    }
  }
  const map = readFallbackMap();
  return Object.values(map)
    .map((d) => migrateDocument(d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDocument(id: string): Promise<ShirubeDocument | undefined> {
  const db = await getDocsDb();
  if (db && db.objectStoreNames.contains('documents')) {
    try {
      const found = await withTimeout(db.get('documents', id), IDB_TIMEOUT_MS);
      return found ? migrateDocument(found) : undefined;
    } catch {
      idbDegraded = true;
    }
  }
  const map = readFallbackMap();
  return map[id] ? migrateDocument(map[id]) : undefined;
}

export async function saveDocument(doc: ShirubeDocument): Promise<void> {
  const migrated = migrateDocument(doc);
  const db = await getDocsDb();
  if (db && db.objectStoreNames.contains('documents')) {
    try {
      await withTimeout(db.put('documents', migrated), IDB_TIMEOUT_MS);
      return;
    } catch {
      idbDegraded = true;
    }
  }
  const map = readFallbackMap();
  map[migrated.id] = migrated;
  writeFallbackMap(map);
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDocsDb();
  if (db && db.objectStoreNames.contains('documents')) {
    try {
      await withTimeout(db.delete('documents', id), IDB_TIMEOUT_MS);
    } catch {
      idbDegraded = true;
    }
  }
  const map = readFallbackMap();
  if (id in map) {
    delete map[id];
    writeFallbackMap(map);
  }
  try {
    const bdb = await getBindingsDb();
    if (bdb && bdb.objectStoreNames.contains('dir_bindings')) {
      await withTimeout(bdb.delete('dir_bindings', id), IDB_TIMEOUT_MS);
    }
  } catch {
    // ignore
  }
}

export async function saveDirectoryBinding(
  record: DirectoryBindingRecord
): Promise<void> {
  const db = await getBindingsDb();
  if (!db || !db.objectStoreNames.contains('dir_bindings')) return;
  try {
    await withTimeout(db.put('dir_bindings', record), IDB_TIMEOUT_MS);
  } catch {
    // ignore
  }
}

export async function getDirectoryBinding(
  docId: string
): Promise<DirectoryBindingRecord | undefined> {
  const db = await getBindingsDb();
  if (!db || !db.objectStoreNames.contains('dir_bindings')) return undefined;
  try {
    return await withTimeout(db.get('dir_bindings', docId), IDB_TIMEOUT_MS);
  } catch {
    return undefined;
  }
}

export async function listDirectoryBindings(): Promise<
  Record<string, DirectoryBindingRecord>
> {
  const db = await getBindingsDb();
  if (!db || !db.objectStoreNames.contains('dir_bindings')) return {};
  try {
    const all = await withTimeout(db.getAll('dir_bindings'), IDB_TIMEOUT_MS);
    const map: Record<string, DirectoryBindingRecord> = {};
    for (const item of all) {
      map[item.docId] = item;
    }
    return map;
  } catch {
    return {};
  }
}

export async function deleteDirectoryBinding(docId: string): Promise<void> {
  const db = await getBindingsDb();
  if (!db || !db.objectStoreNames.contains('dir_bindings')) return;
  try {
    await withTimeout(db.delete('dir_bindings', docId), IDB_TIMEOUT_MS);
  } catch {
    // ignore
  }
}
