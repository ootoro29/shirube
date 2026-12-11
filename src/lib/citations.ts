import type { PaperReference } from '@/types/shirube';
import { makeId } from './tree';

/**
 * Extracts a normalized arXiv ID from a raw ID, `arXiv:...`, abs URL, or pdf URL.
 * Supports modern (`YYMM.NNNNN[vN]`) and legacy (`hep-th/9901001`) IDs.
 */
export function extractArxivId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match arxiv.org/abs/<id> or arxiv.org/pdf/<id>(.pdf)
  const urlMatch = trimmed.match(
    /arxiv\.org\/(?:abs|pdf)\/([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?/i
  );
  if (urlMatch) return urlMatch[1];

  // Match arXiv:<id> or bare <id>
  const bareMatch = trimmed.match(
    /^(?:arXiv:)?([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$/i
  );
  if (bareMatch) return bareMatch[1];

  return null;
}

export function buildCiteKey(authors: string[], year: string, title: string): string {
  const firstAuthor = (authors[0] || 'paper').trim();
  const surname = firstAuthor.includes(',')
    ? firstAuthor.split(',')[0].trim()
    : firstAuthor.split(/\s+/).pop() || 'paper';
  const cleanSurname = surname
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'ref';
  const cleanYear = (year || '').replace(/[^0-9]/g, '').slice(0, 4) || 'nd';
  const stopWords = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'to', 'and', 'with', 'via']);
  const titleWord =
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .find((w) => w.length >= 3 && !stopWords.has(w)) || 'paper';
  return `${cleanSurname}${cleanYear}${titleWord}`;
}

export function serializeReferenceToBibtex(ref: PaperReference): string {
  if (ref.bibtex && ref.bibtex.trim().startsWith('@')) {
    return ref.bibtex.trim();
  }
  const entryType = ref.venue && !/arxiv/i.test(ref.venue) ? 'inproceedings' : 'misc';
  const fields: string[] = [];
  fields.push(`  title = {${ref.title}}`);
  if (ref.authors.length > 0) {
    fields.push(`  author = {${ref.authors.join(' and ')}}`);
  }
  if (ref.year) fields.push(`  year = {${ref.year}}`);
  if (ref.venue) {
    fields.push(
      entryType === 'inproceedings'
        ? `  booktitle = {${ref.venue}}`
        : `  howpublished = {${ref.venue}}`
    );
  }
  if (ref.arxivId) {
    fields.push(`  eprint = {${ref.arxivId}}`);
    fields.push(`  archivePrefix = {arXiv}`);
  }
  if (ref.doi) fields.push(`  doi = {${ref.doi}}`);
  if (ref.url) fields.push(`  url = {${ref.url}}`);

  return `@${entryType}{${ref.citeKey},\n${fields.join(',\n')}\n}`;
}

export function serializeReferencesToBibtex(refs: PaperReference[]): string {
  return refs.map((r) => serializeReferenceToBibtex(r)).join('\n\n') + (refs.length > 0 ? '\n' : '');
}

function cleanBibValue(raw: string): string {
  return raw
    .trim()
    .replace(/^[{"\s]+|[}"\s]+$/g, '')
    .replace(/\{([^{}]*)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pure-client BibTeX parser supporting one or more `@type{citekey, ...}` entries.
 */
export function parseBibtexEntries(bibtexSource: string): PaperReference[] {
  const results: PaperReference[] = [];
  const src = bibtexSource.trim();
  if (!src) return results;

  let pos = 0;
  while (pos < src.length) {
    const atIdx = src.indexOf('@', pos);
    if (atIdx === -1) break;
    const openBrace = src.indexOf('{', atIdx);
    if (openBrace === -1) break;

    // Walk balanced braces to find end of this entry
    let depth = 0;
    let endIdx = openBrace;
    for (let i = openBrace; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (depth !== 0) break;

    const rawEntry = src.slice(atIdx, endIdx + 1);
    const inner = src.slice(openBrace + 1, endIdx);
    pos = endIdx + 1;

    const commaIdx = inner.indexOf(',');
    if (commaIdx === -1) continue;
    const citeKey = inner.slice(0, commaIdx).trim();
    const fieldsStr = inner.slice(commaIdx + 1);

    const fields: Record<string, string> = {};
    let fPos = 0;
    while (fPos < fieldsStr.length) {
      while (fPos < fieldsStr.length && /[\s,]/.test(fieldsStr[fPos])) fPos++;
      if (fPos >= fieldsStr.length) break;

      const eqIdx = fieldsStr.indexOf('=', fPos);
      if (eqIdx === -1) break;
      const key = fieldsStr.slice(fPos, eqIdx).trim().toLowerCase();
      let vPos = eqIdx + 1;
      while (vPos < fieldsStr.length && /\s/.test(fieldsStr[vPos])) vPos++;

      let val = '';
      if (fieldsStr[vPos] === '{') {
        let bDepth = 0;
        const start = vPos;
        while (vPos < fieldsStr.length) {
          if (fieldsStr[vPos] === '{') bDepth++;
          else if (fieldsStr[vPos] === '}') {
            bDepth--;
            if (bDepth === 0) {
              vPos++;
              break;
            }
          }
          vPos++;
        }
        val = fieldsStr.slice(start, vPos);
      } else if (fieldsStr[vPos] === '"') {
        const start = vPos;
        vPos++;
        while (vPos < fieldsStr.length) {
          if (fieldsStr[vPos] === '"' && fieldsStr[vPos - 1] !== '\\') {
            vPos++;
            break;
          }
          vPos++;
        }
        val = fieldsStr.slice(start, vPos);
      } else {
        const nextComma = fieldsStr.indexOf(',', vPos);
        const end = nextComma === -1 ? fieldsStr.length : nextComma;
        val = fieldsStr.slice(vPos, end);
        vPos = end;
      }

      if (key) {
        fields[key] = cleanBibValue(val);
      }
      fPos = vPos;
    }

    const title = fields.title || citeKey || 'Untitled Paper';
    const authors = fields.author
      ? fields.author
          .split(/\s+and\s+/i)
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    const year = fields.year || '';
    const venue = fields.booktitle || fields.journal || fields.howpublished || fields.publisher || '';
    const arxivId =
      extractArxivId(fields.eprint || '') ||
      extractArxivId(fields.url || '') ||
      undefined;
    const url =
      fields.url ||
      (arxivId ? `https://arxiv.org/abs/${arxivId}` : undefined) ||
      (fields.doi ? `https://doi.org/${fields.doi}` : undefined);
    const pdfUrl = arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : undefined;

    results.push({
      id: makeId('ref'),
      citeKey: citeKey || buildCiteKey(authors, year, title),
      title,
      authors,
      year,
      venue: venue || undefined,
      arxivId,
      doi: fields.doi || undefined,
      url,
      pdfUrl,
      abstract: fields.abstract || undefined,
      bibtex: rawEntry,
      addedAt: new Date().toISOString(),
    });
  }

  return results;
}

function parseArxivAtomXml(xmlText: string, arxivId: string): PaperReference | null {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const entry = xmlDoc.querySelector('entry');
  if (!entry) return null;

  const rawTitle = entry.querySelector('title')?.textContent ?? '';
  const title = rawTitle.replace(/\s+/g, ' ').trim();
  if (!title || /^Error$/i.test(title)) return null;

  const authors = Array.from(entry.querySelectorAll('author > name'))
    .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const published = entry.querySelector('published')?.textContent ?? '';
  const year = published.slice(0, 4);
  const abstract = (entry.querySelector('summary')?.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const doi = entry.querySelector('doi')?.textContent?.trim() || undefined;
  const journalRef = entry.querySelector('journal_ref')?.textContent?.trim() || undefined;

  const citeKey = buildCiteKey(authors, year, title);
  const ref: PaperReference = {
    id: makeId('ref'),
    citeKey,
    title,
    authors,
    year,
    venue: journalRef || `arXiv:${arxivId}`,
    arxivId,
    doi,
    url: `https://arxiv.org/abs/${arxivId}`,
    pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
    abstract: abstract || undefined,
    bibtex: '',
    addedAt: new Date().toISOString(),
  };
  ref.bibtex = serializeReferenceToBibtex(ref);
  return ref;
}

function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined
): string | undefined {
  if (!invertedIndex || typeof invertedIndex !== 'object') return undefined;
  const pairs: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      pairs.push([pos, word]);
    }
  }
  if (pairs.length === 0) return undefined;
  pairs.sort((a, b) => a[0] - b[0]);
  return pairs.map((p) => p[1]).join(' ').trim();
}

/**
 * Fetches paper metadata for an arXiv ID/URL using a CORS-safe cascade:
 * 1. Local Shirube Bridge (`/api/arxiv?id=...`) when available (official arXiv Atom XML, 0 CORS)
 * 2. OpenAlex API (CORS `*`, works on static Web deployments like Cloudflare Pages)
 * 3. Semantic Scholar Graph API (CORS `*`, secondary Web fallback)
 */
export async function fetchArxivReference(
  input: string,
  options?: { bridgeUrl?: string }
): Promise<PaperReference> {
  const arxivId = extractArxivId(input);
  if (!arxivId) {
    throw new Error(
      '有効な arXiv ID または URL（例: 1706.03762 / https://arxiv.org/abs/...）を入力してください。'
    );
  }

  // 1. Try local bridge proxy first (fast & official arXiv XML without browser CORS block)
  const bridgeBase = (options?.bridgeUrl || 'http://localhost:3001').replace(/\/+$/, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `${bridgeBase}/api/arxiv?id=${encodeURIComponent(arxivId)}`,
        { signal: controller.signal }
      );
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; xml?: string };
        if (data.ok && data.xml) {
          const parsed = parseArxivAtomXml(data.xml, arxivId);
          if (parsed) return parsed;
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Bridge not running or unreachable -> continue to CORS-enabled public APIs
  }

  // 2. Try OpenAlex API (CORS-enabled, works directly from static Web builds)
  try {
    const oaRes = await fetch(
      `https://api.openalex.org/works/https://doi.org/10.48550/arXiv.${encodeURIComponent(arxivId)}`
    );
    if (oaRes.ok) {
      const data = (await oaRes.json()) as {
        title?: string;
        publication_year?: number;
        authorships?: Array<{ author?: { display_name?: string } }>;
        primary_location?: { source?: { display_name?: string } };
        abstract_inverted_index?: Record<string, number[]>;
        doi?: string;
      };
      if (data.title) {
        const title = data.title.replace(/\s+/g, ' ').trim();
        const authors = (data.authorships ?? [])
          .map((a) => a.author?.display_name?.trim() || '')
          .filter(Boolean);
        const year = data.publication_year ? String(data.publication_year) : '';
        const venue = data.primary_location?.source?.display_name || `arXiv:${arxivId}`;
        const doi = data.doi ? data.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined;
        const abstract = reconstructOpenAlexAbstract(data.abstract_inverted_index);
        const ref: PaperReference = {
          id: makeId('ref'),
          citeKey: buildCiteKey(authors, year, title),
          title,
          authors,
          year,
          venue,
          arxivId,
          doi,
          url: `https://arxiv.org/abs/${arxivId}`,
          pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
          abstract,
          bibtex: '',
          addedAt: new Date().toISOString(),
        };
        ref.bibtex = serializeReferenceToBibtex(ref);
        return ref;
      }
    }
  } catch {
    // Fallback to Semantic Scholar
  }

  // 3. Try Semantic Scholar Graph API (CORS-enabled)
  try {
    const s2Res = await fetch(
      `https://api.semanticscholar.org/graph/v1/paper/ARXIV:${encodeURIComponent(
        arxivId
      )}?fields=title,authors,year,venue,abstract,externalIds`
    );
    if (s2Res.ok) {
      const data = (await s2Res.json()) as {
        title?: string;
        year?: number;
        venue?: string;
        abstract?: string;
        authors?: Array<{ name?: string }>;
        externalIds?: { DOI?: string };
      };
      if (data.title) {
        const title = data.title.replace(/\s+/g, ' ').trim();
        const authors = (data.authors ?? [])
          .map((a) => a.name?.trim() || '')
          .filter(Boolean);
        const year = data.year ? String(data.year) : '';
        const ref: PaperReference = {
          id: makeId('ref'),
          citeKey: buildCiteKey(authors, year, title),
          title,
          authors,
          year,
          venue: data.venue || `arXiv:${arxivId}`,
          arxivId,
          doi: data.externalIds?.DOI,
          url: `https://arxiv.org/abs/${arxivId}`,
          pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
          abstract: data.abstract?.trim() || undefined,
          bibtex: '',
          addedAt: new Date().toISOString(),
        };
        ref.bibtex = serializeReferenceToBibtex(ref);
        return ref;
      }
    }
  } catch {
    // Fall through to clean user-facing error
  }

  throw new Error(
    `arXiv:${arxivId} の書誌情報を取得できませんでした。ネットワーク接続を確認するか、「BibTeX 貼り付け」タブをご利用ください。`
  );
}

/**
 * Formats a short academic inline citation label, e.g. `Vaswani et al., 2017`.
 */
export function formatShortCitation(ref: PaperReference): string {
  const first = ref.authors[0] || ref.citeKey;
  const surname = first.includes(',')
    ? first.split(',')[0].trim()
    : first.split(/\s+/).pop() || first;
  const authorPart =
    ref.authors.length >= 3
      ? `${surname} et al.`
      : ref.authors.length === 2
        ? `${surname} & ${
            ref.authors[1].includes(',')
              ? ref.authors[1].split(',')[0].trim()
              : ref.authors[1].split(/\s+/).pop() || ref.authors[1]
          }`
        : surname;
  return ref.year ? `${authorPart}, ${ref.year}` : authorPart;
}

/**
 * Formats a clean Markdown bibliography bullet for insertion into notes.
 */
export function formatMarkdownBibliographyLine(ref: PaperReference): string {
  const authors =
    ref.authors.length > 3
      ? `${ref.authors[0]} et al.`
      : ref.authors.join(', ') || 'Unknown';
  const yearPart = ref.year ? ` (${ref.year})` : '';
  const venuePart = ref.venue ? ` *${ref.venue}*.` : '';
  const linkPart = ref.arxivId
    ? ` [arXiv:${ref.arxivId}](https://arxiv.org/abs/${ref.arxivId})`
    : ref.url
      ? ` [Link](${ref.url})`
      : '';
  return `- ${authors}${yearPart}. **${ref.title}**.${venuePart}${linkPart} (\`@${ref.citeKey}\`)`;
}

/**
 * Builds a structured Literature Note (Obsidian Citations-compatible YAML frontmatter + reading template).
 */
export function buildPaperReadingNote(ref: PaperReference): {
  title: string;
  content: string;
  extraFrontmatter: Record<string, unknown>;
} {
  const authorsStr = ref.authors.join(', ');
  const links: string[] = [];
  if (ref.arxivId) {
    links.push(`[arXiv:${ref.arxivId}](https://arxiv.org/abs/${ref.arxivId})`);
    links.push(`[PDF](https://arxiv.org/pdf/${ref.arxivId}.pdf)`);
  } else if (ref.url) {
    links.push(`[URL](${ref.url})`);
  }
  if (ref.doi) {
    links.push(`[DOI:${ref.doi}](https://doi.org/${ref.doi})`);
  }

  const content = [
    `> **${ref.title}**`,
    authorsStr ? `> ${authorsStr}${ref.year ? ` (${ref.year})` : ''}${ref.venue ? ` · ${ref.venue}` : ''}` : '',
    links.length > 0 ? `> ${links.join(' / ')}` : '',
    '',
    '### 1. 課題と主な貢献（Contribution）',
    '- ',
    '',
    '### 2. 手法・主要数式',
    '- ',
    '',
    '### 3. 実験結果・限界・自分の研究への示唆',
    '- ',
    ...(ref.abstract
      ? ['', '### Abstract（原文メモ）', `> ${ref.abstract}`]
      : []),
    '',
    '### BibTeX',
    '```bibtex',
    serializeReferenceToBibtex(ref),
    '```',
  ]
    .filter((l) => l !== undefined)
    .join('\n');

  const extraFrontmatter: Record<string, unknown> = {
    citekey: ref.citeKey,
    ...(ref.authors.length > 0 ? { authors: ref.authors } : {}),
    ...(ref.year ? { year: ref.year } : {}),
    ...(ref.venue ? { venue: ref.venue } : {}),
    ...(ref.arxivId ? { arxiv: ref.arxivId } : {}),
    ...(ref.doi ? { doi: ref.doi } : {}),
    ...(ref.url ? { url: ref.url } : {}),
    tags: ['paper'],
  };

  return {
    title: `${formatShortCitation(ref)}: ${ref.title.slice(0, 36)}`,
    content,
    extraFrontmatter,
  };
}
