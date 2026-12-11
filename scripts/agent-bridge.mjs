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
import { execFileSync, spawn, spawnSync } from 'node:child_process';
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

function countLineDiff(beforeText, afterText) {
  const beforeLines = beforeText ? beforeText.split('\n') : [];
  const afterLines = afterText ? afterText.split('\n') : [];
  const beforeSet = new Map();
  for (const l of beforeLines) beforeSet.set(l, (beforeSet.get(l) || 0) + 1);
  let common = 0;
  for (const l of afterLines) {
    const c = beforeSet.get(l) || 0;
    if (c > 0) {
      common += 1;
      beforeSet.set(l, c - 1);
    }
  }
  return {
    addedLines: Math.max(0, afterLines.length - common),
    removedLines: Math.max(0, beforeLines.length - common),
  };
}

function computeChangedPaths(beforeFiles, afterFiles) {
  const changed = [];
  const allKeys = new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)]);
  for (const key of [...allKeys].sort()) {
    const a = beforeFiles[key];
    const b = afterFiles[key];
    if (a === undefined && b !== undefined) {
      const lines = b.split('\n').length;
      changed.push({
        path: key,
        status: 'added',
        addedLines: lines,
        removedLines: 0,
        preview: b.slice(0, 600),
      });
    } else if (a !== undefined && b === undefined) {
      const lines = a.split('\n').length;
      changed.push({
        path: key,
        status: 'deleted',
        addedLines: 0,
        removedLines: lines,
      });
    } else if (a !== b) {
      const { addedLines, removedLines } = countLineDiff(a, b);
      changed.push({
        path: key,
        status: 'modified',
        addedLines,
        removedLines,
        preview: b.slice(0, 600),
      });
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
    let lineBuf = '';
    const timeoutMs = options.timeoutMs ?? 240_000;
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (typeof options.onStdoutLine === 'function') {
        lineBuf += text;
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() ?? '';
        for (const line of lines) {
          if (line.trim()) options.onStdoutLine(line);
        }
      }
    });
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (typeof options.onStderrLine === 'function') {
        for (const line of text.split('\n')) {
          if (line.trim()) options.onStderrLine(line.trim());
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (typeof options.onStdoutLine === 'function' && lineBuf.trim()) {
        options.onStdoutLine(lineBuf);
      }
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function summarizeStreamEvent(evt) {
  if (!evt || typeof evt !== 'object') return null;

  // Antigravity (agy) stream-json events
  if (evt.event === 'init') {
    return [{ kind: 'status', text: 'Antigravity セッションを開始しました' }];
  }
  if (evt.event === 'step_update' && evt.step_update) {
    const su = evt.step_update;
    const stepType = su.step_type || '';
    if (stepType && stepType !== 'user_input' && stepType !== 'agent_response') {
      if (su.state === 'ACTIVE' || su.state === 'RUNNING') {
        const label = su.tool_name || su.display_name || stepType;
        return [{ kind: 'tool', text: `実行中: ${label}` }];
      }
      if (su.state === 'DONE') {
        const label = su.tool_name || su.display_name || stepType;
        return [{ kind: 'tool', text: `完了: ${label}` }];
      }
    }
    return null;
  }

  // Claude stream-json assistant tool calls & text
  if (evt.type === 'assistant' && evt.message && Array.isArray(evt.message.content)) {
    const items = [];
    for (const block of evt.message.content) {
      if (block?.type === 'tool_use') {
        const target =
          block.input?.path ||
          block.input?.file_path ||
          block.input?.Path ||
          block.input?.command ||
          '';
        const shortTarget = target
          ? ` (${String(target).split('/').slice(-2).join('/')})`
          : '';
        items.push({ kind: 'tool', text: `ツール: ${block.name}${shortTarget}` });
      } else if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
        items.push({ kind: 'text', text: block.text.trim().slice(0, 160) });
      }
    }
    return items.length > 0 ? items : null;
  }

  // Direct tool event shapes (agy stream-json variants)
  if (evt.type === 'tool_use' || evt.type === 'tool_call' || evt.tool_name || evt.tool) {
    const name = evt.tool_name || evt.name || evt.tool || 'tool';
    const target = evt.path || evt.file_path || evt.input?.path || evt.input?.Path || '';
    const shortTarget = target ? ` (${String(target).split('/').slice(-2).join('/')})` : '';
    return [{ kind: 'tool', text: `ツール: ${name}${shortTarget}` }];
  }

  if (
    (evt.type === 'message' || evt.type === 'text' || evt.type === 'delta') &&
    typeof (evt.text || evt.content || evt.delta) === 'string'
  ) {
    const t = String(evt.text || evt.content || evt.delta).trim();
    if (t) return [{ kind: 'text', text: t.slice(0, 160) }];
  }

  if (evt.type === 'system' && evt.subtype === 'init') {
    const model = evt.model ? ` (${evt.model})` : '';
    return [{ kind: 'status', text: `セッション開始${model}` }];
  }

  return null;
}

async function runAgentInWorkspace({
  agent,
  model,
  customCommand,
  workspaceDir,
  prompt,
  sessionId,
  stream = false,
  onProgress = null,
}) {
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  const emit = (kind, text) => {
    if (typeof onProgress === 'function' && text) {
      onProgress({ time: new Date().toISOString(), kind, text });
    }
  };

  if (agent === 'agy') {
    const outputFmt = stream ? 'stream-json' : 'json';
    const args = ['-p', prompt, '--mode', 'auto', '--output-format', outputFmt];
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }

    let lastResultObj = null;
    let streamedTextParts = [];
    let detectedSessionId = sessionId || null;
    let detectedModel = cleanModel || null;

    const res = await runCommandAsync('agy', args, {
      cwd: workspaceDir,
      onStdoutLine: stream
        ? (line) => {
            try {
              const evt = JSON.parse(line);
              if (evt.conversation_id || evt.session_id) {
                detectedSessionId = evt.conversation_id || evt.session_id;
              }
              if (evt.result?.conversation_id) {
                detectedSessionId = evt.result.conversation_id;
              }
              if (evt.model || evt.result?.model) {
                detectedModel = evt.result?.model || evt.model;
              }
              if (evt.event === 'result' && evt.result) {
                lastResultObj = evt.result;
              } else if (
                evt.type === 'result' ||
                typeof evt.response === 'string' ||
                evt.status === 'SUCCESS'
              ) {
                lastResultObj = evt;
              }
              if (
                evt.event === 'step_update' &&
                evt.step_update?.step_type === 'agent_response' &&
                typeof evt.step_update?.text_delta === 'string'
              ) {
                streamedTextParts.push(evt.step_update.text_delta);
              }
              const summaries = summarizeStreamEvent(evt);
              if (summaries) {
                for (const s of summaries) {
                  emit(s.kind, s.text);
                }
              }
            } catch {
              if (line.trim().length > 0 && line.trim().length < 200) {
                emit('status', line.trim());
              }
            }
          }
        : undefined,
    });

    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `agy が終了コード ${res.code} で失敗しました`);
    }

    let parsed = lastResultObj;
    if (!parsed) {
      const lines = res.stdout.trim().split('\n').reverse();
      for (const l of lines) {
        try {
          const obj = JSON.parse(l);
          parsed = obj.event === 'result' && obj.result ? obj.result : obj;
          break;
        } catch {
          // continue
        }
      }
    }

    if (parsed && typeof parsed === 'object') {
      const textReply =
        (typeof parsed.response === 'string' && parsed.response.trim()) ||
        (typeof parsed.result === 'string' && parsed.result.trim()) ||
        (typeof parsed.text === 'string' && parsed.text.trim()) ||
        streamedTextParts.join('').trim() ||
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
        sessionId: parsed.conversation_id || parsed.session_id || detectedSessionId,
        usedModel: parsed.model || detectedModel,
      };
    }

    return {
      reply: res.stdout.trim() || res.stderr.trim() || '処理を完了しました。',
      sessionId: detectedSessionId,
      usedModel: detectedModel,
    };
  }

  if (agent === 'claude') {
    const args = [
      '-p',
      prompt,
      '--permission-mode',
      'acceptEdits',
      '--output-format',
      stream ? 'stream-json' : 'json',
    ];
    if (stream) {
      args.push('--verbose');
    }
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }

    let lastResultObj = null;
    let detectedSessionId = sessionId || null;
    let detectedModel = cleanModel || readClaudeDefaultModel();

    const res = await runCommandAsync('claude', args, {
      cwd: workspaceDir,
      onStdoutLine: stream
        ? (line) => {
            try {
              const evt = JSON.parse(line);
              if (evt.session_id) detectedSessionId = evt.session_id;
              if (evt.model) detectedModel = evt.model;
              if (evt.type === 'result') {
                lastResultObj = evt;
              }
              const summaries = summarizeStreamEvent(evt);
              if (summaries) {
                for (const s of summaries) emit(s.kind, s.text);
              }
            } catch {
              // ignore non-JSON
            }
          }
        : undefined,
    });

    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(res.stderr.trim() || `claude が終了コード ${res.code} で失敗しました`);
    }

    let parsed = lastResultObj;
    if (!parsed) {
      const lines = res.stdout.trim().split('\n').reverse();
      for (const l of lines) {
        try {
          parsed = JSON.parse(l);
          break;
        } catch {
          // continue
        }
      }
    }

    if (parsed && typeof parsed === 'object') {
      const modelKeys =
        parsed.modelUsage && typeof parsed.modelUsage === 'object'
          ? Object.keys(parsed.modelUsage)
          : [];
      return {
        reply: parsed.result || parsed.text || '処理を完了しました。',
        sessionId: parsed.session_id || detectedSessionId,
        usedModel: modelKeys[0] || parsed.model || detectedModel,
      };
    }

    return {
      reply: res.stdout.trim() || res.stderr.trim(),
      sessionId: detectedSessionId,
      usedModel: detectedModel,
    };
  }

  if (agent === 'codex') {
    const args = sessionId
      ? ['exec', 'resume', '--last', prompt]
      : ['exec', '--full-auto', ...(cleanModel ? ['--model', cleanModel] : []), prompt];
    const res = await runCommandAsync('codex', args, {
      cwd: workspaceDir,
      onStdoutLine: stream ? (line) => emit('text', line.slice(0, 160)) : undefined,
      onStderrLine: stream ? (line) => emit('status', line.slice(0, 160)) : undefined,
    });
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
    const res = await runCommandAsync('gemini', args, {
      cwd: workspaceDir,
      onStdoutLine: stream ? (line) => emit('text', line.slice(0, 160)) : undefined,
      onStderrLine: stream ? (line) => emit('status', line.slice(0, 160)) : undefined,
    });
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
      onStdoutLine: stream ? (line) => emit('text', line.slice(0, 160)) : undefined,
      onStderrLine: stream ? (line) => emit('status', line.slice(0, 160)) : undefined,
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

function summarizeObsidianVault(vaultPathRaw) {
  const cleaned = String(vaultPathRaw || '').trim();
  if (!cleaned) return null;
  const resolved = path.resolve(cleaned.replace(/^~(?=$|[\\/])/, os.homedir()));
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      return { valid: false, resolved, error: `指定された Obsidian Vault パスが見つかりません: ${resolved}` };
    }
    const mdFiles = [];
    const MAX_SCAN = 200;
    const walk = (dir, prefix, depth) => {
      if (depth > 5 || mdFiles.length >= MAX_SCAN) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (mdFiles.length >= MAX_SCAN) break;
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          walk(path.join(dir, entry.name), rel, depth + 1);
        } else if (entry.name.toLowerCase().endsWith('.md')) {
          mdFiles.push(rel);
        }
      }
    };
    walk(resolved, '', 0);
    return { valid: true, resolved, totalFound: mdFiles.length, sampleFiles: mdFiles.slice(0, 45) };
  } catch (err) {
    return { valid: false, resolved, error: err instanceof Error ? err.message : String(err) };
  }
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

    if (req.method === 'GET' && urlPath === '/api/arxiv') {
      try {
        const parsedUrl = new URL(req.url || '/', `http://localhost:${port}`);
        const id = (parsedUrl.searchParams.get('id') || '').trim();
        if (!id || !/^([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$/i.test(id)) {
          sendJson(res, 400, { ok: false, error: '無効な arXiv ID です。' }, origin);
          return;
        }
        const arxivRes = await fetch(
          `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`,
          { headers: { 'User-Agent': 'Shirube/0.20 (local bridge)' } }
        );
        if (!arxivRes.ok) {
          sendJson(
            res,
            arxivRes.status,
            { ok: false, error: `arXiv API エラー (HTTP ${arxivRes.status})` },
            origin
          );
          return;
        }
        const xml = await arxivRes.text();
        sendJson(res, 200, { ok: true, id, xml }, origin);
      } catch (err) {
        sendJson(
          res,
          502,
          {
            ok: false,
            error: err instanceof Error ? err.message : 'arXiv への接続に失敗しました。',
          },
          origin
        );
      }
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/arxiv-html') {
      try {
        const parsedUrl = new URL(req.url || '/', `http://localhost:${port}`);
        const id = (parsedUrl.searchParams.get('id') || '').trim();
        if (!id || !/^([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$/i.test(id)) {
          sendJson(res, 400, { ok: false, error: '無効な arXiv ID です。' }, origin);
          return;
        }
        const candidates = [
          `https://arxiv.org/html/${encodeURIComponent(id)}`,
          `https://ar5iv.labs.arxiv.org/html/${encodeURIComponent(id)}`,
        ];
        let html = '';
        let sourceUrl = '';
        for (const candidate of candidates) {
          try {
            const r = await fetch(candidate, {
              headers: { 'User-Agent': 'Shirube/0.21 (local bridge)' },
              redirect: 'follow',
            });
            if (r.ok) {
              const text = await r.text();
              if (text.includes('ltx_document') || text.includes('<article')) {
                html = text;
                sourceUrl = candidate;
                break;
              }
            }
          } catch {
            // Try next candidate
          }
        }
        if (!html) {
          sendJson(
            res,
            404,
            {
              ok: false,
              error: `arXiv:${id} の HTML 版が見つかりませんでした（PDF → MD 抽出タブをお試しください）。`,
            },
            origin
          );
          return;
        }
        sendJson(res, 200, { ok: true, id, sourceUrl, html }, origin);
      } catch (err) {
        sendJson(
          res,
          502,
          {
            ok: false,
            error: err instanceof Error ? err.message : 'arXiv HTML の取得に失敗しました。',
          },
          origin
        );
      }
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/pdf-to-md') {
      try {
        const body = await readJsonBody(req);
        const { pdfBase64 = '', pdfUrl = '' } = body;
        let pdfBuffer = null;

        if (pdfBase64) {
          pdfBuffer = Buffer.from(String(pdfBase64), 'base64');
        } else if (pdfUrl && /^https?:\/\//i.test(String(pdfUrl))) {
          const r = await fetch(String(pdfUrl), {
            headers: { 'User-Agent': 'Shirube/0.21 (local bridge)' },
            redirect: 'follow',
          });
          if (!r.ok) {
            sendJson(res, r.status, { ok: false, error: `PDF の取得に失敗しました (HTTP ${r.status})` }, origin);
            return;
          }
          pdfBuffer = Buffer.from(await r.arrayBuffer());
        } else {
          sendJson(res, 400, { ok: false, error: 'PDF データまたは URL が指定されていません。' }, origin);
          return;
        }

        const tmpPdf = path.join(os.tmpdir(), `shirube-pdf-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
        fs.writeFileSync(tmpPdf, pdfBuffer);
        try {
          const extracted = execFileSync('pdftotext', [tmpPdf, '-'], {
            encoding: 'utf8',
            maxBuffer: 25 * 1024 * 1024,
            timeout: 30000,
          });
          sendJson(res, 200, { ok: true, text: extracted }, origin);
        } finally {
          try {
            fs.unlinkSync(tmpPdf);
          } catch {
            // ignore
          }
        }
      } catch (err) {
        sendJson(
          res,
          500,
          {
            ok: false,
            error:
              err instanceof Error
                ? `PDF テキスト抽出に失敗しました: ${err.message}`
                : 'PDF テキスト抽出に失敗しました（pdftotext が必要です）。',
          },
          origin
        );
      }
      return;
    }

    if (req.method === 'POST' && (urlPath === '/api/chat' || urlPath === '/api/chat-stream')) {
      const isStream = urlPath === '/api/chat-stream';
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
          obsidianVaultPath = '',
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

        const logs = [];
        const writeSse = (eventName, data) => {
          if (!isStream || res.writableEnded) return;
          res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
        };
        const recordLog = (entry) => {
          logs.push(entry);
          writeSse('log', entry);
        };

        if (isStream) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': origin || '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Allow-Private-Network': 'true',
          });
        }

        const workspaceDir = path.join(workspacesRoot, sanitizeDocId(docId));
        recordLog({
          time: new Date().toISOString(),
          kind: 'status',
          text: `ワークスペースを準備中 (${Object.keys(files).length} ファイル)`,
        });
        syncFilesToWorkspace(workspaceDir, files, rulesContent);
        const beforeFiles = readWorkspaceFiles(workspaceDir);

        const vaultInfo = summarizeObsidianVault(obsidianVaultPath);
        let vaultPromptBlock = '';
        if (vaultInfo?.valid) {
          recordLog({
            time: new Date().toISOString(),
            kind: 'status',
            text: `Obsidian Vault を参照設定: ${vaultInfo.resolved} (${vaultInfo.totalFound} ノート)`,
          });
          vaultPromptBlock = [
            `\n[参照用 Obsidian Vault（読み取り専用）]`,
            `パス: ${vaultInfo.resolved}`,
            `必要に応じてこの Vault 内の .md ノートを読み取り、Shirube 側の deck.md / nodes/*.node.md へ内容を反映したり [[ノート名]] でリンクを張ってください（ユーザーが明示的に依頼しない限り、Obsidian Vault 側のファイルは変更しないでください）。`,
            vaultInfo.sampleFiles.length > 0
              ? `ノート一覧（抜粋）:\n${vaultInfo.sampleFiles.map((f) => `- ${f}`).join('\n')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n');
        } else if (vaultInfo && !vaultInfo.valid) {
          recordLog({
            time: new Date().toISOString(),
            kind: 'status',
            text: `警告: ${vaultInfo.error}`,
          });
        }

        const fullPrompt = [
          'あなたは 導（Shirube）エディタに統合されたコーディングエージェントです。',
          'この作業ディレクトリの AGENTS.md / CLAUDE.md の仕様に従い、ファイル読み書きツールを使って deck.md, nodes/*.node.md, decks/*/deck.md, scratchpad.md, _macros.json を直接確認・編集してください（不要なシェルコマンドの実行は避けてください）。',
          focusContext ? `\n[現在の編集コンテキスト]\n${focusContext}` : '',
          vaultPromptBlock,
          `\n[ユーザーからの指示]\n${message}`,
          '\n完了後、行った編集内容や回答を日本語で簡潔に報告してください。',
        ]
          .filter(Boolean)
          .join('\n');

        recordLog({
          time: new Date().toISOString(),
          kind: 'status',
          text: `${agent} を起動しています${model ? ` (${model})` : ''}...`,
        });

        const result = await runAgentInWorkspace({
          agent,
          model,
          customCommand,
          workspaceDir,
          prompt: fullPrompt,
          sessionId,
          stream: isStream,
          onProgress: recordLog,
        });

        const afterFiles = readWorkspaceFiles(workspaceDir);
        const changedPaths = computeChangedPaths(beforeFiles, afterFiles);

        if (changedPaths.length > 0) {
          recordLog({
            time: new Date().toISOString(),
            kind: 'status',
            text: `${changedPaths.length} ファイルの変更を検出しました`,
          });
        }

        const payload = {
          ok: true,
          reply: result.reply,
          sessionId: result.sessionId,
          usedModel: result.usedModel ?? null,
          files: afterFiles,
          changedPaths,
          logs,
        };

        if (isStream) {
          writeSse('done', payload);
          res.end();
        } else {
          sendJson(res, 200, payload, origin);
        }
      } catch (err) {
        const errPayload = {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
        if (isStream && res.headersSent) {
          res.write(`event: error\ndata: ${JSON.stringify(errPayload)}\n\n`);
          res.end();
        } else {
          sendJson(res, 500, errPayload, origin);
        }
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
