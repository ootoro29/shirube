import type { DeckItem, ShirubeDocument } from '@/types/shirube';

export interface SearchHit {
  id: string;
  kind: 'deck' | 'claim' | 'node';
  title: string;
  snippet: string;
  breadcrumb: string;
  deckPath: string[];
  claimId?: string;
  nodeId?: string;
  needsReview?: boolean;
}

function buildSnippet(text: string, query: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!query) return clean.slice(0, 110);
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 110);
  const start = Math.max(0, idx - 30);
  const end = Math.min(clean.length, idx + query.length + 70);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

/**
 * Traverses the entire recursive Shirube tree (Decks, Sections, Claims, Notes)
 * and returns matching hits with exact navigation paths.
 */
export function searchShirubeDocument(
  doc: ShirubeDocument,
  rawQuery: string,
  options?: { onlyNeedsReview?: boolean }
): SearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  const onlyReview = Boolean(options?.onlyNeedsReview);
  const hits: SearchHit[] = [];

  function walkDeck(deck: DeckItem, pathIds: string[], trailTitles: string[]) {
    const nextPath = [...pathIds, deck.id];
    const nextTrail = [...trailTitles, deck.title || '無題の構成'];
    const breadcrumb = nextTrail.join(' / ');

    if (!onlyReview) {
      const deckHaystack = `${deck.title} ${deck.subtitle}`.toLowerCase();
      if (!q || deckHaystack.includes(q)) {
        hits.push({
          id: `deck:${deck.id}`,
          kind: 'deck',
          title: deck.title || '無題の構成',
          snippet: buildSnippet(deck.subtitle || `${deck.sections.length} セクション`, q),
          breadcrumb,
          deckPath: nextPath,
        });
      }
    }

    for (const sec of deck.sections) {
      const secTitle = sec.heading || '無題セクション';
      for (const claim of sec.claims) {
        const claimHaystack = [
          secTitle,
          claim.topicSentence,
          claim.keyFormula,
          claim.keyBullets ?? '',
          claim.keyCode?.code ?? '',
        ]
          .join(' ')
          .toLowerCase();

        const reviewMatches = !onlyReview || Boolean(claim.needsReview);
        const queryMatches = !q || claimHaystack.includes(q);

        if (reviewMatches && queryMatches) {
          hits.push({
            id: `claim:${claim.id}`,
            kind: 'claim',
            title: claim.topicSentence || '（未入力の主張）',
            snippet: buildSnippet(
              claim.keyFormula || claim.keyBullets || secTitle,
              q
            ),
            breadcrumb: `${breadcrumb} › ${secTitle}`,
            deckPath: nextPath,
            claimId: claim.id,
            needsReview: claim.needsReview,
          });
        }

        for (const child of claim.children) {
          if (child.kind === 'node') {
            if (onlyReview && !claim.needsReview) continue;
            const nodeHaystack = `${child.title} ${child.content}`.toLowerCase();
            if (!q || nodeHaystack.includes(q)) {
              hits.push({
                id: `node:${child.id}`,
                kind: 'node',
                title: child.title || '無題のノート',
                snippet: buildSnippet(child.content || claim.topicSentence, q),
                breadcrumb: `${breadcrumb} › ${secTitle}`,
                deckPath: nextPath,
                claimId: claim.id,
                nodeId: child.id,
                needsReview: claim.needsReview,
              });
            }
          } else {
            walkDeck(child, nextPath, nextTrail);
          }
        }
      }
    }
  }

  walkDeck(doc.root, [], []);
  return hits;
}
