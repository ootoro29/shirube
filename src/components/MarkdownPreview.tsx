'use client';

import React, { useMemo, useRef, useEffect } from 'react';
import { renderMermaidToSvg, sanitizeSvgMarkup } from '@/lib/diagrams';
import { renderMarkdownToHtml } from '@/lib/markdown';

interface MarkdownPreviewProps {
  markdown: string;
  macros: Record<string, string>;
  className?: string;
  onWikilinkClick?: (targetName: string) => void;
  onCitationClick?: (citeKey: string) => void;
}

function detectDiagramLang(lang: string, rawText: string): 'mermaid' | 'svg' | null {
  if (lang === 'mermaid') return 'mermaid';
  if (lang === 'svg') return 'svg';
  const trimmed = rawText.trim();
  if (/^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram)\b/.test(trimmed)) {
    return 'mermaid';
  }
  if (/^<svg\b/i.test(trimmed)) {
    return 'svg';
  }
  return null;
}

const MarkdownPreview = React.memo(function MarkdownPreview({
  markdown,
  macros,
  className = '',
  onWikilinkClick,
  onCitationClick,
}: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(
    () => renderMarkdownToHtml(markdown, macros),
    [markdown, macros]
  );

  // Memoize the __html object reference so unrelated parent re-renders (e.g. hover state
  // in SlideViewerModal) never cause React to wipe DOM-enhanced Mermaid/SVG diagrams.
  const dangerousHtml = useMemo(() => ({ __html: html }), [html]);

  // Enhance fenced code blocks:
  // - `mermaid` & `svg` blocks render as live programmable diagrams with source toggle
  // - other code blocks get a language header + one-click Copy button
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let cancelled = false;

    const pres = root.querySelectorAll('pre');
    pres.forEach((pre) => {
      if (pre.getAttribute('data-shirube-enhanced') === '1') return;
      pre.setAttribute('data-shirube-enhanced', '1');

      const codeEl = pre.querySelector('code');
      if (!codeEl) return;

      const langClass = Array.from(codeEl.classList).find((c) =>
        c.startsWith('language-')
      );
      const lang = (langClass ? langClass.replace('language-', '') : 'code').toLowerCase();
      const rawText = codeEl.textContent ?? '';
      const diagramKind = detectDiagramLang(lang, rawText);

      if (diagramKind) {
        const wrapper = document.createElement('div');
        wrapper.className = 'my-3 overflow-hidden border border-[#CFC9BC] bg-white';

        const header = document.createElement('div');
        header.className =
          'flex items-center justify-between border-b border-[#E6E2D8] bg-[#FAF9F6] px-3 py-1 text-[10px] font-mono text-[#6E6A63]';

        const labelSpan = document.createElement('span');
        labelSpan.textContent =
          diagramKind === 'mermaid' ? 'diagram / mermaid' : 'diagram / svg';

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-2.5';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.textContent = 'ソース';
        toggleBtn.className = 'cursor-pointer text-[#6E6A63] hover:text-[#1B1A18] transition';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.textContent = 'Copy';
        copyBtn.className = 'cursor-pointer text-[#6E6A63] hover:text-[#1B1A18] transition';
        copyBtn.onclick = () => {
          void navigator.clipboard.writeText(rawText).then(() => {
            copyBtn.textContent = 'Copied';
            setTimeout(() => {
              copyBtn.textContent = 'Copy';
            }, 1500);
          });
        };

        actions.appendChild(toggleBtn);
        actions.appendChild(copyBtn);
        header.appendChild(labelSpan);
        header.appendChild(actions);

        const canvas = document.createElement('div');
        canvas.className =
          'flex items-center justify-center overflow-x-auto bg-[#FAF9F6]/60 p-4 [&_svg]:max-w-full [&_svg]:h-auto';
        canvas.textContent = '図形を描画中...';

        pre.style.margin = '0';
        pre.style.borderRadius = '0';
        pre.style.maxHeight = '320px';
        pre.style.overflow = 'auto';
        pre.style.display = 'none';

        let showingSource = false;
        toggleBtn.onclick = () => {
          showingSource = !showingSource;
          pre.style.display = showingSource ? 'block' : 'none';
          toggleBtn.textContent = showingSource ? 'ソースを隠す' : 'ソース';
        };

        pre.parentNode?.insertBefore(wrapper, pre);
        wrapper.appendChild(header);
        wrapper.appendChild(canvas);
        wrapper.appendChild(pre);

        if (diagramKind === 'svg') {
          try {
            canvas.innerHTML = sanitizeSvgMarkup(rawText);
          } catch (err) {
            canvas.className = 'p-3 text-xs text-[#9B2C2C] bg-[#9B2C2C]/5';
            canvas.textContent =
              err instanceof Error ? `SVG 描画エラー: ${err.message}` : 'SVG の描画に失敗しました';
            pre.style.display = 'block';
          }
        } else {
          void renderMermaidToSvg(rawText)
            .then((svg) => {
              if (!cancelled) {
                canvas.innerHTML = svg;
              }
            })
            .catch((err) => {
              if (!cancelled) {
                canvas.className = 'p-3 text-xs text-[#9B2C2C] bg-[#9B2C2C]/5';
                canvas.textContent =
                  err instanceof Error
                    ? `Mermaid 描画エラー: ${err.message}`
                    : 'Mermaid の描画に失敗しました';
                pre.style.display = 'block';
              }
            });
        }
        return;
      }

      const wrapper = document.createElement('div');
      wrapper.className = 'my-3 overflow-hidden border border-[#34322E] bg-[#24221F]';

      const header = document.createElement('div');
      header.className =
        'flex items-center justify-between border-b border-[#34322E] bg-[#1E1C1A] px-3 py-1 text-[10px] font-mono text-[#A6A198]';

      const langSpan = document.createElement('span');
      langSpan.textContent = lang;

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.textContent = 'Copy';
      copyBtn.className = 'cursor-pointer text-[#A6A198] hover:text-white transition';
      copyBtn.onclick = () => {
        void navigator.clipboard.writeText(rawText).then(() => {
          copyBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
          }, 1500);
        });
      };

      header.appendChild(langSpan);
      header.appendChild(copyBtn);

      pre.style.margin = '0';
      pre.style.borderRadius = '0';
      pre.style.maxHeight = '480px';
      pre.style.overflow = 'auto';

      pre.parentNode?.insertBefore(wrapper, pre);
      wrapper.appendChild(header);
      wrapper.appendChild(pre);
    });

    return () => {
      cancelled = true;
    };
  }, [html]);

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement | null;
    if (!el) return;
    if (onWikilinkClick) {
      const target = el.closest<HTMLElement>('.shirube-wikilink');
      if (target?.dataset.wikilink) {
        e.preventDefault();
        e.stopPropagation();
        onWikilinkClick(target.dataset.wikilink);
        return;
      }
    }
    if (onCitationClick) {
      const cite = el.closest<HTMLElement>('.shirube-citation');
      if (cite?.dataset.citekey) {
        e.preventDefault();
        e.stopPropagation();
        onCitationClick(cite.dataset.citekey);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      className={`shirube-prose ${className}`}
      dangerouslySetInnerHTML={dangerousHtml}
    />
  );
});

export default MarkdownPreview;
