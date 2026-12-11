import type { ShirubeDocument } from '@/types/shirube';
import {
  buildDocumentFromFileMap,
  serializeDocumentToFileMap,
} from './documentCodec';

export type FsPermissionState = 'granted' | 'denied' | 'prompt';

export interface FsDirectoryHandleLike {
  kind: 'directory';
  name: string;
  entries: () => AsyncIterableIterator<
    [string, FsDirectoryHandleLike | FsFileHandleLike]
  >;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FsDirectoryHandleLike>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FsFileHandleLike>;
  queryPermission?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FsPermissionState>;
  requestPermission?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FsPermissionState>;
}

export async function queryDirectoryPermission(
  dirHandle: FsDirectoryHandleLike,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<FsPermissionState> {
  if (typeof dirHandle.queryPermission !== 'function') return 'granted';
  try {
    return await dirHandle.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

export async function requestDirectoryPermission(
  dirHandle: FsDirectoryHandleLike,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  if (typeof dirHandle.requestPermission !== 'function') return true;
  try {
    const state = await dirHandle.requestPermission({ mode });
    return state === 'granted';
  } catch {
    return false;
  }
}

interface FsFileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

type WindowWithFs = Window & {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FsDirectoryHandleLike>;
};

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithFs).showDirectoryPicker === 'function'
  );
}

/**
 * Prompts the user to pick a local directory (e.g. Git repo, Google Drive / Dropbox / iCloud synced folder).
 */
export async function pickLocalDirectoryHandle(
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<FsDirectoryHandleLike> {
  const picker = (window as WindowWithFs).showDirectoryPicker;
  if (!picker) {
    throw new Error(
      'このブラウザは File System Access API に対応していません（Chrome / Edge 等をご利用ください）。'
    );
  }
  return picker({ mode });
}

const AGENT_INSTRUCTION_FILES = new Set([
  'AGENTS.md',
  'CLAUDE.md',
  'AGENT_PROMPT.md',
]);

async function readDirRecursive(
  dir: FsDirectoryHandleLike,
  prefix: string,
  fileMap: Map<string, string>
): Promise<void> {
  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    if (!prefix && AGENT_INSTRUCTION_FILES.has(name)) continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      await readDirRecursive(handle, rel, fileMap);
    } else if (
      name.endsWith('.md') ||
      name.endsWith('.markdown') ||
      name.endsWith('.json')
    ) {
      const file = await handle.getFile();
      fileMap.set(rel, await file.text());
    }
  }
}

async function collectFingerprintsRecursive(
  dir: FsDirectoryHandleLike,
  prefix: string,
  entries: string[]
): Promise<void> {
  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    if (!prefix && AGENT_INSTRUCTION_FILES.has(name)) continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      await collectFingerprintsRecursive(handle, rel, entries);
    } else if (
      name.endsWith('.md') ||
      name.endsWith('.markdown') ||
      name.endsWith('.json')
    ) {
      const file = await handle.getFile();
      entries.push(`${rel}:${file.lastModified}:${file.size}`);
    }
  }
}

/**
 * Computes a lightweight deterministic fingerprint of all Shirube document files
 * in a local directory (ignoring dotfiles, node_modules, and agent instruction files).
 */
export async function computeDirectoryFingerprint(
  dirHandle: FsDirectoryHandleLike
): Promise<string> {
  const entries: string[] = [];
  await collectFingerprintsRecursive(dirHandle, '', entries);
  entries.sort();
  return entries.join('|');
}

/**
 * Writes an arbitrary UTF-8 text file (creating intermediate directories as needed)
 * inside the given local directory handle.
 */
export async function writeTextFileToDirectoryHandle(
  dirHandle: FsDirectoryHandleLike,
  relPath: string,
  content: string
): Promise<void> {
  const segments = relPath.split('/').filter(Boolean);
  const fileName = segments.pop();
  if (!fileName) return;

  let targetDir = dirHandle;
  for (const seg of segments) {
    targetDir = await targetDir.getDirectoryHandle(seg, { create: true });
  }

  const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

/**
 * Checks whether specific relative paths exist inside a local directory handle.
 */
export async function checkFilesExistInDirectoryHandle(
  dirHandle: FsDirectoryHandleLike,
  relPaths: string[]
): Promise<Record<string, boolean>> {
  const result: Record<string, boolean> = {};
  for (const relPath of relPaths) {
    const segments = relPath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) {
      result[relPath] = false;
      continue;
    }
    try {
      let targetDir = dirHandle;
      for (const seg of segments) {
        targetDir = await targetDir.getDirectoryHandle(seg, { create: false });
      }
      await targetDir.getFileHandle(fileName, { create: false });
      result[relPath] = true;
    } catch {
      result[relPath] = false;
    }
  }
  return result;
}

/**
 * Reads a ShirubeDocument directly from a local FileSystemDirectoryHandle.
 */
export async function readDocumentFromDirectoryHandle(
  dirHandle: FsDirectoryHandleLike
): Promise<ShirubeDocument> {
  const fileMap = new Map<string, string>();
  await readDirRecursive(dirHandle, '', fileMap);
  return buildDocumentFromFileMap(fileMap);
}

/**
 * Writes a ShirubeDocument's complete folder hierarchy (`deck.md`, `_macros.json`, `nodes/`, `decks/`)
 * directly into a local FileSystemDirectoryHandle (overwriting in place).
 */
export async function writeDocumentToDirectoryHandle(
  dirHandle: FsDirectoryHandleLike,
  doc: ShirubeDocument
): Promise<{ fileCount: number }> {
  const fileMap = serializeDocumentToFileMap(doc);
  let fileCount = 0;

  for (const [relPath, content] of fileMap.entries()) {
    const segments = relPath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) continue;

    let targetDir = dirHandle;
    for (const seg of segments) {
      targetDir = await targetDir.getDirectoryHandle(seg, { create: true });
    }

    const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    fileCount += 1;
  }

  return { fileCount };
}
