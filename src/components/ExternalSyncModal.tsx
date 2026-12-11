'use client';

import React, { useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  FolderOpen,
  FolderSync,
  GitBranch,
  HardDrive,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import type { ShirubeFeatureConfig } from '@/lib/features';
import {
  isFileSystemAccessSupported,
  pickLocalDirectoryHandle,
  readDocumentFromDirectoryHandle,
  writeDocumentToDirectoryHandle,
  type FsDirectoryHandleLike,
} from '@/lib/fsSync';
import {
  buildGitHubShareUrl,
  loadDocumentFromGitHub,
  parseGitHubInput,
} from '@/lib/githubLoader';
import {
  disconnectGoogleDrive,
  isGoogleDriveAuthorized,
  listGoogleDriveDocuments,
  loadDocumentFromGoogleDrive,
  saveDocumentToGoogleDrive,
  type GoogleDriveFileEntry,
} from '@/lib/googleDrive';
import {
  buildObsidianOpenUri,
  exportDocumentToObsidianZip,
  importObsidianDirectoryHandle,
  importObsidianFiles,
  loadSavedObsidianVaultName,
  saveObsidianVaultName,
  writeDocumentToObsidianVaultFolder,
} from '@/lib/obsidian';

type SyncTab = 'local-fs' | 'obsidian' | 'github' | 'gdrive';

interface ExternalSyncModalProps {
  config: ShirubeFeatureConfig;
  activeDocument: ShirubeDocument | null;
  linkedDirHandle: FsDirectoryHandleLike | null;
  onSetLinkedDirHandle: (handle: FsDirectoryHandleLike | null) => void;
  onOpenImportedDocument: (
    doc: ShirubeDocument,
    linkedHandle?: FsDirectoryHandleLike | null
  ) => Promise<void>;
  onClose: () => void;
}

export default function ExternalSyncModal({
  config,
  activeDocument,
  linkedDirHandle,
  onSetLinkedDirHandle,
  onOpenImportedDocument,
  onClose,
}: ExternalSyncModalProps) {
  const [tab, setTab] = useState<SyncTab>('local-fs');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Obsidian state
  const [obsidianVaultName, setObsidianVaultName] = useState(() =>
    loadSavedObsidianVaultName()
  );
  const [obsidianFilePath, setObsidianFilePath] = useState('00_INDEX.md');
  const obsidianMdInputRef = useRef<HTMLInputElement | null>(null);
  const obsidianDirInputRef = useRef<HTMLInputElement | null>(null);

  // GitHub state
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Google Drive state (supports env var or user-saved Client ID in localStorage for local parity)
  const [customGoogleClientId, setCustomGoogleClientId] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem('shirube-google-client-id') ?? '';
    } catch {
      return '';
    }
  });
  const [clientIdDraft, setClientIdDraft] = useState(customGoogleClientId);
  const effectiveGoogleClientId = (
    config.googleClientId || customGoogleClientId
  ).trim();
  const [driveFiles, setDriveFiles] = useState<GoogleDriveFileEntry[]>([]);
  const [driveConnected, setDriveConnected] = useState(() =>
    isGoogleDriveAuthorized()
  );
  const [lastDriveLink, setLastDriveLink] = useState<string | null>(null);

  const handleSaveCustomGoogleClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = clientIdDraft.trim();
    setCustomGoogleClientId(cleaned);
    try {
      if (cleaned) {
        window.localStorage.setItem('shirube-google-client-id', cleaned);
      } else {
        window.localStorage.removeItem('shirube-google-client-id');
      }
    } catch {
      // ignore
    }
    setStatusMsg(cleaned ? 'Google Client ID を保存しました。' : 'Client ID をクリアしました。');
  };

  const fsSupported = isFileSystemAccessSupported();

  // --- 1. Local Folder (File System Access API) ---
  const handleOpenLocalFolder = async () => {
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const handle = await pickLocalDirectoryHandle('readwrite');
      const doc = await readDocumentFromDirectoryHandle(handle);
      await onOpenImportedDocument(doc, handle);
      onClose();
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(
          err instanceof Error
            ? err.message
            : 'ローカルフォルダの読み込みに失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToLocalFolder = async (pickNew = false) => {
    if (!activeDocument) return;
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const handle =
        !pickNew && linkedDirHandle
          ? linkedDirHandle
          : await pickLocalDirectoryHandle('readwrite');
      const { fileCount } = await writeDocumentToDirectoryHandle(
        handle,
        activeDocument
      );
      onSetLinkedDirHandle(handle);
      setStatusMsg(
        `フォルダ「${handle.name}」へ ${fileCount} ファイルを直接保存しました（以後 Cmd/Ctrl+S で上書き同期）。`
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(
          err instanceof Error ? err.message : 'フォルダへの保存に失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  // --- 1b. Obsidian Vault Sync / Import / Export ---
  const handleWriteToObsidianVault = async (pickNew = false) => {
    if (!activeDocument) return;
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const handle =
        !pickNew && linkedDirHandle
          ? linkedDirHandle
          : await pickLocalDirectoryHandle('readwrite');
      const { fileCount } = await writeDocumentToObsidianVaultFolder(
        handle,
        activeDocument
      );
      onSetLinkedDirHandle(handle);
      setStatusMsg(
        `Obsidian Vault フォルダ「${handle.name}」へ ${fileCount} ファイル（00_INDEX.md 含む）を書き出しました。`
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(
          err instanceof Error
            ? err.message
            : 'Obsidian Vault フォルダへの書き出しに失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportObsidianFolder = async () => {
    setError(null);
    setStatusMsg(null);
    if (!fsSupported) {
      obsidianDirInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      const handle = await pickLocalDirectoryHandle('readwrite');
      const doc = await importObsidianDirectoryHandle(handle);
      await onOpenImportedDocument(doc, handle);
      onClose();
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(
          err instanceof Error
            ? err.message
            : 'Obsidian フォルダの取り込みに失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportObsidianFileList = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const doc = await importObsidianFiles(files);
      await onOpenImportedDocument(doc, null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Obsidian ノート (.md) の取り込みに失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportObsidianZip = async () => {
    if (!activeDocument) return;
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      await exportDocumentToObsidianZip(activeDocument);
      setStatusMsg('Obsidian 用 ZIP（00_INDEX.md + [[Wikilink]] MOC 付き）を出力しました。');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Obsidian 用 ZIP の出力に失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  // --- 2. GitHub Public Repo Loader & Share URL ---
  const handleLoadGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const target = parseGitHubInput(repoInput, branchInput, pathInput);
      const doc = await loadDocumentFromGitHub(target);
      await onOpenImportedDocument(doc, null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'GitHub からの読み込みに失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateGitHubShareUrl = () => {
    setError(null);
    try {
      const target = parseGitHubInput(repoInput, branchInput, pathInput);
      setShareUrl(buildGitHubShareUrl(target));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL の生成に失敗しました。');
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1600);
    } catch {
      // ignore
    }
  };

  // --- 3. Google Drive Client API ---
  const handleRefreshDriveList = async () => {
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const files = await listGoogleDriveDocuments(effectiveGoogleClientId);
      setDriveConnected(true);
      setDriveFiles(files);
      setStatusMsg(`Google Drive から ${files.length} 件の文書を取得しました。`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google Drive 接続に失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToDrive = async () => {
    if (!activeDocument) return;
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const saved = await saveDocumentToGoogleDrive(
        effectiveGoogleClientId,
        activeDocument
      );
      setDriveConnected(true);
      setLastDriveLink(saved.webViewLink ?? null);
      setStatusMsg(`Google Drive に「${saved.name}」を保存しました。`);
      const files = await listGoogleDriveDocuments(effectiveGoogleClientId);
      setDriveFiles(files);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Drive への保存に失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFromDrive = async (entry: GoogleDriveFileEntry) => {
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const doc = await loadDocumentFromGoogleDrive(
        effectiveGoogleClientId,
        entry.id,
        entry.name
      );
      await onOpenImportedDocument(doc, null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Drive からの読み込みに失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
            フォルダ同期・外部連携
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b border-[#E6E2D8] bg-white px-5 text-xs">
          {(
            [
              ['local-fs', 'ローカル同期', FolderSync],
              ['obsidian', 'Obsidian', BookMarked],
              ['github', 'GitHub', GitBranch],
              ['gdrive', 'Google Drive', Cloud],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setError(null);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 transition cursor-pointer ${
                tab === key
                  ? 'border-[#1B1A18] font-medium text-[#1B1A18]'
                  : 'border-transparent text-[#8F8A80] hover:text-[#1B1A18]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs text-[#1B1A18]">
          {error && (
            <div className="mb-4 border border-[#9B2C2C]/30 bg-[#FDF2F2] px-3.5 py-2.5 text-[#9B2C2C]">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="mb-4 border border-[#2C5E47]/30 bg-[#F2F7F4] px-3.5 py-2.5 text-[#1D4231]">
              {statusMsg}
            </div>
          )}

          {/* TAB 1: Local Folder Direct Sync (File System Access API) */}
          {tab === 'local-fs' && (
            <div className="space-y-4">
              <p className="leading-relaxed text-[#5C5850]">
                Chrome / Edge の File System Access API を使い、PC 上のフォルダ（
                <strong>
                  Google Drive / Dropbox / iCloud Drive / OneDrive / Git リポジトリの同期フォルダ
                </strong>
                ）をそのまま開いて直接上書き保存できます。自前サーバーを使わずに複数端末同期・Git 管理が可能です。
              </p>

              {!fsSupported ? (
                <div className="border border-[#E6E2D8] bg-white p-4 text-[#6E6A63]">
                  現在お使いのブラウザは直接フォルダ書き込みに対応していません。Chrome / Edge をご利用いただくか、ヘッダーの「ディレクトリ読込」「エクスポート（ZIP）」をご利用ください。
                </div>
              ) : (
                <div className="space-y-3 border border-[#E6E2D8] bg-white p-4">
                  {linkedDirHandle && (
                    <div className="flex items-center justify-between border-b border-[#F0EDE6] pb-2.5 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[#2C5E47]">
                        <HardDrive className="h-3.5 w-3.5" />
                        同期先フォルダ: <strong>{linkedDirHandle.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onSetLinkedDirHandle(null)}
                        className="text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
                      >
                        解除
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOpenLocalFolder()}
                      className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      <FolderSync className="h-3.5 w-3.5 text-[#2B4C7E]" />
                      ローカルフォルダを開く（同期開始）
                    </button>

                    {activeDocument && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveToLocalFolder(false)}
                          className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-2 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-50 cursor-pointer"
                        >
                          {linkedDirHandle
                            ? `「${linkedDirHandle.name}」に上書き保存`
                            : '保存先フォルダを選んで直接保存'}
                        </button>

                        {linkedDirHandle && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveToLocalFolder(true)}
                            className="border border-[#CFC9BC] bg-[#FAF9F6] px-3 py-2 text-xs text-[#5C5850] hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
                          >
                            別フォルダに保存
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Obsidian Vault Integration */}
          {tab === 'obsidian' && (
            <div className="space-y-4">
              <p className="leading-relaxed text-[#5C5850]">
                Obsidian の Vault フォルダとそのまま併用できます。<code>tags</code> や{' '}
                <code>aliases</code> などの YAML Frontmatter と{' '}
                <code>[[Wikilink]]</code> を壊さずに保持し、グラフビュー用の目次{' '}
                <code>00_INDEX.md</code> も自動生成します。
              </p>

              {/* Hidden file inputs for cross-browser Obsidian import */}
              <input
                ref={obsidianMdInputRef}
                type="file"
                accept=".md,text/markdown"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleImportObsidianFileList(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={obsidianDirInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  void handleImportObsidianFileList(e.target.files);
                  e.target.value = '';
                }}
              />

              {/* Export / Sync to Obsidian Vault */}
              <div className="space-y-2.5 border border-[#E6E2D8] bg-white p-4">
                <div className="font-medium text-[#1B1A18]">
                  Obsidian Vault へ書き出す・同期する
                </div>
                <div className="flex flex-wrap gap-2">
                  {fsSupported && activeDocument && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleWriteToObsidianVault(false)}
                      className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-2 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-50 cursor-pointer"
                    >
                      <FolderSync className="h-3.5 w-3.5" />
                      {linkedDirHandle
                        ? `「${linkedDirHandle.name}」へ Obsidian 形式で同期`
                        : 'Vault 内フォルダを選んで直接書き出し'}
                    </button>
                  )}
                  {fsSupported && activeDocument && linkedDirHandle && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleWriteToObsidianVault(true)}
                      className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-2 text-xs text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      別の Vault フォルダを選ぶ
                    </button>
                  )}
                  {activeDocument && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleExportObsidianZip()}
                      className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-[#2B4C7E]" />
                      Obsidian 用 ZIP（MOC 付き）
                    </button>
                  )}
                </div>
                {!activeDocument && (
                  <p className="text-[11px] text-[#8F8A80]">
                    文書を開くと、Vault フォルダへの直接書き出しや ZIP 出力が使えます。
                  </p>
                )}
              </div>

              {/* Import from Obsidian */}
              <div className="space-y-2.5 border border-[#E6E2D8] bg-white p-4">
                <div className="font-medium text-[#1B1A18]">
                  Obsidian から取り込む（通常の .md ノートにも対応）
                </div>
                <p className="text-[11px] leading-relaxed text-[#6E6A63]">
                  すでに Shirube で作ったフォルダ（<code>deck.md</code> あり）はそのまま開き、通常の
                  Obsidian フォルダや複数 <code>.md</code> ファイルは自動で「構成＋ノート」へ変換して取り込みます。
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleImportObsidianFolder()}
                    className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#2B4C7E]" />
                    Obsidian フォルダを取り込む
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => obsidianMdInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                  >
                    <FileUp className="h-3.5 w-3.5 text-[#2B4C7E]" />
                    .md ファイルを選択（複数可）
                  </button>
                </div>
              </div>

              {/* Launch in Obsidian app via URI */}
              <div className="space-y-2.5 border border-[#E6E2D8] bg-white p-4">
                <div className="font-medium text-[#1B1A18]">
                  Obsidian アプリで開く（<code>obsidian://open</code>）
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#6E6A63]">
                      Vault 名
                    </label>
                    <input
                      type="text"
                      value={obsidianVaultName}
                      onChange={(e) => {
                        setObsidianVaultName(e.target.value);
                        saveObsidianVaultName(e.target.value);
                      }}
                      placeholder="例: StudyVault"
                      className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs focus:border-[#1B1A18] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#6E6A63]">
                      開くファイルパス（任意）
                    </label>
                    <input
                      type="text"
                      value={obsidianFilePath}
                      onChange={(e) => setObsidianFilePath(e.target.value)}
                      placeholder="例: Shirube/強化学習/00_INDEX.md"
                      className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs focus:border-[#1B1A18] focus:outline-none"
                    />
                  </div>
                </div>
                <a
                  href={buildObsidianOpenUri(obsidianVaultName, obsidianFilePath)}
                  className="inline-flex items-center gap-1.5 border border-[#2B4C7E] bg-[#2B4C7E] px-3.5 py-1.5 text-xs text-white transition hover:bg-[#223D66]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Obsidian で開く
                </a>
              </div>
            </div>
          )}

          {/* TAB 3: GitHub Public Repo Direct Load & Zero-Backend Share URL */}
          {tab === 'github' && (
            <div className="space-y-4">
              <p className="leading-relaxed text-[#5C5850]">
                公開 GitHub リポジトリ上の Shirube フォルダ（<code className="bg-[#F0EDE6] px-1">deck.md</code> を含むディレクトリ）を直接読み込みます。
                生成した共有 URL を送るだけで、相手はログイン不要でスライド表示・ホバー根拠展開を閲覧できます。
              </p>

              <form
                onSubmit={(e) => void handleLoadGitHub(e)}
                className="space-y-3 border border-[#E6E2D8] bg-white p-4"
              >
                <div>
                  <label className="block text-[11px] text-[#6E6A63]">
                    リポジトリ（owner/repo または GitHub URL）
                  </label>
                  <input
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="例: ootoro29/math-notes または https://github.com/..."
                    className="mt-1 w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#6E6A63]">
                      サブディレクトリ（任意）
                    </label>
                    <input
                      type="text"
                      value={pathInput}
                      onChange={(e) => setPathInput(e.target.value)}
                      placeholder="例: linear-algebra"
                      className="mt-1 w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6E6A63]">
                      ブランチ（省略時は既定）
                    </label>
                    <input
                      type="text"
                      value={branchInput}
                      onChange={(e) => setBranchInput(e.target.value)}
                      placeholder="main"
                      className="mt-1 w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy || !repoInput.trim()}
                    className="border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
                  >
                    {busy ? '読み込み中...' : 'GitHub から開く'}
                  </button>
                  <button
                    type="button"
                    disabled={!repoInput.trim()}
                    onClick={handleGenerateGitHubShareUrl}
                    className="border border-[#CFC9BC] bg-white px-3.5 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                  >
                    閲覧共有 URL を生成
                  </button>
                </div>

                {shareUrl && (
                  <div className="mt-2 flex items-center gap-2 border-t border-[#F0EDE6] pt-3">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-[11px] text-[#1B1A18]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyShareUrl()}
                      className="inline-flex shrink-0 items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] cursor-pointer"
                    >
                      {copiedShare ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedShare ? 'コピー済' : 'コピー'}
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB 3: Google Drive Client-Side API */}
          {tab === 'gdrive' && (
            <div className="space-y-4">
              <p className="leading-relaxed text-[#5C5850]">
                ブラウザから直接ご自身の Google Drive に保存・読み込みします（サーバーを経由せず、最小権限 <code className="bg-[#F0EDE6] px-1">drive.file</code> のみを使用）。
              </p>

              {!effectiveGoogleClientId ? (
                <form
                  onSubmit={handleSaveCustomGoogleClientId}
                  className="space-y-3 border border-[#E6E2D8] bg-white p-4 text-[#5C5850]"
                >
                  <p className="font-medium text-[#1B1A18]">
                    Google OAuth 2.0 クライアント ID を設定
                  </p>
                  <p className="leading-relaxed">
                    環境変数{' '}
                    <code className="bg-[#F0EDE6] px-1 font-mono">
                      NEXT_PUBLIC_GOOGLE_CLIENT_ID
                    </code>{' '}
                    または下の入力欄に Google Cloud の OAuth クライアント ID を設定すると、Web 版・ローカル版（<code className="bg-[#F0EDE6] px-1 font-mono">http://localhost:3000</code>）のどちらからでも直接接続できます。
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={clientIdDraft}
                      onChange={(e) => setClientIdDraft(e.target.value)}
                      placeholder="xxxx.apps.googleusercontent.com"
                      className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs text-[#1B1A18] focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
                    >
                      保存
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 border border-[#E6E2D8] bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRefreshDriveList()}
                      className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {driveConnected ? '一覧を更新' : 'Google Drive に接続'}
                    </button>

                    {activeDocument && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveToDrive()}
                        className="border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] disabled:opacity-50 cursor-pointer"
                      >
                        現在の文書を Drive に保存
                      </button>
                    )}

                    {driveConnected && (
                      <button
                        type="button"
                        onClick={() => {
                          disconnectGoogleDrive();
                          setDriveConnected(false);
                          setDriveFiles([]);
                        }}
                        className="ml-auto text-[11px] text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
                      >
                        切断
                      </button>
                    )}
                  </div>

                  {lastDriveLink && (
                    <a
                      href={lastDriveLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#2B4C7E] underline underline-offset-2"
                    >
                      Google Drive で開いて共有設定する
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}

                  {driveFiles.length > 0 && (
                    <ul className="divide-y divide-[#E6E2D8] border-t border-[#E6E2D8] pt-2">
                      {driveFiles.map((f) => (
                        <li
                          key={f.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => void handleOpenFromDrive(f)}
                            className="truncate text-left font-medium text-[#1B1A18] hover:text-[#2B4C7E] cursor-pointer"
                          >
                            {f.name.replace(/\.shirube\.zip$/i, '')}
                          </button>
                          {f.webViewLink && (
                            <a
                              href={f.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 text-[11px] text-[#8F8A80] hover:text-[#1B1A18]"
                            >
                              Drive ↗
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
