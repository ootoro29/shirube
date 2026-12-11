import type { DeckItem } from '@/types/shirube';

export interface WikilinkTarget {
  kind: 'node' | 'deck';
  id: string;
  title: string;
  deckPath: string[];
  nodeId?: string;
  sectionHeading?: string;
}

/**
 * Walks the entire Shirube document tree and collects all navigable Decks and Notes
 * for `[[Wikilink]]` autocomplete, click-to-jump navigation, and backlink detection.
 */
export function collectWikilinkTargets(root: DeckItem): WikilinkTarget[] {
  const targets: WikilinkTarget[] = [];

  const walk = (deck: DeckItem, path: string[]) => {
    targets.push({
      kind: 'deck',
      id: deck.id,
      title: deck.title.trim() || '無題の構成',
      deckPath: path,
    });

    for (const sec of deck.sections) {
      const secHeading = sec.heading.trim() || '無題のセクション';
      for (const claim of sec.claims) {
        for (const child of claim.children) {
          if (child.kind === 'node') {
            targets.push({
              kind: 'node',
              id: child.id,
              title: child.title.trim() || '無題のノート',
              deckPath: path,
              nodeId: child.id,
              sectionHeading: secHeading,
            });
          } else {
            walk(child, [...path, child.id]);
          }
        }
      }
    }
  };

  walk(root, [root.id]);
  return targets;
}

/**
 * Resolves an Obsidian `[[Target]]` / `[[Target#Heading]]` name against the current document's targets.
 */
export function resolveWikilinkTarget(
  rawTarget: string,
  targets: WikilinkTarget[]
): WikilinkTarget | null {
  const cleaned = rawTarget
    .split('#')[0]
    .replace(/\.node\.md$/i, '')
    .replace(/\.md$/i, '')
    .trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  // Prefer exact title match (notes first, then decks)
  const exactNote = targets.find(
    (t) => t.kind === 'node' && t.title.toLowerCase() === lower
  );
  if (exactNote) return exactNote;

  const exactDeck = targets.find(
    (t) => t.kind === 'deck' && t.title.toLowerCase() === lower
  );
  if (exactDeck) return exactDeck;

  // Fallback: match by id or trailing path segment
  const baseName = lower.split('/').pop() ?? lower;
  return (
    targets.find(
      (t) =>
        t.id.toLowerCase() === baseName ||
        t.title.toLowerCase() === baseName
    ) ?? null
  );
}

/**
 * Extracts all `[[Target]]` / `[[Target|Alias]]` target names from Markdown text (ignoring fenced code blocks).
 */
export function extractWikilinkNames(markdown: string): string[] {
  if (!markdown || !markdown.includes('[[')) return [];
  const results: string[] = [];
  const lines = markdown.split(/\r?\n/);
  let inCode = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const regex = /\[\[([^\]|\n]+?)(?:\|[^\]\n]+?)?\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      const target = m[1].split('#')[0].trim();
      if (target) results.push(target);
    }
  }
  return results;
}

/**
 * Finds all other notes in the document that reference `targetNode` via `[[Wikilink]]`.
 */
export function findBacklinksForNode(
  root: DeckItem,
  targetNodeId: string,
  targetNodeTitle: string
): WikilinkTarget[] {
  const normalizedTarget = targetNodeTitle.trim().toLowerCase();
  if (!normalizedTarget) return [];

  const backlinks: WikilinkTarget[] = [];

  const walk = (deck: DeckItem, path: string[]) => {
    for (const sec of deck.sections) {
      const secHeading = sec.heading.trim() || '無題のセクション';
      for (const claim of sec.claims) {
        for (const child of claim.children) {
          if (child.kind === 'node') {
            if (child.id === targetNodeId) continue;
            const links = extractWikilinkNames(child.content);
            const matches = links.some((lnk) => {
              const norm = lnk
                .replace(/\.node\.md$/i, '')
                .replace(/\.md$/i, '')
                .trim()
                .toLowerCase();
              return (
                norm === normalizedTarget ||
                norm === targetNodeId.toLowerCase()
              );
            });
            if (matches) {
              backlinks.push({
                kind: 'node',
                id: child.id,
                title: child.title.trim() || '無題のノート',
                deckPath: path,
                nodeId: child.id,
                sectionHeading: secHeading,
              });
            }
          } else {
            walk(child, [...path, child.id]);
          }
        }
      }
    }
  };

  walk(root, [root.id]);
  return backlinks;
}
