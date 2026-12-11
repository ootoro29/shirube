import JSZip from 'jszip';
import yaml from 'js-yaml';
import type {
  ClaimItem,
  DeckItem,
  DeckSection,
  NodeItem,
  ShirubeDocument,
} from '@/types/shirube';
import { formatMarkdownBibliographyLine } from './citations';
import { DEFAULT_MACROS } from './demo';
import {
  buildDocumentFromFileMap,
  serializeDocumentToFileMap,
} from './documentCodec';
import type { FsDirectoryHandleLike } from './fsSync';
import { generateWorkspaceId, todayIsoDate } from './slug';
import { makeId } from './tree';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const OBSIDIAN_VAULT_STORAGE_KEY = 'shirube-obsidian-vault-name';

export function loadSavedObsidianVaultName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(OBSIDIAN_VAULT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveObsidianVaultName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = name.trim();
    if (cleaned) {
      window.localStorage.setItem(OBSIDIAN_VAULT_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(OBSIDIAN_VAULT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Builds an `obsidian://open` URI to jump directly into the Obsidian app.
 */
export function buildObsidianOpenUri(vaultName: string, filePath?: string): string {
  const params = new URLSearchParams();
  if (vaultName.trim()) {
    params.set('vault', vaultName.trim());
  }
  if (filePath && filePath.trim()) {
    params.set('file', filePath.trim());
  }
  const qs = params.toString();
  return qs ? `obsidian://open?${qs}` : 'obsidian://open';
}

function sanitizeFilename(name: string, fallback: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

/**
 * Generates an Obsidian MOC (Map of Content) Markdown file (`00_INDEX.md`)
 * using `[[wikilinks]]` so Obsidian's Graph View connects the entire Shirube tree.
 */
function buildObsidianMocMarkdown(
  doc: ShirubeDocument,
  fileMap: Map<string, string>
): string {
  const deck = doc.root;
  const fmObj: Record<string, unknown> = {
    ...(deck.extraFrontmatter ?? {}),
    title: deck.title || '無題の文書',
    updated: todayIsoDate(),
    shirube_moc: true,
    tags: Array.from(
      new Set([
        ...(Array.isArray(deck.extraFrontmatter?.tags)
          ? (deck.extraFrontmatter?.tags as string[])
          : typeof deck.extraFrontmatter?.tags === 'string'
            ? [deck.extraFrontmatter.tags]
            : []),
        'shirube',
        'moc',
      ])
    ),
  };

  const fm = yaml
    .dump(fmObj, { lineWidth: -1, quotingType: '"', forceQuotes: false })
    .trimEnd();

  const lines: string[] = [];
  lines.push(`# ${deck.title || '無題の文書'}`);
  if (deck.subtitle.trim()) {
    lines.push(`> ${deck.subtitle.trim()}`);
  }
  lines.push('');
  lines.push(`- 構成トップ: [[deck|${deck.title || 'deck'}]]`);
  lines.push('');

  // Build exact id -> relative path index from the serialized fileMap so Japanese titles
  // (which use random ASCII slugs) always resolve accurately in 00_INDEX.md.
  const nodePathById = new Map<string, string>();
  const deckPathById = new Map<string, string>();
  for (const [relPath, content] of fileMap.entries()) {
    const m = content.match(FRONTMATTER_REGEX);
    if (!m) continue;
    const idMatch = m[1].match(/^id:\s*"?([^"\r\n]+)"?/m);
    if (!idMatch) continue;
    const foundId = idMatch[1].trim();
    if (relPath.endsWith('.node.md')) {
      nodePathById.set(foundId, relPath.replace(/\.md$/i, ''));
    } else if (relPath === 'deck.md' || relPath.endsWith('/deck.md')) {
      deckPathById.set(foundId, relPath.replace(/\.md$/i, ''));
    }
  }

  const renderDeckLinks = (targetDeck: DeckItem, depth: number) => {
    const headingPrefix = '#'.repeat(Math.min(6, depth + 2));

    for (const sec of targetDeck.sections) {
      lines.push(`${headingPrefix} ${sec.heading.trim() || '無題のセクション'}`);
      lines.push('');
      for (const claim of sec.claims) {
        const marker = claim.needsReview ? ' `[要復習]`' : '';
        lines.push(`- **${claim.topicSentence.trim() || '無題の項目'}**${marker}`);
        if (claim.keyFormula.trim()) {
          lines.push(`  - $${claim.keyFormula.trim().replace(/\n+/g, ' ')}$`);
        }
        for (const child of claim.children) {
          if (child.kind === 'node') {
            const relNoExt = nodePathById.get(child.id);
            if (relNoExt) {
              lines.push(`  - [[${relNoExt}|${child.title || 'ノート'}]]`);
            }
          } else {
            const subDeckNoExt = deckPathById.get(child.id);
            if (subDeckNoExt) {
              lines.push(`  - [[${subDeckNoExt}|${child.title || 'サブ構成'}]]`);
              renderDeckLinks(child, depth + 1);
            }
          }
        }
      }
      lines.push('');
    }
  };

  renderDeckLinks(deck, 0);

  if (doc.references && doc.references.length > 0) {
    lines.push('## 参考文献（BibTeX: `references.bib`）');
    lines.push('');
    for (const ref of doc.references) {
      lines.push(formatMarkdownBibliographyLine(ref));
    }
    lines.push('');
  }

  return `---\n${fm}\n---\n\n${lines.join('\n').trimEnd()}\n`;
}

function mergeAliasesFrontmatter(
  existing: Record<string, unknown> | undefined,
  title: string
): Record<string, unknown> | undefined {
  const cleanTitle = title.trim();
  if (!cleanTitle) return existing;
  const current = existing?.aliases;
  const arr = Array.isArray(current)
    ? current.map((v) => String(v))
    : typeof current === 'string' && current.trim()
      ? [current.trim()]
      : [];
  const merged = Array.from(new Set([...arr, cleanTitle]));
  return {
    ...(existing ?? {}),
    aliases: merged,
  };
}

function withObsidianAliases(deck: DeckItem): DeckItem {
  return {
    ...deck,
    extraFrontmatter: mergeAliasesFrontmatter(deck.extraFrontmatter, deck.title),
    sections: deck.sections.map((sec) => ({
      ...sec,
      claims: sec.claims.map((claim) => ({
        ...claim,
        children: claim.children.map((ch) =>
          ch.kind === 'node'
            ? {
                ...ch,
                extraFrontmatter: mergeAliasesFrontmatter(
                  ch.extraFrontmatter,
                  ch.title
                ),
              }
            : withObsidianAliases(ch)
        ),
      })),
    })),
  };
}

/**
 * Builds an Obsidian-ready file map containing the standard Shirube round-trip files
 * (with `aliases: [title]` auto-injected so Obsidian Graph View resolves `[[日本語タイトル]]`
 * directly to slugged `.node.md` files) plus `00_INDEX.md` (`[[wikilink]]` MOC).
 */
export function buildObsidianFileMap(doc: ShirubeDocument): Map<string, string> {
  const enrichedDoc: ShirubeDocument = {
    ...doc,
    root: withObsidianAliases(doc.root),
  };
  const files = serializeDocumentToFileMap(enrichedDoc);
  const moc = buildObsidianMocMarkdown(enrichedDoc, files);
  files.set('00_INDEX.md', moc);
  return files;
}

/**
 * Exports a ShirubeDocument as an Obsidian Vault-ready ZIP archive (`00_INDEX.md` + `deck.md` + `nodes/*.node.md`).
 */
export async function exportDocumentToObsidianZip(doc: ShirubeDocument): Promise<void> {
  const zip = new JSZip();
  const rootName = sanitizeFilename(doc.root.title, 'shirube-obsidian');
  const rootFolder = zip.folder(rootName) ?? zip;
  const files = buildObsidianFileMap(doc);

  for (const [relPath, content] of files.entries()) {
    rootFolder.file(relPath, content);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rootName}-obsidian.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Writes a ShirubeDocument + Obsidian `00_INDEX.md` MOC directly into a local Obsidian Vault subfolder.
 */
export async function writeDocumentToObsidianVaultFolder(
  dirHandle: FsDirectoryHandleLike,
  doc: ShirubeDocument
): Promise<{ fileCount: number }> {
  const files = buildObsidianFileMap(doc);
  let count = 0;

  for (const [relPath, content] of files.entries()) {
    const segments = relPath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) continue;

    let currentDir = dirHandle;
    for (const seg of segments) {
      currentDir = await currentDir.getDirectoryHandle(seg, { create: true });
    }
    const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    count++;
  }

  return { fileCount: count };
}

function parseObsidianMarkdownFile(raw: string, fallbackName: string): {
  title: string;
  body: string;
  extraFrontmatter?: Record<string, unknown>;
} {
  let meta: Record<string, unknown> = {};
  let body = raw;
  const match = raw.match(FRONTMATTER_REGEX);
  if (match) {
    try {
      const loaded = yaml.load(match[1]);
      if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) {
        meta = loaded as Record<string, unknown>;
      }
      body = raw.slice(match[0].length);
    } catch {
      // keep raw
    }
  }

  const cleanFileName = fallbackName.replace(/\.md$/i, '').trim() || '無題のノート';
  const headingMatch = body.match(/^#\s+(.+)$/m);
  const title =
    (typeof meta.title === 'string' && meta.title.trim()) ||
    (headingMatch ? headingMatch[1].trim() : '') ||
    cleanFileName;

  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (k !== 'title' && v !== undefined) {
      extra[k] = v;
    }
  }

  return {
    title,
    body: body.trim(),
    extraFrontmatter: Object.keys(extra).length > 0 ? extra : undefined,
  };
}

/**
 * Converts a map of relative paths -> Markdown contents from an Obsidian Vault/folder
 * into a ShirubeDocument.
 * - If a Shirube `deck.md` exists, opens it losslessly via `buildDocumentFromFileMap`.
 * - Otherwise, converts standard Obsidian `.md` notes into Sections (by subfolder) + Claims + Notes,
 *   preserving YAML frontmatter (`tags`, `aliases`, etc.) and `[[wikilinks]]`.
 */
export function buildDocumentFromObsidianFileMap(
  fileMap: Map<string, string>,
  fallbackTitle = 'Obsidian インポート'
): ShirubeDocument {
  // 1. If this folder is already a Shirube folder inside an Obsidian Vault, open it losslessly!
  const hasDeckMd = Array.from(fileMap.keys()).some(
    (p) => p === 'deck.md' || p.endsWith('/deck.md')
  );
  if (hasDeckMd) {
    return buildDocumentFromFileMap(fileMap);
  }

  // 2. Otherwise, collect standard Obsidian Markdown notes (skip .obsidian/ and 00_INDEX.md)
  const mdEntries = Array.from(fileMap.entries())
    .filter(([p]) => {
      if (!p.toLowerCase().endsWith('.md')) return false;
      const parts = p.split('/');
      if (parts.some((seg) => seg.startsWith('.'))) return false;
      const base = parts[parts.length - 1];
      if (base.toLowerCase() === '00_index.md') return false;
      return true;
    })
    .sort(([a], [b]) => a.localeCompare(b, 'ja'));

  if (mdEntries.length === 0) {
    throw new Error('取り込める Markdown (.md) ファイルが見つかりませんでした。');
  }

  // Strip common top-level root folder name if all paths share one
  const splitPaths = mdEntries.map(([p, text]) => ({
    parts: p.split('/').filter(Boolean),
    text,
  }));
  const firstRoot = splitPaths[0].parts[0];
  const hasSharedRoot =
    splitPaths.every((item) => item.parts.length > 1 && item.parts[0] === firstRoot);
  const docTitle = hasSharedRoot ? firstRoot : fallbackTitle;

  const grouped = new Map<string, Array<{ fileName: string; text: string }>>();
  for (const item of splitPaths) {
    const relParts = hasSharedRoot ? item.parts.slice(1) : item.parts;
    const fileName = relParts[relParts.length - 1] ?? 'note.md';
    const groupName =
      relParts.length > 1 ? relParts.slice(0, -1).join(' / ') : '取り込んだノート';
    const arr = grouped.get(groupName) ?? [];
    arr.push({ fileName, text: item.text });
    grouped.set(groupName, arr);
  }

  const sections: DeckSection[] = [];
  for (const [heading, items] of grouped.entries()) {
    const claims: ClaimItem[] = items.map(({ fileName, text }) => {
      const parsed = parseObsidianMarkdownFile(text, fileName);
      const node: NodeItem = {
        kind: 'node',
        id: makeId('node'),
        title: parsed.title,
        status: 'draft',
        content: parsed.body,
        ...(parsed.extraFrontmatter
          ? { extraFrontmatter: parsed.extraFrontmatter }
          : {}),
      };
      return {
        id: makeId('claim'),
        topicSentence: parsed.title,
        keyFormula: '',
        children: [node],
      };
    });
    sections.push({
      id: makeId('sec'),
      heading,
      claims,
    });
  }

  const rootDeck: DeckItem = {
    kind: 'deck',
    id: makeId('deck'),
    title: docTitle,
    subtitle: 'Obsidian から取り込み',
    sections,
  };

  return {
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    root: rootDeck,
  };
}

/**
 * Imports 1 or more Obsidian `.md` files selected via `<input type="file" multiple accept=".md" />`
 * or a folder via `webkitdirectory`.
 */
export async function importObsidianFiles(
  fileList: FileList | File[]
): Promise<ShirubeDocument> {
  const files = Array.from(fileList);
  const fileMap = new Map<string, string>();

  for (const file of files) {
    const relPath = (
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    )
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    if (relPath.split('/').some((seg) => seg.startsWith('.'))) continue;
    if (
      relPath.toLowerCase().endsWith('.md') ||
      relPath.toLowerCase().endsWith('_macros.json')
    ) {
      fileMap.set(relPath, await file.text());
    }
  }

  const firstName =
    files.length === 1
      ? files[0].name.replace(/\.md$/i, '')
      : 'Obsidian ノート集';

  return buildDocumentFromObsidianFileMap(fileMap, firstName);
}

/**
 * Reads an Obsidian folder via File System Access API and imports it as a ShirubeDocument.
 */
export async function importObsidianDirectoryHandle(
  dirHandle: FsDirectoryHandleLike
): Promise<ShirubeDocument> {
  const fileMap = new Map<string, string>();

  const walk = async (handle: FsDirectoryHandleLike, prefix: string) => {
    for await (const [name, entry] of handle.entries()) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (entry.kind === 'directory') {
        await walk(entry as FsDirectoryHandleLike, rel);
      } else if (
        entry.kind === 'file' &&
        (name.toLowerCase().endsWith('.md') || name === '_macros.json')
      ) {
        const file = await entry.getFile();
        fileMap.set(rel, await file.text());
      }
    }
  };

  await walk(dirHandle, '');
  return buildDocumentFromObsidianFileMap(fileMap, dirHandle.name || 'Obsidian フォルダ');
}
