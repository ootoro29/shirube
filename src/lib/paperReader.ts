export interface PaperParagraph {
  id: string;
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
  'fig.',
  'figs.',
  'eq.',
  'eqs.',
  'sec.',
  'secs.',
  'tab.',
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
]);

/**
 * Splits an academic paragraph into its Topic Sentence (1st sentence) and Supporting Sentences,
 * respecting Japanese punctuation (`。`), English periods (avoiding abbreviations like `e.g.`,
 * `et al.`, `Fig.`, decimal numbers, and `$...$` math spans).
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

    // English sentence terminator: `.`, `!`, `?` followed by whitespace + uppercase/quote/math/digit
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = text[i + 1];
      if (!next) {
        return { topicSentence: text, supportingText: '' };
      }
      if (!/\s/.test(next)) continue;

      if (ch === '.') {
        // Ignore decimal numbers (e.g. 3.14)
        if (i > 0 && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1] || '')) {
          continue;
        }
        // Ignore common abbreviations (e.g., i.e., Fig., et al.)
        const before = text.slice(Math.max(0, i - 12), i + 1).toLowerCase();
        const lastWord = before.split(/\s+/).pop() || '';
        const lastTwoWords = before.split(/\s+/).slice(-2).join(' ');
        if (
          ABBREVIATIONS.has(lastWord) ||
          ABBREVIATIONS.has(lastTwoWords) ||
          /^[a-z]\.$/.test(lastWord)
        ) {
          continue;
        }
      }

      const topic = text.slice(0, i + 1).trim();
      const rest = text.slice(i + 1).trim();
      if (topic.length >= 16) {
        return { topicSentence: topic, supportingText: rest };
      }
    }
  }

  return { topicSentence: text, supportingText: '' };
}

/**
 * Converts a StructuredPaper into a clean Markdown representation compatible with
 * Shirube's mechanical memo-to-structure converter (`# Section` / `## Topic Sentence` / `### Supporting`).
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
      if (!p.topicSentence.trim()) continue;
      lines.push(`## ${p.topicSentence}`);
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
 * Formats a single paragraph from the structural reader into Shirube's memo syntax.
 */
export function formatParagraphForMemo(
  paragraph: PaperParagraph,
  includeSupporting = true
): string {
  const lines = [`## ${paragraph.topicSentence}`];
  if (includeSupporting && paragraph.supportingText.trim()) {
    lines.push('');
    lines.push('### 根拠・原文メモ');
    lines.push(`> ${paragraph.supportingText}`);
  }
  return lines.join('\n');
}

/**
 * Parses LaTeXML HTML (from `arxiv.org/html/...` or `ar5iv.labs.arxiv.org/html/...`)
 * in the browser into a StructuredPaper, converting `<math alttext="...">` into `$...$` LaTeX.
 */
export function parseArxivHtmlToStructuredPaper(
  htmlString: string,
  fallbackTitle: string,
  sourceUrl?: string
): StructuredPaper {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');

  // Replace LaTeXML <math alttext="..."> nodes with inline `$...$` LaTeX text
  const mathNodes = Array.from(doc.querySelectorAll('math'));
  for (const m of mathNodes) {
    const alt = (m.getAttribute('alttext') || '').replace(/\s+/g, ' ').trim();
    const replacement = doc.createTextNode(alt ? `$${alt}$` : m.textContent || '');
    m.replaceWith(replacement);
  }

  // Remove footnotes/scripts/nav/bibliography noise where helpful
  for (const noise of Array.from(
    doc.querySelectorAll('script, style, nav, .ltx_page_navbar, .ltx_bibliography, .ltx_role_footnote')
  )) {
    noise.remove();
  }

  const titleEl = doc.querySelector('h1.ltx_title_document, h1.ltx_title, h1');
  const title =
    (titleEl?.textContent || '').replace(/\s+/g, ' ').trim() || fallbackTitle;

  const abstractEl = doc.querySelector('.ltx_abstract p, .ltx_abstract');
  let abstract: PaperParagraph | undefined;
  if (abstractEl) {
    const absText = (abstractEl.textContent || '')
      .replace(/^Abstract\.?\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (absText) {
      const split = splitParagraphWriting(absText);
      abstract = {
        id: 'abs',
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        fullText: absText,
      };
    }
  }

  const sections: PaperSection[] = [];
  const sectionEls = Array.from(
    doc.querySelectorAll('section.ltx_section, section.ltx_subsection, article > section')
  );

  let secIdx = 0;
  for (const secEl of sectionEls) {
    const headingEl = secEl.querySelector(':scope > h2, :scope > h3, :scope > h4, :scope > .ltx_title');
    const heading = (headingEl?.textContent || '').replace(/\s+/g, ' ').trim();
    if (!heading || /^references?$/i.test(heading)) continue;

    // Collect direct paragraphs (skip nested subsections' paragraphs to avoid duplicates)
    const paraEls = Array.from(
      secEl.querySelectorAll(':scope > .ltx_para p, :scope > p')
    );
    const paragraphs: PaperParagraph[] = [];
    let pIdx = 0;
    for (const pEl of paraEls) {
      const full = (pEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (full.length < 20) continue;
      const split = splitParagraphWriting(full);
      paragraphs.push({
        id: `s${secIdx}-p${pIdx++}`,
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        fullText: full,
      });
    }

    if (paragraphs.length > 0) {
      sections.push({
        id: `sec-${secIdx++}`,
        heading,
        paragraphs,
      });
    }
  }

  // Fallback if the HTML did not use .ltx_section structure
  if (sections.length === 0) {
    const fallbackParas: PaperParagraph[] = [];
    let pIdx = 0;
    for (const pEl of Array.from(doc.querySelectorAll('article p, main p, p'))) {
      const full = (pEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (full.length < 30) continue;
      const split = splitParagraphWriting(full);
      fallbackParas.push({
        id: `fb-p${pIdx++}`,
        topicSentence: split.topicSentence,
        supportingText: split.supportingText,
        fullText: full,
      });
    }
    if (fallbackParas.length > 0) {
      sections.push({
        id: 'sec-0',
        heading: '本文',
        paragraphs: fallbackParas.slice(0, 60),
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
    paragraphs: [],
  };
  let secIdx = 1;
  let pIdx = 0;

  const isSectionHeading = (block: string): boolean => {
    if (block.length > 90) return false;
    if (/^(?:\d+(?:\.\d+)?\.?\s+)[A-Z\u3040-\u9FFF]/.test(block)) return true;
    if (
      /^(?:Abstract|Introduction|Related Work|Background|Preliminaries|Method|Methodology|Approach|Experiments?|Results?|Discussion|Conclusion|Limitations|References)$/i.test(
        block
      )
    ) {
      return true;
    }
    if (/^#+\s+/.test(block)) return true;
    return false;
  };

  for (const block of blocks) {
    if (/^References$/i.test(block)) break;
    if (isSectionHeading(block)) {
      if (currentSec.paragraphs.length > 0) {
        sections.push(currentSec);
      }
      currentSec = {
        id: `sec-${secIdx++}`,
        heading: block.replace(/^#+\s+/, '').trim(),
        paragraphs: [],
      };
      continue;
    }
    if (block.length < 25) continue;
    const split = splitParagraphWriting(block);
    currentSec.paragraphs.push({
      id: `p-${pIdx++}`,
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
