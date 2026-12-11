'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CodeSnippet } from '@/types/shirube';
import { renderMermaidToSvg, sanitizeSvgMarkup } from '@/lib/diagrams';

interface CodeBlockViewProps {
  snippet: CodeSnippet;
  onClick?: () => void;
  className?: string;
}

function detectDiagramKind(snippet: CodeSnippet): 'mermaid' | 'svg' | null {
  const lang = (snippet.language || '').trim().toLowerCase();
  if (lang === 'mermaid') return 'mermaid';
  if (lang === 'svg') return 'svg';
  const trimmed = snippet.code.trim();
  if (/^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram)\b/.test(trimmed)) {
    return 'mermaid';
  }
  if (/^<svg\b/i.test(trimmed)) {
    return 'svg';
  }
  return null;
}

export default function CodeBlockView({
  snippet,
  onClick,
  className = '',
}: CodeBlockViewProps) {
  const [copied, setCopied] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [renderedSvg, setRenderedSvg] = useState<string>('');
  const [diagramError, setDiagramError] = useState<string | null>(null);

  const diagramKind = detectDiagramKind(snippet);

  useEffect(() => {
    if (!diagramKind) return;
    let cancelled = false;

    if (diagramKind === 'svg') {
      try {
        const safe = sanitizeSvgMarkup(snippet.code);
        if (!cancelled) {
          setRenderedSvg(safe);
          setDiagramError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderedSvg('');
          setDiagramError(
            err instanceof Error ? err.message : 'SVG の描画に失敗しました'
          );
        }
      }
    } else {
      void renderMermaidToSvg(snippet.code)
        .then((svg) => {
          if (!cancelled) {
            setRenderedSvg(svg);
            setDiagramError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setRenderedSvg('');
            setDiagramError(
              err instanceof Error ? err.message : 'Mermaid の描画に失敗しました'
            );
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [diagramKind, snippet.code]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  if (diagramKind) {
    return (
      <div
        onClick={onClick}
        className={`group/code relative overflow-hidden border border-[#CFC9BC] bg-white text-[#1B1A18] ${className}`}
      >
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-[#FAF9F6] px-3 py-1 text-[10px] font-mono text-[#6E6A63]">
          <span>diagram / {diagramKind}</span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowSource((v) => !v);
              }}
              className="text-[#6E6A63] transition hover:text-[#1B1A18] cursor-pointer"
            >
              {showSource ? 'ソースを隠す' : 'ソース'}
            </button>
            <button
              type="button"
              onClick={(e) => void handleCopy(e)}
              className="inline-flex items-center gap-1 text-[#6E6A63] transition hover:text-[#1B1A18] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[#2C5E47]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center overflow-x-auto bg-[#FAF9F6]/60 p-4 [&_svg]:h-auto [&_svg]:max-w-full">
          {diagramError ? (
            <div className="text-xs text-[#9B2C2C]">
              図形描画エラー: {diagramError}
            </div>
          ) : renderedSvg ? (
            <div
              className="max-w-full [&_svg]:h-auto [&_svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: renderedSvg }}
            />
          ) : (
            <span className="text-xs text-[#8F8A80]">図形を描画中...</span>
          )}
        </div>

        {(showSource || Boolean(diagramError)) && (
          <pre className="max-h-64 overflow-auto border-t border-[#E6E2D8] bg-[#24221F] px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#EDEAE4]">
            <code>{snippet.code}</code>
          </pre>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`group/code relative overflow-hidden border border-[#E6E2D8] bg-[#24221F] text-[#EDEAE4] ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[#34322E] bg-[#1E1C1A] px-3 py-1 text-[10px] font-mono text-[#A6A198]">
        <span>{snippet.language || 'text'}</span>
        <button
          type="button"
          onClick={(e) => void handleCopy(e)}
          className="inline-flex items-center gap-1 text-[#A6A198] transition hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#7AC7A2]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-3.5 py-2.5 font-mono text-[12px] leading-relaxed">
        <code>{snippet.code}</code>
      </pre>
    </div>
  );
}
