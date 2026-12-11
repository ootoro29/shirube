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

let docsDbPromise: Promise<IDBPDatabase<ShirubeDocsDB>> | null = null;
let bindingsDbPromise: Promise<IDBPDatabase<ShirubeBindingsDB>> | null = null;

/**
 * Opens `shirube-trees-db` WITHOUT specifying a higher version number.
 * - New browsers: creates v1 and initializes the `documents` store.
 * - Existing v1 browsers (even with old tabs open): opens v1 immediately with ZERO versionchange blocking.
 * - Existing v2 browsers: opens v2 immediately with ZERO VersionError.
 */
function getDocsDb(): Promise<IDBPDatabase<ShirubeDocsDB>> {
  if (!docsDbPromise) {
    docsDbPromise = openDB<ShirubeDocsDB>(DOCS_DB_NAME, undefined, {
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
    }).catch((err) => {
      docsDbPromise = null;
      throw err;
    });
  }
  return docsDbPromise;
}

/**
 * Dedicated DB for per-document directory handles so it never triggers a version
 * upgrade on `shirube-trees-db`.
 */
function getBindingsDb(): Promise<IDBPDatabase<ShirubeBindingsDB>> {
  if (!bindingsDbPromise) {
    bindingsDbPromise = openDB<ShirubeBindingsDB>(BINDINGS_DB_NAME, 1, {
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
    }).catch((err) => {
      bindingsDbPromise = null;
      throw err;
    });
  }
  return bindingsDbPromise;
}

export async function listDocuments(): Promise<ShirubeDocument[]> {
  const db = await getDocsDb();
  if (!db.objectStoreNames.contains('documents')) return [];
  const all = await db.getAll('documents');
  return all
    .map((d) => migrateDocument(d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDocument(id: string): Promise<ShirubeDocument | undefined> {
  const db = await getDocsDb();
  if (!db.objectStoreNames.contains('documents')) return undefined;
  const found = await db.get('documents', id);
  return found ? migrateDocument(found) : undefined;
}

export async function saveDocument(doc: ShirubeDocument): Promise<void> {
  const db = await getDocsDb();
  if (!db.objectStoreNames.contains('documents')) return;
  await db.put('documents', migrateDocument(doc));
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDocsDb();
  if (db.objectStoreNames.contains('documents')) {
    await db.delete('documents', id);
  }
  try {
    const bdb = await getBindingsDb();
    if (bdb.objectStoreNames.contains('dir_bindings')) {
      await bdb.delete('dir_bindings', id);
    }
  } catch {
    // ignore
  }
}

export async function saveDirectoryBinding(
  record: DirectoryBindingRecord
): Promise<void> {
  const db = await getBindingsDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return;
  await db.put('dir_bindings', record);
}

export async function getDirectoryBinding(
  docId: string
): Promise<DirectoryBindingRecord | undefined> {
  const db = await getBindingsDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return undefined;
  return db.get('dir_bindings', docId);
}

export async function listDirectoryBindings(): Promise<
  Record<string, DirectoryBindingRecord>
> {
  const db = await getBindingsDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return {};
  const all = await db.getAll('dir_bindings');
  const map: Record<string, DirectoryBindingRecord> = {};
  for (const item of all) {
    map[item.docId] = item;
  }
  return map;
}

export async function deleteDirectoryBinding(docId: string): Promise<void> {
  const db = await getBindingsDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return;
  await db.delete('dir_bindings', docId);
}
