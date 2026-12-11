import katex from 'katex';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';

/**
 * Normalizes display math blocks (`$$...$$`) so that `remark-math` does not treat
 * trailing tokens on an opening `$$` line (such as `$$\begin{aligned}`) as a code-fence info string.
 */
function normalizeDisplayMathBlocks(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;
  let inDisplayMath = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      out.push(line);
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }

    if (!inDisplayMath) {
      if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
        const inner = trimmed.slice(2, -2).trim();
        out.push('$$', inner, '$$');
        continue;
      }
      if (trimmed.startsWith('$$') && trimmed.length > 2) {
        inDisplayMath = true;
        out.push('$$', trimmed.slice(2));
        continue;
      }
      if (trimmed === '$$') {
        inDisplayMath = true;
        out.push('$$');
        continue;
      }
      out.push(line);
    } else {
      if (trimmed.endsWith('$$') && trimmed.length > 2) {
        inDisplayMath = false;
        out.push(trimmed.slice(0, -2), '$$');
        continue;
      }
      if (trimmed === '$$') {
        inDisplayMath = false;
        out.push('$$');
        continue;
      }
      out.push(line);
    }
  }

  return out.join('\n');
}

/**
 * Transforms Obsidian `[[Target]]` / `[[Target|Alias]]` wikilinks and Pandoc/Obsidian
 * `[@citeKey]` citations in rendered HTML (skipping `<pre>` and `<code>` blocks).
 */
function renderObsidianWikilinksInHtml(html: string): string {
  if (!html.includes('[[') && !html.includes('[@')) return html;
  // Split out tags so we only replace inside text nodes, tracking code/pre depth
  const parts = html.split(/(<[^>]+>)/g);
  let skipDepth = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith('<')) {
      if (/^<(pre|code)\b/i.test(part)) {
        skipDepth++;
      } else if (/^<\/(pre|code)>/i.test(part)) {
        skipDepth = Math.max(0, skipDepth - 1);
      }
      continue;
    }
    if (skipDepth > 0) continue;
    let next = part;
    if (next.includes('[[')) {
      next = next.replace(/\[\[([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g, (_, target: string, alias?: string) => {
        const label = (alias ?? target).trim();
        const safeTarget = target.trim().replace(/"/g, '&quot;');
        return `<span class="shirube-wikilink" data-wikilink="${safeTarget}" title="Obsidian リンク: ${safeTarget}">${label}</span>`;
      });
    }
    if (next.includes('[@')) {
      next = next.replace(/\[@([a-zA-Z0-9_.:-]+)\]/g, (_, citeKey: string) => {
        const safeKey = citeKey.trim().replace(/"/g, '&quot;');
        return `<span class="shirube-citation" data-citekey="${safeKey}" title="参考文献: @${safeKey}">[@${safeKey}]</span>`;
      });
    }
    parts[i] = next;
  }
  return parts.join('');
}

/**
 * Escapes `|` and `\|` inside inline `$...$` math spans on GFM table rows (`| ... |`)
 * into `\vert` / `\Vert` so `remark-gfm` does not split table cells in the middle of
 * math expressions like `$|\delta|$`, `$\frac{1}{|\mathcal{A}|}$`, or `$\|x\|_2$`.
 */
function escapePipesInTableMath(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      out.push(line);
      continue;
    }
    if (inCode || !trimmed.includes('|') || !trimmed.includes('$')) {
      out.push(line);
      continue;
    }

    // Only transform lines that look like GFM table rows (start with `|` or have multiple `|` separators)
    const isTableRow = trimmed.startsWith('|') || (trimmed.match(/\|/g)?.length ?? 0) >= 2;
    if (!isTableRow) {
      out.push(line);
      continue;
    }

    // Walk character-by-character outside inline code (`...`) to rewrite `$...$` spans
    let result = '';
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '`') {
        const endTick = line.indexOf('`', i + 1);
        if (endTick !== -1) {
          result += line.slice(i, endTick + 1);
          i = endTick + 1;
          continue;
        }
      }
      if (ch === '$' && line[i + 1] !== '$' && (i === 0 || line[i - 1] !== '\\')) {
        // Find matching closing single `$`
        let j = i + 1;
        while (j < line.length) {
          if (line[j] === '$' && line[j - 1] !== '\\') break;
          j++;
        }
        if (j < line.length && line[j] === '$') {
          const inner = line.slice(i + 1, j);
          const safeInner = inner
            .replace(/\\\|/g, '\\Vert ')
            .replace(/\|/g, '\\vert ');
          result += `$${safeInner}$`;
          i = j + 1;
          continue;
        }
      }
      result += ch;
      i++;
    }
    out.push(result);
  }

  return out.join('\n');
}

/**
 * Renders Markdown with GFM + KaTeX (aligned environments & custom macros) + Obsidian wikilinks.
 */
export function renderMarkdownToHtml(
  markdown: string,
  macros: Record<string, string>
): string {
  const safeMacros: Record<string, string> = { ...macros };
  const normalized = escapePipesInTableMath(normalizeDisplayMathBlocks(markdown));

  try {
    const file = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMath)
      .use(remarkRehype, { allowDangerousHtml: false })
      .use(rehypeKatex, {
        macros: safeMacros,
        throwOnError: false,
        strict: false,
        trust: false,
      })
      .use(rehypeStringify)
      .processSync(normalized);

    return renderObsidianWikilinksInHtml(String(file));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `<pre class="text-red-700 text-xs p-3 bg-red-50 rounded">Render error: ${message.replace(/</g, '&lt;')}</pre>`;
  }
}

/**
 * Renders a single inline text string that may contain inline `$...$` KaTeX math
 * and basic inline Markdown (`**bold**`, `` `code` ``, `~~strike~~`), e.g. topic sentences.
 */
export function renderInlineMathText(
  text: string,
  macros: Record<string, string>
): string {
  if (!text) return '';

  const tokens: string[] = [];
  const protect = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000TOK${idx}\u0000`;
  };

  let out = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  out = out.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => {
    const unescapedExpr = expr
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
    try {
      return protect(
        katex.renderToString(unescapedExpr, {
          displayMode: false,
          macros: { ...macros },
          throwOnError: false,
          strict: false,
        })
      );
    } catch {
      return protect(`$${expr}$`);
    }
  });

  out = out.replace(/`([^`\n]+?)`/g, (_, code: string) =>
    protect(
      `<code class="rounded bg-[#EFECE4] px-1 py-0.5 font-mono text-[0.9em] text-[#1B1A18]">${code}</code>`
    )
  );

  out = out.replace(/\[\[([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g, (_, target: string, alias?: string) => {
    const label = (alias ?? target).trim();
    const safeTarget = target.trim().replace(/"/g, '&quot;');
    return protect(
      `<span class="shirube-wikilink" data-wikilink="${safeTarget}" title="Obsidian リンク: ${safeTarget}">${label}</span>`
    );
  });

  out = out.replace(/\*\*([^\n*]+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/~~([^\n~]+?)~~/g, '<del>$1</del>');

  return out.replace(/\u0000TOK(\d+)\u0000/g, (_, idx: string) => tokens[Number(idx)] ?? '');
}

/**
 * Renders a standalone display LaTeX formula (without surrounding $$).
 */
export function renderFormulaToHtml(
  formula: string,
  macros: Record<string, string>
): string {
  if (!formula.trim()) return '';
  try {
    return katex.renderToString(formula.trim(), {
      displayMode: true,
      macros: { ...macros },
      throwOnError: false,
      strict: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `<span class="text-xs text-red-700">${message.replace(/</g, '&lt;')}</span>`;
  }
}
