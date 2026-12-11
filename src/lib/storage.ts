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

interface ShirubeTreeDB extends DBSchema {
  documents: {
    key: string;
    value: ShirubeDocument;
    indexes: { 'by-updated': string };
  };
  dir_bindings: {
    key: string;
    value: DirectoryBindingRecord;
  };
}

const DB_NAME = 'shirube-trees-db';
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<ShirubeTreeDB>> | null = null;

function openShirubeDb(): Promise<IDBPDatabase<ShirubeTreeDB>> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const fallbackToCurrentVersion = () => {
      if (settled) return;
      settled = true;
      // Open at the currently active version (e.g. v1) without triggering a blocked upgrade
      openDB<ShirubeTreeDB>(DB_NAME, undefined, {
        blocking(_cur, _next, event) {
          (event.target as IDBDatabase | null)?.close();
          dbPromise = null;
        },
        terminated() {
          dbPromise = null;
        },
      })
        .then(resolve)
        .catch(reject);
    };

    // If another tab holds DB v1 open without a blocking() handler, don't hang forever
    const blockedTimer = setTimeout(fallbackToCurrentVersion, 1200);

    openDB<ShirubeTreeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const store = db.createObjectStore('documents', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('dir_bindings')) {
          db.createObjectStore('dir_bindings', { keyPath: 'docId' });
        }
      },
      blocked() {
        clearTimeout(blockedTimer);
        fallbackToCurrentVersion();
      },
      blocking(_cur, _next, event) {
        (event.target as IDBDatabase | null)?.close();
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    })
      .then((db) => {
        clearTimeout(blockedTimer);
        if (!settled) {
          settled = true;
          resolve(db);
        } else {
          db.close();
        }
      })
      .catch((err) => {
        clearTimeout(blockedTimer);
        if (!settled) {
          fallbackToCurrentVersion();
        } else {
          reject(err);
        }
      });
  });
}

function getDb(): Promise<IDBPDatabase<ShirubeTreeDB>> {
  if (!dbPromise) {
    dbPromise = openShirubeDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function listDocuments(): Promise<ShirubeDocument[]> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('documents')) return [];
  const all = await db.getAll('documents');
  return all
    .map((d) => migrateDocument(d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDocument(id: string): Promise<ShirubeDocument | undefined> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('documents')) return undefined;
  const found = await db.get('documents', id);
  return found ? migrateDocument(found) : undefined;
}

export async function saveDocument(doc: ShirubeDocument): Promise<void> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('documents')) return;
  await db.put('documents', migrateDocument(doc));
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDb();
  if (db.objectStoreNames.contains('documents')) {
    await db.delete('documents', id);
  }
  if (db.objectStoreNames.contains('dir_bindings')) {
    await db.delete('dir_bindings', id).catch(() => {});
  }
}

export async function saveDirectoryBinding(
  record: DirectoryBindingRecord
): Promise<void> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return;
  await db.put('dir_bindings', record);
}

export async function getDirectoryBinding(
  docId: string
): Promise<DirectoryBindingRecord | undefined> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return undefined;
  return db.get('dir_bindings', docId);
}

export async function listDirectoryBindings(): Promise<
  Record<string, DirectoryBindingRecord>
> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return {};
  const all = await db.getAll('dir_bindings');
  const map: Record<string, DirectoryBindingRecord> = {};
  for (const item of all) {
    map[item.docId] = item;
  }
  return map;
}

export async function deleteDirectoryBinding(docId: string): Promise<void> {
  const db = await getDb();
  if (!db.objectStoreNames.contains('dir_bindings')) return;
  await db.delete('dir_bindings', docId);
}
