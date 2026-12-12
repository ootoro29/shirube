export type PaperBlockKind =
  | 'paragraph'
  | 'equation'
  | 'theorem'
  | 'proof'
  | 'figure'
  | 'list';

export interface PaperTableData {
  headers: string[];
  rows: string[][];
}

export interface PaperParagraph {
  id: string;
  /** ブロック種別（既定: 'paragraph'） */
  kind?: PaperBlockKind;
  /** 定理名・式番号・図表ラベルなど（例: "Theorem 1", "(3)", "Figure 2"） */
  label?: string;
  /** 独立数式ブロックの LaTeX 本文（kind === 'equation' のとき） */
  mathLatex?: string;
  /** arXiv HTML の図画像 URL（絶対 URL 解決済み） */
  imageUrls?: string[];
  /** arXiv HTML の表データ（セル内 LaTeX 復元済み） */
  tableData?: PaperTableData;
  /** パラグラフライティングの第1文（その段落の主張・トピックセンテンス） */
  topicSentence: string;
  /** 第2文以降（根拠・導出・具体例・実験詳細） */
  supportingText: string;
  /** 段落の最終文（結論・実験結果のハイライト用。2文以上ある場合） */
  concludingSentence?: string;
  /** 段落全文（LaTeX 数式 $...$ 復元済み） */
  fullText: string;
}

export interface PaperSection {
  id: string;
  heading: string;
  /** 見出し階層: 1=section/appendix, 2=subsection, 3=subsubsection, 4=paragraph */
  level?: number;
  paragraphs: PaperParagraph[];
}

export interface StructuredPaper {
  title: string;
  sourceKind: 'arxiv-html' | 'pdf' | 'text';
  sourceUrl?: string;
  abstract?: PaperParagraph;
  sections: PaperSection[];
  rawMarkdown: string;
}

const ABBREVIATIONS = new Set([
  'e.g.',
  'i.e.',
  'et al.',
  'al.',
  'fig.',
  'figs.',
  'eq.',
  'eqs.',
  'sec.',
  'secs.',
  'tab.',
  'tabs.',
  'ref.',
  'refs.',
  'vs.',
  'etc.',
  'dr.',
  'prof.',
  'no.',
  'vol.',
  'pp.',
  'cf.',
  'approx.',
  'def.',
  'thm.',
  'prop.',
  'lem.',
  'cor.',
  'w.r.t.',
  'i.i.d.',
  's.t.',
  'a.e.',
  'a.s.',
  'resp.',
  'app.',
  'alg.',
]);

/**
 * Splits an academic paragraph into an array of sentences, respecting Japanese punctuation,
 * English periods (avoiding abbreviations like `e.g.`, `et al.`, `N.V.S.`, `Fig.`, decimals,
 * lowercase continuations, and `$...$` math spans).
 */
export function splitIntoSentences(rawParagraph: string): string[] {
  const text = rawParagraph.replace(/\s+/g, ' ').trim();
  if (!text) return [];

  const sentences: string[] = [];
  let start = 0;
  let inMath = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '$' && (i === 0 || text[i - 1] !== '\\')) {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;

    // Japanese sentence terminator
    if (ch === '。' || ch === '！' || ch === '？') {
      const seg = text.slice(start, i + 1).trim();
      if (seg) sentences.push(seg);
      start = i + 1;
      continue;
    }

    // English sentence terminator: `.`, `!`, `?` followed by whitespace or end
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = text[i + 1];
      if (!next) {
        const seg = text.slice(start).trim();
        if (seg) sentences.push(seg);
        start = text.length;
        break;
      }
      if (!/\s/.test(next)) continue;

      const rest = text.slice(i + 1).trim();
      if (/^[a-z]/.test(rest)) {
        continue;
      }

      if (ch === '.') {
        if (i > 0 && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1] || '')) {
          continue;
        }
        const before = text.slice(Math.max(0, i - 16), i + 1).toLowerCase();
        const tokens = before.split(/\s+/);
        const lastWord = (tokens[tokens.length - 1] || '').replace(/^[(["']+/, '');
        const lastTwoWords = tokens.slice(-2).join(' ').replace(/^[(["']+/, '');
        if (
          ABBREVIATIONS.has(lastWord) ||
          ABBREVIATIONS.has(lastTwoWords) ||
          /^[a-z]\.$/.test(lastWord) ||
          /(?:[a-z]\.){2,}$/.test(lastWord)
        ) {
          continue;
        }
      }

      const candidate = text.slice(start, i + 1).trim();
      // For the very first sentence, skip ultra-short transitional openers (< 28 chars)
      if (sentences.length === 0 && candidate.length < 28) {
        continue;
      }
      if (candidate) {
        sentences.push(candidate);
        start = i + 1;
      }
    }
  }

  if (start < text.length) {
    const tail = text.slice(start).trim();
    if (tail) sentences.push(tail);
  }

  return sentences.length > 0 ? sentences : [text];
}

/**
 * Splits an academic paragraph into its Topic Sentence (1st sentence), Supporting Sentences,
 * and Concluding Sentence (last sentence when 2+ sentences exist).
 */
export function splitParagraphWriting(rawParagraph: string): {
  topicSentence: string;
  supportingText: string;
  concludingSentence?: string;
} {
  const sentences = splitIntoSentences(rawParagraph);
  if (sentences.length === 0) {
    return { topicSentence: '', supportingText: '' };
  }
  const topicSentence = sentences[0];
  const rest = sentences.slice(1);
  const supportingText = rest.join(' ');
  const concludingSentence = rest.length >= 1 ? rest[rest.length - 1] : undefined;
  return { topicSentence, supportingText, concludingSentence };
}

/**
 * Infers a concise Japanese academic section role badge from an English/Japanese heading.
 */
export function inferSectionRoleJa(heading: string): string | null {
  const h = heading.toLowerCase();
  if (/abstract|概要/.test(h)) return '概要';
  if (/intro|導入|はじめに/.test(h)) return '導入';
  if (/related|background|preliminar|背景|関連/.test(h)) return '背景';
  if (/method|approach|model|architect|formulat|algorithm|pursuit|learning|手法|提案|モデル/.test(h)) return '手法';
  if (/experiment|eval|result|benchmark|training|setup|ablation|実験|評価|結果/.test(h)) return '実験';
  if (/discuss|analysis|insight|lesson|考察|分析/.test(h)) return '考察';
  if (/conclu|limit|future|まとめ|結論/.test(h)) return '結論';
  if (/appendix|付録/.test(h)) return '付録';
  return null;
}

export function formatTableToMarkdown(table: PaperTableData): string {
  const cols = Math.max(
    table.headers.length,
    ...table.rows.map((r) => r.length),
    1
  );
  const esc = (cell: string) => cell.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
  const headerRow = Array.from({ length: cols }, (_, i) => esc(table.headers[i] || `Col ${i + 1}`));
  const sepRow = Array.from({ length: cols }, () => '---');
  const lines = [
    `| ${headerRow.join(' | ')} |`,
    `| ${sepRow.join(' | ')} |`,
  ];
  for (const row of table.rows) {
    const cells = Array.from({ length: cols }, (_, i) => esc(row[i] || ''));
    lines.push(`| ${cells.join(' | ')} |`);
  }
  return lines.join('\n');
}

/**
 * Converts a StructuredPaper into a clean Markdown representation compatible with
 * Shirube's mechanical memo-to-structure converter (`# Section` / `## Topic Sentence` / `$$ ... $$` / `### Supporting`).
 */
export function buildPaperMarkdown(
  title: string,
  sections: PaperSection[],
  options?: { skeletonOnly?: boolean }
): string {
  const lines: string[] = [];
  if (title.trim()) {
    lines.push(`# ${title.trim()}`);
    lines.push('');
  }
  for (const sec of sections) {
    lines.push(`# ${sec.heading}`);
    lines.push('');
    for (const p of sec.paragraphs) {
      if (p.kind === 'equation' && p.mathLatex) {
        lines.push('$$');
        lines.push(p.mathLatex);
        lines.push('$$');
        lines.push('');
        continue;
      }
      if (p.kind === 'proof' && options?.skeletonOnly) {
        continue;
      }
      if (p.kind === 'figure') {
        if (!options?.skeletonOnly) {
          lines.push(`> ${p.label ? `**${p.label}**: ` : ''}${p.fullText}`);
          lines.push('');
        }
        continue;
      }
      if (!p.topicSentence.trim()) continue;
      const prefix = p.label ? `[${p.label}] ` : '';
      lines.push(`## ${prefix}${p.topicSentence}`);
      if (!options?.skeletonOnly && p.supportingText.trim()) {
        lines.push('');
        lines.push('### 原文・根拠');
        lines.push(p.supportingText);
      }
      lines.push('');
    }
  }
  return lines.join('\n').trim();
}

/**
 * Formats a single block/paragraph from the structural reader into Shirube's memo syntax.
 */
export function formatParagraphForMemo(
  paragraph: PaperParagraph,
  includeSupporting = true,
  options?: { bilingualTemplate?: boolean }
): string {
  if (paragraph.kind === 'equation' && paragraph.mathLatex) {
    return ['$$', paragraph.mathLatex, '$$'].join('\n');
  }
  if (paragraph.kind === 'figure') {
    const parts: string[] = [];
    const label = paragraph.label || 'Figure';
    if (paragraph.imageUrls && paragraph.imageUrls.length > 0) {
      for (const imgUrl of paragraph.imageUrls) {
        parts.push(`![${label}](${imgUrl})`);
      }
    }
    if (paragraph.tableData) {
      parts.push(formatTableToMarkdown(paragraph.tableData));
    }
    if (paragraph.fullText.trim()) {
      parts.push(`> **${label}**: ${paragraph.fullText}`);
    }
    return parts.join('\n\n');
  }
  if (paragraph.kind === 'proof') {
    const lines = [`### ${paragraph.label || '証明（Proof）'}`];
    lines.push(paragraph.fullText);
    return lines.join('\n');
  }

  const prefix = paragraph.label ? `[${paragraph.label}] ` : '';
  const cleanSnippet = paragraph.topicSentence
    .replace(/\$[^$]+\$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 22);
  const lines = [`## ${prefix}${paragraph.topicSentence}`];
  if (options?.bilingualTemplate) {
    const jaHeading = paragraph.label
      ? `和訳メモ: ${paragraph.label}`
      : cleanSnippet
        ? `和訳メモ: ${cleanSnippet}${paragraph.topicSentence.length > 22 ? '…' : ''}`
        : '和訳メモ';
    lines.push('');
    lines.push(`### ${jaHeading}`);
    lines.push('- 要点（日本語）: ');
    lines.push(`> [EN Topic] ${paragraph.topicSentence}`);
    const normTopic = paragraph.topicSentence.trim();
    const normConclusion = (paragraph.concludingSentence || '').trim();
    const normSupport = paragraph.supportingText.trim();
    if (normConclusion && normConclusion !== normTopic) {
      lines.push(`> [EN Conclusion] ${normConclusion}`);
    }
    if (includeSupporting && normSupport && normSupport !== normConclusion && normSupport !== normTopic) {
      lines.push('');
      lines.push(`> [EN Supporting] ${normSupport}`);
    }
    return lines.join('\n');
  }

  if (includeSupporting && paragraph.supportingText.trim()) {
    const noteHeading = paragraph.label
      ? `原文メモ: ${paragraph.label}`
      : cleanSnippet
        ? `原文メモ: ${cleanSnippet}${paragraph.topicSentence.length > 22 ? '…' : ''}`
        : '根拠・原文メモ';
    lines.push('');
    lines.push(`### ${noteHeading}`);
    lines.push(`> ${paragraph.supportingText}`);
  }
  return lines.join('\n');
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes LaTeXML-generated LaTeX quirks so KaTeX renders them cleanly without errors.
 */
export function sanitizeLatexForKatex(latex: string): string {
  return latex
    .replace(/\\begin\{array\}\[\]/g, '\\begin{array}')
    .replace(/\\begin\{tabular\}\[\]/g, '\\begin{array}')
    .replace(/\\end\{tabular\}/g, '\\end{array}')
    .trim();
}

function extractInlineTextWithMath(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  for (const m of Array.from(clone.querySelectorAll('math'))) {
    const alt = sanitizeLatexForKatex(normalizeWhitespace(m.getAttribute('alttext') || ''));
    const replacement = clone.ownerDocument.createTextNode(
      alt ? `$${alt}$` : m.textContent || ''
    );
    m.replaceWith(replacement);
  }
  return normalizeWhitespace(clone.textContent || '');
}

function extractDisplayEquation(el: Element): { latex: string; label?: string } | null {
  const tagEl = el.querySelector('.ltx_tag_equation, .ltx_tag_equationgroup, .ltx_tag');
  const label = tagEl ? normalizeWhitespace(tagEl.textContent || '') : undefined;

  const mathEls = Array.from(el.querySelectorAll('math'));
  const parts = mathEls
    .map((m) => sanitizeLatexForKatex(normalizeWhitespace(m.getAttribute('alttext') || '')))
    .filter(Boolean);

  if (parts.length === 0) return null;
  const latex =
    parts.length === 1
      ? parts[0]
      : parts.join(' \\\\\n');
  return { latex, label: label || undefined };
}

function resolveFigureImageUrls(el: Element, sourceUrl?: string): string[] {
  const baseElHref = el.ownerDocument.querySelector('base')?.getAttribute('href')?.trim() || '';
  const urls: string[] = [];
  for (const img of Array.from(el.querySelectorAll('img'))) {
    const rawSrc = (img.getAttribute('src') || '').trim();
    if (!rawSrc || (rawSrc.startsWith('data:image/svg+xml') && rawSrc.length < 100)) continue;
    try {
      let resolved = rawSrc;
      if (sourceUrl) {
        if (baseElHref) {
          const resolvedBase = new URL(baseElHref, sourceUrl).href;
          resolved = new URL(rawSrc, resolvedBase).href;
        } else if (/^\d{4}\.\d{4,5}(?:v\d+)?\//.test(rawSrc)) {
          // arXiv HTML image paths often start with `<arxivId>vN/Figures/...` relative to `/html/`
          resolved = new URL(rawSrc, sourceUrl).href;
        } else {
          const dirBase = sourceUrl.endsWith('/') ? sourceUrl : `${sourceUrl}/`;
          resolved = new URL(rawSrc, dirBase).href;
        }
      }
      if (/^https?:\/\/|^data:image\//i.test(resolved) && !urls.includes(resolved)) {
        urls.push(resolved);
      }
    } catch {
      // ignore invalid URL
    }
  }
  return urls.slice(0, 4);
}

function extractFigureTableData(el: Element): PaperTableData | undefined {
  const tableEl = el.querySelector('table.ltx_tabular, table:not(.ltx_eqn_table):not(.ltx_equation):not(.ltx_equationgroup)');
  if (!tableEl) return undefined;

  const trList = Array.from(tableEl.querySelectorAll('tr'));
  if (trList.length === 0) return undefined;

  const parsedRows: string[][] = [];
  for (const tr of trList.slice(0, 24)) {
    const cells = Array.from(tr.children)
      .filter((c) => c.tagName === 'TD' || c.tagName === 'TH')
      .slice(0, 14)
      .map((cell) => extractInlineTextWithMath(cell));
    if (cells.some((c) => c.length > 0)) {
      parsedRows.push(cells);
    }
  }
  if (parsedRows.length === 0) return undefined;

  const headers = parsedRows[0];
  const rows = parsedRows.slice(1);
  return { headers, rows };
}

function formatSectionHeading(rawHeading: string): string {
  // Normalize LaTeXML appendix tags like "-A Properties..." -> "Appendix A Properties..."
  return rawHeading.replace(/^-([A-Z]\d*)\s+/, 'Appendix $1 ').trim();
}

function sectionLevelFromElement(el: Element): number {
  const cls = el.classList;
  if (cls.contains('ltx_subsubsection')) return 3;
  if (cls.contains('ltx_subsection')) return 2;
  return 1;
}

const SECTION_SELECTOR =
  'section.ltx_section, section.ltx_subsection, section.ltx_subsubsection, section.ltx_appendix, article > section';

/**
 * Parses LaTeXML HTML (from `arxiv.org/html/...` or `ar5iv.labs.arxiv.org/html/...`)
 * in the browser into a StructuredPaper, preserving subsections/subsubsections/paragraphs,
 * display equations (`$$...$$`), theorems/definitions/lemmas/proofs, lists, and figure captions.
 */
export function parseArxivHtmlToStructuredPaper(
  htmlString: string,
  fallbackTitle: string,
  sourceUrl?: string
): StructuredPaper {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');

  // Remove footnotes/scripts/nav/bibliography noise
  for (const noise of Array.from(
    doc.querySelectorAll(
      'script, style, nav, .ltx_page_navbar, .ltx_bibliography, .ltx_role_footnote, .ltx_note_outer'
    )
  )) {
    noise.remove();
  }

  const titleEl = doc.querySelector('h1.ltx_title_document, h1.ltx_title, h1');
  const title =
    (titleEl ? extractInlineTextWithMath(titleEl) : '') || fallbackTitle;

  const abstractEl = doc.querySelector('.ltx_abstract p, .ltx_abstract');
  let abstract: PaperParagraph | undefined;
  if (abstractEl) {
    const absText = extractInlineTextWithMath(abstractEl)
      .replace(/^Abstract\.?\s*/i, '')
      .trim();
    if (absText) {
      const split = splitParagraphWriting(absText);
      abstract = {
        id: 'abs',
        kind: 'paragraph',
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        concludingSentence: split.concludingSentence,
        fullText: absText,
      };
    }
  }

  const sections: PaperSection[] = [];
  const sectionEls = Array.from(doc.querySelectorAll(SECTION_SELECTOR));
  const seenSections = new Set<Element>();

  let secIdx = 0;

  for (const secEl of sectionEls) {
    if (seenSections.has(secEl)) continue;
    seenSections.add(secEl);

    const headingEl = Array.from(secEl.children).find(
      (child) =>
        /^H[2-6]$/.test(child.tagName) || child.classList.contains('ltx_title')
    );
    const heading = headingEl
      ? formatSectionHeading(extractInlineTextWithMath(headingEl))
      : '';
    if (!heading || /^references?$/i.test(heading)) continue;

    const level = sectionLevelFromElement(secEl);
    const blocks: PaperParagraph[] = [];
    let pIdx = 0;

    const pushParagraphText = (
      full: string,
      kind: PaperBlockKind = 'paragraph',
      label?: string
    ) => {
      if (full.length < 18 && kind === 'paragraph') return;
      if (!full) return;
      const split = splitParagraphWriting(full);
      blocks.push({
        id: `s${secIdx}-p${pIdx++}`,
        kind,
        label,
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        concludingSentence: split.concludingSentence,
        fullText: full,
      });
    };

    const collectDirectContent = (container: Element, inheritedLabel?: string) => {
      for (const child of Array.from(container.children)) {
        // Absorb LaTeX `\paragraph{...}` (`section.ltx_paragraph`) into its parent section
        // as labeled paragraph cards so parent sections like "3.1 Encoder and Decoder Stacks" stay intact!
        if (child.tagName === 'SECTION') {
          if (child.classList.contains('ltx_paragraph')) {
            const pTitleEl = Array.from(child.children).find(
              (c) => /^H[2-6]$/.test(c.tagName) || c.classList.contains('ltx_title')
            );
            const pLabel = pTitleEl
              ? extractInlineTextWithMath(pTitleEl).replace(/[:.]+$/, '').trim()
              : undefined;
            collectDirectContent(child, pLabel);
          }
          continue;
        }
        if (/^H[1-6]$/.test(child.tagName) || child.classList.contains('ltx_title')) {
          continue;
        }

        // Display equations
        if (
          child.classList.contains('ltx_equation') ||
          child.classList.contains('ltx_equationgroup') ||
          child.classList.contains('ltx_eqn_table')
        ) {
          const eq = extractDisplayEquation(child);
          if (eq) {
            blocks.push({
              id: `s${secIdx}-p${pIdx++}`,
              kind: 'equation',
              label: eq.label,
              mathLatex: eq.latex,
              topicSentence: `$${eq.latex}$`,
              supportingText: '',
              fullText: `$$${eq.latex}$$`,
            });
          }
          continue;
        }

        // Theorem / Definition / Lemma / Proposition / Corollary
        if (child.classList.contains('ltx_theorem')) {
          const thmTitleEl = child.querySelector('.ltx_title_theorem, h6, h5');
          const label = thmTitleEl
            ? extractInlineTextWithMath(thmTitleEl).replace(/\.$/, '')
            : 'Theorem';
          const bodyClone = child.cloneNode(true) as Element;
          bodyClone
            .querySelectorAll('.ltx_title_theorem, h6, h5')
            .forEach((n) => n.remove());
          const bodyText = extractInlineTextWithMath(bodyClone);
          if (bodyText) {
            pushParagraphText(bodyText, 'theorem', label);
          }
          continue;
        }

        // Proof block
        if (child.classList.contains('ltx_proof')) {
          const proofTitleEl = child.querySelector('.ltx_title_proof, h6');
          const label = proofTitleEl
            ? extractInlineTextWithMath(proofTitleEl).replace(/\.$/, '')
            : 'Proof';
          const bodyClone = child.cloneNode(true) as Element;
          bodyClone
            .querySelectorAll('.ltx_title_proof, h6')
            .forEach((n) => n.remove());
          const bodyText = extractInlineTextWithMath(bodyClone);
          if (bodyText) {
            pushParagraphText(bodyText, 'proof', label);
          }
          continue;
        }

        // Figure / Table (inline images, structured tables, and captions)
        if (
          child.tagName === 'FIGURE' ||
          child.classList.contains('ltx_figure') ||
          child.classList.contains('ltx_table')
        ) {
          const captionEl = child.querySelector('figcaption, .ltx_caption');
          const capText = captionEl ? extractInlineTextWithMath(captionEl) : '';
          const imageUrls = resolveFigureImageUrls(child, sourceUrl);
          const tableData = extractFigureTableData(child);

          if (capText.length >= 8 || imageUrls.length > 0 || tableData) {
            const tagMatch = capText.match(/^(Figure|Fig\.|Table|Algorithm)\s*\d+[a-z]?[:.]?\s*/i);
            const label = tagMatch
              ? tagMatch[0].replace(/[:.\s]+$/, '')
              : child.classList.contains('ltx_table') || tableData
                ? 'Table'
                : 'Figure';
            const cleanCap = tagMatch ? capText.slice(tagMatch[0].length).trim() : capText;
            const split = splitParagraphWriting(cleanCap || label);
            blocks.push({
              id: `s${secIdx}-p${pIdx++}`,
              kind: 'figure',
              label,
              ...(imageUrls.length > 0 ? { imageUrls } : {}),
              ...(tableData ? { tableData } : {}),
              topicSentence: split.topicSentence,
              supportingText: split.supportingText,
              concludingSentence: split.concludingSentence,
              fullText: cleanCap || label,
            });
          }
          continue;
        }

        // Unordered / Ordered lists
        if (
          child.tagName === 'UL' ||
          child.tagName === 'OL' ||
          child.classList.contains('ltx_itemize') ||
          child.classList.contains('ltx_enumerate')
        ) {
          const items = Array.from(child.querySelectorAll(':scope > li'))
            .map((li) => extractInlineTextWithMath(li))
            .filter((t) => t.length >= 8);
          if (items.length > 0) {
            const full = items.map((item) => `• ${item}`).join(' ');
            blocks.push({
              id: `s${secIdx}-p${pIdx++}`,
              kind: 'list',
              label: `${items.length} 項目`,
              topicSentence: items[0],
              supportingText: items.slice(1).map((it) => `• ${it}`).join(' / '),
              fullText: full,
            });
          }
          continue;
        }

        // Wrapper divs like .ltx_para, .ltx_logical-block, .ltx_inline-logical-block
        if (
          child.classList.contains('ltx_para') ||
          child.classList.contains('ltx_logical-block') ||
          child.tagName === 'DIV'
        ) {
          collectDirectContent(child, inheritedLabel);
          continue;
        }

        // Standard paragraph <p>
        if (child.tagName === 'P') {
          const full = extractInlineTextWithMath(child);
          pushParagraphText(full, 'paragraph', inheritedLabel);
        }
      }
    };

    collectDirectContent(secEl);

    if (blocks.length > 0) {
      sections.push({
        id: `sec-${secIdx++}`,
        heading,
        level,
        paragraphs: blocks,
      });
    }
  }

  // Fallback if the HTML did not use .ltx_section structure
  if (sections.length === 0) {
    const fallbackParas: PaperParagraph[] = [];
    let pIdx = 0;
    for (const pEl of Array.from(doc.querySelectorAll('article p, main p, p'))) {
      const full = extractInlineTextWithMath(pEl);
      if (full.length < 30) continue;
      const split = splitParagraphWriting(full);
      fallbackParas.push({
        id: `fb-p${pIdx++}`,
        kind: 'paragraph',
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        fullText: full,
      });
    }
    if (fallbackParas.length > 0) {
      sections.push({
        id: 'sec-0',
        heading: '本文',
        level: 1,
        paragraphs: fallbackParas.slice(0, 80),
      });
    }
  }

  return {
    title,
    sourceKind: 'arxiv-html',
    sourceUrl,
    abstract,
    sections,
    rawMarkdown: buildPaperMarkdown(title, sections),
  };
}

/**
 * Parses extracted PDF text (or pasted plain text) into a Paragraph-Writing StructuredPaper.
 */
export function parsePlainTextToStructuredPaper(
  rawText: string,
  fallbackTitle: string,
  sourceKind: 'pdf' | 'text' = 'pdf'
): StructuredPaper {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/-\n([a-z])/g, '$1') // de-hyphenate wrapped English words
    .replace(/\f/g, '\n\n');

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((b) => b.length >= 4 && !/^\d+$/.test(b));

  const sections: PaperSection[] = [];
  let currentSec: PaperSection = {
    id: 'sec-0',
    heading: '概要・導入',
    level: 1,
    paragraphs: [],
  };
  let secIdx = 1;
  let pIdx = 0;

  const isSectionHeading = (block: string): boolean => {
    if (block.length > 80 || block.length < 3) return false;
    // Reject figure/axis labels or decimal numbers like "0.3 SparsedAutoEncoder..."
    if (/^0\.\d+/.test(block)) return false;
    if (/^(?:[1-9]\d?(?:\.\d+)*\.?\s+)[A-Z\u3040-\u9FFF]/.test(block)) {
      // Avoid matching long sentences starting with a number
      return !/[.,;]\s+[a-z]/.test(block) && block.split(/\s+/).length <= 12;
    }
    if (/^(?:[IVX]+\.\s+)[A-Z]/.test(block)) {
      return block.split(/\s+/).length <= 10;
    }
    if (
      /^(?:Abstract|Introduction|Related Work|Background|Preliminaries|Method|Methodology|Approach|Experiments?|Results?|Discussion|Conclusion|Conclusions|Limitations|Acknowledgments?|References)$/i.test(
        block
      )
    ) {
      return true;
    }
    if (/^#+\s+/.test(block)) return true;
    return false;
  };

  for (const block of blocks) {
    if (/^(?:[IVX\d.]+\s+)?References$/i.test(block)) break;
    if (isSectionHeading(block)) {
      if (currentSec.paragraphs.length > 0) {
        sections.push(currentSec);
      }
      const cleanHeading = block.replace(/^#+\s+/, '').trim();
      const depthMatch = cleanHeading.match(/^(\d+(?:\.\d+)*)/);
      const level = depthMatch
        ? Math.min(3, depthMatch[1].split('.').length)
        : 1;
      currentSec = {
        id: `sec-${secIdx++}`,
        heading: cleanHeading,
        level,
        paragraphs: [],
      };
      continue;
    }
    if (block.length < 25) continue;
    const split = splitParagraphWriting(block);
    currentSec.paragraphs.push({
      id: `p-${pIdx++}`,
      kind: 'paragraph',
      topicSentence: split.topicSentence,
      supportingText: split.supportingText,
      concludingSentence: split.concludingSentence,
      fullText: block,
    });
  }

  if (currentSec.paragraphs.length > 0) {
    sections.push(currentSec);
  }

  return {
    title: fallbackTitle,
    sourceKind,
    sections,
    rawMarkdown: buildPaperMarkdown(fallbackTitle, sections),
  };
}

export function resolveArxivProxyCandidates(bridgeUrl = 'http://localhost:3001'): string[] {
  const candidates: string[] = [];
  const add = (url?: string | null) => {
    const clean = (url || '').trim().replace(/\/+$/, '');
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };
  add(bridgeUrl);
  const envProxy =
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_ARXIV_PROXY_URL : undefined;
  add(envProxy);
  if (typeof window !== 'undefined') {
    try {
      add(window.localStorage.getItem('shirube:arxivProxyUrl'));
    } catch {
      // ignore storage errors
    }
  }
  return candidates;
}

/**
 * Fetches arXiv semantic HTML via the local Shirube Bridge (`/api/arxiv-html?id=...`)
 * with automatic fallback to a configured Cloudflare Worker proxy (`NEXT_PUBLIC_ARXIV_PROXY_URL`),
 * then parses it into a Paragraph-Writing StructuredPaper.
 */
export async function fetchArxivStructuredPaper(
  arxivId: string,
  fallbackTitle: string,
  bridgeUrl = 'http://localhost:3001'
): Promise<StructuredPaper> {
  const endpoints = resolveArxivProxyCandidates(bridgeUrl);
  let lastError = '';

  for (const base of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(
        `${base}/api/arxiv-html?id=${encodeURIComponent(arxivId)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        html?: string;
        sourceUrl?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.html) {
        return parseArxivHtmlToStructuredPaper(data.html, fallbackTitle, data.sourceUrl);
      }
      if (data.error) lastError = data.error;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(
    lastError ||
      `arXiv:${arxivId} の HTML 版を取得できませんでした（ローカルブリッジ起動または Cloudflare Worker プロキシ設定、もしくは PDF 表示・テキスト貼り付けをご利用ください）。`
  );
}

/**
 * Converts a local PDF File (or remote PDF URL) into a Paragraph-Writing StructuredPaper
 * via the local Shirube Bridge (`/api/pdf-to-md` backed by `pdftotext`).
 */
export async function convertPdfToStructuredPaper(
  params: { file?: File; pdfUrl?: string; title: string },
  bridgeUrl = 'http://localhost:3001'
): Promise<StructuredPaper> {
  const cleanUrl = bridgeUrl.replace(/\/+$/, '');
  let body: Record<string, string>;

  if (params.file) {
    const buffer = await params.file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    body = {
      filename: params.file.name,
      pdfBase64: btoa(binary),
    };
  } else if (params.pdfUrl) {
    body = {
      pdfUrl: params.pdfUrl,
      filename: `${params.title}.pdf`,
    };
  } else {
    throw new Error('変換対象の PDF が指定されていません。');
  }

  const res = await fetch(`${cleanUrl}/api/pdf-to-md`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    text?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.text) {
    throw new Error(
      data.error ||
        'PDF からのテキスト抽出に失敗しました（ローカルブリッジが起動しているか確認してください）。'
    );
  }

  return parsePlainTextToStructuredPaper(data.text, params.title, 'pdf');
}
