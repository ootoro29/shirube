'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { extractArxivId } from '@/lib/citations';
import { renderInlineMathText, renderMarkdownToHtml } from '@/lib/markdown';
import {
  buildPaperMarkdown,
  convertPdfToStructuredPaper,
  fetchArxivStructuredPaper,
  formatParagraphForMemo,
  parsePlainTextToStructuredPaper,
  type PaperParagraph,
  type StructuredPaper,
} from '@/lib/paperReader';

export interface ReferencePdfTarget {
  title: string;
  url: string;
  arxivId?: string;
  file?: File;
  isObjectUrl?: boolean;
}

interface PaperReaderPaneProps {
  target: ReferencePdfTarget;
  macros: Record<string, string>;
  onAppendToMemo: (snippet: string, notice?: string) => void;
  onClose: () => void;
}

type ReaderTab = 'structure' | 'pdf' | 'markdown';

export default function PaperReaderPane({
  target,
  macros,
  onAppendToMemo,
  onClose,
}: PaperReaderPaneProps) {
  const detectedArxivId = target.arxivId || extractArxivId(target.url) || undefined;

  const [tab, setTab] = useState<ReaderTab>(detectedArxivId ? 'structure' : 'pdf');
  const [paper, setPaper] = useState<StructuredPaper | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skeletonOnly, setSkeletonOnly] = useState(true);
  const [expandedParaIds, setExpandedParaIds] = useState<Record<string, boolean>>({});
  const [showToc, setShowToc] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // Auto-load arXiv HTML (falling back to PDF->MD) when opening an arXiv paper
  useEffect(() => {
    let cancelled = false;
    setPaper(null);
    setError(null);
    setExpandedParaIds({});

    const loadInitial = async () => {
      if (detectedArxivId) {
        setLoading(true);
        try {
          const loaded = await fetchArxivStructuredPaper(
            detectedArxivId,
            target.title
          );
          if (!cancelled) {
            setPaper(loaded);
            setTab('structure');
          }
        } catch {
          // Automatically fall back to PDF -> MD extraction via bridge
          try {
            const fromPdf = await convertPdfToStructuredPaper({
              pdfUrl: target.url,
              title: target.title,
            });
            if (!cancelled) {
              setPaper(fromPdf);
              setTab('structure');
            }
          } catch (err) {
            if (!cancelled) {
              setError(
                err instanceof Error
                  ? err.message
                  : '構造読解の読み込みに失敗しました。PDF 表示タブまたはテキスト貼り付けをご利用ください。'
              );
              setTab('pdf');
            }
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [detectedArxivId, target.title, target.url]);

  const handleExtractPdfToStructure = async () => {
    setError(null);
    setLoading(true);
    try {
      const extracted = await convertPdfToStructuredPaper({
        file: target.file,
        pdfUrl: target.file ? undefined : target.url,
        title: target.title,
      });
      setPaper(extracted);
      setTab('structure');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'PDF からの構造抽出に失敗しました。'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) return;
    const parsed = parsePlainTextToStructuredPaper(pasteText, target.title, 'text');
    setPaper(parsed);
    setError(null);
    setTab('structure');
  };

  const togglePara = (id: string) => {
    setExpandedParaIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderParagraphCard = (p: PaperParagraph, idxLabel?: string) => {
    const kind = p.kind || 'paragraph';

    // Display Equation Block
    if (kind === 'equation' && p.mathLatex) {
      const eqHtml = renderMarkdownToHtml(`$$\n${p.mathLatex}\n$$`, macros);
      return (
        <div
          key={p.id}
          className="group border border-[#E6E2D8] border-l-2 border-l-[#2B4C7E] bg-[#FAF9F6] px-3 py-2 transition hover:bg-white"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-medium text-[#2B4C7E]">
              {p.label ? `式 ${p.label}` : '数式'}
            </span>
            <button
              type="button"
              onClick={() =>
                onAppendToMemo(
                  formatParagraphForMemo(p, false),
                  '独立数式をメモ帳へ追加しました'
                )
              }
              title="この数式を $$ ... $$ としてメモ帳へ送る"
              className="inline-flex shrink-0 items-center gap-0.5 border border-[#E6E2D8] bg-white px-1.5 py-0.5 text-[10px] text-[#2B4C7E] opacity-85 transition hover:border-[#2B4C7E] hover:opacity-100 cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5" />
              $$ メモへ
            </button>
          </div>
          <div
            className="overflow-x-auto text-[12px] text-[#1B1A18]"
            dangerouslySetInnerHTML={{ __html: eqHtml }}
          />
        </div>
      );
    }

    // Proof Block (collapsed by default in skeleton mode)
    if (kind === 'proof') {
      const isExpanded = !skeletonOnly || Boolean(expandedParaIds[p.id]);
      const fullHtml = renderInlineMathText(p.fullText, macros);
      return (
        <div
          key={p.id}
          className="border border-dashed border-[#CFC9BC] bg-[#FAF9F6]/70 px-3 py-1.5 text-[11.5px]"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => togglePara(p.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown className="h-3 w-3 shrink-0 text-[#2B4C7E]" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 text-[#8F8A80]" />
              )}
              <span className="font-mono text-[10.5px] font-medium text-[#6E6A63]">
                {p.label || 'Proof'}
              </span>
              {!isExpanded && (
                <span className="truncate text-[10.5px] text-[#8F8A80]">
                  （クリックで証明を展開）
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                onAppendToMemo(
                  formatParagraphForMemo(p, true),
                  '証明をメモ帳へ追加しました'
                )
              }
              className="inline-flex shrink-0 items-center gap-0.5 border border-[#E6E2D8] bg-white px-1.5 py-0.5 text-[10px] text-[#2B4C7E] opacity-80 transition hover:border-[#2B4C7E] hover:opacity-100 cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5" />
              メモへ
            </button>
          </div>
          {isExpanded && (
            <div
              className="mt-1.5 border-t border-[#E6E2D8] pt-1.5 leading-relaxed text-[#4A4740]"
              dangerouslySetInnerHTML={{ __html: fullHtml }}
            />
          )}
        </div>
      );
    }

    const isExpanded = !skeletonOnly || Boolean(expandedParaIds[p.id]);
    const topicHtml = renderInlineMathText(p.topicSentence, macros);
    const supportHtml = p.supportingText
      ? renderInlineMathText(p.supportingText, macros)
      : '';

    const cardBorderClass =
      kind === 'theorem'
        ? 'border border-[#2B4C7E]/30 border-l-3 border-l-[#2B4C7E] bg-[#F5F8FC]'
        : kind === 'figure'
          ? 'border border-[#E6E2D8] bg-[#FAF9F6]'
          : 'border-l-2 border-[#CFC9BC] bg-white hover:border-[#2B4C7E]';

    return (
      <div
        key={p.id}
        className={`group py-2.5 pl-3 pr-2.5 transition ${cardBorderClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => p.supportingText && togglePara(p.id)}
            className="flex min-w-0 flex-1 items-start gap-1.5 text-left cursor-pointer"
          >
            {p.supportingText ? (
              isExpanded ? (
                <ChevronDown className="mt-1 h-3 w-3 shrink-0 text-[#2B4C7E]" />
              ) : (
                <ChevronRight className="mt-1 h-3 w-3 shrink-0 text-[#8F8A80]" />
              )
            ) : (
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#CFC9BC]" />
            )}
            <div className="min-w-0 flex-1">
              {p.label ? (
                <span
                  className={`mr-1.5 inline-block px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                    kind === 'theorem'
                      ? 'bg-[#2B4C7E] text-white'
                      : 'border border-[#CFC9BC] bg-white text-[#5C5850]'
                  }`}
                >
                  {p.label}
                </span>
              ) : (
                idxLabel && (
                  <span className="mr-1.5 font-mono text-[10px] text-[#8F8A80]">
                    {idxLabel}
                  </span>
                )
              )}
              <span
                className={`font-editorial leading-relaxed text-[#1B1A18] ${
                  kind === 'figure' ? 'text-[11.5px] text-[#5C5850]' : 'text-[12.5px] font-medium'
                }`}
                dangerouslySetInnerHTML={{ __html: topicHtml }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onAppendToMemo(
                formatParagraphForMemo(p, true),
                kind === 'theorem'
                  ? '定理・定義をメモ帳へ追加しました'
                  : '段落の主張と根拠をメモ帳へ追加しました'
              )
            }
            title="このブロックの主張と根拠をメモ帳へ送る"
            className="inline-flex shrink-0 items-center gap-0.5 border border-[#E6E2D8] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] text-[#2B4C7E] opacity-80 transition hover:border-[#2B4C7E] hover:bg-white hover:opacity-100 cursor-pointer"
          >
            <Plus className="h-2.5 w-2.5" />
            メモへ
          </button>
        </div>

        {isExpanded && supportHtml && (
          <div
            className="mt-1.5 border-t border-[#F2EFE8] pl-4 pt-1.5 text-[11.5px] leading-relaxed text-[#5C5850]"
            dangerouslySetInnerHTML={{ __html: supportHtml }}
          />
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="参照PDFリーダー"
      className="flex h-[40%] max-h-[340px] w-full shrink-0 flex-col border-b border-[#CFC9BC] bg-[#FAF9F6] lg:h-full lg:max-h-none lg:w-[42%] lg:border-b-0 lg:border-r"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-3 py-1.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" />
          <span className="font-editorial truncate font-semibold text-[#1B1A18]">
            {target.title}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Mode Tabs */}
          <div className="inline-flex border border-[#E6E2D8] bg-[#FAF9F6] p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => setTab('structure')}
              className={`px-2 py-0.5 transition cursor-pointer ${
                tab === 'structure'
                  ? 'bg-white font-medium text-[#2B4C7E] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              構造読解
            </button>
            <button
              type="button"
              onClick={() => setTab('pdf')}
              className={`px-2 py-0.5 transition cursor-pointer ${
                tab === 'pdf'
                  ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => setTab('markdown')}
              className={`px-2 py-0.5 transition cursor-pointer ${
                tab === 'markdown'
                  ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              MD
            </button>
          </div>

          {!target.isObjectUrl && (
            <a
              href={target.url}
              target="_blank"
              rel="noopener noreferrer"
              title="別タブで開く"
              className="p-1 text-[#6E6A63] hover:text-[#1B1A18]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            title="論文リーダーを閉じる"
            className="p-1 text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tab 1: Paragraph-Writing Structural Visualizer */}
      {tab === 'structure' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Sub-toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-[#FAF9F6] px-3 py-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSkeletonOnly((v) => !v)}
                className={`inline-flex items-center gap-1 border px-2 py-0.5 transition cursor-pointer ${
                  skeletonOnly
                    ? 'border-[#2B4C7E] bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                    : 'border-[#CFC9BC] bg-white text-[#5C5850]'
                }`}
              >
                {skeletonOnly ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
                {skeletonOnly ? '骨格モード（第1文のみ）' : '全文展開中'}
              </button>
              {paper && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowToc((v) => !v)}
                    className={`border px-2 py-0.5 text-[10.5px] transition cursor-pointer ${
                      showToc
                        ? 'border-[#1B1A18] bg-[#1B1A18] text-white'
                        : 'border-[#CFC9BC] bg-white text-[#5C5850] hover:border-[#1B1A18]'
                    }`}
                  >
                    目次 ({paper.sections.length})
                  </button>
                  <span className="text-[10px] text-[#8F8A80]">
                    {paper.sourceKind === 'arxiv-html'
                      ? 'arXiv HTML'
                      : paper.sourceKind === 'pdf'
                        ? 'PDF 抽出'
                        : 'テキスト解析'}
                  </span>
                </>
              )}
            </div>

            {paper && (
              <button
                type="button"
                onClick={() =>
                  onAppendToMemo(
                    buildPaperMarkdown(paper.title, paper.sections, {
                      skeletonOnly: true,
                    }),
                    '論文の骨格（セクション＋各段落の第1文）をメモ帳へ転送しました'
                  )
                }
                className="inline-flex items-center gap-1 border border-[#2B4C7E] bg-[#2B4C7E] px-2 py-0.5 text-[10.5px] text-white transition hover:bg-[#223D66] cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                骨格を一括メモ化
              </button>
            )}
          </div>

          {showToc && paper && (
            <div className="max-h-44 overflow-y-auto border-b border-[#E6E2D8] bg-white px-3 py-2 text-[11px]">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8F8A80]">
                セクション目次（クリックで移動）
              </div>
              <div className="space-y-0.5">
                {paper.sections.map((sec) => {
                  const lvl = sec.level || 1;
                  const indent =
                    lvl >= 4 ? 'pl-6' : lvl === 3 ? 'pl-4' : lvl === 2 ? 'pl-2' : '';
                  return (
                    <button
                      key={`toc-${sec.id}`}
                      type="button"
                      onClick={() => {
                        document
                          .getElementById(`paper-sec-${sec.id}`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        setShowToc(false);
                      }}
                      className={`block w-full truncate py-0.5 text-left text-[#4A4740] hover:text-[#2B4C7E] cursor-pointer ${indent}`}
                      dangerouslySetInnerHTML={{
                        __html: renderInlineMathText(sec.heading, macros),
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3.5">
            {loading ? (
              <div className="flex h-40 items-center justify-center gap-2 text-xs text-[#6E6A63]">
                <Loader2 className="h-4 w-4 animate-spin text-[#2B4C7E]" />
                論文のセクション・パラグラフ構造を解析しています...
              </div>
            ) : paper ? (
              <div className="space-y-4">
                {paper.abstract && (
                  <section className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
                      Abstract
                    </div>
                    {renderParagraphCard(paper.abstract)}
                  </section>
                )}

                {paper.sections.map((sec, sIdx) => {
                  const lvl = sec.level || 1;
                  const indentClass =
                    lvl >= 4 ? 'pl-4' : lvl === 3 ? 'pl-2.5' : lvl === 2 ? 'pl-1' : '';
                  const headingClass =
                    lvl === 1
                      ? 'text-[13px] font-semibold text-[#1B1A18]'
                      : lvl === 2
                        ? 'text-[12px] font-semibold text-[#2E2D2A]'
                        : 'text-[11.5px] font-medium text-[#4A4740]';
                  return (
                    <section
                      key={sec.id}
                      id={`paper-sec-${sec.id}`}
                      className={`space-y-2 ${indentClass}`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[#E6E2D8] pb-1">
                        <h3 className={`font-editorial ${headingClass}`}>
                          <span className="mr-1.5 font-mono text-[10px] text-[#2B4C7E]">
                            {String(sIdx + 1).padStart(2, '0')}
                          </span>
                          <span
                            dangerouslySetInnerHTML={{
                              __html: renderInlineMathText(sec.heading, macros),
                            }}
                          />
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            onAppendToMemo(
                              `# ${sec.heading}`,
                              `セクション見出し「${sec.heading}」をメモ帳へ追加しました`
                            )
                          }
                          className="shrink-0 text-[10px] text-[#2B4C7E] hover:underline cursor-pointer"
                        >
                          + # 節をメモへ
                        </button>
                      </div>
                      <div className="space-y-2">
                        {sec.paragraphs.map((p, pIdx) =>
                          renderParagraphCard(p, `P${pIdx + 1}`)
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3 border border-[#E6E2D8] bg-white p-4 text-xs text-[#5C5850]">
                {error && <p className="text-[11px] text-[#9B2C2C]">{error}</p>}
                <p className="leading-relaxed">
                  この PDF からテキストを抽出し、パラグラフライティング（第 1 文＝主張 / 第 2 文以降＝根拠）として構造化表示できます。
                </p>
                <button
                  type="button"
                  onClick={() => void handleExtractPdfToStructure()}
                  className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  PDF → MD 構造抽出を実行
                </button>
                <div className="border-t border-[#F0EDE6] pt-3">
                  <label className="mb-1 block text-[11px] text-[#6E6A63]">
                    または論文テキストを貼り付けて構造読解する（オフライン・Web 版対応）
                  </label>
                  <textarea
                    rows={4}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="PDF からコピーした本文をそのまま貼り付け..."
                    className="w-full border border-[#CFC9BC] bg-[#FAF9F6] p-2 text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!pasteText.trim()}
                    onClick={handleParsePastedText}
                    className="mt-1.5 border border-[#CFC9BC] bg-white px-2.5 py-1 text-[11px] text-[#1B1A18] hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                  >
                    貼り付けた本文を構造読解
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Native PDF Viewer */}
      {tab === 'pdf' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6E2D8] bg-[#FAF9F6] px-3 py-1 text-[10.5px] text-[#6E6A63]">
            <span>PDF 原文表示</span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleExtractPdfToStructure()}
              className="inline-flex items-center gap-1 text-[#2B4C7E] hover:underline disabled:opacity-40 cursor-pointer"
            >
              <FileText className="h-3 w-3" />
              {loading ? '抽出中...' : 'PDF → MD 構造読解に変換'}
            </button>
          </div>
          <iframe
            src={target.url}
            title={`参照PDF: ${target.title}`}
            className="min-h-0 flex-1 border-0 bg-white"
          />
        </div>
      )}

      {/* Tab 3: Extracted Markdown Source */}
      {tab === 'markdown' && (
        <div className="flex min-h-0 flex-1 flex-col bg-white p-3.5 text-xs">
          {paper ? (
            <>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] text-[#6E6A63]">
                  抽出された Markdown（Shirube 構造変換ルール準拠）
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onAppendToMemo(
                      paper.rawMarkdown,
                      '抽出した論文 Markdown をメモ帳へ追記しました'
                    )
                  }
                  className="border border-[#2B4C7E] bg-[#2B4C7E] px-2.5 py-1 text-[11px] text-white hover:bg-[#223D66] cursor-pointer"
                >
                  全文をメモ帳へ送る
                </button>
              </div>
              <pre className="min-h-0 flex-1 overflow-auto border border-[#E6E2D8] bg-[#FAF9F6] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#1B1A18]">
                {paper.rawMarkdown}
              </pre>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[#8F8A80]">
              <p>まだ Markdown が抽出されていません。</p>
              <button
                type="button"
                onClick={() => void handleExtractPdfToStructure()}
                className="border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
              >
                PDF から Markdown を抽出する
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
