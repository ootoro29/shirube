export type PaperBlockKind =
  | 'paragraph'
  | 'equation'
  | 'theorem'
  | 'proof'
  | 'figure'
  | 'list';

export interface PaperParagraph {
  id: string;
  /** ブロック種別（既定: 'paragraph'） */
  kind?: PaperBlockKind;
  /** 定理名・式番号・図表ラベルなど（例: "Theorem 1", "(3)", "Figure 2"） */
  label?: string;
  /** 独立数式ブロックの LaTeX 本文（kind === 'equation' のとき） */
  mathLatex?: string;
  /** パラグラフライティングの第1文（その段落の主張・トピックセンテンス） */
  topicSentence: string;
  /** 第2文以降（根拠・導出・具体例・実験詳細） */
  supportingText: string;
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
 * Splits an academic paragraph into its Topic Sentence (1st sentence) and Supporting Sentences,
 * respecting Japanese punctuation (`。`), English periods (avoiding abbreviations like `e.g.`,
 * `et al.`, `N.V.S.`, `Fig.`, decimal numbers, lowercase continuations, and `$...$` math spans).
 */
export function splitParagraphWriting(rawParagraph: string): {
  topicSentence: string;
  supportingText: string;
} {
  const text = rawParagraph.replace(/\s+/g, ' ').trim();
  if (!text) return { topicSentence: '', supportingText: '' };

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
      const topic = text.slice(0, i + 1).trim();
      const rest = text.slice(i + 1).trim();
      return { topicSentence: topic, supportingText: rest };
    }

    // English sentence terminator: `.`, `!`, `?` followed by whitespace
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = text[i + 1];
      if (!next) {
        return { topicSentence: text, supportingText: '' };
      }
      if (!/\s/.test(next)) continue;

      const rest = text.slice(i + 1).trim();
      // If the continuation starts with a lowercase letter (e.g. "N.V.S. property" or
      // "What ...? and how ...?"), it is almost certainly not a true sentence boundary.
      if (/^[a-z]/.test(rest)) {
        continue;
      }

      if (ch === '.') {
        // Ignore decimal numbers (e.g. 3.14)
        if (i > 0 && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1] || '')) {
          continue;
        }
        // Ignore common abbreviations and multi-dot acronyms (e.g., i.e., Fig., N.V.S., w.r.t.)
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

      const topic = text.slice(0, i + 1).trim();
      // Skip ultra-short transitional openers like "Consider Algorithm 1." (< 28 chars)
      // so the actual claim in the next sentence stays visible in Skeleton Mode.
      if (topic.length >= 28) {
        return { topicSentence: topic, supportingText: rest };
      }
    }
  }

  return { topicSentence: text, supportingText: '' };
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
  includeSupporting = true
): string {
  if (paragraph.kind === 'equation' && paragraph.mathLatex) {
    return ['$$', paragraph.mathLatex, '$$'].join('\n');
  }
  if (paragraph.kind === 'figure') {
    const prefix = paragraph.label ? `**${paragraph.label}**: ` : '';
    return `> ${prefix}${paragraph.fullText}`;
  }
  if (paragraph.kind === 'proof') {
    const lines = [`### ${paragraph.label || '証明（Proof）'}`];
    lines.push(paragraph.fullText);
    return lines.join('\n');
  }

  const prefix = paragraph.label ? `[${paragraph.label}] ` : '';
  const lines = [`## ${prefix}${paragraph.topicSentence}`];
  if (includeSupporting && paragraph.supportingText.trim()) {
    const cleanSnippet = paragraph.topicSentence
      .replace(/\$[^$]+\$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 24);
    const noteHeading = paragraph.label
      ? `原文メモ: ${paragraph.label}`
      : cleanSnippet
        ? `原文メモ: ${cleanSnippet}${paragraph.topicSentence.length > 24 ? '…' : ''}`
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

        // Figure / Table caption
        if (
          child.tagName === 'FIGURE' ||
          child.classList.contains('ltx_figure') ||
          child.classList.contains('ltx_table')
        ) {
          const captionEl = child.querySelector('figcaption, .ltx_caption');
          if (captionEl) {
            const capText = extractInlineTextWithMath(captionEl);
            if (capText.length >= 12) {
              const tagMatch = capText.match(/^(Figure|Fig\.|Table|Algorithm)\s*\d+[a-z]?[:.]?\s*/i);
              const label = tagMatch
                ? tagMatch[0].replace(/[:.\s]+$/, '')
                : child.classList.contains('ltx_table')
                  ? 'Table'
                  : 'Figure';
              const cleanCap = tagMatch ? capText.slice(tagMatch[0].length).trim() : capText;
              pushParagraphText(cleanCap || capText, 'figure', label);
            }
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

/**
 * Fetches arXiv semantic HTML via the local Shirube Bridge (`/api/arxiv-html?id=...`)
 * and parses it into a Paragraph-Writing StructuredPaper.
 */
export async function fetchArxivStructuredPaper(
  arxivId: string,
  fallbackTitle: string,
  bridgeUrl = 'http://localhost:3001'
): Promise<StructuredPaper> {
  const cleanUrl = bridgeUrl.replace(/\/+$/, '');
  const res = await fetch(
    `${cleanUrl}/api/arxiv-html?id=${encodeURIComponent(arxivId)}`
  );
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    html?: string;
    sourceUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.html) {
    throw new Error(
      data.error ||
        `arXiv:${arxivId} の HTML 版を取得できませんでした（古い論文や未対応論文の場合は PDF 表示またはテキスト貼り付けをご利用ください）。`
    );
  }
  return parseArxivHtmlToStructuredPaper(data.html, fallbackTitle, data.sourceUrl);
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
