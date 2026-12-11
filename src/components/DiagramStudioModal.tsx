'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  Shapes,
  X,
} from 'lucide-react';
import type { ImageAttachment } from '@/types/shirube';
import {
  DIAGRAM_TEMPLATES,
  renderMermaidToSvg,
  sanitizeSvgMarkup,
  svgMarkupToDataUrl,
  type DiagramLanguage,
} from '@/lib/diagrams';
import { makeId } from '@/lib/tree';

interface DiagramStudioModalProps {
  /** 'note' allows inserting as programmable Markdown block or SVG image; 'claim' inserts as SVG image attachment */
  targetMode: 'note' | 'claim';
  onInsertMarkdownBlock?: (markdownBlock: string) => void;
  onInsertSvgImage: (attachment: ImageAttachment) => void;
  onClose: () => void;
}

export default function DiagramStudioModal({
  targetMode,
  onInsertMarkdownBlock,
  onInsertSvgImage,
  onClose,
}: DiagramStudioModalProps) {
  const [language, setLanguage] = useState<DiagramLanguage>('mermaid');
  const [code, setCode] = useState<string>(DIAGRAM_TEMPLATES[1].code);
  const [caption, setCaption] = useState<string>('論理・証明の依存図');
  const [renderedSvg, setRenderedSvg] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Live preview rendering with short debounce
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (language === 'svg') {
        try {
          const safe = sanitizeSvgMarkup(code);
          if (!cancelled) {
            setRenderedSvg(safe);
            setRenderError(null);
          }
        } catch (err) {
          if (!cancelled) {
            setRenderError(
              err instanceof Error ? err.message : 'SVG の構文エラーです。'
            );
          }
        }
      } else {
        void renderMermaidToSvg(code)
          .then((svg) => {
            if (!cancelled) {
              setRenderedSvg(svg);
              setRenderError(null);
            }
          })
          .catch((err) => {
            if (!cancelled) {
              setRenderError(
                err instanceof Error ? err.message : 'Mermaid の構文エラーです。'
              );
            }
          });
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [language, code]);

  const templatesForLang = DIAGRAM_TEMPLATES.filter(
    (t) => t.language === language
  );

  const handleSelectLanguage = (nextLang: DiagramLanguage) => {
    setLanguage(nextLang);
    const first = DIAGRAM_TEMPLATES.find((t) => t.language === nextLang);
    if (first) {
      setCode(first.code);
      setCaption(first.label);
    }
  };

  const handleDownloadSvg = () => {
    if (!renderedSvg) return;
    const blob = new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(caption || 'diagram').replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]+/g, '_')}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(`\`\`\`${language}\n${code.trim()}\n\`\`\``);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleInsertAsCodeBlock = () => {
    if (!onInsertMarkdownBlock || !code.trim()) return;
    onInsertMarkdownBlock(`\n\`\`\`${language}\n${code.trim()}\n\`\`\`\n`);
    onClose();
  };

  const handleInsertAsImage = () => {
    if (!renderedSvg || renderError) return;
    const attachment: ImageAttachment = {
      id: makeId('img'),
      name: `${caption || 'diagram'}.svg`,
      caption: caption.trim() || '図',
      src: svgMarkupToDataUrl(renderedSvg),
    };
    onInsertSvgImage(attachment);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Shapes className="h-4 w-4 text-[#2B4C7E]" />
            <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
              図形スタジオ（プログラマブル図形エディタ）
            </h2>
            <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
              Mermaid / SVG でコードから図を作成・挿入
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Language & Template Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-[#FAF9F6] px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <div className="inline-flex border border-[#CFC9BC] bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleSelectLanguage('mermaid')}
                className={`px-3 py-1 font-medium transition cursor-pointer ${
                  language === 'mermaid'
                    ? 'bg-[#1B1A18] text-[#FAF9F6]'
                    : 'text-[#5C5850] hover:text-[#1B1A18]'
                }`}
              >
                Mermaid（フロー・論理図・シーケンス）
              </button>
              <button
                type="button"
                onClick={() => handleSelectLanguage('svg')}
                className={`px-3 py-1 font-medium transition cursor-pointer ${
                  language === 'svg'
                    ? 'bg-[#1B1A18] text-[#FAF9F6]'
                    : 'text-[#5C5850] hover:text-[#1B1A18]'
                }`}
              >
                SVG（数学座標・可換図式・自由描画）
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-[#8F8A80]">テンプレート:</span>
            {templatesForLang.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setCode(tpl.code);
                  setCaption(tpl.label);
                }}
                title={tpl.description}
                className="border border-[#CFC9BC] bg-white px-2 py-0.5 text-[11px] text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split: Code Editor + Live Preview */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#E6E2D8] overflow-hidden md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Code Pane */}
          <div className="flex min-h-[260px] flex-col bg-white p-4">
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
              <label className="flex flex-1 items-center gap-2 text-[#6E6A63]">
                <span className="shrink-0">キャプション:</span>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="図のタイトル・説明"
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 text-xs text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex shrink-0 items-center gap-1 border border-[#E6E2D8] px-2 py-1 text-[10.5px] text-[#5C5850] hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-[#2C5E47]" /> : <Copy className="h-3 w-3" />}
                {copied ? 'コピー済' : 'MDコピー'}
              </button>
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="min-h-[240px] flex-1 resize-none border border-[#CFC9BC] bg-[#FAF9F6] p-3 font-mono text-xs leading-relaxed text-[#1B1A18] focus:border-[#1B1A18] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Live Preview Pane */}
          <div className="flex min-h-[260px] flex-col bg-[#FAF9F6] p-4">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#6E6A63]">
              <span>ライブプレビュー</span>
              <button
                type="button"
                disabled={!renderedSvg || Boolean(renderError)}
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1 text-[#5C5850] hover:text-[#1B1A18] disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                .svg ダウンロード
              </button>
            </div>
            <div className="flex min-h-[240px] flex-1 items-center justify-center overflow-auto border border-[#E6E2D8] bg-white p-4">
              {renderError ? (
                <div className="flex max-w-md items-start gap-2 border border-[#9B2C2C]/30 bg-[#9B2C2C]/5 p-3 text-xs text-[#9B2C2C]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="whitespace-pre-wrap font-mono text-[11px]">
                    {renderError}
                  </div>
                </div>
              ) : renderedSvg ? (
                <div
                  className="max-w-full [&_svg]:h-auto [&_svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: renderedSvg }}
                />
              ) : (
                <span className="text-xs text-[#8F8A80]">描画中...</span>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2D8] bg-white px-5 py-3">
          <p className="text-[11px] text-[#6E6A63]">
            {targetMode === 'note'
              ? 'ノートへコードブロックとして挿入すると、後からコーディングエージェントも直接編集できます。'
              : '構成（トピックセンテンス）には高精細 SVG 図版として添付され、スライドにもそのまま表示されます。'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
            >
              キャンセル
            </button>
            {targetMode === 'note' && onInsertMarkdownBlock && (
              <button
                type="button"
                disabled={!code.trim()}
                onClick={handleInsertAsCodeBlock}
                className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-45 cursor-pointer"
              >
                <Code2 className="h-3.5 w-3.5" />
                コードブロックとして挿入（推奨）
              </button>
            )}
            <button
              type="button"
              disabled={!renderedSvg || Boolean(renderError)}
              onClick={handleInsertAsImage}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs transition disabled:opacity-45 cursor-pointer ${
                targetMode === 'claim'
                  ? 'border border-[#1B1A18] bg-[#1B1A18] text-[#FAF9F6] hover:bg-[#33312D]'
                  : 'border border-[#CFC9BC] bg-white text-[#1B1A18] hover:border-[#1B1A18]'
              }`}
            >
              <Shapes className="h-3.5 w-3.5" />
              SVG 図版として添付
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
