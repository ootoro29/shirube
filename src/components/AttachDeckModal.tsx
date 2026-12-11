'use client';

import React, { useRef, useState } from 'react';
import { Folder, FolderOpen, Upload, X } from 'lucide-react';
import type { DeckItem, ShirubeDocument } from '@/types/shirube';
import {
  importDocumentFromDirectoryFiles,
  importDocumentFromSingleMarkdown,
  importDocumentFromZip,
} from '@/lib/documentCodec';
import { computeTreeStats } from '@/lib/tree';

interface AttachDeckModalProps {
  currentDocumentId: string;
  availableDocuments: ShirubeDocument[];
  onAttachDeck: (deck: DeckItem, mergedMacros: Record<string, string>) => void;
  onClose: () => void;
}

export default function AttachDeckModal({
  currentDocumentId,
  availableDocuments,
  onAttachDeck,
  onClose,
}: AttachDeckModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const otherDocs = availableDocuments.filter((d) => d.id !== currentDocumentId);

  const handleDirectoryChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      const imported = await importDocumentFromDirectoryFiles(files);
      onAttachDeck(imported.root, imported.macros);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ディレクトリの読み込みに失敗しました。'
      );
    } finally {
      setBusy(false);
      if (dirInputRef.current) dirInputRef.current.value = '';
    }
  };

  const handleFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      const file = files[0];
      const lower = file.name.toLowerCase();
      const imported =
        lower.endsWith('.shirube') ||
        lower.endsWith('.zip') ||
        file.type.includes('zip')
          ? await importDocumentFromZip(file)
          : importDocumentFromSingleMarkdown(
              await file.text(),
              file.name.replace(/\.(md|markdown)$/i, '').trim() || '取り込んだ構成'
            );
      onAttachDeck(imported.root, imported.macros);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ファイルの読み込みに失敗しました。'
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
            別ファイルを子「構成」として取り込む
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Import from local directory or ZIP/MD */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
              ローカルから読み込む
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                ref={dirInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => void handleDirectoryChange(e.target.files)}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept=".shirube,.zip,.md,.markdown,application/zip,application/vnd.shirube+zip,text/markdown"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => dirInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#2B4C7E]" />
                ディレクトリを選択
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#6E6A63]" />
                .shirube / ZIP / MD
              </button>
            </div>
            {error && <p className="mt-2 text-xs text-[#9B2C2C]">{error}</p>}
          </div>

          {/* Pick from saved documents */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
              保存済みの別文書から選ぶ
            </p>
            {otherDocs.length === 0 ? (
              <p className="border-t border-[#E6E2D8] py-4 text-xs text-[#8F8A80]">
                取り込める他の保存済み文書はまだありません。
              </p>
            ) : (
              <ul className="divide-y divide-[#E6E2D8] border-t border-b border-[#E6E2D8] bg-white">
                {otherDocs.map((doc) => {
                  const stats = computeTreeStats(doc.root);
                  return (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onAttachDeck(doc.root, doc.macros);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Folder className="h-4 w-4 shrink-0 text-[#2B4C7E]" />
                          <div className="min-w-0">
                            <div className="font-editorial truncate text-sm font-medium text-[#1B1A18]">
                              {doc.root.title}
                            </div>
                            <div className="text-[11px] text-[#8F8A80]">
                              構成 {stats.deckCount} · ノート {stats.nodeCount}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#2B4C7E]">
                          子構成に追加
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
