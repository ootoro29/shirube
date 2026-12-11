import type { ShirubeDocument } from '@/types/shirube';
import { buildAgentRuleFileContent } from './agentRules';
import {
  buildDocumentFromFileMap,
  serializeDocumentToFileMap,
} from './documentCodec';

export type AgentConnectionMode = 'bridge' | 'api';
export type BridgeAgentId = 'agy' | 'claude' | 'codex' | 'gemini' | 'custom';
export type ApiProviderPreset = 'openai' | 'gemini' | 'openrouter' | 'ollama' | 'custom';

export interface AgentChatConfig {
  mode: AgentConnectionMode;
  bridgeUrl: string;
  bridgeToken: string;
  bridgeAgent: BridgeAgentId;
  bridgeModel: string;
  customCommand: string;
  /** ローカルブリッジ経由でエージェントが読み取り参照できる Obsidian Vault の絶対パス（任意） */
  obsidianVaultPath: string;
  apiPreset: ApiProviderPreset;
  apiBaseUrl: string;
  apiKey: string;
  apiModel: string;
}

export interface DetectedBridgeAgent {
  id: 'agy' | 'claude' | 'codex' | 'gemini';
  name: string;
  command: string;
  installed: boolean;
  defaultModel?: string | null;
  hint: string;
  models?: string[];
}

export interface BridgeHealthResponse {
  ok: boolean;
  service: string;
  version: string;
  port: number;
  requiresToken: boolean;
  agents: DetectedBridgeAgent[];
}

export interface AgentFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  addedLines?: number;
  removedLines?: number;
  preview?: string;
}

export interface AgentProgressLog {
  time: string;
  kind: 'status' | 'tool' | 'text';
  text: string;
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  usedModel?: string | null;
  logs?: AgentProgressLog[];
  changedPaths?: AgentFileChange[];
  /** Snapshot of the document immediately before this agent turn, enabling 1-click Undo */
  undoSnapshot?: ShirubeDocument;
  reverted?: boolean;
  error?: boolean;
}

export interface AgentChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  cliSessionId: string | null;
  messages: AgentChatMessage[];
}

export interface AgentEditHistoryEntry {
  id: string;
  timestamp: string;
  prompt: string;
  agentLabel: string;
  usedModel: string | null;
  changedPaths: AgentFileChange[];
  reverted?: boolean;
  beforeSnapshot?: ShirubeDocument;
}

export const API_PROVIDER_PRESETS: Record<
  ApiProviderPreset,
  {
    label: string;
    baseUrl: string;
    defaultModel: string;
    suggestedModels: string[];
    requiresKey: boolean;
  }
> = {
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o4-mini', 'o3-mini'],
    requiresKey: true,
  },
  gemini: {
    label: 'Google Gemini (OpenAI互換)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    requiresKey: true,
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-sonnet-4',
    suggestedModels: [
      'anthropic/claude-sonnet-4',
      'openai/gpt-4o',
      'google/gemini-2.5-pro',
      'deepseek/deepseek-chat',
    ],
    requiresKey: true,
  },
  ollama: {
    label: 'Ollama (ローカル LLM)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5-coder:7b',
    suggestedModels: ['qwen2.5-coder:7b', 'qwen2.5-coder:14b', 'llama3.2', 'gemma3'],
    requiresKey: false,
  },
  custom: {
    label: 'カスタム OpenAI 互換 API',
    baseUrl: '',
    defaultModel: '',
    suggestedModels: [],
    requiresKey: false,
  },
};

export const DEFAULT_AGENT_CHAT_CONFIG: AgentChatConfig = {
  mode: 'bridge',
  bridgeUrl: 'http://localhost:3001',
  bridgeToken: '',
  bridgeAgent: 'agy',
  bridgeModel: '',
  customCommand: '',
  obsidianVaultPath: '',
  apiPreset: 'gemini',
  apiBaseUrl: API_PROVIDER_PRESETS.gemini.baseUrl,
  apiKey: '',
  apiModel: API_PROVIDER_PRESETS.gemini.defaultModel,
};

const STORAGE_KEY = 'shirube-agent-chat-config-v1';
const SESSIONS_KEY_PREFIX = 'shirube-agent-sessions-v1:';
const EDIT_HISTORY_KEY_PREFIX = 'shirube-agent-edit-history-v1:';

export function cleanAgentReplyMarkdown(raw: string): string {
  // Replace local temp workspace file:/// links with clean inline code badges
  return raw.replace(
    /\[([^\]]+)\]\(file:\/\/\/[^)]*shirube-agent-workspaces\/[^)]*\)/g,
    '`$1`'
  );
}

export function loadChatSessions(docId: string): AgentChatSession[] {
  if (typeof window === 'undefined' || !docId) return [];
  try {
    const raw = window.localStorage.getItem(`${SESSIONS_KEY_PREFIX}${docId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AgentChatSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatSessions(
  docId: string,
  sessions: AgentChatSession[]
): void {
  if (typeof window === 'undefined' || !docId) return;
  try {
    // Strip heavy undoSnapshots from persisted sessions to avoid localStorage quota issues
    const trimmed = sessions.slice(0, 15).map((s) => ({
      ...s,
      messages: s.messages.slice(-40).map((m) => {
        const { undoSnapshot: _omit, ...rest } = m;
        void _omit;
        return rest;
      }),
    }));
    window.localStorage.setItem(
      `${SESSIONS_KEY_PREFIX}${docId}`,
      JSON.stringify(trimmed)
    );
  } catch {
    // ignore quota errors
  }
}

export function loadAiEditHistory(docId: string): AgentEditHistoryEntry[] {
  if (typeof window === 'undefined' || !docId) return [];
  try {
    const raw = window.localStorage.getItem(`${EDIT_HISTORY_KEY_PREFIX}${docId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AgentEditHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAiEditHistory(
  docId: string,
  entries: AgentEditHistoryEntry[]
): void {
  if (typeof window === 'undefined' || !docId) return;
  try {
    // Keep snapshots only for the 3 most recent entries to stay well within localStorage quota
    const trimmed = entries.slice(0, 30).map((entry, idx) => {
      if (idx < 3) return entry;
      const { beforeSnapshot: _omit, ...rest } = entry;
      void _omit;
      return rest;
    });
    window.localStorage.setItem(
      `${EDIT_HISTORY_KEY_PREFIX}${docId}`,
      JSON.stringify(trimmed)
    );
  } catch {
    // Fallback: retry without snapshots if quota exceeded
    try {
      const lite = entries.slice(0, 20).map((entry) => {
        const { beforeSnapshot: _omit, ...rest } = entry;
        void _omit;
        return rest;
      });
      window.localStorage.setItem(
        `${EDIT_HISTORY_KEY_PREFIX}${docId}`,
        JSON.stringify(lite)
      );
    } catch {
      // ignore
    }
  }
}

export function loadAgentChatConfig(): AgentChatConfig {
  if (typeof window === 'undefined') return DEFAULT_AGENT_CHAT_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AGENT_CHAT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AgentChatConfig>;
    return { ...DEFAULT_AGENT_CHAT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_AGENT_CHAT_CONFIG;
  }
}

export function saveAgentChatConfig(config: AgentChatConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore quota errors
  }
}

export async function checkBridgeHealth(
  bridgeUrl: string
): Promise<BridgeHealthResponse | null> {
  const cleanUrl = bridgeUrl.replace(/\/+$/, '');
  if (!cleanUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${cleanUrl}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as BridgeHealthResponse;
    return data.ok ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches available model IDs from an OpenAI-compatible `/models` endpoint
 * (OpenAI, Gemini OpenAI-compat, OpenRouter, Ollama, LM Studio, etc.).
 */
export async function fetchAvailableApiModels(
  baseUrl: string,
  apiKey: string
): Promise<string[]> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error('ベース URL を入力してください。');
  }

  const headers: Record<string, string> = {};
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetch(`${cleanUrl}/models`, {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    throw new Error(`モデル一覧の取得に失敗しました (HTTP ${res.status})`);
  }

  const payload = (await res.json()) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string }>;
  };

  const ids = new Set<string>();
  if (Array.isArray(payload.data)) {
    for (const item of payload.data) {
      if (item?.id) ids.add(item.id);
    }
  }
  if (Array.isArray(payload.models)) {
    for (const item of payload.models) {
      const id = item?.id || item?.name;
      if (id) ids.add(id.replace(/^models\//, ''));
    }
  }

  return [...ids].sort((a, b) => a.localeCompare(b));
}

function serializeFilesObject(doc: ShirubeDocument): Record<string, string> {
  const map = serializeDocumentToFileMap(doc);
  const obj: Record<string, string> = {};
  for (const [k, v] of map.entries()) {
    obj[k] = v;
  }
  return obj;
}

interface DirectApiEditResponse {
  reply?: string;
  operations?: Array<{
    action: 'upsert' | 'delete';
    path: string;
    content?: string;
  }>;
}

function extractJsonObject(raw: string): DirectApiEditResponse | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*\n([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as DirectApiEditResponse;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(
          candidate.slice(firstBrace, lastBrace + 1)
        ) as DirectApiEditResponse;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function sendViaLocalBridge(params: {
  config: AgentChatConfig;
  document: ShirubeDocument;
  message: string;
  focusContext: string;
  sessionId: string | null;
  onProgress?: (log: AgentProgressLog) => void;
}): Promise<{
  reply: string;
  sessionId: string | null;
  usedModel: string | null;
  updatedDoc: ShirubeDocument | null;
  changedPaths: AgentFileChange[];
  logs: AgentProgressLog[];
}> {
  const { config, document, message, focusContext, sessionId, onProgress } = params;
  const cleanUrl = config.bridgeUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.bridgeToken.trim()) {
    headers.Authorization = `Bearer ${config.bridgeToken.trim()}`;
  }

  const requestBody = JSON.stringify({
    agent: config.bridgeAgent,
    model: config.bridgeModel,
    customCommand: config.customCommand,
    obsidianVaultPath: config.obsidianVaultPath.trim(),
    docId: document.id,
    message,
    focusContext,
    sessionId,
    files: serializeFilesObject(document),
    rulesContent: buildAgentRuleFileContent('agents_md'),
  });

  type BridgeDonePayload = {
    ok?: boolean;
    error?: string;
    reply?: string;
    sessionId?: string | null;
    usedModel?: string | null;
    files?: Record<string, string>;
    changedPaths?: AgentFileChange[];
    logs?: AgentProgressLog[];
  };

  let data: BridgeDonePayload | null = null;
  const collectedLogs: AgentProgressLog[] = [];

  // Prefer SSE streaming endpoint for real-time progress logs
  const streamRes = await fetch(`${cleanUrl}/api/chat-stream`, {
    method: 'POST',
    headers,
    body: requestBody,
  });

  if (streamRes.status === 404) {
    // Fallback to legacy non-streaming /api/chat
    const res = await fetch(`${cleanUrl}/api/chat`, {
      method: 'POST',
      headers,
      body: requestBody,
    });
    data = (await res.json().catch(() => ({}))) as BridgeDonePayload;
    if (!res.ok || !data.ok) {
      throw new Error(
        data.error || `ローカルブリッジとの通信に失敗しました (HTTP ${res.status})`
      );
    }
  } else if (!streamRes.ok) {
    const errObj = (await streamRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      errObj.error || `ローカルブリッジとの通信に失敗しました (HTTP ${streamRes.status})`
    );
  } else if (streamRes.body) {
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });

      const chunks = buf.split('\n\n');
      buf = chunks.pop() ?? '';

      for (const chunk of chunks) {
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) continue;
        const jsonText = dataLines.join('\n');
        try {
          const parsed = JSON.parse(jsonText) as Record<string, unknown>;
          if (eventName === 'log') {
            const logEntry: AgentProgressLog = {
              time: String(parsed.time || new Date().toISOString()),
              kind:
                parsed.kind === 'tool' || parsed.kind === 'text'
                  ? parsed.kind
                  : 'status',
              text: String(parsed.text || ''),
            };
            if (logEntry.text) {
              collectedLogs.push(logEntry);
              onProgress?.(logEntry);
            }
          } else if (eventName === 'done') {
            data = parsed as BridgeDonePayload;
          } else if (eventName === 'error') {
            throw new Error(
              String(parsed.error || 'エージェントの実行中にエラーが発生しました。')
            );
          }
        } catch (err) {
          if (eventName === 'error') throw err;
        }
      }
    }
  }

  if (!data || !data.ok) {
    throw new Error(
      data?.error || 'ローカルブリッジからの完了応答を受け取れませんでした。'
    );
  }

  const changedPaths = data.changedPaths ?? [];
  let updatedDoc: ShirubeDocument | null = null;
  if (changedPaths.length > 0 && data.files) {
    const nextMap = new Map<string, string>(Object.entries(data.files));
    const parsed = buildDocumentFromFileMap(nextMap);
    updatedDoc = {
      ...parsed,
      id: document.id,
      isDemo: false,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    reply: data.reply || '処理が完了しました。',
    sessionId: data.sessionId ?? sessionId,
    usedModel: data.usedModel ?? (config.bridgeModel || null),
    updatedDoc,
    changedPaths,
    logs: data.logs && data.logs.length > 0 ? data.logs : collectedLogs,
  };
}

async function sendViaDirectApi(params: {
  config: AgentChatConfig;
  document: ShirubeDocument;
  message: string;
  history: AgentChatMessage[];
  focusContext: string;
}): Promise<{
  reply: string;
  sessionId: string | null;
  usedModel: string | null;
  updatedDoc: ShirubeDocument | null;
  changedPaths: AgentFileChange[];
}> {
  const { config, document, message, history, focusContext } = params;
  const baseUrl = config.apiBaseUrl.replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('API ベース URL が設定されていません。');
  }
  if (!config.apiModel.trim()) {
    throw new Error('モデル名が設定されていません。');
  }

  const fileMap = serializeDocumentToFileMap(document);
  const filesContext = [...fileMap.entries()]
    .map(([p, c]) => `=== FILE: ${p} ===\n${c}`)
    .join('\n\n');

  const systemPrompt = [
    'あなたは 導（Shirube）エディタに統合されたコーディング＆文書編集エージェントです。',
    buildAgentRuleFileContent('agents_md'),
    '',
    '## 応答フォーマット（厳守）',
    '必ず以下の JSON オブジェクトのみを返してください（余計な前置きや説明は JSON の reply フィールド内に書いてください）:',
    '```json',
    '{',
    '  "reply": "ユーザーへの日本語の返答・変更サマリー",',
    '  "operations": [',
    '    { "action": "upsert", "path": "deck.md", "content": "ファイル全文..." },',
    '    { "action": "upsert", "path": "nodes/new-note.node.md", "content": "ファイル全文..." },',
    '    { "action": "delete", "path": "nodes/unused.node.md" }',
    '  ]',
    '}',
    '```',
    '- 質問への回答やレビューのみでファイル編集が不要な場合は `"operations": []` にしてください。',
    '- `upsert` の `content` には変更後のファイル全文を入れてください（既存の他セクションを消さないこと）。',
    '- `deck.md` に新しいノートを追加する場合は、必ず `nodes/<slug>.node.md` の `upsert` と `deck.md` のリンク追記を両方含めてください。',
  ].join('\n');

  const recentHistory = history.slice(-6).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const userTurn = [
    focusContext ? `[現在の編集コンテキスト]\n${focusContext}` : '',
    `[現在のワークスペースファイル一覧]\n${filesContext}`,
    `[ユーザーからの指示]\n${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.apiModel.trim(),
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentHistory,
        { role: 'user', content: userTurn },
      ],
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
  };

  if (!res.ok) {
    throw new Error(
      payload.error?.message || `API リクエストに失敗しました (HTTP ${res.status})`
    );
  }

  const rawContent = payload.choices?.[0]?.message?.content ?? '';
  const parsed = extractJsonObject(rawContent);

  if (!parsed) {
    return {
      reply: rawContent.trim() || '応答を取得しました。',
      sessionId: null,
      usedModel: config.apiModel.trim() || null,
      updatedDoc: null,
      changedPaths: [],
    };
  }

  const ops = Array.isArray(parsed.operations) ? parsed.operations : [];
  const nextMap = new Map(fileMap);
  const changedPaths: AgentFileChange[] = [];

  for (const op of ops) {
    if (!op || typeof op.path !== 'string') continue;
    const cleanPath = op.path.replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) continue;

    if (op.action === 'delete') {
      if (nextMap.has(cleanPath)) {
        nextMap.delete(cleanPath);
        changedPaths.push({ path: cleanPath, status: 'deleted' });
      }
    } else if (op.action === 'upsert' && typeof op.content === 'string') {
      const existed = nextMap.has(cleanPath);
      const prevContent = nextMap.get(cleanPath);
      if (!existed || prevContent !== op.content) {
        nextMap.set(cleanPath, op.content);
        changedPaths.push({
          path: cleanPath,
          status: existed ? 'modified' : 'added',
        });
      }
    }
  }

  let updatedDoc: ShirubeDocument | null = null;
  if (changedPaths.length > 0) {
    const rebuilt = buildDocumentFromFileMap(nextMap);
    updatedDoc = {
      ...rebuilt,
      id: document.id,
      isDemo: false,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    reply: parsed.reply?.trim() || '編集を適用しました。',
    sessionId: null,
    usedModel: config.apiModel.trim() || null,
    updatedDoc,
    changedPaths,
  };
}

export async function sendAgentChatTurn(params: {
  config: AgentChatConfig;
  document: ShirubeDocument;
  message: string;
  history: AgentChatMessage[];
  focusContext: string;
  sessionId: string | null;
  onProgress?: (log: AgentProgressLog) => void;
}): Promise<{
  reply: string;
  sessionId: string | null;
  usedModel: string | null;
  updatedDoc: ShirubeDocument | null;
  changedPaths: AgentFileChange[];
  logs: AgentProgressLog[];
}> {
  if (params.config.mode === 'bridge') {
    return sendViaLocalBridge(params);
  }
  params.onProgress?.({
    time: new Date().toISOString(),
    kind: 'status',
    text: `${params.config.apiModel || 'API'} へリクエスト送信中...`,
  });
  const res = await sendViaDirectApi(params);
  return { ...res, logs: [] };
}
