#!/usr/bin/env node
/**
 * 導（Shirube）Local Coding Agent Bridge Server
 *
 * Bridges the Shirube web/local editor (including HTTPS Web deployments via PNA/CORS
 * and Windows browsers accessing WSL2) with locally installed coding agent CLIs:
 *   - Antigravity CLI (`agy`)
 *   - Claude Code (`claude`, using your logged-in Pro/Max subscription)
 *   - OpenAI Codex CLI (`codex`)
 *   - Gemini CLI (`gemini`)
 *   - Custom CLI command
 *
 * Usage:
 *   node scripts/agent-bridge.mjs [--port 3001] [--token <secret>]
 */
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const PKG_PATH = path.join(APP_DIR, 'package.json');
const isWin = process.platform === 'win32';

const IGNORED_FILES = new Set([
  'AGENTS.md',
  'CLAUDE.md',
  'AGENT_PROMPT.md',
  '.DS_Store',
]);

let cachedAgyModels = null;
let agyModelsFetchInFlight = false;

function readVersion() {
  try {
    return JSON.parse(fs.readFileSync(PKG_PATH, 'utf8')).version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function checkCliInstalled(cmd) {
  const probe = spawnSync(isWin ? 'where' : 'which', [cmd], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return probe.status === 0 && probe.stdout.trim().length > 0;
}

function readClaudeDefaultModel() {
  try {
    const p = path.join(os.homedir(), '.claude', 'settings.json');
    if (!fs.existsSync(p)) return null;
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    return typeof data?.model === 'string' && data.model.trim()
      ? data.model.trim()
      : null;
  } catch {
    return null;
  }
}

function warmUpAgyModels() {
  if (agyModelsFetchInFlight || !checkCliInstalled('agy')) return;
  agyModelsFetchInFlight = true;
  const child = spawn('agy', ['models'], {
    stdio: ['ignore', 'pipe', 'ignore'],
    shell: isWin,
  });
  let out = '';
  const timer = setTimeout(() => {
    child.kill('SIGTERM');
  }, 15_000);

  child.stdout.on('data', (chunk) => {
    out += chunk.toString();
  });
  child.on('close', () => {
    clearTimeout(timer);
    agyModelsFetchInFlight = false;
    const models = [];
    for (const line of out.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('Fetching ')) continue;
      const parts = trimmed.split('\t');
      const id = parts[0]?.trim();
      if (id && !id.includes(' ')) {
        models.push(id);
      }
    }
    if (models.length > 0) {
      cachedAgyModels = models;
    }
  });
  child.on('error', () => {
    clearTimeout(timer);
    agyModelsFetchInFlight = false;
  });
}

function detectAgents() {
  const claudeDefault = readClaudeDefaultModel();
  const agyInstalled = checkCliInstalled('agy');
  if (agyInstalled && !cachedAgyModels) {
    warmUpAgyModels();
  }

  return [
    {
      id: 'agy',
      name: 'Antigravity',
      command: 'agy',
      installed: agyInstalled,
      defaultModel: null,
      hint: 'Antigravity CLI (agy)',
      models: cachedAgyModels ?? [],
    },
    {
      id: 'claude',
      name: 'Claude Code',
      command: 'claude',
      installed: checkCliInstalled('claude'),
      defaultModel: claudeDefault,
      hint: 'ログイン済み Pro/Max 契約の claude CLI',
      models: ['sonnet', 'opus', 'haiku'],
    },
    {
      id: 'codex',
      name: 'OpenAI Codex CLI',
      command: 'codex',
      installed: checkCliInstalled('codex'),
      defaultModel: null,
      hint: 'npm i -g @openai/codex',
      models: ['gpt-5-codex', 'o4-mini', 'o3'],
    },
    {
      id: 'gemini',
      name: 'Gemini CLI',
      command: 'gemini',
      installed: checkCliInstalled('gemini'),
      defaultModel: null,
      hint: 'npm i -g @google/gemini-cli',
      models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    },
  ];
}

function sanitizeDocId(raw) {
  const clean = String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return clean || 'default';
}

function readWorkspaceFiles(rootDir) {
  const result = {};
  function walk(dir, prefix) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      if (!prefix && IGNORED_FILES.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (
        entry.name.endsWith('.md') ||
        entry.name.endsWith('.markdown') ||
        entry.name.endsWith('.json')
      ) {
        result[rel] = fs.readFileSync(full, 'utf8');
      }
    }
  }
  walk(rootDir, '');
  return result;
}

function syncFilesToWorkspace(rootDir, files, rulesContent) {
  fs.mkdirSync(rootDir, { recursive: true });

  const existing = readWorkspaceFiles(rootDir);
  for (const rel of Object.keys(existing)) {
    if (!(rel in files)) {
      const target = path.join(rootDir, rel);
      try {
        fs.unlinkSync(target);
      } catch {
        // ignore
      }
    }
  }

  for (const [rel, content] of Object.entries(files)) {
    const normalized = rel.replace(/^\/+/, '');
    if (normalized.includes('..')) continue;
    const dest = path.join(rootDir, normalized);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, String(content), 'utf8');
  }

  if (rulesContent && typeof rulesContent === 'string') {
    fs.writeFileSync(path.join(rootDir, 'AGENTS.md'), rulesContent, 'utf8');
    fs.writeFileSync(path.join(rootDir, 'CLAUDE.md'), rulesContent, 'utf8');
  }
}

function computeChangedPaths(beforeFiles, afterFiles) {
  const changed = [];
  const allKeys = new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)]);
  for (const key of [...allKeys].sort()) {
    const a = beforeFiles[key];
    const b = afterFiles[key];
    if (a === undefined && b !== undefined) {
      changed.push({ path: key, status: 'added' });
    } else if (a !== undefined && b === undefined) {
      changed.push({ path: key, status: 'deleted' });
    } else if (a !== b) {
      changed.push({ path: key, status: 'modified' });
    }
  }
  return changed;
}

function runCommandAsync(cmd, args, options) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: options.cwd,
      env: { ...process.env, ...(options.env || {}) },
      shell: options.shell ?? isWin,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timeoutMs = options.timeoutMs ?? 180_000;
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

async function runAgentInWorkspace({
  agent,
  model,
  customCommand,
  workspaceDir,
  prompt,
  sessionId,
}) {
  const cleanModel = typeof model === 'string' ? model.trim() : '';

  if (agent === 'agy') {
    const args = ['-p', prompt, '--mode', 'auto', '--output-format', 'json'];
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
    const res = await runCommandAsync('agy', args, { cwd: workspaceDir });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `agy が終了コード ${res.code} で失敗しました`);
    }
    try {
      const parsed = JSON.parse(res.stdout.trim());
      const textReply =
        (typeof parsed.response === 'string' && parsed.response.trim()) ||
        (typeof parsed.result === 'string' && parsed.result.trim()) ||
        (typeof parsed.text === 'string' && parsed.text.trim()) ||
        '';
      const denied = Array.isArray(parsed.denied_actions)
        ? parsed.denied_actions
            .map((a) => a?.display_name || a?.action)
            .filter(Boolean)
        : [];
      const fallbackReply =
        denied.length > 0
          ? `一部の操作（${denied.join(', ')}）が権限により拒否されたため応答が完了しませんでした。指示を言い換えて再試行してください。`
          : '処理を完了しました。';
      return {
        reply: textReply || fallbackReply,
        sessionId: parsed.conversation_id || parsed.session_id || sessionId || null,
        usedModel: parsed.model || cleanModel || null,
      };
    } catch {
      return {
        reply: res.stdout.trim() || res.stderr.trim() || '処理を完了しました。',
        sessionId: sessionId || null,
        usedModel: cleanModel || null,
      };
    }
  }

  if (agent === 'claude') {
    const args = [
      '-p',
      prompt,
      '--permission-mode',
      'acceptEdits',
      '--output-format',
      'json',
    ];
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
    const res = await runCommandAsync('claude', args, { cwd: workspaceDir });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `claude が終了コード ${res.code} で失敗しました`);
    }
    try {
      const parsed = JSON.parse(res.stdout.trim());
      const modelKeys =
        parsed.modelUsage && typeof parsed.modelUsage === 'object'
          ? Object.keys(parsed.modelUsage)
          : [];
      return {
        reply: parsed.result || parsed.text || res.stdout.trim(),
        sessionId: parsed.session_id || sessionId || null,
        usedModel: modelKeys[0] || parsed.model || cleanModel || readClaudeDefaultModel(),
      };
    } catch {
      return {
        reply: res.stdout.trim() || res.stderr.trim(),
        sessionId: sessionId || null,
        usedModel: cleanModel || readClaudeDefaultModel(),
      };
    }
  }

  if (agent === 'codex') {
    const args = sessionId
      ? ['exec', 'resume', '--last', prompt]
      : ['exec', '--full-auto', ...(cleanModel ? ['--model', cleanModel] : []), prompt];
    const res = await runCommandAsync('codex', args, { cwd: workspaceDir });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `codex が終了コード ${res.code} で失敗しました`);
    }
    return {
      reply: res.stdout.trim() || '編集を完了しました。',
      sessionId: 'codex-last',
      usedModel: cleanModel || null,
    };
  }

  if (agent === 'gemini') {
    const args = [
      '-p',
      prompt,
      '--approval-mode',
      'auto_edit',
      ...(cleanModel ? ['-m', cleanModel] : []),
    ];
    const res = await runCommandAsync('gemini', args, { cwd: workspaceDir });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `gemini が終了コード ${res.code} で失敗しました`);
    }
    return {
      reply: res.stdout.trim() || '編集を完了しました。',
      sessionId: sessionId || null,
      usedModel: cleanModel || null,
    };
  }

  if (agent === 'custom') {
    if (!customCommand || !customCommand.trim()) {
      throw new Error('カスタムコマンドが設定されていません。');
    }
    const res = await runCommandAsync(customCommand, [], {
      cwd: workspaceDir,
      shell: true,
      env: { SHIRUBE_PROMPT: prompt, SHIRUBE_MODEL: cleanModel },
    });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `カスタムコマンドが終了コード ${res.code} で失敗しました`);
    }
    return {
      reply: res.stdout.trim() || res.stderr.trim() || 'カスタムコマンドを実行しました。',
      sessionId: sessionId || null,
      usedModel: cleanModel || null,
    };
  }

  throw new Error(`未対応のエージェントです: ${agent}`);
}

function sendJson(res, status, payload, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Private-Network': 'true',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString();
      if (raw.length > 20 * 1024 * 1024) {
        reject(new Error('リクエストサイズが大きすぎます'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON の解析に失敗しました'));
      }
    });
    req.on('error', reject);
  });
}

export function startBridgeServer({ port = 3001, token = '' } = {}) {
  const version = readVersion();
  const workspacesRoot = path.join(os.tmpdir(), 'shirube-agent-workspaces');
  fs.mkdirSync(workspacesRoot, { recursive: true });

  // Warm up Antigravity models list in the background so /api/health returns fast
  warmUpAgyModels();

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '*';

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Private-Network': 'true',
      });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(
        res,
        200,
        {
          ok: true,
          service: 'shirube-agent-bridge',
          version,
          port,
          requiresToken: Boolean(token),
          agents: detectAgents(),
        },
        origin
      );
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/chat') {
      if (token) {
        const authHeader = req.headers.authorization || '';
        if (authHeader !== `Bearer ${token}`) {
          sendJson(res, 401, { ok: false, error: 'ブリッジトークンが一致しません。' }, origin);
          return;
        }
      }

      try {
        const body = await readJsonBody(req);
        const {
          agent = 'agy',
          model = '',
          customCommand = '',
          docId = 'default',
          message = '',
          focusContext = '',
          sessionId = null,
          files = {},
          rulesContent = '',
        } = body;

        if (!String(message).trim()) {
          sendJson(res, 400, { ok: false, error: 'メッセージが空です。' }, origin);
          return;
        }

        const workspaceDir = path.join(workspacesRoot, sanitizeDocId(docId));
        syncFilesToWorkspace(workspaceDir, files, rulesContent);
        const beforeFiles = readWorkspaceFiles(workspaceDir);

        const fullPrompt = [
          'あなたは 導（Shirube）エディタに統合されたコーディングエージェントです。',
          'この作業ディレクトリの AGENTS.md / CLAUDE.md の仕様に従い、ファイル読み書きツールを使って deck.md, nodes/*.node.md, decks/*/deck.md, _macros.json を直接確認・編集してください（不要なシェルコマンドの実行は避けてください）。',
          focusContext ? `\n[現在の編集コンテキスト]\n${focusContext}` : '',
          `\n[ユーザーからの指示]\n${message}`,
          '\n完了後、行った編集内容や回答を日本語で簡潔に報告してください。',
        ]
          .filter(Boolean)
          .join('\n');

        const result = await runAgentInWorkspace({
          agent,
          model,
          customCommand,
          workspaceDir,
          prompt: fullPrompt,
          sessionId,
        });

        const afterFiles = readWorkspaceFiles(workspaceDir);
        const changedPaths = computeChangedPaths(beforeFiles, afterFiles);

        sendJson(
          res,
          200,
          {
            ok: true,
            reply: result.reply,
            sessionId: result.sessionId,
            usedModel: result.usedModel ?? null,
            files: afterFiles,
            changedPaths,
          },
          origin
        );
      } catch (err) {
        sendJson(
          res,
          500,
          {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          },
          origin
        );
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not Found' }, origin);
  });

  // Bind explicitly to IPv4 0.0.0.0 so WSL2 localhostForwarding forwards Windows localhost reliably
  server.listen(port, '0.0.0.0', () => {
    const detected = detectAgents()
      .filter((a) => a.installed)
      .map((a) => (a.defaultModel ? `${a.name} (${a.defaultModel})` : a.name));
    console.log(
      `[Shirube Bridge] http://localhost:${port} で待機中` +
        (token ? ' (Bearer トークン認証あり)' : '') +
        (detected.length > 0
          ? ` | 検出エージェント: ${detected.join(', ')}`
          : ' | 検出エージェント: なし')
    );
  });

  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let port = Number(process.env.SHIRUBE_BRIDGE_PORT || 3001);
  let token = process.env.SHIRUBE_BRIDGE_TOKEN || '';

  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--port' && process.argv[i + 1]) {
      port = Number(process.argv[i + 1]) || 3001;
      i += 1;
    } else if (process.argv[i] === '--token' && process.argv[i + 1]) {
      token = process.argv[i + 1];
      i += 1;
    }
  }

  startBridgeServer({ port, token });
}
