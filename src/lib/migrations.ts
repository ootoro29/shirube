import type { DeckItem, ShirubeDocument } from '@/types/shirube';
import { DEFAULT_MACROS } from './demo';
import { SHIRUBE_SCHEMA_VERSION } from './version';

function normalizeDeck(deck: DeckItem): DeckItem {
  return {
    kind: 'deck',
    id: deck.id,
    title: deck.title ?? '無題の Deck',
    subtitle: deck.subtitle ?? '',
    sections: Array.isArray(deck.sections)
      ? deck.sections.map((sec) => ({
          id: sec.id,
          heading: sec.heading ?? '',
          claims: Array.isArray(sec.claims)
            ? sec.claims.map((claim) => ({
                id: claim.id,
                topicSentence: claim.topicSentence ?? '',
                keyFormula: claim.keyFormula ?? '',
                keyCode: claim.keyCode?.code?.trim()
                  ? {
                      language: claim.keyCode.language || 'text',
                      code: claim.keyCode.code,
                    }
                  : undefined,
                keyBullets: claim.keyBullets?.trim() ? claim.keyBullets : undefined,
                images: Array.isArray(claim.images) ? claim.images : undefined,
                children: Array.isArray(claim.children)
                  ? claim.children.map((ch) =>
                      ch.kind === 'deck'
                        ? normalizeDeck(ch)
                        : {
                            kind: 'node' as const,
                            id: ch.id,
                            title: ch.title ?? '無題のノート',
                            status: ch.status === 'verified' ? 'verified' : 'draft',
                            content: ch.content ?? '',
                            images: Array.isArray(ch.images) ? ch.images : undefined,
                          }
                    )
                  : [],
              }))
            : [],
        }))
      : [],
  };
}

/**
 * Safely migrates a stored or imported ShirubeDocument from any older schema version
 * up to SHIRUBE_SCHEMA_VERSION without losing user data.
 */
export function migrateDocument(raw: ShirubeDocument): ShirubeDocument {
  const currentVersion =
    typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;

  let doc: ShirubeDocument = {
    ...raw,
    schemaVersion: currentVersion,
    macros: raw.macros && Object.keys(raw.macros).length > 0 ? raw.macros : { ...DEFAULT_MACROS },
    root: normalizeDeck(raw.root),
  };

  // Future schema migrations go here:
  // if (doc.schemaVersion < 2) { doc = migrateV1ToV2(doc); }

  if ((doc.schemaVersion ?? 1) < SHIRUBE_SCHEMA_VERSION) {
    doc = { ...doc, schemaVersion: SHIRUBE_SCHEMA_VERSION };
  }

  return doc;
}
