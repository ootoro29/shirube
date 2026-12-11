'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FolderSync,
  History,
  KeyRound,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plus,
  RefreshCw,
  ScrollText,
  Send,
  Settings2,
  Terminal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { DeckItem, NodeItem, ShirubeDocument } from '@/types/shirube';
import {
  API_PROVIDER_PRESETS,
  checkBridgeHealth,
  cleanAgentReplyMarkdown,
  DEFAULT_AGENT_CHAT_CONFIG,
  fetchAvailableApiModels,
  loadAgentChatConfig,
  loadAiEditHistory,
  loadChatSessions,
  saveAgentChatConfig,
  saveAiEditHistory,
  saveChatSessions,
  sendAgentChatTurn,
  type AgentChatConfig,
  type AgentChatMessage,
  type AgentChatSession,
  type AgentEditHistoryEntry,
  type AgentProgressLog,
  type ApiProviderPreset,
  type BridgeAgentId,
  type BridgeHealthResponse,
} from '@/lib/agentChat';
import MarkdownPreview from './MarkdownPreview';

type PopupTab = 'chat' | 'sessions' | 'edits';

interface AgentChatPopupProps {
  document: ShirubeDocument;
  currentDeck: DeckItem;
  activeNode: NodeItem | null;
  initialDraft?: string | null;
  onConsumeInitialDraft?: () => void;
  onApplyDocument: (nextDoc: ShirubeDocument, notice: string) => void;
  onOpenFolderSyncModal: () => void;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  '開いている構成の論理の飛躍や不足をレビューして',
  '主張に対する証明・導出ノートを補完して',
  '数値検証用の Python コードノートを追加して',
  '構成全体の見出しと主張をわかりやすく整理して',
];

function createFreshSession(): AgentChatSession {
  const now = new Date().toISOString();
  return {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '新しい会話',
    createdAt: now,
    updatedAt: now,
    cliSessionId: null,
    messages: [],
  };
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ja-JP', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('ja-JP', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function AgentChatPopup({
  document,
  currentDeck,
  activeNode,
  initialDraft,
  onConsumeInitialDraft,
  onApplyDocument,
  onOpenFolderSyncModal,
  onClose,
}: AgentChatPopupProps) {
  const [config, setConfig] = useState<AgentChatConfig>(DEFAULT_AGENT_CHAT_CONFIG);
  const [bridgeHealth, setBridgeHealth] = useState<BridgeHealthResponse | null>(null);
  const [checkingBridge, setCheckingBridge] = useState(false);
  const [fetchedApiModels, setFetchedApiModels] = useState<string[]>([]);
  const [loadingApiModels, setLoadingApiModels] = useState(false);
  const [apiModelsError, setApiModelsError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<PopupTab>('chat');

  // Persistent chat sessions & AI edit history per document
  const [sessions, setSessions] = useState<AgentChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [editHistory, setEditHistory] = useState<AgentEditHistoryEntry[]>([]);
  const [expandedLogMsgIds, setExpandedLogMsgIds] = useState<Record<string, boolean>>({});
  const [expandedPreviewKey, setExpandedPreviewKey] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [liveLogs, setLiveLogs] = useState<AgentProgressLog[]>([]);

  useEffect(() => {
    if (initialDraft && initialDraft.trim()) {
      setInput(initialDraft);
      setActiveTab('chat');
      onConsumeInitialDraft?.();
    }
  }, [initialDraft, onConsumeInitialDraft]);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  const probeBridge = useCallback(async (url: string) => {
    setCheckingBridge(true);
    try {
      const health = await checkBridgeHealth(url);
      setBridgeHealth(health);
      if (health) {
        setConfig((prev) => {
          if (prev.bridgeAgent === 'custom') return prev;
          const current = health.agents.find((a) => a.id === prev.bridgeAgent);
          if (current?.installed) return prev;
          const firstInstalled = health.agents.find((a) => a.installed);
          if (firstInstalled) {
            const next = { ...prev, bridgeAgent: firstInstalled.id as BridgeAgentId };
            saveAgentChatConfig(next);
            return next;
          }
          return prev;
        });
      }
    } finally {
      setCheckingBridge(false);
    }
  }, []);

  // Load config once
  useEffect(() => {
    const loaded = loadAgentChatConfig();
    setConfig(loaded);
    if (loaded.mode === 'bridge') {
      void probeBridge(loaded.bridgeUrl);
    }
  }, [probeBridge]);

  // Load per-document sessions & AI edit history whenever document.id changes
  useEffect(() => {
    const loadedSessions = loadChatSessions(document.id);
    if (loadedSessions.length > 0) {
      setSessions(loadedSessions);
      setActiveSessionId(loadedSessions[0].id);
    } else {
      const fresh = createFreshSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
    }
    setEditHistory(loadAiEditHistory(document.id));
  }, [document.id]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;
  const messages = activeSession?.messages ?? [];
  const cliSessionId = activeSession?.cliSessionId ?? null;

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, liveLogs.length, sending, activeTab]);

  const updateConfig = (patch: Partial<AgentChatConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAgentChatConfig(next);
      return next;
    });
  };

  const persistSessions = (next: AgentChatSession[]) => {
    setSessions(next);
    saveChatSessions(document.id, next);
  };

  const persistEditHistory = (next: AgentEditHistoryEntry[]) => {
    setEditHistory(next);
    saveAiEditHistory(document.id, next);
  };

  const handleSelectApiPreset = (preset: ApiProviderPreset) => {
    const info = API_PROVIDER_PRESETS[preset];
    setFetchedApiModels([]);
    setApiModelsError(null);
    updateConfig({
      apiPreset: preset,
      apiBaseUrl: info.baseUrl || config.apiBaseUrl,
      apiModel: info.defaultModel || config.apiModel,
    });
  };

  const handleFetchApiModels = async () => {
    setLoadingApiModels(true);
    setApiModelsError(null);
    try {
      const models = await fetchAvailableApiModels(config.apiBaseUrl, config.apiKey);
      setFetchedApiModels(models);
      if (models.length > 0 && !models.includes(config.apiModel)) {
        updateConfig({ apiModel: models[0] });
      }
    } catch (err) {
      setApiModelsError(
        err instanceof Error ? err.message : 'モデル一覧の取得に失敗しました。'
      );
    } finally {
      setLoadingApiModels(false);
    }
  };

  const currentBridgeAgentInfo = bridgeHealth?.agents.find(
    (a) => a.id === config.bridgeAgent
  );
  const bridgeModelOptions = currentBridgeAgentInfo?.models ?? [];

  const apiModelOptions = Array.from(
    new Set([
      ...fetchedApiModels,
      ...API_PROVIDER_PRESETS[config.apiPreset].suggestedModels,
      ...(config.apiModel.trim() ? [config.apiModel.trim()] : []),
    ])
  );

  const isBridgeReady =
    config.mode === 'bridge' &&
    Boolean(bridgeHealth?.ok) &&
    (config.bridgeAgent === 'custom'
      ? config.customCommand.trim().length > 0
      : Boolean(currentBridgeAgentInfo?.installed));

  const isApiReady =
    config.mode === 'api' &&
    config.apiBaseUrl.trim().length > 0 &&
    config.apiModel.trim().length > 0 &&
    (!API_PROVIDER_PRESETS[config.apiPreset].requiresKey ||
      config.apiKey.trim().length > 0);

  const isReady = config.mode === 'bridge' ? isBridgeReady : isApiReady;

  const activeAgentBadge =
    config.mode === 'bridge'
      ? config.bridgeAgent === 'agy'
        ? 'Antigravity'
        : config.bridgeAgent === 'claude'
          ? 'Claude Code'
          : config.bridgeAgent === 'codex'
            ? 'Codex CLI'
            : config.bridgeAgent === 'gemini'
              ? 'Gemini CLI'
              : 'カスタム CLI'
      : `API: ${config.apiModel || '未設定'}`;

  const defaultBridgeModelLabel = currentBridgeAgentInfo?.defaultModel
    ? `CLI設定 (${currentBridgeAgentInfo.defaultModel})`
    : `${activeAgentBadge} の標準設定`;

  const buildFocusContext = () => {
    const lines = [
      `文書タイトル: ${document.root.title}`,
      `現在開いている構成: ${currentDeck.title || '無題の構成'}`,
    ];
    if (activeNode) {
      lines.push(`現在開いているノート: ${activeNode.title || '無題のノート'}`);
    }
    return lines.join('\n');
  };

  const handleNewSession = () => {
    const fresh = createFreshSession();
    const next = [fresh, ...sessions];
    persistSessions(next);
    setActiveSessionId(fresh.id);
    setActiveTab('chat');
  };

  const handleDeleteSession = (id: string) => {
    const remaining = sessions.filter((s) => s.id !== id);
    if (remaining.length === 0) {
      const fresh = createFreshSession();
      persistSessions([fresh]);
      setActiveSessionId(fresh.id);
    } else {
      persistSessions(remaining);
      if (activeSessionId === id) {
        setActiveSessionId(remaining[0].id);
      }
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending || !activeSession) return;

    if (!isReady) {
      setShowSettings(true);
      return;
    }

    setActiveTab('chat');
    const now = new Date().toISOString();
    const userMsg: AgentChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: now,
    };
    const snapshotBefore = structuredClone(document);

    const sessionTitle =
      activeSession.messages.length === 0
        ? text.slice(0, 32) + (text.length > 32 ? '…' : '')
        : activeSession.title;

    const withUser = sessions.map((s) =>
      s.id === activeSession.id
        ? {
            ...s,
            title: sessionTitle,
            updatedAt: now,
            messages: [...s.messages, userMsg],
          }
        : s
    );
    persistSessions(withUser);

    if (!overrideText) setInput('');
    setSending(true);
    setLiveLogs([]);

    try {
      const result = await sendAgentChatTurn({
        config,
        document,
        message: text,
        history: activeSession.messages,
        focusContext: buildFocusContext(),
        sessionId: cliSessionId,
        onProgress: (log) => {
          setLiveLogs((prev) => [...prev.slice(-49), log]);
        },
      });

      const finishedAt = new Date().toISOString();

      if (result.updatedDoc && result.changedPaths.length > 0) {
        onApplyDocument(
          result.updatedDoc,
          `エージェントが ${result.changedPaths.length} ファイルを更新しました`
        );

        const editEntry: AgentEditHistoryEntry = {
          id: `edit-${Date.now()}`,
          timestamp: finishedAt,
          prompt: text,
          agentLabel: activeAgentBadge,
          usedModel: result.usedModel,
          changedPaths: result.changedPaths,
          beforeSnapshot: snapshotBefore,
        };
        persistEditHistory([editEntry, ...editHistory]);
      }

      const assistantMsg: AgentChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: result.reply,
        timestamp: finishedAt,
        usedModel: result.usedModel,
        logs: result.logs.length > 0 ? result.logs : undefined,
        changedPaths: result.changedPaths,
        undoSnapshot:
          result.updatedDoc && result.changedPaths.length > 0
            ? snapshotBefore
            : undefined,
      };

      const withAssistant = withUser.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: finishedAt,
              cliSessionId: result.sessionId ?? s.cliSessionId,
              messages: [...s.messages, assistantMsg],
            }
          : s
      );
      persistSessions(withAssistant);
    } catch (err) {
      const errMsg: AgentChatMessage = {
        id: `msg-${Date.now()}-e`,
        role: 'assistant',
        content:
          err instanceof Error
            ? err.message
            : 'エージェントとの通信中にエラーが発生しました。',
        timestamp: new Date().toISOString(),
        error: true,
      };
      const withErr = withUser.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: errMsg.timestamp,
              messages: [...s.messages, errMsg],
            }
          : s
      );
      persistSessions(withErr);
    } finally {
      setSending(false);
    }
  };

  const handleRevertMessage = (msgId: string) => {
    if (!activeSession) return;
    const target = activeSession.messages.find((m) => m.id === msgId);
    if (!target?.undoSnapshot || target.reverted) return;
    onApplyDocument(target.undoSnapshot, 'エージェントの変更を元に戻しました');
    const nextSessions = sessions.map((s) =>
      s.id === activeSession.id
        ? {
            ...s,
            messages: s.messages.map((m) =>
              m.id === msgId ? { ...m, reverted: true } : m
            ),
          }
        : s
    );
    persistSessions(nextSessions);
  };

  const handleRevertEditEntry = (entryId: string) => {
    const target = editHistory.find((e) => e.id === entryId);
    if (!target?.beforeSnapshot || target.reverted) return;
    onApplyDocument(target.beforeSnapshot, 'AI 編集履歴の時点へ復元しました');
    persistEditHistory(
      editHistory.map((e) => (e.id === entryId ? { ...e, reverted: true } : e))
    );
  };

  return (
    <aside
      aria-label="コーディングエージェントチャット"
      className={`fixed bottom-4 right-4 z-40 flex flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-2xl transition-all ${
        expanded
          ? 'h-[calc(100vh-4.5rem)] w-[min(680px,calc(100vw-2rem))]'
          : 'h-[min(620px,calc(100vh-5rem))] w-[min(450px,calc(100vw-2rem))]'
      }`}
    >
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E6E2D8] bg-white px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Bot className="h-4 w-4 shrink-0 text-[#2B4C7E]" />
          <span className="font-editorial truncate text-xs font-semibold text-[#1B1A18]">
            エージェントチャット
          </span>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="接続先・エージェント設定を開く"
            className="inline-flex max-w-[140px] items-center gap-1.5 border border-[#E6E2D8] bg-[#FAF9F6] px-2 py-0.5 text-[10px] text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isReady ? 'bg-[#2C5E47]' : 'bg-[#B7791F]'
              }`}
            />
            <span className="truncate font-mono">{activeAgentBadge}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleNewSession}
            title="新しい会話を開始"
            className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenFolderSyncModal}
            title="フォルダ自動同期・AGENTS.md 配置設定"
            className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
          >
            <FolderSync className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="エージェント接続設定"
            className={`p-1 transition cursor-pointer ${
              showSettings
                ? 'text-[#2B4C7E]'
                : 'text-[#8F8A80] hover:text-[#1B1A18]'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? '標準サイズに戻す' : '広く表示'}
            className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="閉じる"
            className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3-Tab Navigation (Chat / Sessions / AI Edit History) */}
      <div className="grid shrink-0 grid-cols-3 border-b border-[#E6E2D8] bg-[#FAF9F6] text-[11px]">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`inline-flex items-center justify-center gap-1.5 border-b-2 py-1.5 font-medium transition cursor-pointer ${
            activeTab === 'chat'
              ? 'border-[#1B1A18] bg-white text-[#1B1A18]'
              : 'border-transparent text-[#6E6A63] hover:text-[#1B1A18]'
          }`}
        >
          <MessageSquare className="h-3 w-3" />
          チャット
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`inline-flex items-center justify-center gap-1.5 border-b-2 py-1.5 font-medium transition cursor-pointer ${
            activeTab === 'sessions'
              ? 'border-[#1B1A18] bg-white text-[#1B1A18]'
              : 'border-transparent text-[#6E6A63] hover:text-[#1B1A18]'
          }`}
        >
          <History className="h-3 w-3" />
          会話履歴 ({sessions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('edits')}
          className={`inline-flex items-center justify-center gap-1.5 border-b-2 py-1.5 font-medium transition cursor-pointer ${
            activeTab === 'edits'
              ? 'border-[#1B1A18] bg-white text-[#1B1A18]'
              : 'border-transparent text-[#6E6A63] hover:text-[#1B1A18]'
          }`}
        >
          <FileDiff className="h-3 w-3" />
          AI編集履歴 ({editHistory.length})
        </button>
      </div>

      {/* Active Context Strip */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[#E6E2D8] bg-[#F7F5F0] px-3.5 py-1 text-[10px] text-[#6E6A63]">
        <span className="shrink-0 font-medium text-[#1B1A18]">対象:</span>
        <span className="truncate">
          構成「{currentDeck.title || '無題の構成'}」
          {activeNode ? ` / ノート「${activeNode.title || '無題のノート'}」` : ''}
        </span>
      </div>

      {/* Inline Connection Settings Panel */}
      {showSettings && (
        <div className="shrink-0 border-b border-[#CFC9BC] bg-white p-3.5 text-xs">
          <div className="mb-3 grid grid-cols-2 border border-[#CFC9BC] bg-[#FAF9F6] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                updateConfig({ mode: 'bridge' });
                void probeBridge(config.bridgeUrl);
              }}
              className={`inline-flex items-center justify-center gap-1 py-1 font-medium transition cursor-pointer ${
                config.mode === 'bridge'
                  ? 'bg-white text-[#1B1A18] shadow-xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              <Terminal className="h-3 w-3" />
              ローカル CLI ブリッジ
            </button>
            <button
              type="button"
              onClick={() => updateConfig({ mode: 'api' })}
              className={`inline-flex items-center justify-center gap-1 py-1 font-medium transition cursor-pointer ${
                config.mode === 'api'
                  ? 'bg-white text-[#1B1A18] shadow-xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              <KeyRound className="h-3 w-3" />
              直接 API（Web単体可）
            </button>
          </div>

          {config.mode === 'bridge' ? (
            <div className="space-y-2.5 text-[11px]">
              <p className="leading-relaxed text-[#6E6A63]">
                手元でログイン済みのサブスク契約（<strong>Claude Pro/Max</strong>・<strong>Antigravity</strong> 等）の CLI をそのまま呼び出します（API キー・従量課金不要）。
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={config.bridgeUrl}
                  onChange={(e) => updateConfig({ bridgeUrl: e.target.value })}
                  placeholder="http://localhost:3001"
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={checkingBridge}
                  onClick={() => void probeBridge(config.bridgeUrl)}
                  className="inline-flex shrink-0 items-center gap-1 border border-[#CFC9BC] bg-white px-2.5 py-1 text-[11px] text-[#1B1A18] hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${checkingBridge ? 'animate-spin' : ''}`}
                  />
                  確認
                </button>
              </div>

              <input
                type="password"
                value={config.bridgeToken}
                onChange={(e) => updateConfig({ bridgeToken: e.target.value })}
                placeholder="ブリッジトークン（--token 指定時のみ）"
                className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              />

              {bridgeHealth ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1 text-[#2C5E47]">
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      ブリッジ接続済 (v{bridgeHealth.version} / :{bridgeHealth.port})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {bridgeHealth.agents.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() =>
                          updateConfig({
                            bridgeAgent: a.id as BridgeAgentId,
                            bridgeModel: '',
                          })
                        }
                        className={`flex items-center justify-between border px-2 py-1.5 text-left transition cursor-pointer ${
                          config.bridgeAgent === a.id
                            ? 'border-[#1B1A18] bg-[#FAF9F6] font-semibold text-[#1B1A18]'
                            : 'border-[#E6E2D8] bg-white text-[#5C5850] hover:border-[#CFC9BC]'
                        }`}
                      >
                        <span className="truncate">{a.name}</span>
                        <span
                          className={`ml-1 shrink-0 text-[9px] ${
                            a.installed ? 'text-[#2C5E47]' : 'text-[#9E9990]'
                          }`}
                        >
                          {a.installed ? '利用可' : '未導入'}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({ bridgeAgent: 'custom', bridgeModel: '' })
                      }
                      className={`flex items-center justify-between border px-2 py-1.5 text-left transition cursor-pointer ${
                        config.bridgeAgent === 'custom'
                          ? 'border-[#1B1A18] bg-[#FAF9F6] font-semibold text-[#1B1A18]'
                          : 'border-[#E6E2D8] bg-white text-[#5C5850] hover:border-[#CFC9BC]'
                      }`}
                    >
                      <span>カスタム CLI</span>
                    </button>
                  </div>

                  {config.bridgeAgent === 'custom' ? (
                    <input
                      type="text"
                      value={config.customCommand}
                      onChange={(e) =>
                        updateConfig({ customCommand: e.target.value })
                      }
                      placeholder='例: aider --message "$SHIRUBE_PROMPT"'
                      className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                    />
                  ) : (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <span className="shrink-0 text-[10px] text-[#6E6A63]">
                        モデル:
                      </span>
                      <select
                        value={
                          bridgeModelOptions.includes(config.bridgeModel)
                            ? config.bridgeModel
                            : config.bridgeModel
                              ? '__custom__'
                              : ''
                        }
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            updateConfig({ bridgeModel: e.target.value });
                          }
                        }}
                        className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                      >
                        <option value="">{defaultBridgeModelLabel}</option>
                        {bridgeModelOptions.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                        {config.bridgeModel &&
                          !bridgeModelOptions.includes(config.bridgeModel) && (
                            <option value="__custom__">{config.bridgeModel}</option>
                          )}
                      </select>
                    </div>
                  )}

                  {/* Optional Obsidian Vault read-only reference path */}
                  <div className="border-t border-[#F0EDE6] pt-2">
                    <label className="mb-1 block text-[10px] text-[#6E6A63]">
                      参照 Obsidian Vault パス（任意・読み取り用）
                    </label>
                    <input
                      type="text"
                      value={config.obsidianVaultPath}
                      onChange={(e) =>
                        updateConfig({ obsidianVaultPath: e.target.value })
                      }
                      placeholder="例: /home/user/Obsidian/StudyVault または ~/Vault"
                      className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[10.5px] text-[#1B1A18] focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                    />
                    <p className="mt-0.5 text-[9.5px] text-[#8F8A80]">
                      設定するとエージェントが Vault 内の既存メモを読み取って構成化・[[Wikilink]] 付けを行えます
                    </p>
                  </div>
                </div>
              ) : (
                <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-2.5 text-[11px] leading-relaxed text-[#5C5850]">
                  <div className="font-semibold text-[#1B1A18]">
                    ローカルブリッジが未接続です
                  </div>
                  <p className="mt-1">
                    手元の端末で以下を実行すると、ローカル版・Web 版のどちらからでも Antigravity / Claude Code / Codex / Gemini CLI へ接続できます：
                  </p>
                  <code className="mt-1 block border border-[#E6E2D8] bg-white px-2 py-1 font-mono text-[10.5px] text-[#1B1A18]">
                    ./shirube.sh bridge
                  </code>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-[#6E6A63]">
                      Web版では「直接API」タブも利用可
                    </span>
                    <a
                      href="/guide/agent/#agent-tips"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#2B4C7E] underline underline-offset-2"
                    >
                      接続Tips・ガイドを見る
                    </a>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 text-[11px]">
              <p className="leading-relaxed text-[#6E6A63]">
                ブラウザから直接 OpenAI 互換 API へ接続します（API キーはこのブラウザの localStorage のみに保存されます）。
              </p>
              <select
                value={config.apiPreset}
                onChange={(e) =>
                  handleSelectApiPreset(e.target.value as ApiProviderPreset)
                }
                className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1.5 text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              >
                {Object.entries(API_PROVIDER_PRESETS).map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={config.apiBaseUrl}
                onChange={(e) => updateConfig({ apiBaseUrl: e.target.value })}
                placeholder="Base URL (例: https://api.openai.com/v1)"
                className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <select
                  value={apiModelOptions.includes(config.apiModel) ? config.apiModel : ''}
                  onChange={(e) => {
                    if (e.target.value) updateConfig({ apiModel: e.target.value });
                  }}
                  aria-label="利用するモデルを選択"
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                >
                  {apiModelOptions.length === 0 && (
                    <option value="">モデルを選択または下に直接入力</option>
                  )}
                  {apiModelOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={loadingApiModels || !config.apiBaseUrl.trim()}
                  onClick={() => void handleFetchApiModels()}
                  title="プロバイダから利用可能なモデル一覧を取得"
                  className="inline-flex shrink-0 items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-1 text-[10.5px] text-[#1B1A18] hover:border-[#1B1A18] disabled:opacity-45 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingApiModels ? 'animate-spin' : ''}`}
                  />
                  一覧取得
                </button>
              </div>
              {apiModelsError && (
                <div className="text-[10px] text-[#9B2C2C]">{apiModelsError}</div>
              )}
              <input
                type="text"
                value={config.apiModel}
                onChange={(e) => updateConfig({ apiModel: e.target.value })}
                placeholder="モデル ID を直接入力も可 (例: gemini-2.5-flash)"
                className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              />
              <input
                type="password"
                value={config.apiKey}
                onChange={(e) => updateConfig({ apiKey: e.target.value })}
                placeholder={
                  API_PROVIDER_PRESETS[config.apiPreset].requiresKey
                    ? 'API キーを入力（ブラウザ内のみ保存）'
                    : 'API キー（Ollama 等では空欄可）'
                }
                className="w-full border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 1: Chat Messages */}
      {activeTab === 'chat' && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5 text-xs">
          {messages.length === 0 ? (
            <div className="my-auto space-y-3 py-4">
              <div className="text-center">
                <p className="font-editorial text-sm font-semibold text-[#1B1A18]">
                  チャットで直接、構成とノートを編集
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#6E6A63]">
                  {isReady
                    ? `${activeAgentBadge} に接続準備ができています。Markdown・数式・実行ログ付きで対話できます。`
                    : '右上の ⚙ からローカル CLI ブリッジまたは直接 API を設定してください。'}
                </p>
              </div>

              {!isReady && !showSettings && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowSettings(true)}
                    className="inline-flex items-center gap-1.5 border border-[#2B4C7E] bg-[#2B4C7E] px-3.5 py-1.5 text-xs text-white transition hover:bg-[#223D66] cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    接続先を設定する
                  </button>
                </div>
              )}

              <div className="space-y-1.5 pt-2">
                <div className="text-[10px] font-medium text-[#8F8A80]">
                  クイック指示
                </div>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSend(q)}
                    className="block w-full border border-[#E6E2D8] bg-white px-3 py-2 text-left text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const logsOpen = Boolean(expandedLogMsgIds[msg.id]);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[95%] break-words px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'whitespace-pre-wrap bg-[#1B1A18] text-[#FAF9F6]'
                        : msg.error
                          ? 'whitespace-pre-wrap border border-[#9B2C2C]/40 bg-[#9B2C2C]/5 text-[#9B2C2C]'
                          : 'w-full border border-[#E6E2D8] bg-white text-[#1B1A18]'
                    }`}
                  >
                    {msg.error && (
                      <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold">
                        <AlertCircle className="h-3.5 w-3.5" />
                        エラー
                      </div>
                    )}

                    {/* Collapsible Execution Log */}
                    {msg.role === 'assistant' && msg.logs && msg.logs.length > 0 && (
                      <div className="mb-2 border border-[#E6E2D8] bg-[#FAF9F6]">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogMsgIds((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="flex w-full items-center justify-between px-2.5 py-1 text-[10px] text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1">
                            <ScrollText className="h-3 w-3" />
                            途中経過ログ ({msg.logs.length} 件)
                          </span>
                          {logsOpen ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                        </button>
                        {logsOpen && (
                          <ul className="max-h-36 space-y-0.5 overflow-y-auto border-t border-[#E6E2D8] px-2.5 py-1.5 font-mono text-[10px] text-[#5C5850]">
                            {msg.logs.map((l, idx) => (
                              <li key={`${msg.id}-log-${idx}`} className="truncate">
                                <span className="text-[#9E9990]">
                                  [{formatShortTime(l.time)}]
                                </span>{' '}
                                <span
                                  className={
                                    l.kind === 'tool'
                                      ? 'text-[#2B4C7E]'
                                      : 'text-[#5C5850]'
                                  }
                                >
                                  {l.text}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* Message Body: Markdown + LaTeX for assistant, plain text for user/error */}
                    {msg.role === 'assistant' && !msg.error ? (
                      <MarkdownPreview
                        markdown={cleanAgentReplyMarkdown(msg.content)}
                        macros={document.macros}
                        className="text-xs [&_h1]:mt-2 [&_h1]:text-sm [&_h2]:mt-2 [&_h2]:text-xs [&_h3]:mt-2 [&_h3]:text-xs [&_ol]:my-1.5 [&_p]:my-1.5 [&_ul]:my-1.5"
                      />
                    ) : (
                      <div>{msg.content}</div>
                    )}

                    {msg.role === 'assistant' && msg.usedModel && (
                      <div className="mt-1.5 font-mono text-[9.5px] text-[#8F8A80]">
                        使用モデル: {msg.usedModel}
                      </div>
                    )}

                    {/* Changed files card + 1-click Undo checkpoint */}
                    {msg.changedPaths && msg.changedPaths.length > 0 && (
                      <div className="mt-2.5 border-t border-[#E6E2D8] pt-2">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#6E6A63]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#2C5E47]">
                            <FileDiff className="h-3 w-3" />
                            {msg.changedPaths.length} ファイルを自動反映
                          </span>
                          {msg.undoSnapshot && (
                            <button
                              type="button"
                              disabled={msg.reverted}
                              onClick={() => handleRevertMessage(msg.id)}
                              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                            >
                              <Undo2 className="h-2.5 w-2.5" />
                              {msg.reverted ? '復元済' : '元に戻す'}
                            </button>
                          )}
                        </div>
                        <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-[#5C5850]">
                          {msg.changedPaths.map((c) => (
                            <li
                              key={c.path}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                <span
                                  className={
                                    c.status === 'added'
                                      ? 'text-[#2C5E47]'
                                      : c.status === 'deleted'
                                        ? 'text-[#9B2C2C]'
                                        : 'text-[#2B4C7E]'
                                  }
                                >
                                  {c.status === 'added'
                                    ? '+'
                                    : c.status === 'deleted'
                                      ? '-'
                                      : '~'}
                                </span>{' '}
                                {c.path}
                              </span>
                              {(c.addedLines || c.removedLines) ? (
                                <span className="shrink-0 text-[9.5px]">
                                  {c.addedLines ? (
                                    <span className="text-[#2C5E47]">+{c.addedLines}</span>
                                  ) : null}
                                  {c.removedLines ? (
                                    <span className="ml-1 text-[#9B2C2C]">
                                      -{c.removedLines}
                                    </span>
                                  ) : null}
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Live Streaming Progress Panel while agent is running */}
          {sending && (
            <div className="border border-[#2B4C7E]/30 bg-white p-2.5 text-[11px]">
              <div className="flex items-center gap-2 font-medium text-[#2B4C7E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>エージェントが構成・ノートを処理中...</span>
              </div>
              {liveLogs.length > 0 && (
                <ul className="mt-2 max-h-32 space-y-0.5 overflow-y-auto border-t border-[#E6E2D8] pt-1.5 font-mono text-[10px] text-[#5C5850]">
                  {liveLogs.map((l, idx) => (
                    <li key={`live-${idx}`} className="truncate">
                      <span className="text-[#9E9990]">
                        [{formatShortTime(l.time)}]
                      </span>{' '}
                      <span
                        className={
                          l.kind === 'tool' ? 'text-[#2B4C7E]' : 'text-[#5C5850]'
                        }
                      >
                        {l.text}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>
      )}

      {/* TAB 2: Chat Session History */}
      {activeTab === 'sessions' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3.5 text-xs">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#5C5850]">
              この文書の会話セッション
            </span>
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-2.5 py-1 text-[11px] text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              新しい会話
            </button>
          </div>
          <ul className="space-y-2">
            {sessions.map((s) => {
              const isCurrent = s.id === activeSession?.id;
              return (
                <li
                  key={s.id}
                  className={`flex items-start justify-between gap-2 border p-2.5 transition ${
                    isCurrent
                      ? 'border-[#1B1A18] bg-white'
                      : 'border-[#E6E2D8] bg-[#FAF9F6] hover:border-[#CFC9BC] hover:bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSessionId(s.id);
                      setActiveTab('chat');
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="truncate font-medium text-[#1B1A18]">
                      {s.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[#8F8A80]">
                      <span>{s.messages.length} メッセージ</span>
                      <span>更新: {formatDateTime(s.updatedAt)}</span>
                      {s.cliSessionId && (
                        <span className="font-mono text-[#2B4C7E]">継続可</span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    title="この会話履歴を削除"
                    className="p-1 text-[#9E9990] hover:text-[#9B2C2C] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* TAB 3: AI Coding Edit History */}
      {activeTab === 'edits' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3.5 text-xs">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#5C5850]">
              AI コーディングによる編集履歴
            </span>
            {editHistory.length > 0 && (
              <button
                type="button"
                onClick={() => persistEditHistory([])}
                className="text-[10.5px] text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
              >
                履歴をクリア
              </button>
            )}
          </div>

          {editHistory.length === 0 ? (
            <div className="my-auto py-8 text-center text-[11px] text-[#8F8A80]">
              まだ AI によるファイル編集履歴はありません。
              <br />
              チャットで編集を指示すると、変更ファイルと復元ポイントがここに記録されます。
            </div>
          ) : (
            <ul className="space-y-2.5">
              {editHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="border border-[#E6E2D8] bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="line-clamp-2 font-medium text-[#1B1A18]">
                        {entry.prompt}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[#8F8A80]">
                        <span>{formatDateTime(entry.timestamp)}</span>
                        <span className="font-mono text-[#2B4C7E]">
                          {entry.agentLabel}
                          {entry.usedModel ? ` (${entry.usedModel})` : ''}
                        </span>
                      </div>
                    </div>
                    {entry.beforeSnapshot && (
                      <button
                        type="button"
                        disabled={entry.reverted}
                        onClick={() => handleRevertEditEntry(entry.id)}
                        className="inline-flex shrink-0 items-center gap-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-0.5 text-[10px] text-[#1B1A18] hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                      >
                        <Undo2 className="h-3 w-3" />
                        {entry.reverted ? '復元済' : 'この前へ戻す'}
                      </button>
                    )}
                  </div>

                  <ul className="mt-2 space-y-1 border-t border-[#E6E2D8] pt-2 font-mono text-[10px]">
                    {entry.changedPaths.map((c) => {
                      const key = `${entry.id}:${c.path}`;
                      const isPreviewOpen = expandedPreviewKey === key;
                      return (
                        <li key={c.path}>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={!c.preview}
                              onClick={() =>
                                setExpandedPreviewKey(isPreviewOpen ? null : key)
                              }
                              className="min-w-0 flex-1 truncate text-left text-[#3E3B35] hover:text-[#1B1A18] disabled:cursor-default cursor-pointer"
                            >
                              <span
                                className={
                                  c.status === 'added'
                                    ? 'text-[#2C5E47]'
                                    : c.status === 'deleted'
                                      ? 'text-[#9B2C2C]'
                                      : 'text-[#2B4C7E]'
                                }
                              >
                                {c.status === 'added'
                                  ? '+'
                                  : c.status === 'deleted'
                                    ? '-'
                                    : '~'}
                              </span>{' '}
                              {c.path}
                            </button>
                            {(c.addedLines || c.removedLines) ? (
                              <span className="shrink-0 text-[9.5px]">
                                {c.addedLines ? (
                                  <span className="text-[#2C5E47]">+{c.addedLines}</span>
                                ) : null}
                                {c.removedLines ? (
                                  <span className="ml-1 text-[#9B2C2C]">
                                    -{c.removedLines}
                                  </span>
                                ) : null}
                              </span>
                            ) : null}
                          </div>
                          {isPreviewOpen && c.preview && (
                            <pre className="mt-1 max-h-36 overflow-auto border border-[#E6E2D8] bg-[#FAF9F6] p-2 text-[10px] leading-relaxed text-[#3E3B35]">
                              {c.preview}
                              {c.preview.length >= 600 ? '\n…' : ''}
                            </pre>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Input Composer with VS Code-style Inline Model Picker */}
      <div className="shrink-0 border-t border-[#E6E2D8] bg-white p-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] text-[#6E6A63]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0">モデル:</span>
            {config.mode === 'bridge' ? (
              <select
                value={
                  bridgeModelOptions.includes(config.bridgeModel)
                    ? config.bridgeModel
                    : ''
                }
                onChange={(e) => updateConfig({ bridgeModel: e.target.value })}
                aria-label="CLIモデル切替"
                className="max-w-[190px] truncate border border-[#E6E2D8] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[10px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              >
                <option value="">{defaultBridgeModelLabel}</option>
                {bridgeModelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={apiModelOptions.includes(config.apiModel) ? config.apiModel : ''}
                onChange={(e) => {
                  if (e.target.value) updateConfig({ apiModel: e.target.value });
                }}
                aria-label="APIモデル切替"
                className="max-w-[210px] truncate border border-[#E6E2D8] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[10px] text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              >
                {apiModelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>
          <span className="shrink-0 text-[9.5px] text-[#9E9990]">
            Enter 送信
          </span>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={2}
            disabled={sending}
            placeholder={
              isReady
                ? '構成やノートの編集指示を入力（Enter で送信 / Shift+Enter で改行）'
                : 'まず ⚙ からエージェント接続を設定してください'
            }
            className="min-h-[44px] flex-1 resize-none border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#1B1A18] placeholder:text-[#9E9990] focus:border-[#1B1A18] focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => void handleSend()}
            title="送信"
            className="inline-flex h-[44px] shrink-0 items-center justify-center border border-[#1B1A18] bg-[#1B1A18] px-3 text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
