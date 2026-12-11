import type {
  ClaimItem,
  DeckItem,
  NodeItem,
  TreeChild,
  TreeStats,
} from '@/types/shirube';

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Finds a Deck along a path of deck IDs starting at root.
 * Returns the breadcrumb array of DeckItems if valid, or falls back to [root].
 */
export function resolveDeckTrail(root: DeckItem, deckPath: string[]): DeckItem[] {
  const trail: DeckItem[] = [root];
  let current = root;

  for (let i = 1; i < deckPath.length; i++) {
    const targetId = deckPath[i];
    let found: DeckItem | null = null;
    for (const sec of current.sections) {
      for (const claim of sec.claims) {
        for (const child of claim.children) {
          if (child.kind === 'deck' && child.id === targetId) {
            found = child;
            break;
          }
        }
        if (found) break;
      }
      if (found) break;
    }
    if (!found) break;
    trail.push(found);
    current = found;
  }

  return trail;
}

/**
 * Immutably updates a specific Deck anywhere in the tree by its ID.
 */
export function updateDeckById(
  deck: DeckItem,
  targetDeckId: string,
  updater: (d: DeckItem) => DeckItem
): DeckItem {
  if (deck.id === targetDeckId) {
    return updater(deck);
  }
  let changed = false;
  const nextSections = deck.sections.map((sec) => {
    let secChanged = false;
    const nextClaims = sec.claims.map((claim) => {
      let claimChanged = false;
      const nextChildren = claim.children.map((child): TreeChild => {
        if (child.kind === 'deck') {
          const updated = updateDeckById(child, targetDeckId, updater);
          if (updated !== child) {
            claimChanged = true;
            return updated;
          }
        }
        return child;
      });
      if (claimChanged) {
        secChanged = true;
        return { ...claim, children: nextChildren };
      }
      return claim;
    });
    if (secChanged) {
      changed = true;
      return { ...sec, claims: nextClaims };
    }
    return sec;
  });
  return changed ? { ...deck, sections: nextSections } : deck;
}

/**
 * Finds a Node by ID within a specific Deck's direct claim children.
 */
export function findDirectNodeInDeck(
  deck: DeckItem,
  nodeId: string
): { sectionId: string; claim: ClaimItem; node: NodeItem } | null {
  for (const sec of deck.sections) {
    for (const claim of sec.claims) {
      for (const child of claim.children) {
        if (child.kind === 'node' && child.id === nodeId) {
          return { sectionId: sec.id, claim, node: child };
        }
      }
    }
  }
  return null;
}

/**
 * Computes summary counts (decks, nodes, max depth) for a tree rooted at a Deck.
 */
export function computeTreeStats(root: DeckItem): TreeStats {
  let deckCount = 0;
  let nodeCount = 0;
  let maxDepth = 1;

  const walk = (deck: DeckItem, depth: number) => {
    deckCount += 1;
    if (depth > maxDepth) maxDepth = depth;
    for (const sec of deck.sections) {
      for (const claim of sec.claims) {
        for (const child of claim.children) {
          if (child.kind === 'node') {
            nodeCount += 1;
            if (depth + 1 > maxDepth) maxDepth = depth + 1;
          } else {
            walk(child, depth + 1);
          }
        }
      }
    }
  };

  walk(root, 1);
  return { deckCount, nodeCount, maxDepth };
}

export function countClaimChildren(claim: ClaimItem): {
  decks: number;
  nodes: number;
  total: number;
} {
  let decks = 0;
  let nodes = 0;
  for (const child of claim.children) {
    if (child.kind === 'deck') decks += 1;
    else nodes += 1;
  }
  return { decks, nodes, total: decks + nodes };
}

/**
 * Deep-clones a Deck subtree with fresh unique IDs on every Deck, Section, Claim, and Node
 * so any external document can be safely composed as a child sub-Deck without ID collisions.
 */
export function cloneDeckWithFreshIds(deck: DeckItem): DeckItem {
  return {
    kind: 'deck',
    id: makeId('deck'),
    title: deck.title,
    subtitle: deck.subtitle,
    sections: deck.sections.map((sec) => ({
      id: makeId('sec'),
      heading: sec.heading,
      claims: sec.claims.map((claim) => ({
        id: makeId('claim'),
        topicSentence: claim.topicSentence,
        keyFormula: claim.keyFormula,
        keyCode: claim.keyCode ? { ...claim.keyCode } : undefined,
        keyBullets: claim.keyBullets,
        images: claim.images?.map((img) => ({ ...img, id: makeId('img') })),
        children: claim.children.map((child): TreeChild =>
          child.kind === 'deck'
            ? cloneDeckWithFreshIds(child)
            : {
                kind: 'node',
                id: makeId('node'),
                title: child.title,
                status: child.status,
                content: child.content,
                images: child.images?.map((img) => ({ ...img, id: makeId('img') })),
              }
        ),
      })),
    })),
  };
}
