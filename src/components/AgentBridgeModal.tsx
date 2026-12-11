'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  FolderSync,
  RefreshCw,
  Terminal,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import {
  AGENT_RULE_TARGETS,
  buildAgentRuleFileContent,
  type AgentRuleTargetId,
} from '@/lib/agentRules';
import { exportDocumentToFolderZip } from '@/lib/documentCodec';
import {
  checkFilesExistInDirectoryHandle,
  isFileSystemAccessSupported,
  pickLocalDirectoryHandle,
  readDocumentFromDirectoryHandle,
  writeDocumentToDirectoryHandle,
  writeTextFileToDirectoryHandle,
  type FsDirectoryHandleLike,
} from '@/lib/fsSync';

export interface LiveSyncState {
  enabled: boolean;
  lastSyncAt: string | null;
  lastDirection: 'push' | 'pull' | null;
  error: string | null;
}

interface AgentBridgeModalProps {
  document: ShirubeDocument;
  linkedDirHandle: FsDirectoryHandleLike | null;
  rememberedDirName: string | null;
  liveSync: LiveSyncState;
  onLinkDirectory: (
    dirHandle: FsDirectoryHandleLike,
    options?: { enableLiveSync?: boolean; loadedDoc?: ShirubeDocument }
  ) => Promise<void>;
  onUnlinkDirectory: () => void;
  onReconnectRememberedDir: () => Promise<boolean>;
  onForgetRememberedDir: () => Promise<void>;
  onToggleLiveSync: (enabled: boolean) => void;
  onPushNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onClose: () => void;
}

const CLI_EXAMPLES = [
  {
    label: '構造ツリーを JSON で取得',
    cmd: './shirube.sh inspect . --json',
  },
  {
    label: '編集後の構文・リンク切れを自動検証',
    cmd: './shirube.sh validate .',
  },
  {
    label: 'フォルダを .shirube パッケージ化',
    cmd: './shirube.sh pack . output.shirube',
  },
  {
    label: '.shirube を編集用フォルダへ展開',
    cmd: './shirube.sh unpack input.shirube ./workspace',
  },
];

export default function AgentBridgeModal({
  document,
  linkedDirHandle,
  rememberedDirName,
  liveSync,
  onLinkDirectory,
  onUnlinkDirectory,
  onReconnectRememberedDir,
  onForgetRememberedDir,
  onToggleLiveSync,
  onPushNow,
  onPullNow,
  onClose,
}: AgentBridgeModalProps) {
  const fsSupported = isFileSystemAccessSupported();
  const [selectedRules, setSelectedRules] = useState<Record<AgentRuleTargetId, boolean>>({
    agents_md: true,
    claude_md: true,
    cursor_mdc: false,
  });
  const [installedMap, setInstalledMap] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [showFallbackZip, setShowFallbackZip] = useState(!fsSupported);

  // Check which agent rule files already exist in the linked directory
  useEffect(() => {
    if (!linkedDirHandle) {
      setInstalledMap({});
      return;
    }
    void checkFilesExistInDirectoryHandle(
      linkedDirHandle,
      AGENT_RULE_TARGETS.map((t) => t.relPath)
    ).then(setInstalledMap);
  }, [linkedDirHandle]);

  const handleLinkAndWriteCurrent = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const dir = await pickLocalDirectoryHandle('readwrite');
      const { fileCount } = await writeDocumentToDirectoryHandle(dir, document);
      await onLinkDirectory(dir, { enableLiveSync: true });
      setStatusMsg(
        `フォルダ「${dir.name}」へ ${fileCount} ファイルを書き出し、双方向ライブ同期を開始しました。`
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setErrorMsg(
          err instanceof Error ? err.message : 'フォルダの接続に失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLinkAndLoadExisting = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const dir = await pickLocalDirectoryHandle('readwrite');
      const loaded = await readDocumentFromDirectoryHandle(dir);
      await onLinkDirectory(dir, { enableLiveSync: true, loadedDoc: loaded });
      setStatusMsg(
        `フォルダ「${dir.name}」を読み込み、双方向ライブ同期を開始しました。`
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setErrorMsg(
          err instanceof Error ? err.message : 'フォルダの読み込みに失敗しました。'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleInstallRules = async () => {
    if (!linkedDirHandle) return;
    const targets = AGENT_RULE_TARGETS.filter((t) => selectedRules[t.id]);
    if (targets.length === 0) return;

    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      for (const target of targets) {
        const content = buildAgentRuleFileContent(target.id);
        await writeTextFileToDirectoryHandle(linkedDirHandle, target.relPath, content);
      }
      const nextInstalled = await checkFilesExistInDirectoryHandle(
        linkedDirHandle,
        AGENT_RULE_TARGETS.map((t) => t.relPath)
      );
      setInstalledMap(nextInstalled);
      setStatusMsg(
        `${targets.map((t) => t.relPath).join(' / ')} を「${linkedDirHandle.name}」へ配置しました。`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ルールファイルの書き込みに失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportAgentZip = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const extraFiles: Record<string, string> = {};
      for (const target of AGENT_RULE_TARGETS) {
        if (selectedRules[target.id]) {
          extraFiles[target.relPath] = buildAgentRuleFileContent(target.id);
        }
      }
      await exportDocumentToFolderZip(document, { extraFiles });
      setStatusMsg('エージェント定義ファイル同梱のワークスペース ZIP を書き出しました。');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ZIP の書き出しに失敗しました。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCmd = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const handleManualPush = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onPushNow();
      setStatusMsg('現在の編集内容をフォルダへ書き出しました。');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '書き出しに失敗しました。');
    } finally {
      setBusy(false);
    }
  };

  const handleManualPull = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onPullNow();
      setStatusMsg('フォルダの最新内容（エージェントの編集）を読み込みました。');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '再読込に失敗しました。');
    } finally {
      setBusy(false);
    }
  };

  const selectedRuleCount = AGENT_RULE_TARGETS.filter((t) => selectedRules[t.id]).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <Bot className="h-4 w-4 text-[#2B4C7E]" />
            コーディングエージェント連携（自動同期）
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 text-xs">
          <p className="leading-relaxed text-[#5C5850]">
            プロンプトを往復コピペする代わりに、<strong>共有作業フォルダの双方向ライブ同期</strong>と
            <strong>エージェント定義ファイル（AGENTS.md / CLAUDE.md）の自動配置</strong>で
            Claude Code・Cursor・Antigravity 等と直接ファイル連携します。
          </p>

          {/* Status / Error banner */}
          {statusMsg && (
            <div className="flex items-start gap-2 border border-[#2C5E47]/30 bg-[#2C5E47]/5 px-3 py-2 text-[#2C5E47]">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {(errorMsg || liveSync.error) && (
            <div className="flex items-start gap-2 border border-[#9B2C2C]/30 bg-[#9B2C2C]/5 px-3 py-2 text-[#9B2C2C]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg || liveSync.error}</span>
            </div>
          )}

          {/* Step 1: Bidirectional Live Folder Sync */}
          <section className="border border-[#E6E2D8] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
                <FolderSync className="h-4 w-4 text-[#2B4C7E]" />
                1. 共有フォルダ接続（双方向ライブ同期）
              </div>
              {linkedDirHandle && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium ${
                    liveSync.enabled
                      ? 'bg-[#2C5E47]/10 text-[#2C5E47]'
                      : 'bg-[#F0ECE3] text-[#6E6A63]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      liveSync.enabled ? 'bg-[#2C5E47]' : 'bg-[#8F8A80]'
                    }`}
                  />
                  {liveSync.enabled ? '自動同期 ON' : '自動同期 OFF'}
                </span>
              )}
            </div>

            {!fsSupported ? (
              <p className="mt-2 leading-relaxed text-[#6E6A63]">
                このブラウザは File System Access API に対応していないため、ライブ同期を利用できません（Chrome / Edge 推奨）。下の ZIP 出力をご利用ください。
              </p>
            ) : !linkedDirHandle ? (
              <div className="mt-3 space-y-2.5">
                {rememberedDirName && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#B7791F]/40 bg-[#B7791F]/5 px-3 py-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[#1B1A18]">
                        前回紐付けたフォルダ: <code className="font-mono">{rememberedDirName}/</code>
                      </div>
                      <div className="text-[10.5px] text-[#6E6A63]">
                        ブラウザ再起動等で一時切断されました。フォルダを選び直さずに 1 クリックで再接続できます。
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setErrorMsg(null);
                          try {
                            const ok = await onReconnectRememberedDir();
                            if (ok) {
                              setStatusMsg(
                                `「${rememberedDirName}/」へ再接続しました（通常の自動保存先として再開）。`
                              );
                            }
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-2.5 py-1 text-[11px] text-[#FAF9F6] hover:bg-[#33312D] disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        再接続
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onForgetRememberedDir()}
                        className="text-[11px] text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
                      >
                        記憶を削除
                      </button>
                    </div>
                  </div>
                )}
                <p className="leading-relaxed text-[#6E6A63]">
                  作業フォルダを接続すると、<strong>通常の自動保存先がこのフォルダ</strong>になり、さらにエージェントによるファイル編集も自動で画面へ反映されます（フォルダ紐付けは文書ごとに記憶されます）。
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLinkAndWriteCurrent()}
                    className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-2 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    現在の文書をフォルダへ書き出して連携
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLinkAndLoadExisting()}
                    className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    既存フォルダを開いて連携
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#1B1A18]">
                      {linkedDirHandle.name}/{' '}
                      <span className="ml-1 font-sans text-[10px] font-normal text-[#2C5E47]">
                        （通常の自動保存先）
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6E6A63]">
                      {liveSync.lastSyncAt
                        ? `最終同期: ${new Date(liveSync.lastSyncAt).toLocaleTimeString('ja-JP')}（${
                            liveSync.lastDirection === 'pull'
                              ? 'エージェント → Shirube'
                              : 'Shirube → フォルダ'
                          }）`
                        : '待機中（編集するとこのフォルダへ自動保存されます）'}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] font-medium text-[#1B1A18] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={liveSync.enabled}
                      onChange={(e) => onToggleLiveSync(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#2B4C7E]"
                    />
                    エージェント編集の自動監視（約 1.5 秒）
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleManualPush()}
                      className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2.5 py-1 text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      今すぐ書き出し
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleManualPull()}
                      className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2.5 py-1 text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      エージェントの変更を再読込
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onUnlinkDirectory}
                      title="同期を一時停止します（フォルダの記憶は保持されます）"
                      className="inline-flex items-center gap-1 text-[11px] text-[#6E6A63] transition hover:text-[#1B1A18] cursor-pointer"
                    >
                      <Unlink className="h-3 w-3" />
                      一時切断
                    </button>
                    <button
                      type="button"
                      onClick={() => void onForgetRememberedDir()}
                      title="この文書に記憶されているフォルダ紐付けを完全に削除します"
                      className="text-[11px] text-[#8F8A80] transition hover:text-[#9B2C2C] cursor-pointer"
                    >
                      記憶を削除
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Step 2: One-click Agent Instruction Files */}
          <section className="border border-[#E6E2D8] bg-white p-4">
            <div className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
              <FileCode2 className="h-4 w-4 text-[#2B4C7E]" />
              2. エージェント用ルールファイルを配置（初回のみ）
            </div>
            <p className="mt-1.5 leading-relaxed text-[#6E6A63]">
              以下のファイルを共有フォルダに 1 回配置しておくと、コーディングエージェントが Shirube の構造ルール（<code>deck.md</code> / <code>nodes/</code> / <code>decks/</code> / <code>_macros.json</code>）を自動認識し、直接ファイルを編集できるようになります。
            </p>

            <div className="mt-3 space-y-2">
              {AGENT_RULE_TARGETS.map((target) => {
                const exists = Boolean(installedMap[target.relPath]);
                return (
                  <label
                    key={target.id}
                    className="flex items-start justify-between gap-3 border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2 cursor-pointer hover:border-[#CFC9BC]"
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedRules[target.id]}
                        onChange={(e) =>
                          setSelectedRules((prev) => ({
                            ...prev,
                            [target.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 h-3.5 w-3.5 accent-[#2B4C7E]"
                      />
                      <div>
                        <div className="font-mono text-xs font-semibold text-[#1B1A18]">
                          {target.label}
                        </div>
                        <div className="text-[11px] text-[#6E6A63]">
                          {target.description}
                        </div>
                      </div>
                    </div>
                    {linkedDirHandle && exists && (
                      <span className="shrink-0 border border-[#2C5E47]/30 bg-[#2C5E47]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#2C5E47]">
                        配置済
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={!linkedDirHandle || busy || selectedRuleCount === 0}
                onClick={() => void handleInstallRules()}
                className="inline-flex items-center gap-1.5 border border-[#2B4C7E] bg-[#2B4C7E] px-3.5 py-1.5 text-xs text-white transition hover:bg-[#223D66] disabled:opacity-45 cursor-pointer"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                選択したルールを共有フォルダへ配置
              </button>
              {!linkedDirHandle && (
                <span className="text-[11px] text-[#8F8A80]">
                  ※ 先にステップ 1 でフォルダを接続してください
                </span>
              )}
            </div>
          </section>

          {/* Step 3: Agent CLI Reference */}
          <section className="border border-[#E6E2D8] bg-white p-4">
            <div className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
              <Terminal className="h-4 w-4 text-[#2B4C7E]" />
              3. エージェント向け CLI（自動検証・構造確認・パッケージ化）
            </div>
            <p className="mt-1.5 leading-relaxed text-[#6E6A63]">
              コーディングエージェントがターミナルから構造確認・リンク切れ検証・<code>.shirube</code> 変換を自動実行できます（ルールファイル内にも記載されます）。
            </p>
            <div className="mt-2.5 space-y-1.5">
              {CLI_EXAMPLES.map((item) => (
                <div
                  key={item.cmd}
                  className="flex items-center justify-between gap-2 border border-[#E6E2D8] bg-[#FAF9F6] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#6E6A63]">{item.label}</div>
                    <code className="block truncate font-mono text-[11px] text-[#1B1A18]">
                      {item.cmd}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCmd(item.cmd)}
                    title="コマンドをコピー"
                    className="shrink-0 p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
                  >
                    {copiedCmd === item.cmd ? (
                      <Check className="h-3.5 w-3.5 text-[#2C5E47]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Fallback: Export ZIP with Agent Rules */}
          <section className="border border-[#E6E2D8] bg-white">
            <button
              type="button"
              onClick={() => setShowFallbackZip((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[11px] font-medium text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
            >
              <span>フォルダ同期を使わずに ZIP で渡す（Firefox / Safari 向け）</span>
              {showFallbackZip ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {showFallbackZip && (
              <div className="border-t border-[#E6E2D8] px-4 py-3">
                <p className="mb-2.5 text-[11px] leading-relaxed text-[#6E6A63]">
                  選択中のルールファイル（<code>AGENTS.md</code> 等）を同梱したワークスペース ZIP を書き出します。解凍したフォルダをそのままエージェントで開けます。
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExportAgentZip()}
                  className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  ルール同梱ワークスペース ZIP を出力
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#E6E2D8] bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="border border-[#CFC9BC] bg-white px-4 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
