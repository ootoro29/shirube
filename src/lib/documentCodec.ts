import JSZip from 'jszip';
import yaml from 'js-yaml';
import type {
  ClaimItem,
  DeckItem,
  DeckSection,
  NodeItem,
  PaperReference,
  ProofStatus,
  ShirubeDocument,
  TreeChild,
} from '@/types/shirube';
import {
  parseBibtexEntries,
  serializeReferencesToBibtex,
} from './citations';
import { DEFAULT_MACROS } from './demo';
import { generateSlugId, generateWorkspaceId, todayIsoDate } from './slug';
import { makeId } from './tree';
import { SHIRUBE_APP_VERSION, SHIRUBE_SCHEMA_VERSION } from './version';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

function parseFrontmatter(markdown: string): {
  meta: Record<string, unknown>;
  body: string;
} {
  const match = markdown.match(FRONTMATTER_REGEX);
  if (!match) return { meta: {}, body: markdown };
  try {
    const loaded = yaml.load(match[1]);
    const meta =
      loaded && typeof loaded === 'object' && !Array.isArray(loaded)
        ? (loaded as Record<string, unknown>)
        : {};
    return { meta, body: markdown.slice(match[0].length) };
  } catch {
    return { meta: {}, body: markdown };
  }
}

function sanitizePathSegment(name: string, fallback: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

const SHIRUBE_DECK_FM_KEYS = new Set([
  'shirube_type',
  'shirube_schema',
  'shirube_version',
  'id',
  'title',
  'subtitle',
  'updated',
]);

const SHIRUBE_NODE_FM_KEYS = new Set([
  'shirube_type',
  'id',
  'title',
  'status',
  'updated',
]);

function extractExtraFrontmatter(
  meta: Record<string, unknown>,
  reservedKeys: Set<string>
): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (!reservedKeys.has(k) && v !== undefined) {
      extra[k] = v;
    }
  }
  return Object.keys(extra).length > 0 ? extra : undefined;
}

function serializeNodeMd(node: NodeItem): string {
  const fmObj: Record<string, unknown> = {
    ...(node.extraFrontmatter ?? {}),
    shirube_type: 'node',
    id: node.id,
    title: node.title,
    status: node.status,
    updated: todayIsoDate(),
  };
  const fm = yaml
    .dump(fmObj, { lineWidth: -1, quotingType: '"', forceQuotes: false })
    .trimEnd();
  const imageLines =
    node.images && node.images.length > 0
      ? '\n\n' +
        node.images
          .map((img) => `![${img.caption || img.name}](${img.src})`)
          .join('\n\n')
      : '';
  return `---\n${fm}\n---\n\n${node.content.trim()}${imageLines}\n`;
}

/**
 * Recursively writes a Deck folder (`deck.md`, `nodes/*.node.md`, `decks/<subdeck>/...`) into a JSZip folder.
 */
function writeDeckFolderToZip(folder: JSZip, deck: DeckItem, isRoot = false): void {
  const fmObj: Record<string, unknown> = {
    shirube_type: 'deck',
    ...(isRoot
      ? {
          shirube_schema: SHIRUBE_SCHEMA_VERSION,
          shirube_version: SHIRUBE_APP_VERSION,
        }
      : {}),
    id: deck.id,
    title: deck.title,
    updated: todayIsoDate(),
  };
  if (deck.subtitle.trim()) {
    fmObj.subtitle = deck.subtitle.trim();
  }
  const fm = yaml
    .dump(fmObj, { lineWidth: -1, quotingType: '"', forceQuotes: false })
    .trimEnd();

  const usedNodeSlugs = new Set<string>();
  const usedDeckSlugs = new Set<string>();
  let nodesFolder: JSZip | null = null;
  let decksFolder: JSZip | null = null;

  const sectionBlocks = deck.sections.map((section) => {
    const lines: string[] = [];
    lines.push(`# ${section.heading.trim() || '無題のセクション'}`);
    lines.push('');

    for (const claim of section.claims) {
      lines.push(`## ${claim.topicSentence.trim() || '無題の主張'}`);
      lines.push('');

      if (claim.keyFormula.trim()) {
        lines.push('$$');
        lines.push(claim.keyFormula.trim());
        lines.push('$$');
        lines.push('');
      }

      if (claim.keyCode && claim.keyCode.code.trim()) {
        lines.push(`\`\`\`${claim.keyCode.language.trim()}`);
        lines.push(claim.keyCode.code.trimEnd());
        lines.push('```');
        lines.push('');
      }

      if (claim.children.length > 0) {
        for (const child of claim.children) {
          if (child.kind === 'node') {
            if (!nodesFolder) nodesFolder = folder.folder('nodes');
            const slug = generateSlugId(child.title || child.id, usedNodeSlugs, 'node');
            usedNodeSlugs.add(slug);
            nodesFolder?.file(`${slug}.node.md`, serializeNodeMd(child));
            lines.push(`- [node: ${child.title || '根拠'}](./nodes/${slug}.node.md)`);
          } else {
            if (!decksFolder) decksFolder = folder.folder('decks');
            const slug = generateSlugId(child.title || child.id, usedDeckSlugs, 'deck');
            usedDeckSlugs.add(slug);
            const subFolder = decksFolder?.folder(slug);
            if (subFolder) {
              writeDeckFolderToZip(subFolder, child);
            }
            lines.push(`- [deck: ${child.title || 'サブデッキ'}](./decks/${slug}/deck.md)`);
          }
        }
        lines.push('');
      }
    }

    return lines.join('\n').trimEnd();
  });

  const deckMd = `---\n${fm}\n---\n\n${sectionBlocks.join('\n\n---\n\n')}\n`;
  folder.file('deck.md', deckMd);
}

/**
 * Collects all relative file paths -> UTF-8 contents representing a ShirubeDocument's
 * folder hierarchy (`_macros.json`, `deck.md`, `nodes/*.node.md`, `decks/<subdeck>/...`).
 * Shared across ZIP export, File System Access API folder sync, and Google Drive upload.
 */
export function serializeDocumentToFileMap(doc: ShirubeDocument): Map<string, string> {
  const files = new Map<string, string>();
  files.set('_macros.json', JSON.stringify(doc.macros, null, 2) + '\n');
  if (doc.scratchpad && doc.scratchpad.trim()) {
    files.set('scratchpad.md', doc.scratchpad.trimEnd() + '\n');
  }
  if (doc.references && doc.references.length > 0) {
    files.set('_references.json', JSON.stringify(doc.references, null, 2) + '\n');
    files.set('references.bib', serializeReferencesToBibtex(doc.references));
  }

  const writeDeck = (prefix: string, deck: DeckItem, isRoot: boolean) => {
    const fmObj: Record<string, unknown> = {
      ...(deck.extraFrontmatter ?? {}),
      shirube_type: 'deck',
      ...(isRoot
        ? {
            shirube_schema: SHIRUBE_SCHEMA_VERSION,
            shirube_version: SHIRUBE_APP_VERSION,
          }
        : {}),
      id: deck.id,
      title: deck.title,
      updated: todayIsoDate(),
    };
    if (deck.subtitle.trim()) {
      fmObj.subtitle = deck.subtitle.trim();
    }
    const fm = yaml
      .dump(fmObj, { lineWidth: -1, quotingType: '"', forceQuotes: false })
      .trimEnd();

    const usedNodeSlugs = new Set<string>();
    const usedDeckSlugs = new Set<string>();
    const join = (rel: string) => (prefix ? `${prefix}/${rel}` : rel);

    const sectionBlocks = deck.sections.map((section) => {
      const lines: string[] = [];
      lines.push(`# ${section.heading.trim() || '無題のセクション'}`);
      lines.push('');

      for (const claim of section.claims) {
        lines.push(`## ${claim.topicSentence.trim() || '無題の主張'}`);
        lines.push('');

        if (claim.keyFormula.trim()) {
          lines.push('$$');
          lines.push(claim.keyFormula.trim());
          lines.push('$$');
          lines.push('');
        }

        if (claim.keyCode && claim.keyCode.code.trim()) {
          lines.push(`\`\`\`${claim.keyCode.language.trim()}`);
          lines.push(claim.keyCode.code.trimEnd());
          lines.push('```');
          lines.push('');
        }

        if (claim.keyBullets && claim.keyBullets.trim()) {
          lines.push('<!-- shirube:bullets:start -->');
          lines.push(claim.keyBullets.trimEnd());
          lines.push('<!-- shirube:bullets:end -->');
          lines.push('');
        }

        if (claim.images && claim.images.length > 0) {
          for (const img of claim.images) {
            lines.push(`![${img.caption || img.name}](${img.src})`);
          }
          lines.push('');
        }

        if (claim.children.length > 0) {
          for (const child of claim.children) {
            if (child.kind === 'node') {
              const slug = generateSlugId(child.title || child.id, usedNodeSlugs, 'node');
              usedNodeSlugs.add(slug);
              files.set(join(`nodes/${slug}.node.md`), serializeNodeMd(child));
              lines.push(`- [node: ${child.title || '根拠'}](./nodes/${slug}.node.md)`);
            } else {
              const slug = generateSlugId(child.title || child.id, usedDeckSlugs, 'deck');
              usedDeckSlugs.add(slug);
              writeDeck(join(`decks/${slug}`), child, false);
              lines.push(`- [deck: ${child.title || 'サブデッキ'}](./decks/${slug}/deck.md)`);
            }
          }
          lines.push('');
        }
      }

      return lines.join('\n').trimEnd();
    });

    const deckMd = `---\n${fm}\n---\n\n${sectionBlocks.join('\n\n---\n\n')}\n`;
    files.set(join('deck.md'), deckMd);
  };

  writeDeck('', doc.root, true);
  return files;
}

/**
 * Generates a ZIP-based Blob representing a ShirubeDocument's folder structure.
 * Supports both standard `.zip` (for unzipping into Git / coding agents) and
 * single-file `.shirube` packages (standard ZIP container + `manifest.json`, like .docx/.epub).
 */
export async function buildDocumentZipBlob(
  doc: ShirubeDocument,
  options?: {
    agentPromptContent?: string;
    extraFiles?: Record<string, string>;
    format?: 'zip' | 'shirube';
  }
): Promise<{
  blob: Blob;
  filename: string;
}> {
  const format = options?.format ?? 'zip';
  const zip = new JSZip();
  const rootFolderName = sanitizePathSegment(doc.root.title, 'shirube-deck');
  const target = format === 'shirube' ? zip : zip.folder(rootFolderName);
  if (!target) throw new Error('ZIPコンテナの作成に失敗しました');

  if (format === 'shirube') {
    target.file(
      'manifest.json',
      JSON.stringify(
        {
          format: 'shirube-package',
          schemaVersion: SHIRUBE_SCHEMA_VERSION,
          appVersion: SHIRUBE_APP_VERSION,
          title: doc.root.title,
          exportedAt: new Date().toISOString(),
        },
        null,
        2
      ) + '\n'
    );
  }

  const fileMap = serializeDocumentToFileMap(doc);
  for (const [relPath, content] of fileMap.entries()) {
    target.file(relPath, content);
  }
  if (options?.agentPromptContent) {
    target.file('AGENT_PROMPT.md', options.agentPromptContent);
  }
  if (options?.extraFiles) {
    for (const [relPath, content] of Object.entries(options.extraFiles)) {
      target.file(relPath, content);
    }
  }

  const rawBlob = await zip.generateAsync({ type: 'blob' });
  const blob =
    format === 'shirube'
      ? new Blob([rawBlob], { type: 'application/vnd.shirube+zip' })
      : rawBlob;

  return {
    blob,
    filename:
      format === 'shirube'
        ? `${rootFolderName}.shirube`
        : `${rootFolderName}.zip`,
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports a ShirubeDocument as a hierarchical folder-structure ZIP archive.
 */
export async function exportDocumentToFolderZip(
  doc: ShirubeDocument,
  options?: { agentPromptContent?: string; extraFiles?: Record<string, string> }
): Promise<void> {
  const { blob, filename } = await buildDocumentZipBlob(doc, {
    ...options,
    format: 'zip',
  });
  triggerDownload(blob, filename);
}

/**
 * Exports a ShirubeDocument as a single `.shirube` package file (ZIP container + manifest.json).
 */
export async function exportDocumentToShirubePackage(
  doc: ShirubeDocument
): Promise<void> {
  const { blob, filename } = await buildDocumentZipBlob(doc, {
    format: 'shirube',
  });
  triggerDownload(blob, filename);
}

/**
 * Resolves a relative path from a base directory inside a ZIP archive.
 */
function resolveZipRelativePath(baseDir: string, relPath: string): string {
  const combined = baseDir ? `${baseDir}/${relPath}` : relPath;
  const parts = combined.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

/**
 * Recursively parses a `deck.md` and its linked child `nodes/*.node.md` and `decks/<subdeck>/deck.md` from a ZIP map.
 */
function parseDeckFromFileMap(
  deckFilePath: string,
  fileMap: Map<string, string>,
  visitedDeckPaths: Set<string>
): DeckItem {
  visitedDeckPaths.add(deckFilePath);
  const raw = fileMap.get(deckFilePath) ?? '';
  const { meta, body } = parseFrontmatter(raw);
  const baseDir = deckFilePath.includes('/')
    ? deckFilePath.slice(0, deckFilePath.lastIndexOf('/'))
    : '';

  const title =
    typeof meta.title === 'string' && meta.title.trim()
      ? meta.title.trim()
      : '無題のデッキ';
  const subtitle = typeof meta.subtitle === 'string' ? meta.subtitle.trim() : '';
  const deckId =
    typeof meta.id === 'string' && meta.id.trim() ? meta.id.trim() : makeId('deck');

  const lines = body.split(/\r?\n/);
  const rawSections: { heading: string; lines: string[] }[] = [];
  let currentSection: { heading: string; lines: string[] } | null = null;
  let inCode = false;
  let inMath = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) inCode = !inCode;
    if (!inCode && trimmed === '$$') inMath = !inMath;

    if (!inCode && !inMath && /^#\s+(.+)$/.test(trimmed)) {
      currentSection = { heading: trimmed.replace(/^#\s+/, '').trim(), lines: [] };
      rawSections.push(currentSection);
      continue;
    }
    if (!inCode && !inMath && /^-{3,}$/.test(trimmed)) {
      continue;
    }

    if (!currentSection) {
      if (trimmed.length > 0) {
        currentSection = { heading: title, lines: [line] };
        rawSections.push(currentSection);
      }
    } else {
      currentSection.lines.push(line);
    }
  }

  const sections: DeckSection[] = rawSections.map((rawSec) => {
    const claims: ClaimItem[] = [];
    let currentClaim: {
      topicSentence: string;
      formulaLines: string[];
      codeLang: string;
      codeLines: string[];
      bulletLines: string[];
      images: { id: string; name: string; caption: string; src: string }[];
      children: TreeChild[];
    } | null = null;

    let secInCode = false;
    let secInMath = false;
    let secInBullets = false;

    const flushClaim = () => {
      if (!currentClaim) return;
      const codeStr = currentClaim.codeLines.join('\n').trimEnd();
      const bulletStr = currentClaim.bulletLines.join('\n').trimEnd();
      claims.push({
        id: makeId('claim'),
        topicSentence: currentClaim.topicSentence,
        keyFormula: currentClaim.formulaLines.join('\n').trim(),
        keyCode: codeStr
          ? { language: currentClaim.codeLang || 'text', code: codeStr }
          : undefined,
        keyBullets: bulletStr || undefined,
        images: currentClaim.images.length > 0 ? currentClaim.images : undefined,
        children: currentClaim.children,
      });
      currentClaim = null;
    };

    for (const line of rawSec.lines) {
      const trimmed = line.trim();
      if (trimmed === '<!-- shirube:bullets:start -->') {
        secInBullets = true;
        continue;
      }
      if (trimmed === '<!-- shirube:bullets:end -->') {
        secInBullets = false;
        continue;
      }
      if (secInBullets && currentClaim) {
        currentClaim.bulletLines.push(line);
        continue;
      }
      if (trimmed.startsWith('```')) {
        if (!secInCode) {
          secInCode = true;
          if (currentClaim && currentClaim.codeLines.length === 0) {
            currentClaim.codeLang = trimmed.slice(3).trim();
          }
        } else {
          secInCode = false;
        }
        continue;
      }
      if (secInCode && currentClaim) {
        currentClaim.codeLines.push(line);
        continue;
      }
      if (!secInCode && trimmed.startsWith('$$')) {
        if (trimmed.endsWith('$$') && trimmed.length > 4 && currentClaim) {
          currentClaim.formulaLines.push(trimmed.slice(2, -2).trim());
        } else {
          secInMath = !secInMath;
        }
        continue;
      }
      if (secInMath && currentClaim) {
        currentClaim.formulaLines.push(line);
        continue;
      }

      if (!secInCode && /^##\s+(.+)$/.test(trimmed)) {
        flushClaim();
        currentClaim = {
          topicSentence: trimmed.replace(/^##\s+/, '').trim(),
          formulaLines: [],
          codeLang: '',
          codeLines: [],
          bulletLines: [],
          images: [],
          children: [],
        };
        continue;
      }

      if (currentClaim && !secInCode) {
        // Attached image: ![caption](src)
        const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (imgMatch) {
          currentClaim.images.push({
            id: makeId('img'),
            name: imgMatch[1] || 'image',
            caption: imgMatch[1] || '',
            src: imgMatch[2],
          });
          continue;
        }
        // Child link: - [node: Title](./nodes/foo.node.md) or - [deck: Title](./decks/bar/deck.md)
        const linkMatch = trimmed.match(/^[-*]\s+\[([^\]]+)\]\(([^)\s]+)\)$/);
        if (linkMatch) {
          const rawLabel = linkMatch[1].trim();
          const relTarget = linkMatch[2].trim();
          const resolved = resolveZipRelativePath(baseDir, relTarget);
          const isDeckLink =
            /^deck:/i.test(rawLabel) || resolved.endsWith('/deck.md') || resolved === 'deck.md';

          if (isDeckLink && fileMap.has(resolved) && !visitedDeckPaths.has(resolved)) {
            const subDeck = parseDeckFromFileMap(resolved, fileMap, visitedDeckPaths);
            currentClaim.children.push(subDeck);
          } else if (fileMap.has(resolved)) {
            const nodeRaw = fileMap.get(resolved) ?? '';
            const { meta: nMeta, body: nBody } = parseFrontmatter(nodeRaw);
            const fallbackNodeTitle = rawLabel.replace(/^(node|deck):\s*/i, '').trim() || '根拠';
            const status: ProofStatus = nMeta.status === 'verified' ? 'verified' : 'draft';
            const nodeExtra = extractExtraFrontmatter(nMeta, SHIRUBE_NODE_FM_KEYS);
            currentClaim.children.push({
              kind: 'node',
              id:
                typeof nMeta.id === 'string' && nMeta.id.trim()
                  ? nMeta.id.trim()
                  : makeId('node'),
              title:
                typeof nMeta.title === 'string' && nMeta.title.trim()
                  ? nMeta.title.trim()
                  : fallbackNodeTitle,
              status,
              content: nBody.trim(),
              ...(nodeExtra ? { extraFrontmatter: nodeExtra } : {}),
            });
          }
        }
      }
    }

    flushClaim();

    return {
      id: makeId('sec'),
      heading: rawSec.heading,
      claims:
        claims.length > 0
          ? claims
          : [
              {
                id: makeId('claim'),
                topicSentence: '',
                keyFormula: '',
                children: [],
              },
            ],
    };
  });

  if (sections.length === 0) {
    sections.push({
      id: makeId('sec'),
      heading: title,
      claims: [
        {
          id: makeId('claim'),
          topicSentence: '',
          keyFormula: '',
          children: [],
        },
      ],
    });
  }

  const deckExtra = extractExtraFrontmatter(meta, SHIRUBE_DECK_FM_KEYS);

  return {
    kind: 'deck',
    id: deckId,
    title,
    subtitle,
    sections,
    ...(deckExtra ? { extraFrontmatter: deckExtra } : {}),
  };
}

/**
 * Imports a folder-structure ZIP archive into a ShirubeDocument.
 */
export async function importDocumentFromZip(file: File): Promise<ShirubeDocument> {
  const zip = await JSZip.loadAsync(file);
  const fileMap = new Map<string, string>();
  let macros: Record<string, string> = { ...DEFAULT_MACROS };

  const entries = Object.values(zip.files).filter((e) => !e.dir);
  for (const entry of entries) {
    const normalized = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (normalized.includes('__MACOSX/') || normalized.split('/').pop()?.startsWith('._')) {
      continue;
    }
    const text = await entry.async('string');
    fileMap.set(normalized, text);

    if (normalized === '_macros.json' || normalized.endsWith('/_macros.json')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const valid: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string') valid[k] = v;
          }
          if (Object.keys(valid).length > 0) macros = valid;
        }
      } catch {
        // Keep default macros
      }
    }
  }

  // Locate shallowest deck.md as the root Deck
  const deckCandidates = Array.from(fileMap.keys())
    .filter((p) => p === 'deck.md' || p.endsWith('/deck.md'))
    .sort((a, b) => a.split('/').length - b.split('/').length);

  if (deckCandidates.length === 0) {
    throw new Error('ZIP内にルートの deck.md が見つかりませんでした。');
  }

  const rootDeck = parseDeckFromFileMap(deckCandidates[0], fileMap, new Set());
  return {
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
    macros,
    root: rootDeck,
  };
}

/**
 * Builds a ShirubeDocument from a map of relative file paths -> UTF-8 contents
 * (shared between ZIP archives and local directory imports).
 */
export function buildDocumentFromFileMap(fileMap: Map<string, string>): ShirubeDocument {
  let macros: Record<string, string> = { ...DEFAULT_MACROS };
  let references: PaperReference[] | undefined;
  let scratchpad: string | undefined;

  for (const [path, text] of fileMap.entries()) {
    if (path === '_macros.json' || path.endsWith('/_macros.json')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const valid: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string') valid[k] = v;
          }
          if (Object.keys(valid).length > 0) macros = valid;
        }
      } catch {
        // Keep default macros
      }
    } else if (path === 'scratchpad.md' || path.endsWith('/scratchpad.md')) {
      scratchpad = text.trimEnd();
    } else if (path === '_references.json' || path.endsWith('/_references.json')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 0) {
          references = parsed as PaperReference[];
        }
      } catch {
        // ignore invalid _references.json
      }
    } else if (
      !references &&
      (path === 'references.bib' || path.endsWith('/references.bib'))
    ) {
      const parsedBib = parseBibtexEntries(text);
      if (parsedBib.length > 0) references = parsedBib;
    }
  }

  const deckCandidates = Array.from(fileMap.keys())
    .filter((p) => p === 'deck.md' || p.endsWith('/deck.md'))
    .sort((a, b) => a.split('/').length - b.split('/').length);

  if (deckCandidates.length === 0) {
    throw new Error('ディレクトリ内にルートの deck.md が見つかりませんでした。');
  }

  const rootDeck = parseDeckFromFileMap(deckCandidates[0], fileMap, new Set());
  return {
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
    macros,
    ...(scratchpad !== undefined ? { scratchpad } : {}),
    ...(references ? { references } : {}),
    root: rootDeck,
  };
}

/**
 * Imports a local directory selected via `<input type="file" webkitdirectory />`.
 */
export async function importDocumentFromDirectoryFiles(
  files: FileList | File[]
): Promise<ShirubeDocument> {
  const fileArray = Array.from(files);
  const fileMap = new Map<string, string>();

  for (const file of fileArray) {
    const rawPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (
      normalized.includes('__MACOSX/') ||
      normalized.split('/').pop()?.startsWith('._')
    ) {
      continue;
    }
    if (
      normalized.endsWith('.md') ||
      normalized.endsWith('.markdown') ||
      normalized.endsWith('.json')
    ) {
      const text = await file.text();
      fileMap.set(normalized, text);
    }
  }

  // Fallback: if a directory contains a single .md file and no deck.md
  const hasDeckMd = Array.from(fileMap.keys()).some(
    (p) => p === 'deck.md' || p.endsWith('/deck.md')
  );
  if (!hasDeckMd) {
    const mdFiles = Array.from(fileMap.entries()).filter(([p]) =>
      p.endsWith('.md')
    );
    if (mdFiles.length === 1) {
      const [path, text] = mdFiles[0];
      const base = path.split('/').pop()?.replace(/\.md$/i, '') || '読み込んだ文書';
      return importDocumentFromSingleMarkdown(text, base);
    }
  }

  return buildDocumentFromFileMap(fileMap);
}

interface WebkitFileSystemEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      cb: (entries: WebkitFileSystemEntry[]) => void,
      err?: (e: unknown) => void
    ) => void;
  };
}

async function readAllDirectoryEntries(
  dirEntry: WebkitFileSystemEntry
): Promise<WebkitFileSystemEntry[]> {
  const reader = dirEntry.createReader?.();
  if (!reader) return [];
  const all: WebkitFileSystemEntry[] = [];
  while (true) {
    const batch = await new Promise<WebkitFileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) break;
    all.push(...batch);
  }
  return all;
}

async function collectEntryFiles(
  entry: WebkitFileSystemEntry,
  fileMap: Map<string, string>
): Promise<void> {
  if (entry.isFile && entry.file) {
    const normalized = entry.fullPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (
      normalized.includes('__MACOSX/') ||
      normalized.split('/').pop()?.startsWith('._')
    ) {
      return;
    }
    if (
      normalized.endsWith('.md') ||
      normalized.endsWith('.markdown') ||
      normalized.endsWith('.json')
    ) {
      const file = await new Promise<File>((resolve, reject) => {
        entry.file!(resolve, reject);
      });
      fileMap.set(normalized, await file.text());
    }
  } else if (entry.isDirectory) {
    const children = await readAllDirectoryEntries(entry);
    for (const child of children) {
      await collectEntryFiles(child, fileMap);
    }
  }
}

/**
 * Imports from a drag-and-drop DataTransfer (automatically handles dropped folders, ZIPs, or .md files).
 */
export async function importDocumentFromDataTransfer(
  dataTransfer: DataTransfer
): Promise<ShirubeDocument> {
  const items = Array.from(dataTransfer.items || []);
  const entries: WebkitFileSystemEntry[] = [];
  for (const item of items) {
    const getter = (
      item as DataTransferItem & {
        webkitGetAsEntry?: () => WebkitFileSystemEntry | null;
      }
    ).webkitGetAsEntry;
    const entry = getter ? getter.call(item) : null;
    if (entry) entries.push(entry);
  }

  if (entries.some((e) => e.isDirectory)) {
    const fileMap = new Map<string, string>();
    for (const entry of entries) {
      await collectEntryFiles(entry, fileMap);
    }
    return buildDocumentFromFileMap(fileMap);
  }

  const files = dataTransfer.files;
  if (!files || files.length === 0) {
    throw new Error('読み込めるファイルが見つかりませんでした。');
  }

  if (files.length > 1) {
    return importDocumentFromDirectoryFiles(files);
  }

  const file = files[0];
  const lower = file.name.toLowerCase();
  if (
    lower.endsWith('.shirube') ||
    lower.endsWith('.zip') ||
    file.type.includes('zip')
  ) {
    return importDocumentFromZip(file);
  }

  const text = await file.text();
  const fallbackTitle =
    file.name.replace(/\.(md|markdown)$/i, '').trim() || '読み込んだ文書';
  return importDocumentFromSingleMarkdown(text, fallbackTitle);
}

/**
 * Imports a single Markdown file (.md) into a depth-2 ShirubeDocument.
 */
export function importDocumentFromSingleMarkdown(
  markdown: string,
  fallbackTitle = '読み込んだ文書'
): ShirubeDocument {
  const { meta, body } = parseFrontmatter(markdown);
  const title =
    typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : fallbackTitle;
  const subtitle = typeof meta.subtitle === 'string' ? meta.subtitle.trim() : '';

  let macros: Record<string, string> = { ...DEFAULT_MACROS };
  if (meta.macros && typeof meta.macros === 'object' && !Array.isArray(meta.macros)) {
    const parsed: Record<string, string> = {};
    for (const [k, v] of Object.entries(meta.macros as Record<string, unknown>)) {
      if (typeof v === 'string') parsed[k] = v;
    }
    if (Object.keys(parsed).length > 0) macros = parsed;
  }

  const lines = body.split(/\r?\n/);
  const sections: DeckSection[] = [];
  let currentSection: DeckSection | null = null;
  let currentClaim: ClaimItem | null = null;
  let bodyBuffer: string[] = [];
  let inDetails = false;

  const flushClaim = () => {
    if (!currentClaim) return;
    const rawText = bodyBuffer.join('\n').trim();
    if (rawText) {
      const detailsMatch = rawText.match(
        /<details>\s*<summary>[\s\S]*?<\/summary>([\s\S]*?)<\/details>/i
      );
      let remainder = rawText;
      let nodeContent = '';
      if (detailsMatch) {
        nodeContent = detailsMatch[1].trim();
        remainder = rawText.replace(detailsMatch[0], '').trim();
      }
      const mathMatch = remainder.match(/^\$\$([\s\S]*?)\$\$/);
      if (mathMatch) {
        currentClaim.keyFormula = mathMatch[1].trim();
        remainder = remainder.slice(mathMatch[0].length).trim();
      }
      if (remainder) {
        nodeContent = nodeContent ? `${remainder}\n\n${nodeContent}` : remainder;
      }
      if (nodeContent) {
        currentClaim.children.push({
          kind: 'node',
          id: makeId('node'),
          title: '根拠・導出',
          status: 'draft',
          content: nodeContent,
        });
      }
    }
    currentClaim = null;
    bodyBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '<details>') inDetails = true;
    if (trimmed === '</details>') inDetails = false;

    if (!inDetails && /^#\s+(.+)$/.test(trimmed)) {
      flushClaim();
      currentSection = {
        id: makeId('sec'),
        heading: trimmed.replace(/^#\s+/, '').trim(),
        claims: [],
      };
      sections.push(currentSection);
      continue;
    }
    if (!inDetails && /^##\s+(.+)$/.test(trimmed)) {
      flushClaim();
      if (!currentSection) {
        currentSection = { id: makeId('sec'), heading: title, claims: [] };
        sections.push(currentSection);
      }
      currentClaim = {
        id: makeId('claim'),
        topicSentence: trimmed.replace(/^##\s+/, '').trim(),
        keyFormula: '',
        children: [],
      };
      currentSection.claims.push(currentClaim);
      continue;
    }
    if (!inDetails && /^-{3,}$/.test(trimmed)) continue;

    if (currentClaim) {
      bodyBuffer.push(line);
    }
  }
  flushClaim();

  if (sections.length === 0) {
    sections.push({
      id: makeId('sec'),
      heading: title,
      claims: [
        {
          id: makeId('claim'),
          topicSentence: '',
          keyFormula: '',
          children: [],
        },
      ],
    });
  }

  return {
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
    macros,
    root: {
      kind: 'deck',
      id: makeId('deck'),
      title,
      subtitle,
      sections,
    },
  };
}
