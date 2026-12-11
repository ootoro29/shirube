'use client';

import React, { useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { PaperReference } from '@/types/shirube';
import {
  fetchArxivReference,
  formatMarkdownBibliographyLine,
  formatShortCitation,
  parseBibtexEntries,
  serializeReferencesToBibtex,
} from '@/lib/citations';

interface CitationsModalProps {
  references: PaperReference[];
  highlightCiteKey?: string | null;
  onUpdateReferences: (next: PaperReference[]) => void;
  onCreateReadingNote: (ref: PaperReference) => void;
  onOpenPdfSideBySide: (
    title: string,
    url: string,
    options?: { isObjectUrl?: boolean; arxivId?: string; file?: File }
  ) => void;
  onClose: () => void;
}

export default function CitationsModal({
  references,
  highlightCiteKey = null,
  onUpdateReferences,
  onCreateReadingNote,
  onOpenPdfSideBySide,
  onClose,
}: CitationsModalProps) {
  const [addMode, setAddMode] = useState<'arxiv' | 'bibtex'>('arxiv');
  const [arxivInput, setArxivInput] = useState('');
  const [bibtexInput, setBibtexInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const localPdfInputRef = useRef<HTMLInputElement | null>(null);

  const mergeAdded = (added: PaperReference[]) => {
    const existingKeys = new Set(references.map((r) => r.citeKey.toLowerCase()));
    const deduped = added.map((item) => {
      let key = item.citeKey;
      let suffix = 2;
      while (existingKeys.has(key.toLowerCase())) {
        key = `${item.citeKey}_${suffix}`;
        suffix++;
      }
      existingKeys.add(key.toLowerCase());
      return { ...item, citeKey: key };
    });
    onUpdateReferences([...deduped, ...references]);
    return deduped.length;
  };

  const handleFetchArxiv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arxivInput.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const ref = await fetchArxivReference(arxivInput);
      mergeAdded([ref]);
      setArxivInput('');
      setNotice(`「${ref.title}」(@${ref.citeKey}) を追加しました`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'arXiv 書誌の取得に失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportBibtex = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = parseBibtexEntries(bibtexInput);
    if (parsed.length === 0) {
      setError(
        '有効な BibTeX エントリ（@article{...} 等）が読み取れませんでした。'
      );
      return;
    }
    const count = mergeAdded(parsed);
    setBibtexInput('');
    setNotice(`${count} 件の BibTeX 文献を追加しました`);
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1400);
    });
  };

  const handleDownloadBib = () => {
    if (references.length === 0) return;
    const bib = serializeReferencesToBibtex(references);
    const blob = new Blob([bib], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = 'references.bib';
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePickLocalPdf = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    onOpenPdfSideBySide(file.name.replace(/\.pdf$/i, ''), objUrl, {
      isObjectUrl: true,
      file,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/50 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="文献・論文ライブラリ"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-[#2B4C7E]" />
            <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
              文献・論文ライブラリ
            </h2>
            <span className="font-mono text-[11px] text-[#8F8A80]">
              ({references.length})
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Hidden local PDF picker */}
          <input
            ref={localPdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              handlePickLocalPdf(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Add Paper Panel */}
          <div className="border border-[#E6E2D8] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex border border-[#E6E2D8] bg-[#FAF9F6] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('arxiv');
                    setError(null);
                  }}
                  className={`px-2.5 py-1 transition cursor-pointer ${
                    addMode === 'arxiv'
                      ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                      : 'text-[#6E6A63] hover:text-[#1B1A18]'
                  }`}
                >
                  arXiv ID / URL から取得
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('bibtex');
                    setError(null);
                  }}
                  className={`px-2.5 py-1 transition cursor-pointer ${
                    addMode === 'bibtex'
                      ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                      : 'text-[#6E6A63] hover:text-[#1B1A18]'
                  }`}
                >
                  BibTeX 貼り付け
                </button>
              </div>

              <button
                type="button"
                onClick={() => localPdfInputRef.current?.click()}
                className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1 text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] cursor-pointer"
              >
                <FileText className="h-3 w-3 text-[#2B4C7E]" />
                手元の PDF を横に並べて読む
              </button>
            </div>

            {addMode === 'arxiv' ? (
              <form onSubmit={(e) => void handleFetchArxiv(e)} className="flex gap-2">
                <input
                  type="text"
                  value={arxivInput}
                  onChange={(e) => setArxivInput(e.target.value)}
                  placeholder="例: 1706.03762 または https://arxiv.org/abs/1706.03762"
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs text-[#1B1A18] focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !arxivInput.trim()}
                  className="inline-flex shrink-0 items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  取得して追加
                </button>
              </form>
            ) : (
              <form onSubmit={handleImportBibtex} className="space-y-2">
                <textarea
                  rows={4}
                  value={bibtexInput}
                  onChange={(e) => setBibtexInput(e.target.value)}
                  placeholder={`@inproceedings{vaswani2017attention,\n  title={Attention Is All You Need},\n  author={Vaswani, Ashish and Shazeer, Noam},\n  booktitle={NeurIPS},\n  year={2017}\n}`}
                  className="w-full resize-y border border-[#CFC9BC] bg-[#FAF9F6] p-2.5 font-mono text-[11px] leading-relaxed text-[#1B1A18] focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!bibtexInput.trim()}
                    className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    BibTeX を取り込む
                  </button>
                </div>
              </form>
            )}

            {error && (
              <p className="mt-2 text-[11px] text-[#9B2C2C]">{error}</p>
            )}
            {notice && (
              <p className="mt-2 text-[11px] text-[#2C5E47]">{notice}</p>
            )}
          </div>

          {/* Tip about [@citeKey] and Obsidian */}
          <p className="text-[11px] leading-relaxed text-[#6E6A63]">
            登録した文献はノート内で <code>[@</code> と打つと自動補完できます。また、Obsidian 書き出し・フォルダ同期時には標準の <code>references.bib</code> も自動生成されるため、Obsidian Citations / LaTeX とそのまま連携できます。
          </p>

          {/* Reference List */}
          {references.length === 0 ? (
            <div className="border border-dashed border-[#CFC9BC] bg-white/60 py-8 text-center text-xs text-[#8F8A80]">
              まだ文献が登録されていません。arXiv ID または BibTeX から追加してください。
            </div>
          ) : (
            <div className="space-y-2.5">
              {references.map((ref) => {
                const isHighlighted =
                  highlightCiteKey &&
                  ref.citeKey.toLowerCase() === highlightCiteKey.toLowerCase();
                return (
                  <div
                    key={ref.id}
                    className={`border bg-white p-3.5 transition ${
                      isHighlighted
                        ? 'border-[#2B4C7E] ring-2 ring-[#2B4C7E]/20'
                        : 'border-[#E6E2D8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-[#2C5E47]/30 bg-[#2C5E47]/8 px-1.5 py-0.5 font-mono text-[10.5px] text-[#2C5E47]">
                            @{ref.citeKey}
                          </span>
                          <span className="text-[11px] text-[#6E6A63]">
                            {formatShortCitation(ref)}
                            {ref.venue ? ` · ${ref.venue}` : ''}
                          </span>
                        </div>
                        <h3 className="font-editorial mt-1 text-sm font-semibold text-[#1B1A18]">
                          {ref.title}
                        </h3>
                        {ref.authors.length > 0 && (
                          <p className="mt-0.5 truncate text-[11px] text-[#6E6A63]">
                            {ref.authors.join(', ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateReferences(references.filter((r) => r.id !== ref.id))
                        }
                        title="文献を削除"
                        className="p-1 text-[#9E9990] hover:text-[#9B2C2C] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F0EDE6] pt-2.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          onCreateReadingNote(ref);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 border border-[#2B4C7E] bg-[#2B4C7E] px-2.5 py-1 text-white transition hover:bg-[#223D66] cursor-pointer"
                      >
                        <FilePlus2 className="h-3 w-3" />
                        精読ノートを作成
                      </button>

                      {ref.pdfUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenPdfSideBySide(ref.title, ref.pdfUrl!, {
                              isObjectUrl: false,
                              arxivId: ref.arxivId,
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2.5 py-1 text-[#1B1A18] transition hover:border-[#1B1A18] cursor-pointer"
                        >
                          <FileText className="h-3 w-3 text-[#2B4C7E]" />
                          横で構造読解 / PDF
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(`cite:${ref.id}`, `[@${ref.citeKey}]`)}
                        className="inline-flex items-center gap-1 border border-[#E6E2D8] bg-[#FAF9F6] px-2 py-1 text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
                      >
                        {copiedId === `cite:${ref.id}` ? (
                          <Check className="h-3 w-3 text-[#2C5E47]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        [@key]
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(`md:${ref.id}`, formatMarkdownBibliographyLine(ref))
                        }
                        className="inline-flex items-center gap-1 border border-[#E6E2D8] bg-[#FAF9F6] px-2 py-1 text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
                      >
                        {copiedId === `md:${ref.id}` ? (
                          <Check className="h-3 w-3 text-[#2C5E47]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        MD文献
                      </button>

                      {ref.url && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 text-[#2B4C7E] hover:underline"
                        >
                          元ページ
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E6E2D8] bg-white px-5 py-3 text-xs">
          <button
            type="button"
            disabled={references.length === 0}
            onClick={handleDownloadBib}
            className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#2B4C7E]" />
            references.bib を出力
          </button>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
