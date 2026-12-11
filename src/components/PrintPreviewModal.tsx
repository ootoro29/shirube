'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Printer, X } from 'lucide-react';
import type { DeckItem } from '@/types/shirube';
import {
  buildPrintableDeckHtml,
  triggerIframePrintWithTitle,
} from '@/lib/printExport';

interface PrintPreviewModalProps {
  deck: DeckItem;
  macros: Record<string, string>;
  onClose: () => void;
}

export default function PrintPreviewModal({
  deck,
  macros,
  onClose,
}: PrintPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [docTitle, setDocTitle] = useState(deck.title || '無題の文書');
  const [srcDoc, setSrcDoc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setSrcDoc(null);

    void buildPrintableDeckHtml(deck, macros)
      .then(({ title, html }) => {
        if (cancelled) return;
        setDocTitle(title);
        setSrcDoc(html);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'PDF プレビューの生成に失敗しました。'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [deck, macros]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePrint = async () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    setPrinting(true);
    try {
      await triggerIframePrintWithTitle(iframe, docTitle);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/55 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="PDF・印刷プレビュー"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90vh] w-full max-w-5xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-2xl"
      >
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-4 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Printer className="h-4 w-4 shrink-0 text-[#2B4C7E]" />
            <span className="font-editorial truncate text-sm font-semibold text-[#1B1A18]">
              {docTitle}.pdf
            </span>
            <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
              A4 見返しプレビュー（そのまま PDF 保存可）
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!srcDoc || printing}
              onClick={() => void handlePrint()}
              className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
            >
              {printing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              <span>PDF 保存 / 印刷</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              title="閉じる (Esc)"
              className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* A4 Preview Canvas */}
        <div className="relative flex-1 overflow-hidden bg-[#EFECE4]">
          {error ? (
            <div className="flex h-full items-center justify-center p-6 text-xs text-[#9B2C2C]">
              {error}
            </div>
          ) : !srcDoc ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-[#6E6A63]">
              <Loader2 className="h-4 w-4 animate-spin text-[#2B4C7E]" />
              数式・図形を A4 組版しています...
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title={`${docTitle} 印刷プレビュー`}
              srcDoc={srcDoc}
              className="h-full w-full border-0"
            />
          )}
        </div>
      </div>
    </div>
  );
}
