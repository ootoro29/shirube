'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, FileText, Folder, Hash, Search, X } from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import { searchShirubeDocument, type SearchHit } from '@/lib/search';

interface QuickSearchModalProps {
  document: ShirubeDocument;
  onSelectHit: (hit: SearchHit) => void;
  onClose: () => void;
}

export default function QuickSearchModal({
  document,
  onSelectHit,
  onClose,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const hits = useMemo(
    () => searchShirubeDocument(document, query, { onlyNeedsReview: onlyReview }),
    [document, query, onlyReview]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, onlyReview]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(Math.max(0, hits.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && hits[activeIndex]) {
      e.preventDefault();
      onSelectHit(hits[activeIndex]);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#1B1A18]/40 px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="flex max-h-[70vh] w-full max-w-xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-2xl"
      >
        {/* Search Bar */}
        <div className="flex items-center gap-2.5 border-b border-[#E6E2D8] bg-white px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#8F8A80]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="構成・主張・ノート本文・数式を横断検索..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOnlyReview((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[11px] transition cursor-pointer ${
              onlyReview
                ? 'border-[#B7791F] bg-[#B7791F]/15 font-medium text-[#8A5A12]'
                : 'border-[#CFC9BC] bg-[#FAF9F6] text-[#6E6A63] hover:text-[#1B1A18]'
            }`}
          >
            <Bookmark className="h-3 w-3" />
            要復習のみ
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-[#ECE8DF]">
          {hits.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#8F8A80]">
              {onlyReview
                ? '「要復習」マークのついた主張はまだありません。'
                : '該当する構成・主張・ノートが見つかりませんでした。'}
            </div>
          ) : (
            hits.slice(0, 60).map((hit, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onSelectHit(hit);
                    onClose();
                  }}
                  className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition cursor-pointer ${
                    selected ? 'bg-white' : 'bg-[#FAF9F6] hover:bg-white'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {hit.kind === 'deck' ? (
                      <Folder className="h-3.5 w-3.5 text-[#2B4C7E]" />
                    ) : hit.kind === 'node' ? (
                      <FileText className="h-3.5 w-3.5 text-[#2C5E47]" />
                    ) : (
                      <Hash className="h-3.5 w-3.5 text-[#8F8A80]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#1B1A18]">
                        {hit.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#8F8A80]">
                        {hit.kind === 'deck'
                          ? '構成'
                          : hit.kind === 'node'
                            ? 'ノート'
                            : '主張'}
                      </span>
                      {hit.needsReview && (
                        <span className="shrink-0 bg-[#B7791F]/15 px-1.5 py-0.2 text-[9.5px] font-medium text-[#8A5A12]">
                          要復習
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] text-[#8F8A80]">
                      {hit.breadcrumb}
                    </div>
                    {hit.snippet && (
                      <div className="mt-0.5 truncate font-mono text-[10.5px] text-[#5C5850]">
                        {hit.snippet}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-[#E6E2D8] bg-white px-4 py-2 text-[10px] text-[#8F8A80]">
          <span>{hits.length} 件ヒット</span>
          <span>↑↓ で選択 · Enter で移動 · Esc で閉じる</span>
        </div>
      </div>
    </div>
  );
}
