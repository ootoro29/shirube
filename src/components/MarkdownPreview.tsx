'use client';

import React, { useMemo, useRef, useEffect } from 'react';
import { renderMarkdownToHtml } from '@/lib/markdown';

interface MarkdownPreviewProps {
  markdown: string;
  macros: Record<string, string>;
  className?: string;
}

export default function MarkdownPreview({
  markdown,
  macros,
  className = '',
}: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(
    () => renderMarkdownToHtml(markdown, macros),
    [markdown, macros]
  );

  // Enhance fenced code blocks with language bar + one-click Copy button
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const pres = root.querySelectorAll('pre');
    pres.forEach((pre) => {
      if (pre.getAttribute('data-shirube-enhanced') === '1') return;
      pre.setAttribute('data-shirube-enhanced', '1');

      const codeEl = pre.querySelector('code');
      if (!codeEl) return;

      const langClass = Array.from(codeEl.classList).find((c) =>
        c.startsWith('language-')
      );
      const lang = langClass ? langClass.replace('language-', '') : 'code';
      const rawText = codeEl.textContent ?? '';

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
  }, [html]);

  return (
    <div
      ref={containerRef}
      className={`shirube-prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
