import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ShirubeDocument } from '@/types/shirube';
import { migrateDocument } from './migrations';

interface ShirubeTreeDB extends DBSchema {
  documents: {
    key: string;
    value: ShirubeDocument;
    indexes: { 'by-updated': string };
  };
}

const DB_NAME = 'shirube-trees-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<ShirubeTreeDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ShirubeTreeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ShirubeTreeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const store = db.createObjectStore('documents', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function listDocuments(): Promise<ShirubeDocument[]> {
  const db = await getDb();
  const all = await db.getAll('documents');
  return all
    .map((d) => migrateDocument(d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDocument(id: string): Promise<ShirubeDocument | undefined> {
  const db = await getDb();
  const found = await db.get('documents', id);
  return found ? migrateDocument(found) : undefined;
}

export async function saveDocument(doc: ShirubeDocument): Promise<void> {
  const db = await getDb();
  await db.put('documents', migrateDocument(doc));
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('documents', id);
}
