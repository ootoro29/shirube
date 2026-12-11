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
        // Leave code block as fallback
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

  const statusBadge =
    node.status === 'verified'
      ? '<span class="print-badge print-badge-done">完了</span>'
      : '<span class="print-badge">下書き</span>';

  return `
    <div class="print-note">
      <div class="print-note-header">
        <span class="print-note-title">${escapeHtml(node.title || '無題のノート')}</span>
        ${statusBadge}
      </div>
      <div class="shirube-prose print-note-body">${bodyHtml}${imagesHtml}</div>
    </div>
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

    for (const claim of sec.claims) {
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
          ? `<div class="shirube-prose print-bullets">${await enhanceDiagramsForPrint(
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
          <div class="print-claim-title">${sentenceHtml || '（未入力の項目）'}</div>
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
    const tocItems = deck.sections
      .map(
        (s, idx) =>
          `<li><span class="print-toc-num">${String(idx + 1).padStart(2, '0')}</span> ${escapeHtml(
            s.heading || '無題のセクション'
          )}</li>`
      )
      .join('');
    return `
      <header class="print-doc-header">
        <div class="print-brand">導 — Shirube</div>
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
 * Generates a single, publication-grade printable HTML view for an entire Shirube Deck
 * (sections + claims + formulas + code + diagrams + all child notes + nested sub-decks)
 * and opens the browser's Print / Save as PDF dialog via a hidden iframe (no popup blockers).
 */
export async function printDeckAsSinglePdf(
  deck: DeckItem,
  macros: Record<string, string>
): Promise<void> {
  const bodyHtml = await renderDeckForPrint(deck, macros, 0);

  // Collect loaded stylesheet links (including KaTeX CSS bundled by Next.js)
  const styleTags = Array.from(
    window.document.querySelectorAll('link[rel="stylesheet"], style')
  )
    .map((el) => el.outerHTML)
    .join('\n');

  const printDocHtml = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(deck.title || '導 — Shirube')}</title>
  ${styleTags}
  <style>
    @page { size: A4; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    html, body {
      background: #ffffff !important;
      color: #1B1A18 !important;
      font-family: 'Hiragino Kaku Gothic ProN', 'Yu Gothic UI', Inter, sans-serif;
      font-size: 10.5pt;
      line-height: 1.7;
      margin: 0;
      padding: 0;
    }
    .print-container {
      max-width: 100%;
      margin: 0 auto;
    }
    .print-doc-header {
      border-bottom: 2px solid #1B1A18;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .print-brand {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 9pt;
      color: #2B4C7E;
      letter-spacing: 0.08em;
      margin-bottom: 4px;
    }
    .print-doc-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 20pt;
      font-weight: 600;
      margin: 0;
      color: #1B1A18;
    }
    .print-doc-subtitle {
      font-size: 10pt;
      color: #6E6A63;
      margin: 4px 0 0;
    }
    .print-toc {
      background: #FAF9F6;
      border: 1px solid #E6E2D8;
      padding: 10px 14px;
      margin-bottom: 20px;
      font-size: 9.5pt;
    }
    .print-toc-label {
      font-weight: 600;
      color: #5C5850;
      margin-bottom: 4px;
      font-size: 8.5pt;
      letter-spacing: 0.1em;
    }
    .print-toc ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .print-toc li {
      margin: 2px 0;
    }
    .print-toc-num {
      font-family: monospace;
      color: #8F8A80;
      margin-right: 6px;
    }
    .print-section {
      margin-top: 20px;
    }
    .print-section-heading {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 13.5pt;
      font-weight: 600;
      border-bottom: 1px solid #CFC9BC;
      padding-bottom: 4px;
      margin: 0 0 12px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-sec-num {
      font-family: monospace;
      font-size: 10pt;
      color: #8F8A80;
      margin-right: 8px;
    }
    .print-claim {
      border-left: 2px solid #CFC9BC;
      padding-left: 12px;
      margin-bottom: 14px;
    }
    .print-claim-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 11.5pt;
      font-weight: 600;
      color: #1B1A18;
      break-after: avoid;
      page-break-after: avoid;
    }
    .print-formula {
      margin: 8px 0;
      overflow-x: visible;
    }
    .print-code {
      background: #FAF9F6 !important;
      color: #1B1A18 !important;
      border: 1px solid #E6E2D8;
      padding: 8px 10px;
      font-size: 8.5pt;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8px 0;
      break-inside: avoid;
    }
    .print-children {
      margin-top: 8px;
    }
    .print-note {
      background: #FAF9F6;
      border: 1px solid #E6E2D8;
      padding: 10px 14px;
      margin: 8px 0;
      break-inside: avoid-page;
    }
    .print-note-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #ECE8DF;
      padding-bottom: 4px;
      margin-bottom: 8px;
    }
    .print-note-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 10.5pt;
      font-weight: 600;
      color: #2B4C7E;
    }
    .print-badge {
      font-size: 8pt;
      color: #6E6A63;
      border: 1px solid #CFC9BC;
      padding: 1px 6px;
    }
    .print-badge-done {
      color: #2C5E47;
      border-color: #2C5E47;
    }
    .print-note-body {
      font-size: 9.5pt;
      line-height: 1.75;
    }
    .print-note-body pre {
      background: #FFFFFF !important;
      color: #1B1A18 !important;
      border: 1px solid #E6E2D8;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .print-diagram {
      margin: 10px 0;
      text-align: center;
      break-inside: avoid;
    }
    .print-diagram svg {
      max-width: 100%;
      height: auto;
    }
    .print-figure {
      margin: 8px 0;
      text-align: center;
      break-inside: avoid;
    }
    .print-figure img {
      max-width: 100%;
      max-height: 110mm;
      object-fit: contain;
    }
    .print-figure figcaption {
      font-size: 8.5pt;
      color: #6E6A63;
      margin-top: 3px;
    }
    .print-subdeck {
      margin: 12px 0;
      padding: 10px 14px;
      border: 1px solid #CFC9BC;
      border-left: 3px solid #2B4C7E;
      background: #FFFFFF;
    }
    .print-subdeck-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }
    .print-subdeck-badge {
      font-size: 8pt;
      background: #2B4C7E;
      color: #FFFFFF;
      padding: 1px 6px;
    }
    .print-subdeck-title {
      font-family: 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif;
      font-size: 12pt;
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
  <div class="print-container">${bodyHtml}</div>
</body>
</html>`;

  const iframe = window.document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  window.document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc || !iframe.contentWindow) {
    window.document.body.removeChild(iframe);
    throw new Error('印刷用ビューの作成に失敗しました。');
  }

  iframeDoc.open();
  iframeDoc.write(printDocHtml);
  iframeDoc.close();

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
          resolve();
        }, 1200);
      }
    }, 350);
  });
}
