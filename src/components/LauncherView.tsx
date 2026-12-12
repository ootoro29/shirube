'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Cloud,
  Copy,
  FolderOpen,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import {
  DEMO_CALCULUS_ID,
  DEMO_LINEAR_ALGEBRA_ID,
  DEMO_SPECTRAL_EN_ID,
  DEMO_TRANSFORMER_EN_ID,
} from '@/lib/demo';
import { useLocale } from './LocaleProvider';
import { formatBytes, type CloudAccountState } from '@/lib/cloudAccount';
import type { ShirubeFeatureConfig } from '@/lib/features';
import { computeTreeStats } from '@/lib/tree';
import { SHIRUBE_APP_VERSION } from '@/lib/version';
import AdBanner from './AdBanner';
import ShirubeLogo from './ShirubeLogo';

interface LauncherViewProps {
  documents: ShirubeDocument[];
  dirBindingNames?: Record<string, string>;
  loading: boolean;
  featureConfig: ShirubeFeatureConfig;
  account: CloudAccountState;
  usedBytes: number;
  onOpenExternalSync: () => void;
  onOpenPlanModal: () => void;
  onOpenSupportModal: () => void;
  onOpenDemo: (demoId: string) => void;
  onCreateDocument: (
    title: string,
    options?: { startMode?: 'normal' | 'scratchpad' | 'paper' }
  ) => void;
  onOpenDocument: (doc: ShirubeDocument) => void;
  onTogglePinDocument: (doc: ShirubeDocument) => void;
  onDuplicateDocument: (doc: ShirubeDocument) => void;
  onDeleteDocument: (id: string) => void;
  onImportFile: (file: File) => Promise<void>;
  onImportDirectory: (files: FileList) => Promise<void>;
  onImportDataTransfer: (dataTransfer: DataTransfer) => Promise<void>;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export default function LauncherView({
  documents,
  dirBindingNames = {},
  loading,
  featureConfig,
  account,
  usedBytes,
  onOpenExternalSync,
  onOpenPlanModal,
  onOpenSupportModal,
  onOpenDemo,
  onCreateDocument,
  onOpenDocument,
  onTogglePinDocument,
  onDuplicateDocument,
  onDeleteDocument,
  onImportFile,
  onImportDirectory,
  onImportDataTransfer,
}: LauncherViewProps) {
  const { locale, toggleLocale, t } = useLocale();
  const [newTitle, setNewTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dragging, setDragging] = useState(false);

  const filteredDocuments = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? documents.filter((d) => {
          const folder = dirBindingNames[d.id] ?? '';
          return (
            d.root.title.toLowerCase().includes(q) ||
            d.root.subtitle.toLowerCase().includes(q) ||
            folder.toLowerCase().includes(q)
          );
        })
      : documents;
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [documents, dirBindingNames, searchQuery]);
  const [importError, setImportError] = useState<string | null>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateDocument(newTitle.trim() || '無題の文書');
    setNewTitle('');
  };

  const handleDirSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportError(null);
    try {
      await onImportDirectory(files);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'ディレクトリの読み込みに失敗しました。'
      );
    } finally {
      if (dirInputRef.current) dirInputRef.current.value = '';
    }
  };

  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportError(null);
    try {
      await onImportFile(files[0]);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'ファイルの読み込みに失敗しました。'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    setImportError(null);
    try {
      await onImportDataTransfer(e.dataTransfer);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : '読み込みに失敗しました。'
      );
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#F7F5F0] text-[#1B1A18] transition ${
        dragging ? 'ring-2 ring-inset ring-[#2B4C7E]' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-10 sm:py-12">
        {/* Clean Minimal Masthead */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CFC9BC] pb-6">
          <div>
            <h1 className="flex items-center">
              <ShirubeLogo size="md" showWordmark />
            </h1>
            <p className="mt-1 text-[11px] text-[#8F8A80]">
              {t(
                '木構造で論理の骨格と詳細ノートを繋ぐ、研究・学習エディタ',
                'Structural Study & Paper Reading Studio for Obsidian & Local AI Agents'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              title={t('英語表示に切り替え', 'Switch to Japanese UI')}
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#2B4C7E] transition hover:border-[#2B4C7E] hover:bg-white cursor-pointer"
            >
              {locale === 'ja' ? 'JA / EN' : 'EN / JA'}
            </button>
            <a
              href="/guide/"
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{t('使い方', 'Guide')}</span>
            </a>
            <input
              ref={dirInputRef}
              type="file"
              multiple
              webkitdirectory=""
              className="hidden"
              onChange={(e) => void handleDirSelect(e.target.files)}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".shirube,.zip,.md,.markdown,application/zip,application/vnd.shirube+zip,text/markdown"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files)}
            />
            <button
              type="button"
              onClick={onOpenExternalSync}
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] cursor-pointer"
            >
              <Cloud className="h-3.5 w-3.5 text-[#2B4C7E]" />
              {t('外部連携', 'Sync & Vault')}
            </button>
            <button
              type="button"
              onClick={() => dirInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {t('ディレクトリ', 'Folder')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              .shirube / ZIP
            </button>
            {featureConfig.cloudFeaturesEnabled && (
              <button
                type="button"
                onClick={onOpenPlanModal}
                className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#2B4C7E]" />
                {account.user ? account.user.name : t('ログイン', 'Sign in')}
              </button>
            )}
          </div>
        </header>

        {/* Create New Document */}
        <section className="border-b border-[#E6E2D8] py-6">
          <form onSubmit={handleCreate} className="flex items-center gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t(
                '新しい文書のタイトルを入力...',
                'Enter a new document title...'
              )}
              className="w-full border-b border-[#CFC9BC] bg-transparent px-1 py-2 text-sm text-[#1B1A18] placeholder:text-[#9E9990] focus:border-[#1B1A18] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-4 py-2 text-xs font-medium text-[#FAF9F6] transition hover:bg-[#33312D] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('新規作成', 'Create')}
            </button>
          </form>

          {/* Low-friction Quick-Start Entries (Memo-first & Paper-first) */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                onCreateDocument(newTitle.trim() || t('勉強メモ', 'Study Scratchpad'), {
                  startMode: 'scratchpad',
                });
                setNewTitle('');
              }}
              className="inline-flex items-center gap-1.5 border border-[#2B4C7E]/40 bg-white px-3 py-1.5 text-[#2B4C7E] transition hover:border-[#2B4C7E] hover:bg-[#2B4C7E]/5 cursor-pointer"
            >
              <StickyNote className="h-3.5 w-3.5" />
              {t('メモ帳から気楽に始める', 'Start with Scratchpad')}
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateDocument(newTitle.trim() || t('論文ノート', 'Paper Note'), {
                  startMode: 'paper',
                });
                setNewTitle('');
              }}
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <BookMarked className="h-3.5 w-3.5 text-[#2C5E47]" />
              {t('論文 PDF / arXiv から始める', 'Read Paper (arXiv / PDF)')}
            </button>
            <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
              {t(
                'まずは雑にメモして、あとから選択範囲だけ機械的に構造化できます',
                'Jot rough notes first, then deterministically convert any selection into a structured tree.'
              )}
            </span>
          </div>

          {importError && (
            <p className="mt-3 text-xs text-[#9B2C2C]">{importError}</p>
          )}
        </section>

        {/* Saved User Documents */}
        <section className="py-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8F8A80]">
              {t(`保存済みの文書 (${documents.length})`, `Saved Documents (${documents.length})`)}
            </h2>
            <div className="flex items-center gap-3">
              {documents.length > 0 && (
                <div className="flex items-center gap-1.5 border-b border-[#CFC9BC] px-1 py-0.5 text-xs">
                  <Search className="h-3 w-3 text-[#8F8A80]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('文書を検索...', 'Search documents...')}
                    className="w-36 bg-transparent text-xs text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none sm:w-48"
                  />
                </div>
              )}
              <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
                {t('IndexedDB 自動保存', 'Auto-saved in IndexedDB')}
              </span>
            </div>
          </div>

          {loading ? (
            <p className="py-6 text-xs text-[#8F8A80]">{t('読み込み中...', 'Loading...')}</p>
          ) : documents.length === 0 ? (
            <p className="border-t border-[#E6E2D8] py-6 text-xs text-[#8F8A80]">
              {t(
                '保存済みの文書はまだありません。ディレクトリや ZIP のドロップでも読み込めます。',
                'No saved documents yet. You can also drop a folder, .shirube, or ZIP archive here.'
              )}
            </p>
          ) : filteredDocuments.length === 0 ? (
            <p className="border-t border-[#E6E2D8] py-6 text-xs text-[#8F8A80]">
              {t(
                `「${searchQuery}」に一致する文書はありません。`,
                `No documents match "${searchQuery}".`
              )}
            </p>
          ) : (
            <ul className="divide-y divide-[#E6E2D8] border-t border-b border-[#E6E2D8]">
              {filteredDocuments.map((doc) => {
                const stats = computeTreeStats(doc.root);
                return (
                  <li
                    key={doc.id}
                    className="group flex items-center justify-between gap-4 px-2 -mx-2 py-3.5 transition hover:bg-white/60"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDocument(doc)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        {doc.pinned && (
                          <Pin className="h-3 w-3 shrink-0 text-[#2B4C7E]" />
                        )}
                        <span className="font-editorial truncate text-base font-medium text-[#1B1A18] group-hover:text-[#2B4C7E]">
                          {doc.root.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-4 text-[11px] text-[#8F8A80]">
                        <span>構成 {stats.deckCount}</span>
                        <span>ノート {stats.nodeCount}</span>
                        <span>更新: {formatDate(doc.updatedAt)}</span>
                        {dirBindingNames[doc.id] && (
                          <span
                            title="紐付け済みの自動保存フォルダ"
                            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#2C5E47]"
                          >
                            <FolderOpen className="h-3 w-3" />
                            {dirBindingNames[doc.id]}/
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => onTogglePinDocument(doc)}
                        title={doc.pinned ? 'ピン留めを解除' : '上部にピン留め'}
                        className={`p-1.5 cursor-pointer ${
                          doc.pinned
                            ? 'text-[#2B4C7E]'
                            : 'text-[#6E6A63] hover:text-[#1B1A18]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateDocument(doc)}
                        title="複製"
                        className="p-1.5 text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`「${doc.root.title}」を削除しますか？`)) {
                            onDeleteDocument(doc.id);
                          }
                        }}
                        title="削除"
                        className="p-1.5 text-[#6E6A63] hover:text-[#9B2C2C] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Sample Documents */}
        <section className="pt-2 pb-12">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8F8A80]">
              {t('サンプル文書', 'Sample Documents')}
            </h2>
          </div>

          <ul className="divide-y divide-[#E6E2D8] border-t border-b border-[#E6E2D8]">
            {(locale === 'en'
              ? [
                  {
                    id: DEMO_TRANSFORMER_EN_ID,
                    title: 'Attention Is All You Need — Reading Note',
                    desc: 'Paper Study · arXiv:1706.03762',
                  },
                  {
                    id: DEMO_SPECTRAL_EN_ID,
                    title: 'Orthogonal Diagonalization of Real Symmetric Matrices',
                    desc: 'Linear Algebra',
                  },
                ]
              : [
                  {
                    id: DEMO_LINEAR_ALGEBRA_ID,
                    title: '実対称行列の直交対角化定理',
                    desc: '線形代数',
                  },
                  {
                    id: DEMO_CALCULUS_ID,
                    title: 'テイラーの定理とマクローリン展開',
                    desc: '微分積分学',
                  },
                ]
            ).map((sample) => (
              <li key={sample.id}>
                <button
                  type="button"
                  onClick={() => onOpenDemo(sample.id)}
                  className="group flex w-full items-center justify-between gap-4 px-2 -mx-2 py-4 text-left transition hover:bg-white/70 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-editorial text-base font-medium text-[#1B1A18] group-hover:text-[#2B4C7E]">
                        {sample.title}
                      </span>
                      <span className="text-xs text-[#8F8A80]">{sample.desc}</span>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#8F8A80] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#2B4C7E]" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Optional Ad Slot (independent flag: adsEnabled && !adFree, default OFF) */}
        {featureConfig.adsEnabled && !account.adFree && (
          <AdBanner config={featureConfig} onOpenPlanModal={onOpenPlanModal} />
        )}

        {/* Quiet Version, Cloud & Independent Support Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2D8] pt-5 text-[11px] text-[#9E9990]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {featureConfig.cloudFeaturesEnabled && (
              <>
                <span className="font-mono">
                  容量: {formatBytes(usedBytes)} / {formatBytes(account.storageQuotaBytes)}
                </span>
                <button
                  type="button"
                  onClick={onOpenPlanModal}
                  className="underline underline-offset-2 transition hover:text-[#1B1A18] cursor-pointer"
                >
                  プラン・アカウント
                </button>
              </>
            )}
            {featureConfig.supportEnabled && (
              <button
                type="button"
                onClick={onOpenSupportModal}
                className="underline underline-offset-2 transition hover:text-[#1B1A18] cursor-pointer"
              >
                ootoro29 の活動を支援する
              </button>
            )}
          </div>
          <span className="font-mono">v{SHIRUBE_APP_VERSION}</span>
        </footer>
      </div>
    </div>
  );
}
