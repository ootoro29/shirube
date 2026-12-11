'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileText,
  Folder,
  X,
} from 'lucide-react';
import type { DeckItem, NodeItem } from '@/types/shirube';
import { formatKey, type KeyDisplayStyle } from '@/lib/editorSettings';
import { renderFormulaToHtml, renderInlineMathText } from '@/lib/markdown';
import { countClaimChildren, resolveDeckTrail } from '@/lib/tree';
import CodeBlockView from './CodeBlockView';
import ImageGallery from './ImageGallery';
import MarkdownPreview from './MarkdownPreview';

interface SlideViewerModalProps {
  rootDeck: DeckItem;
  macros: Record<string, string>;
  keyDisplayStyle?: KeyDisplayStyle;
  onToggleClaimReview?: (deckId: string, claimId: string) => void;
  onClose: () => void;
}

export default function SlideViewerModal({
  rootDeck,
  macros,
  keyDisplayStyle = 'windows',
  onToggleClaimReview,
  onClose,
}: SlideViewerModalProps) {
  const [deckPath, setDeckPath] = useState<string[]>([rootDeck.id]);
  const [slideIndexByDeck, setSlideIndexByDeck] = useState<Record<string, number>>({});
  const [hoveredClaimId, setHoveredClaimId] = useState<string | null>(null);
  const [pinnedClaimId, setPinnedClaimId] = useState<string | null>(null);
  const [onlyReviewFilter, setOnlyReviewFilter] = useState(false);
  const [activeNode, setActiveNode] = useState<{
    topicSentence: string;
    node: NodeItem;
  } | null>(null);

  const backShortcut = formatKey({ alt: true, key: '←' }, keyDisplayStyle);

  const trail = useMemo(
    () => resolveDeckTrail(rootDeck, deckPath),
    [rootDeck, deckPath]
  );
  const currentDeck = trail[trail.length - 1];
  const parentDeck = trail.length > 1 ? trail[trail.length - 2] : null;
  const allSections = currentDeck.sections;
  const reviewSections = useMemo(
    () => allSections.filter((s) => s.claims.some((c) => c.needsReview)),
    [allSections]
  );
  const sections =
    onlyReviewFilter && reviewSections.length > 0 ? reviewSections : allSections;
  const rawSlideIndex = slideIndexByDeck[currentDeck.id] ?? 0;
  const safeIndex = Math.min(rawSlideIndex, Math.max(0, sections.length - 1));
  const currentSection = sections[safeIndex];

  const handleGoParentDeck = React.useCallback(() => {
    if (trail.length <= 1) return;
    setSlideIndexByDeck((prev) => ({
      ...prev,
      [currentDeck.id]: safeIndex,
    }));
    setDeckPath(trail.slice(0, -1).map((t) => t.id));
    setActiveNode(null);
    setPinnedClaimId(null);
  }, [trail, currentDeck.id, safeIndex]);

  const setCurrentSlideIndex = (updater: number | ((prev: number) => number)) => {
    setSlideIndexByDeck((prev) => {
      const current = Math.min(prev[currentDeck.id] ?? 0, Math.max(0, sections.length - 1));
      const next = typeof updater === 'function' ? updater(current) : updater;
      const clamped = Math.max(0, Math.min(sections.length - 1, next));
      return { ...prev, [currentDeck.id]: clamped };
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeNode) {
          setActiveNode(null);
        } else {
          onClose();
        }
      } else if (
        trail.length > 1 &&
        (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft'))
      ) {
        e.preventDefault();
        handleGoParentDeck();
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSlideIndexByDeck((prev) => ({ ...prev, [currentDeck.id]: 0 }));
        setActiveNode(null);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSlideIndexByDeck((prev) => ({
          ...prev,
          [currentDeck.id]: Math.max(0, sections.length - 1),
        }));
        setActiveNode(null);
      } else if (!e.altKey && (e.key === 'ArrowRight' || e.key === 'PageDown')) {
        setSlideIndexByDeck((prev) => {
          const curr = prev[currentDeck.id] ?? 0;
          return {
            ...prev,
            [currentDeck.id]: Math.min(sections.length - 1, curr + 1),
          };
        });
        setActiveNode(null);
      } else if (!e.altKey && (e.key === 'ArrowLeft' || e.key === 'PageUp')) {
        setSlideIndexByDeck((prev) => {
          const curr = prev[currentDeck.id] ?? 0;
          return {
            ...prev,
            [currentDeck.id]: Math.max(0, curr - 1),
          };
        });
        setActiveNode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentDeck.id,
    sections.length,
    onClose,
    trail.length,
    handleGoParentDeck,
    activeNode,
  ]);

  if (!currentSection) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#1F1E1C] text-[#1B1A18]">
      {/* Top Bar */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#34322E] bg-[#181715] px-5 text-[#E8E4DC]">
        <div className="flex min-w-0 items-center gap-2">
          {trail.map((d, idx) => (
            <React.Fragment key={d.id}>
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#6E6A63]" />}
              <button
                type="button"
                onClick={() => {
                  // Preserve current slide index and restore the target ancestor's saved slide index
                  setSlideIndexByDeck((prev) => ({
                    ...prev,
                    [currentDeck.id]: safeIndex,
                  }));
                  setDeckPath(trail.slice(0, idx + 1).map((t) => t.id));
                  setActiveNode(null);
                  setPinnedClaimId(null);
                }}
                className={`font-editorial truncate text-sm cursor-pointer ${
                  idx === trail.length - 1
                    ? 'text-white'
                    : 'text-[#9E9990] hover:text-white'
                }`}
              >
                {d.title}
              </button>
            </React.Fragment>
          ))}
          <span className="ml-2 font-mono text-xs text-[#9E9990]">
            {String(safeIndex + 1).padStart(2, '0')} /{' '}
            {String(sections.length).padStart(2, '0')}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs">
          {parentDeck && (
            <button
              type="button"
              onClick={handleGoParentDeck}
              title={`元のページ「${parentDeck.title}」へ戻る (${backShortcut} / Backspace)`}
              className="inline-flex items-center gap-1.5 border border-[#4A4741] bg-[#262522] px-2.5 py-0.5 text-[11px] text-[#E8E4DC] transition hover:border-white hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3 shrink-0" />
              <span className="max-w-[160px] truncate">
                {parentDeck.title ? `「${parentDeck.title}」へ戻る` : '元のページへ戻る'}
              </span>
              <kbd className="hidden font-mono text-[9.5px] text-[#9E9990] sm:inline">
                {backShortcut}
              </kbd>
            </button>
          )}
          {reviewSections.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyReviewFilter((v) => !v)}
              title="要復習マークのあるスライドのみ表示"
              className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] transition cursor-pointer ${
                onlyReviewFilter
                  ? 'border-[#D4A154] bg-[#8A5A12] text-white'
                  : 'border-[#3D3B36] text-[#C8C3B9] hover:border-[#8F8A80] hover:text-white'
              }`}
            >
              <Bookmark className="h-3 w-3" />
              要復習 ({reviewSections.length})
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs text-[#D5D0C7] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
            閉じる
          </button>
        </div>
      </div>

      {/* Main Split Canvas (horizontal on wide, vertical on half-screen) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Slide Sheet — scrollable for structural visualization regardless of content size */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center p-3 sm:p-5 md:p-8">
          <div className="flex h-full max-h-[82vh] w-full max-w-4xl flex-col overflow-y-auto bg-[#FAF9F6] px-5 py-6 shadow-2xl sm:px-10 sm:py-10 md:px-14 md:py-12">
            <p className="font-mono text-xs text-[#8F8A80]">
              {String(safeIndex + 1).padStart(2, '0')}
            </p>
            <h1 className="font-editorial mt-2 border-b border-[#CFC9BC] pb-4 text-xl font-semibold leading-snug text-[#1B1A18] sm:pb-5 sm:text-2xl md:text-3xl">
              {currentSection.heading || '無題のセクション'}
            </h1>

            <div className="mt-6 space-y-5 sm:mt-8 sm:space-y-6">
              {currentSection.claims.map((claim) => {
                const counts = countClaimChildren(claim);
                const isRevealed =
                  hoveredClaimId === claim.id || pinnedClaimId === claim.id;
                const sentenceHtml = renderInlineMathText(
                  claim.topicSentence,
                  macros
                );
                const formulaHtml = renderFormulaToHtml(claim.keyFormula, macros);

                return (
                  <div
                    key={claim.id}
                    onMouseEnter={() => setHoveredClaimId(claim.id)}
                    onMouseLeave={() => setHoveredClaimId(null)}
                    onClick={() => {
                      if (counts.total > 0) {
                        setPinnedClaimId((curr) =>
                          curr === claim.id ? null : claim.id
                        );
                      }
                    }}
                    className={`border-l-2 py-2.5 pl-4 pr-3 transition sm:pl-5 sm:pr-4 ${
                      counts.total > 0 ? 'cursor-pointer' : ''
                    } ${
                      isRevealed && counts.total > 0
                        ? 'border-[#2B4C7E] bg-white'
                        : 'border-[#CFC9BC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className="font-editorial text-base leading-relaxed text-[#1B1A18] sm:text-lg md:text-xl"
                        dangerouslySetInnerHTML={{
                          __html: sentenceHtml || '（未入力の主張）',
                        }}
                      />
                      <div className="mt-1 flex shrink-0 items-center gap-2">
                        {onToggleClaimReview && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleClaimReview(currentDeck.id, claim.id);
                            }}
                            title={
                              claim.needsReview
                                ? '要復習マークを外す'
                                : '要復習マークをつける'
                            }
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] transition cursor-pointer ${
                              claim.needsReview
                                ? 'bg-[#B7791F]/15 font-medium text-[#8A5A12]'
                                : 'text-[#A6A198] hover:text-[#1B1A18]'
                            }`}
                          >
                            <Bookmark className="h-3 w-3" />
                            {claim.needsReview && <span>要復習</span>}
                          </button>
                        )}
                        {counts.total > 0 && (
                          <span className="font-mono text-[11px] text-[#8F8A80]">
                            {counts.decks > 0 && `構成 ${counts.decks}`}
                            {counts.decks > 0 && counts.nodes > 0 && ' · '}
                            {counts.nodes > 0 && `ノート ${counts.nodes}`}
                          </span>
                        )}
                      </div>
                    </div>

                    {formulaHtml && (
                      <div
                        className="shirube-formula mt-3 text-[#2C2A27]"
                        dangerouslySetInnerHTML={{ __html: formulaHtml }}
                      />
                    )}

                    {claim.keyCode && claim.keyCode.code.trim() && (
                      <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                        <CodeBlockView snippet={claim.keyCode} />
                      </div>
                    )}

                    {claim.keyBullets && claim.keyBullets.trim() && (
                      <div
                        className="mt-3 text-sm"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MarkdownPreview
                          markdown={claim.keyBullets}
                          macros={macros}
                        />
                      </div>
                    )}

                    {claim.images && claim.images.length > 0 && (
                      <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                        <ImageGallery images={claim.images} />
                      </div>
                    )}

                    {/* Children are hidden by default and revealed on hover/click */}
                    {isRevealed && claim.children.length > 0 && (
                      <div
                        className="mt-3 flex flex-wrap gap-2 border-t border-[#ECE8DF] pt-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {claim.children.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => {
                              if (child.kind === 'node') {
                                setActiveNode({
                                  topicSentence: claim.topicSentence,
                                  node: child,
                                });
                              } else {
                                // Save parent's current slide index before drilling into child deck
                                setSlideIndexByDeck((prev) => ({
                                  ...prev,
                                  [currentDeck.id]: safeIndex,
                                  [child.id]: 0,
                                }));
                                setDeckPath([...trail.map((t) => t.id), child.id]);
                                setActiveNode(null);
                                setPinnedClaimId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1 text-xs text-[#1B1A18] transition hover:border-[#2B4C7E] hover:text-[#2B4C7E] cursor-pointer"
                          >
                            {child.kind === 'deck' ? (
                              <Folder className="h-3.5 w-3.5 text-[#2B4C7E]" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-[#6E6A63]" />
                            )}
                            <span>{child.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Slide Navigation */}
          <div className="mt-3 flex items-center gap-6 text-[#D5D0C7] sm:mt-5">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => {
                setCurrentSlideIndex((i) => Math.max(0, i - 1));
                setActiveNode(null);
                setPinnedClaimId(null);
              }}
              className="inline-flex items-center gap-1 text-xs transition hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              前へ
            </button>

            <span className="font-mono text-xs text-[#9E9990]">
              {safeIndex + 1} / {sections.length}
            </span>

            <button
              type="button"
              disabled={safeIndex >= sections.length - 1}
              onClick={() => {
                setCurrentSlideIndex((i) => Math.min(sections.length - 1, i + 1));
                setActiveNode(null);
                setPinnedClaimId(null);
              }}
              className="inline-flex items-center gap-1 text-xs transition hover:text-white disabled:opacity-30 cursor-pointer"
            >
              次へ
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Opened Node Panel (bottom half on half-screen, right split on wide) */}
        {activeNode && (
          <aside className="flex h-[48%] w-full shrink-0 flex-col border-t border-[#34322E] bg-white lg:h-full lg:w-[44%] lg:max-w-[640px] lg:min-w-[360px] lg:border-l lg:border-t-0">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E2D8] bg-[#FAF9F6] px-5 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] tracking-[0.12em] text-[#8F8A80]">
                  ノート
                </p>
                <h2 className="font-editorial mt-1 text-sm font-semibold text-[#1B1A18] sm:text-base">
                  {activeNode.node.title}
                </h2>
                <p
                  className="mt-1 truncate text-xs text-[#6E6A63]"
                  dangerouslySetInnerHTML={{
                    __html: `↳ ${renderInlineMathText(activeNode.topicSentence, macros)}`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveNode(null)}
                className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
              {activeNode.node.content.trim() ||
              (activeNode.node.images && activeNode.node.images.length > 0) ? (
                <div className="space-y-4">
                  {activeNode.node.content.trim() && (
                    <MarkdownPreview
                      markdown={activeNode.node.content}
                      macros={macros}
                    />
                  )}
                  <ImageGallery images={activeNode.node.images ?? []} />
                </div>
              ) : (
                <p className="text-xs text-[#8F8A80]">まだ内容が記述されていません。</p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
