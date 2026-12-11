import type { DeckItem, NodeItem } from '@/types/shirube';
import { renderMermaidToSvg, sanitizeSvgMarkup } from './diagrams';
import {
  renderFormulaToHtml,
  renderInlineMathText,
  renderMarkdownToHtml,
} from './markdown';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Extracts only KaTeX CSS rules and KaTeX @font-face declarations from the loaded page,
 * resolving relative font URLs to absolute URLs so the print document renders crisp math
 * without pulling in Tailwind Preflight resets or editor chrome styles.
 */
function extractKatexCssFromDocument(): string {
  if (typeof window === 'undefined') return '';
  const rules: string[] = [];

  for (const sheet of Array.from(window.document.styleSheets)) {
    const baseHref = sheet.href || window.location.href;
    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(cssRules)) {
      const text = rule.cssText;
      if (
        text.includes('.katex') ||
        (text.startsWith('@font-face') && /KaTeX/i.test(text))
      ) {
        const resolved = text.replace(
          /url\((['"]?)([^)'"]+)\1\)/g,
          (match, quote: string, rawUrl: string) => {
            if (/^(data:|https?:|blob:)/i.test(rawUrl)) return match;
            try {
              return `url(${quote}${new URL(rawUrl, baseHref).href}${quote})`;
            } catch {
              return match;
            }
          }
        );
        rules.push(resolved);
      }
    }
  }

  return rules.join('\n');
}

/**
 * Replaces fenced ```mermaid and ```svg code blocks inside a rendered Markdown HTML string
 * with crisp inline SVGs so they print cleanly into the single-structure PDF.
 */
async function enhanceDiagramsForPrint(html: string): Promise<string> {
  if (!html.includes('<pre>')) return html;

  const container = window.document.createElement('div');
  container.innerHTML = html;

  const pres = Array.from(container.querySelectorAll('pre'));
  for (const pre of pres) {
    const codeEl = pre.querySelector('code');
    if (!codeEl) continue;
    const rawText = codeEl.textContent ?? '';
    const langClass = Array.from(codeEl.classList).find((c) =>
      c.startsWith('language-')
    );
    const lang = (langClass ? langClass.replace('language-', '') : '').toLowerCase();
    const trimmed = rawText.trim();

    const isMermaid =
      lang === 'mermaid' ||
      /^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram)\b/.test(
        trimmed
      );
    const isSvg = lang === 'svg' || /^<svg\b/i.test(trimmed);

    if (isMermaid) {
      try {
        const svg = await renderMermaidToSvg(rawText);
        const figure = window.document.createElement('div');
        figure.className = 'print-diagram';
        figure.innerHTML = svg;
        pre.replaceWith(figure);
      } catch {
        // Keep code block as fallback
      }
    } else if (isSvg) {
      const sanitized = sanitizeSvgMarkup(rawText);
      if (sanitized) {
        const figure = window.document.createElement('div');
        figure.className = 'print-diagram';
        figure.innerHTML = sanitized;
        pre.replaceWith(figure);
      }
    }
  }

  return container.innerHTML;
}

async function renderNodeForPrint(
  node: NodeItem,
  macros: Record<string, string>
): Promise<string> {
  const rawHtml = node.content.trim()
    ? renderMarkdownToHtml(node.content, macros)
    : '<p class="print-muted">（未記述）</p>';
  const bodyHtml = await enhanceDiagramsForPrint(rawHtml);

  const imagesHtml =
    node.images && node.images.length > 0
      ? `<div class="print-images">${node.images
          .map(
            (img) =>
              `<figure class="print-figure"><img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.caption || img.name)}" />${
                img.caption
                  ? `<figcaption>${escapeHtml(img.caption)}</figcaption>`
                  : ''
              }</figure>`
          )
          .join('')}</div>`
      : '';

  return `
    <article class="print-note">
      <h4 class="print-note-heading">
        <span class="print-note-mark">ノート</span>
        <span>${escapeHtml(node.title || '無題のノート')}</span>
      </h4>
      <div class="print-prose">${bodyHtml}${imagesHtml}</div>
    </article>
  `;
}

async function renderDeckForPrint(
  deck: DeckItem,
  macros: Record<string, string>,
  depth = 0
): Promise<string> {
  const sectionsHtml: string[] = [];

  for (let sIdx = 0; sIdx < deck.sections.length; sIdx++) {
    const sec = deck.sections[sIdx];
    const claimsHtml: string[] = [];

    for (let cIdx = 0; cIdx < sec.claims.length; cIdx++) {
      const claim = sec.claims[cIdx];
      const sentenceHtml = renderInlineMathText(claim.topicSentence, macros);
      const formulaHtml = claim.keyFormula.trim()
        ? `<div class="print-formula">${renderFormulaToHtml(claim.keyFormula, macros)}</div>`
        : '';
      const codeHtml =
        claim.keyCode && claim.keyCode.code.trim()
          ? `<pre class="print-code"><code>${escapeHtml(claim.keyCode.code)}</code></pre>`
          : '';
      const bulletsHtml =
        claim.keyBullets && claim.keyBullets.trim()
          ? `<div class="print-prose print-bullets">${await enhanceDiagramsForPrint(
              renderMarkdownToHtml(claim.keyBullets, macros)
            )}</div>`
          : '';
      const claimImagesHtml =
        claim.images && claim.images.length > 0
          ? `<div class="print-images">${claim.images
              .map(
                (img) =>
                  `<figure class="print-figure"><img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.caption || img.name)}" />${
                    img.caption
                      ? `<figcaption>${escapeHtml(img.caption)}</figcaption>`
                      : ''
                  }</figure>`
              )
              .join('')}</div>`
          : '';

      const childParts: string[] = [];
      for (const ch of claim.children) {
        if (ch.kind === 'node') {
          childParts.push(await renderNodeForPrint(ch, macros));
        } else {
          childParts.push(await renderDeckForPrint(ch, macros, depth + 1));
        }
      }

      claimsHtml.push(`
        <div class="print-claim">
          <h3 class="print-claim-title">
            <span class="print-claim-num">${sIdx + 1}.${cIdx + 1}</span>
            <span>${sentenceHtml || '（未入力の項目）'}</span>
          </h3>
          ${formulaHtml}
          ${codeHtml}
          ${bulletsHtml}
          ${claimImagesHtml}
          ${childParts.length > 0 ? `<div class="print-children">${childParts.join('')}</div>` : ''}
        </div>
      `);
    }

    sectionsHtml.push(`
      <section class="print-section">
        <h2 class="print-section-heading">
          <span class="print-sec-num">${String(sIdx + 1).padStart(2, '0')}</span>
          <span>${escapeHtml(sec.heading || '無題のセクション')}</span>
        </h2>
        ${claimsHtml.join('')}
      </section>
    `);
  }

  if (depth === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const tocItems = deck.sections
      .map(
        (s, idx) =>
          `<li><span class="print-toc-num">${String(idx + 1).padStart(2, '0')}</span><span>${escapeHtml(
            s.heading || '無題のセクション'
          )}</span></li>`
      )
      .join('');
    return `
      <header class="print-doc-header">
        <div class="print-doc-meta">
          <span class="print-brand">導 — Shirube</span>
          <span class="print-date">${today}</span>
        </div>
        <h1 class="print-doc-title">${escapeHtml(deck.title || '無題の文書')}</h1>
        ${deck.subtitle.trim() ? `<p class="print-doc-subtitle">${escapeHtml(deck.subtitle.trim())}</p>` : ''}
      </header>
      ${
        deck.sections.length > 1
          ? `<nav class="print-toc"><div class="print-toc-label">目次</div><ol>${tocItems}</ol></nav>`
          : ''
      }
      ${sectionsHtml.join('')}
    `;
  }

  return `
    <div class="print-subdeck">
      <div class="print-subdeck-header">
        <span class="print-subdeck-badge">子構成</span>
        <span class="print-subdeck-title">${escapeHtml(deck.title || '無題の構成')}</span>
      </div>
      ${deck.subtitle.trim() ? `<p class="print-subdeck-subtitle">${escapeHtml(deck.subtitle.trim())}</p>` : ''}
      ${sectionsHtml.join('')}
    </div>
  `;
}

/**
 * Builds a complete, standalone, publication-grade HTML document for printing / PDF saving.
 * Uses extracted KaTeX CSS (zero Tailwind Preflight conflict) and clean A4 academic typography.
 */
export async function buildPrintableDeckHtml(
  deck: DeckItem,
  macros: Record<string, string>
): Promise<{ title: string; html: string }> {
  const safeTitle = (deck.title || '無題の文書').trim();
  const bodyHtml = await renderDeckForPrint(deck, macros, 0);
  const katexCss = extractKatexCssFromDocument();

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(safeTitle)}</title>
  <style>
${katexCss}
  </style>
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm 18mm 16mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #1B1A18;
      font-family: 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', Inter, sans-serif;
      font-size: 10pt;
      line-height: 1.75;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-sheet {
      max-width: 178mm;
      margin: 0 auto;
      padding: 4px 0;
    }
    @media screen {
      body {
        background: #EFECE4;
        padding: 20px 16px 40px;
      }
      .print-sheet {
        background: #ffffff;
        max-width: 210mm;
        min-height: 297mm;
        padding: 18mm 16mm;
        box-shadow: 0 4px 24px rgba(27, 26, 24, 0.12);
      }
    }

    /* Document Header */
    .print-doc-header {
      border-bottom: 1.5px solid #1B1A18;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .print-doc-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-size: 8.5pt;
      color: #6E6A63;
    }
    .print-brand {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      color: #2B4C7E;
      letter-spacing: 0.06em;
    }
    .print-date {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #8F8A80;
    }
    .print-doc-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 20pt;
      font-weight: 600;
      line-height: 1.35;
      margin: 0;
      color: #1B1A18;
    }
    .print-doc-subtitle {
      font-size: 10pt;
      color: #5C5850;
      margin: 6px 0 0;
    }

    /* Table of Contents */
    .print-toc {
      background: #FAF9F6;
      border: 1px solid #E6E2D8;
      padding: 10px 16px;
      margin-bottom: 24px;
      font-size: 9.5pt;
    }
    .print-toc-label {
      font-size: 8pt;
      font-weight: 600;
      letter-spacing: 0.14em;
      color: #8F8A80;
      margin-bottom: 6px;
    }
    .print-toc ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .print-toc li {
      display: flex;
      gap: 8px;
      margin: 3px 0;
      color: #1B1A18;
    }
    .print-toc-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #2B4C7E;
      flex-shrink: 0;
    }

    /* Sections */
    .print-section {
      margin-top: 24px;
    }
    .print-section-heading {
      display: flex;
      align-items: baseline;
      gap: 10px;
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 14pt;
      font-weight: 600;
      line-height: 1.4;
      color: #1B1A18;
      border-bottom: 1px solid #CFC9BC;
      padding-bottom: 5px;
      margin: 0 0 14px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-sec-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10.5pt;
      color: #2B4C7E;
      flex-shrink: 0;
    }

    /* Claims */
    .print-claim {
      margin-bottom: 18px;
    }
    .print-claim-title {
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 11.5pt;
      font-weight: 600;
      line-height: 1.55;
      color: #1B1A18;
      margin: 0 0 6px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-claim-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9pt;
      color: #8F8A80;
      flex-shrink: 0;
    }
    .print-formula {
      margin: 8px 0 10px;
      padding: 6px 10px;
      background: #FAF9F6;
      border-left: 2.5px solid #2B4C7E;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .print-formula .katex-display {
      margin: 4px 0;
    }
    .print-code {
      background: #FAF9F6;
      color: #1B1A18;
      border: 1px solid #E6E2D8;
      padding: 9px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 8.5pt;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8px 0 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    /* Notes (clean editorial inset, allows natural page flow without big blank gaps) */
    .print-children {
      margin-top: 8px;
    }
    .print-note {
      margin: 10px 0 14px 10px;
      padding: 8px 0 8px 14px;
      border-left: 2px solid #CFC9BC;
    }
    .print-note-heading {
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 10.5pt;
      font-weight: 600;
      color: #2B4C7E;
      margin: 0 0 6px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-note-mark {
      font-family: 'Hiragino Kaku Gothic ProN', sans-serif;
      font-size: 7.5pt;
      font-weight: 600;
      color: #5C5850;
      background: #F0EDE6;
      padding: 1px 6px;
      border-radius: 2px;
    }

    /* Prose typography inside notes & bullets */
    .print-prose {
      font-size: 9.5pt;
      line-height: 1.78;
      color: #1B1A18;
    }
    .print-prose h1, .print-prose h2, .print-prose h3 {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-weight: 600;
      color: #1B1A18;
      margin: 12px 0 4px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-prose h1 { font-size: 11.5pt; }
    .print-prose h2 { font-size: 10.5pt; border-bottom: 1px solid #ECE8DF; padding-bottom: 2px; }
    .print-prose h3 { font-size: 9.8pt; color: #3D3A35; }
    .print-prose p { margin: 5px 0 7px; }
    .print-prose ul, .print-prose ol { margin: 4px 0 8px; padding-left: 20px; }
    .print-prose li { margin: 2px 0; }
    .print-prose blockquote {
      margin: 8px 0;
      padding: 6px 12px;
      border-left: 2.5px solid #CFC9BC;
      background: #FAF9F6;
      color: #5C5850;
    }
    .print-prose code:not(pre code) {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 8.5pt;
      background: #F0EDE6;
      padding: 1px 4px;
      border-radius: 2px;
    }
    .print-prose pre {
      background: #FAF9F6;
      color: #1B1A18;
      border: 1px solid #E6E2D8;
      padding: 9px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 8.3pt;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .print-prose table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0;
      font-size: 8.8pt;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .print-prose th, .print-prose td {
      border-bottom: 1px solid #E6E2D8;
      padding: 5px 8px;
      text-align: left;
    }
    .print-prose th {
      border-bottom: 1.5px solid #CFC9BC;
      font-weight: 600;
      color: #5C5850;
    }
    .print-prose .katex-display {
      margin: 8px 0;
      overflow: visible;
    }
    .shirube-wikilink {
      color: #2B4C7E;
      border-bottom: 1px dashed rgba(43, 76, 126, 0.5);
      padding: 0 2px;
    }

    /* Diagrams & Images */
    .print-diagram {
      margin: 10px 0;
      padding: 8px;
      background: #FFFFFF;
      border: 1px solid #ECE8DF;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .print-diagram svg {
      max-width: 100%;
      max-height: 95mm;
      height: auto;
    }
    .print-figure {
      margin: 10px 0;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .print-figure img {
      max-width: 100%;
      max-height: 105mm;
      object-fit: contain;
    }
    .print-figure figcaption {
      font-size: 8.5pt;
      color: #6E6A63;
      margin-top: 4px;
    }

    /* Nested Sub-Deck */
    .print-subdeck {
      margin: 16px 0;
      padding: 12px 16px;
      border: 1px solid #CFC9BC;
      border-left: 3px solid #2B4C7E;
      background: #FFFFFF;
    }
    .print-subdeck-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-subdeck-badge {
      font-size: 7.5pt;
      font-weight: 600;
      background: #2B4C7E;
      color: #FFFFFF;
      padding: 1px 6px;
    }
    .print-subdeck-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 12.5pt;
      font-weight: 600;
    }
    .print-subdeck-subtitle {
      font-size: 9pt;
      color: #6E6A63;
      margin: 0 0 8px;
    }
    .print-muted {
      color: #8F8A80;
      font-size: 9pt;
    }
  </style>
</head>
<body>
  <div class="print-sheet">${bodyHtml}</div>
</body>
</html>`;

  return { title: safeTitle, html };
}

/**
 * Triggers the browser's Print / Save as PDF dialog for a prepared printable HTML iframe,
 * temporarily setting `window.document.title` to the Shirube document's title so that
 * Chrome / Edge / Safari default the saved PDF filename to `<文書名>.pdf`.
 */
export async function triggerIframePrintWithTitle(
  iframe: HTMLIFrameElement,
  docTitle: string
): Promise<void> {
  const prevTitle = window.document.title;
  const cleanFileNameTitle = docTitle
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim() || '導-Shirube';

  window.document.title = cleanFileNameTitle;

  const win = iframe.contentWindow;
  if (!win) {
    window.document.title = prevTitle;
    return;
  }

  try {
    if (iframe.contentDocument?.fonts?.ready) {
      await iframe.contentDocument.fonts.ready;
    }
  } catch {
    // ignore font wait errors
  }

  await new Promise<void>((resolve) => {
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      window.document.title = prevTitle;
      win.removeEventListener('afterprint', restore);
      window.removeEventListener('afterprint', restore);
      resolve();
    };
    win.addEventListener('afterprint', restore);
    window.addEventListener('afterprint', restore);

    setTimeout(() => {
      win.focus();
      win.print();
      // Fallback restore in case afterprint doesn't fire
      setTimeout(restore, 1500);
    }, 120);
  });
}
