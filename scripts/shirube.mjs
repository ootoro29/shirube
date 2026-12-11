#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const PKG_PATH = path.join(APP_DIR, 'package.json');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const IGNORED_NAMES = new Set([
  'node_modules',
  '.git',
  '.DS_Store',
  'AGENTS.md',
  'CLAUDE.md',
  'AGENT_PROMPT.md',
]);

function readPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function runSync(cmd, args, cwd = APP_DIR) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });
}

function openBrowser(url) {
  if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

function showVersion() {
  const version = readPackageVersion();
  const gitRev = runSync('git', ['rev-parse', '--short', 'HEAD']);
  const rev = gitRev.status === 0 ? gitRev.stdout.trim() : null;
  console.log(`導（Shirube） v${version}${rev ? ` (${rev})` : ''}`);
  console.log(`Schema Version: 1`);
  console.log(`Node.js: ${process.version} (${process.platform}/${process.arch})`);
}

function showHelp() {
  console.log(`導（Shirube） ローカルランチャー & エージェント CLI v${readPackageVersion()}

使い方:
  ./shirube.sh [command] [options]      (macOS / Linux / Git Bash)
  shirube.bat [command] [options]       (Windows)
  node scripts/shirube.mjs [command]    (OS共通)

コマンド:
  start                          ローカルサーバー + エージェントブリッジを起動してブラウザを開く（デフォルト）
  bridge                         ローカルエージェントブリッジのみ起動する（Web 版から手元の CLI へ接続用）
  update                         Git から最新版を取得し、依存関係を更新する
  version                        現在のバージョンと環境情報を表示する
  inspect <dir|.shirube> [--json] 文書の木構造（構成・主張・ノート・マクロ）を表示する
  validate <dir|.shirube>        Frontmatter・リンク切れ・_macros.json を検証する
  pack <dir> [out.shirube]       ディレクトリを単一 .shirube ファイルへパックする
  unpack <file.shirube> [outDir] .shirube ファイルをエージェント編集可能なフォルダへ展開する
  help                           このヘルプを表示する

オプション (start):
  --port <N>         使用するポート番号（既定: 3000）
  --bridge-port <N>  エージェントブリッジのポート番号（既定: 3001）
  --dev              開発サーバー (next dev) で起動する（既定は高速な静的ビルド配信）
  --no-bridge        エージェントブリッジを自動起動しない
  --no-open          起動時にブラウザを自動で開かない

オプション (bridge):
  --port <N>         待ち受けポート番号（既定: 3001）
  --token <SECRET>   Web 版からの接続時に要求する認証トークン（任意）
`);
}

function ensureDependencies() {
  const nodeModulesDir = path.join(APP_DIR, 'node_modules');
  if (!fs.existsSync(nodeModulesDir)) {
    console.log('[Shirube] 初回起動のため依存パッケージをインストールします...');
    const res = spawnSync(npmCmd, ['install'], {
      cwd: APP_DIR,
      stdio: 'inherit',
      shell: isWin,
    });
    if (res.status !== 0) {
      console.error('[Shirube] npm install に失敗しました。');
      process.exit(res.status ?? 1);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Workspace & Package Helpers for Coding Agents (inspect/validate/pack/unpack)*/
/* -------------------------------------------------------------------------- */

function parseFrontmatterSimple(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized, hasFrontmatter: false, error: null };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  const endAlt = endIdx === -1 && normalized.endsWith('\n---') ? normalized.length - 4 : endIdx;
  if (endAlt === -1) {
    return { meta: {}, body: normalized, hasFrontmatter: true, error: 'Frontmatter の終了区切り (---) が見つかりません' };
  }
  const yamlText = normalized.slice(4, endAlt);
  const body = normalized.slice(endAlt + (endIdx !== -1 ? 5 : 4));
  const meta = {};
  for (const line of yamlText.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    const key = trimmed.slice(0, colon).trim();
    let val = trimmed.slice(colon + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }
  return { meta, body, hasFrontmatter: true, error: null };
}

function readDirToFileMap(rootDir) {
  const fileMap = new Map();
  function walk(dir, prefix) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || IGNORED_NAMES.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, rel);
      } else if (
        entry.name.endsWith('.md') ||
        entry.name.endsWith('.markdown') ||
        entry.name.endsWith('.json')
      ) {
        fileMap.set(rel, fs.readFileSync(fullPath, 'utf8'));
      }
    }
  }
  walk(rootDir, '');
  return fileMap;
}

async function loadTargetToFileMap(targetPath) {
  const abs = path.resolve(process.cwd(), targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`パスが見つかりません: ${targetPath}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    return { absPath: abs, fileMap: readDirToFileMap(abs), kind: 'dir' };
  }
  const { default: JSZip } = await import('jszip');
  const buf = fs.readFileSync(abs);
  const zip = await JSZip.loadAsync(buf);
  const rawEntries = new Map();
  for (const [rel, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const clean = rel.replace(/^\/+/, '');
    if (clean.startsWith('__MACOSX/')) continue;
    rawEntries.set(clean, await entry.async('string'));
  }
  // Strip common top-level folder if present (for standard .zip exports)
  let fileMap = rawEntries;
  if (!rawEntries.has('deck.md')) {
    const keys = [...rawEntries.keys()];
    const deckKey = keys.find((k) => k.endsWith('/deck.md') && k.split('/').length === 2);
    if (deckKey) {
      const prefix = deckKey.slice(0, deckKey.length - 'deck.md'.length);
      fileMap = new Map();
      for (const [k, v] of rawEntries.entries()) {
        if (k.startsWith(prefix)) {
          fileMap.set(k.slice(prefix.length), v);
        }
      }
    }
  }
  return { absPath: abs, fileMap, kind: 'package' };
}

function resolveRelPosix(baseDir, relTarget) {
  const cleaned = relTarget.replace(/^\.\//, '');
  const parts = (baseDir ? `${baseDir}/${cleaned}` : cleaned).split('/');
  const stack = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') stack.pop();
    else stack.push(p);
  }
  return stack.join('/');
}

function inspectDeckRecursive(deckPath, fileMap, visited, diagnostics) {
  visited.add(deckPath);
  const raw = fileMap.get(deckPath);
  if (raw === undefined) {
    diagnostics.errors.push(`構成ファイルが見つかりません: ${deckPath}`);
    return null;
  }
  const { meta, body, error } = parseFrontmatterSimple(raw);
  if (error) {
    diagnostics.errors.push(`${deckPath}: ${error}`);
  }
  if (meta.type && meta.type !== 'deck') {
    diagnostics.warnings.push(`${deckPath}: frontmatter の type が "deck" ではありません (${meta.type})`);
  }

  const baseDir = deckPath.includes('/') ? deckPath.slice(0, deckPath.lastIndexOf('/')) : '';
  const sections = [];
  let currentSec = null;
  let currentClaim = null;
  let inCode = false;
  let inMath = false;

  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (trimmed === '$$') {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;

    if (trimmed.startsWith('# ')) {
      currentSec = { heading: trimmed.slice(2).trim(), claims: [] };
      sections.push(currentSec);
      currentClaim = null;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      if (!currentSec) {
        currentSec = { heading: '(無題セクション)', claims: [] };
        sections.push(currentSec);
      }
      currentClaim = { topicSentence: trimmed.slice(3).trim(), children: [] };
      currentSec.claims.push(currentClaim);
      continue;
    }
    if (currentClaim) {
      const linkMatch = trimmed.match(/^[-*]\s+\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1].trim();
        const relTarget = linkMatch[2].trim();
        if (/^https?:\/\//i.test(relTarget)) continue;
        const resolved = resolveRelPosix(baseDir, relTarget);
        const isDeckLink =
          /^deck:/i.test(label) || resolved.endsWith('/deck.md') || resolved === 'deck.md';

        if (!fileMap.has(resolved)) {
          diagnostics.errors.push(`${deckPath}: リンク切れ "${relTarget}" (解決先: ${resolved})`);
          continue;
        }

        if (isDeckLink) {
          if (visited.has(resolved)) {
            diagnostics.errors.push(`${deckPath}: 循環参照を検出しました (${resolved})`);
          } else {
            const sub = inspectDeckRecursive(resolved, fileMap, visited, diagnostics);
            if (sub) currentClaim.children.push(sub);
          }
        } else {
          const nodeRaw = fileMap.get(resolved) ?? '';
          const parsedNode = parseFrontmatterSimple(nodeRaw);
          if (parsedNode.error) {
            diagnostics.errors.push(`${resolved}: ${parsedNode.error}`);
          }
          currentClaim.children.push({
            kind: 'node',
            path: resolved,
            title: parsedNode.meta.title || label.replace(/^node:\s*/i, ''),
            chars: parsedNode.body.trim().length,
          });
        }
      }
    }
  }

  return {
    kind: 'deck',
    path: deckPath,
    title: meta.title || '(無題の構成)',
    subtitle: meta.subtitle || '',
    sections,
  };
}

function analyzeWorkspace(fileMap) {
  const diagnostics = { errors: [], warnings: [] };
  let macros = {};

  if (!fileMap.has('deck.md')) {
    diagnostics.errors.push('ルートに deck.md が存在しません');
  }

  if (fileMap.has('_macros.json')) {
    try {
      const parsed = JSON.parse(fileMap.get('_macros.json'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        macros = parsed;
      } else {
        diagnostics.errors.push('_macros.json は JSON オブジェクトである必要があります');
      }
    } catch (err) {
      diagnostics.errors.push(`_macros.json の JSON 構文エラー: ${err.message}`);
    }
  }

  const visited = new Set();
  const root = fileMap.has('deck.md')
    ? inspectDeckRecursive('deck.md', fileMap, visited, diagnostics)
    : null;

  return { root, macros, diagnostics };
}

function printTree(deck, indent = '') {
  console.log(`${indent}[構成] ${deck.title} (${deck.path})`);
  for (const sec of deck.sections) {
    console.log(`${indent}  # ${sec.heading}`);
    for (const claim of sec.claims) {
      console.log(`${indent}    - ${claim.topicSentence}`);
      for (const ch of claim.children) {
        if (ch.kind === 'deck') {
          printTree(ch, `${indent}      `);
        } else {
          console.log(`${indent}      [ノート] ${ch.title} (${ch.path}, ${ch.chars}文字)`);
        }
      }
    }
  }
}

async function handleInspect(args) {
  const jsonFlag = args.includes('--json');
  const target = args.find((a) => !a.startsWith('--')) || '.';
  const { fileMap } = await loadTargetToFileMap(target);
  const { root, macros, diagnostics } = analyzeWorkspace(fileMap);

  if (jsonFlag) {
    console.log(JSON.stringify({ root, macros, diagnostics }, null, 2));
  } else {
    if (root) {
      printTree(root);
    }
    const macroKeys = Object.keys(macros);
    if (macroKeys.length > 0) {
      console.log(`\nマクロ (${macroKeys.length}): ${macroKeys.join(', ')}`);
    }
    if (diagnostics.errors.length > 0) {
      console.error(`\nエラー (${diagnostics.errors.length}):`);
      for (const e of diagnostics.errors) console.error(`  - ${e}`);
    }
  }

  if (diagnostics.errors.length > 0) {
    process.exit(1);
  }
}

async function handleValidate(args) {
  const jsonFlag = args.includes('--json');
  const target = args.find((a) => !a.startsWith('--')) || '.';
  const { fileMap } = await loadTargetToFileMap(target);
  const { diagnostics } = analyzeWorkspace(fileMap);
  const ok = diagnostics.errors.length === 0;

  if (jsonFlag) {
    console.log(JSON.stringify({ ok, ...diagnostics }, null, 2));
  } else if (ok) {
    console.log(`[OK] Shirube 構造検証に合格しました (${target})`);
    for (const w of diagnostics.warnings) console.log(`  [WARN] ${w}`);
  } else {
    console.error(`[FAIL] ${diagnostics.errors.length} 件のエラーが見つかりました (${target})`);
    for (const e of diagnostics.errors) console.error(`  [ERROR] ${e}`);
    for (const w of diagnostics.warnings) console.warn(`  [WARN] ${w}`);
  }

  process.exit(ok ? 0 : 1);
}

async function handlePack(args) {
  const dirArg = args[0];
  if (!dirArg) {
    console.error('使い方: ./shirube.sh pack <dir> [out.shirube]');
    process.exit(1);
  }
  const absDir = path.resolve(process.cwd(), dirArg);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    console.error(`ディレクトリが見つかりません: ${dirArg}`);
    process.exit(1);
  }
  const fileMap = readDirToFileMap(absDir);
  const { root, diagnostics } = analyzeWorkspace(fileMap);
  if (diagnostics.errors.length > 0) {
    console.error('パック前の検証でエラーが見つかりました:');
    for (const e of diagnostics.errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format: 'shirube-package',
        schemaVersion: 1,
        appVersion: readPackageVersion(),
        title: root?.title || path.basename(absDir),
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    ) + '\n'
  );
  for (const [rel, content] of fileMap.entries()) {
    zip.file(rel, content);
  }

  const outPath = args[1]
    ? path.resolve(process.cwd(), args[1])
    : path.resolve(process.cwd(), `${path.basename(absDir)}.shirube`);
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync(outPath, buf);
  console.log(`[OK] .shirube を生成しました: ${outPath} (${fileMap.size} ファイル)`);
}

async function handleUnpack(args) {
  const pkgArg = args[0];
  if (!pkgArg) {
    console.error('使い方: ./shirube.sh unpack <file.shirube> [outDir]');
    process.exit(1);
  }
  const absPkg = path.resolve(process.cwd(), pkgArg);
  if (!fs.existsSync(absPkg)) {
    console.error(`ファイルが見つかりません: ${pkgArg}`);
    process.exit(1);
  }
  const { fileMap } = await loadTargetToFileMap(absPkg);
  const baseName = path.basename(absPkg).replace(/\.(shirube|zip)$/i, '');
  const outDir = args[1]
    ? path.resolve(process.cwd(), args[1])
    : path.resolve(process.cwd(), baseName);

  fs.mkdirSync(outDir, { recursive: true });
  let count = 0;
  for (const [rel, content] of fileMap.entries()) {
    if (rel === 'manifest.json') continue;
    const dest = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
    count += 1;
  }
  console.log(`[OK] 展開しました: ${outDir} (${count} ファイル)`);
}

function handleUpdate() {
  const beforeVersion = readPackageVersion();
  console.log(`[Shirube] 現在のバージョン: v${beforeVersion}`);

  const gitCheck = runSync('git', ['rev-parse', '--is-inside-work-tree']);
  if (gitCheck.status !== 0) {
    console.error('[Shirube] Git リポジトリ内ではないため自動アップデートできません。');
    process.exit(1);
  }

  const statusRes = runSync('git', ['status', '--porcelain']);
  if (statusRes.status === 0 && statusRes.stdout.trim().length > 0) {
    console.error(
      '[Shirube] 未コミットのローカル変更があるためアップデートを中止しました。変更を commit または stash してから再実行してください。'
    );
    process.exit(1);
  }

  const beforeHead = runSync('git', ['rev-parse', 'HEAD']).stdout.trim();
  console.log('[Shirube] リモートの最新状態を確認しています...');
  const fetchRes = spawnSync('git', ['fetch', '--tags'], {
    cwd: APP_DIR,
    stdio: 'inherit',
    shell: isWin,
  });
  if (fetchRes.status !== 0) {
    console.error('[Shirube] git fetch に失敗しました。ネットワーク接続とリモート設定を確認してください。');
    process.exit(fetchRes.status ?? 1);
  }

  const pullRes = spawnSync('git', ['pull', '--ff-only'], {
    cwd: APP_DIR,
    stdio: 'inherit',
    shell: isWin,
  });
  if (pullRes.status !== 0) {
    console.error('[Shirube] git pull --ff-only に失敗しました。ブランチの状態を確認してください。');
    process.exit(pullRes.status ?? 1);
  }

  const afterHead = runSync('git', ['rev-parse', 'HEAD']).stdout.trim();
  const afterVersion = readPackageVersion();

  if (beforeHead === afterHead) {
    console.log(`[Shirube] すでに最新です (v${afterVersion})。`);
    return;
  }

  console.log('[Shirube] 依存パッケージを同期しています...');
  const installRes = spawnSync(npmCmd, ['install'], {
    cwd: APP_DIR,
    stdio: 'inherit',
    shell: isWin,
  });
  if (installRes.status !== 0) {
    console.error('[Shirube] npm install に失敗しました。');
    process.exit(installRes.status ?? 1);
  }

  console.log(`[Shirube] アップデート完了: v${beforeVersion} -> v${afterVersion}`);
}

async function handleBridge(args) {
  let port = Number(process.env.SHIRUBE_BRIDGE_PORT || 3001);
  let token = process.env.SHIRUBE_BRIDGE_TOKEN || '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      port = Number(args[i + 1]) || 3001;
      i += 1;
    } else if (args[i] === '--token' && args[i + 1]) {
      token = args[i + 1];
      i += 1;
    }
  }

  const { startBridgeServer } = await import('./agent-bridge.mjs');
  startBridgeServer({ port, token });
  console.log('[Shirube Bridge] 終了するには Ctrl+C を押してください。');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function startStaticOutServer(outDir, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(outDir, safePath);

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      } else if (!fs.existsSync(filePath)) {
        const htmlCandidate = `${filePath}.html`;
        const indexCandidate = path.join(filePath, 'index.html');
        if (fs.existsSync(htmlCandidate)) {
          filePath = htmlCandidate;
        } else if (fs.existsSync(indexCandidate)) {
          filePath = indexCandidate;
        } else {
          filePath = path.join(outDir, '404.html');
          if (!fs.existsSync(filePath)) {
            res.writeHead(404, {
              'Content-Type': 'text/plain; charset=utf-8',
              'Content-Length': 9,
            });
            res.end('Not Found');
            return;
          }
        }
      }

      const stat = fs.statSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const status = filePath.endsWith('404.html') ? 404 : 200;
      res.writeHead(status, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Cache-Control':
          ext === '.html' || ext === '.js' ? 'no-cache' : 'public, max-age=3600',
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500);
        }
        res.end();
      });
      stream.pipe(res);
    });

    server.on('error', reject);
    // Bind explicitly to IPv4 0.0.0.0 so WSL2 localhostForwarding forwards Windows localhost reliably
    server.listen(Number(port), '0.0.0.0', () => resolve(server));
  });
}

async function handleStart(args) {
  let port = '3000';
  let bridgePort = '3001';
  let startBridge = true;
  let shouldOpen = true;
  let devMode = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      port = args[i + 1];
      i += 1;
    } else if (args[i] === '--bridge-port' && args[i + 1]) {
      bridgePort = args[i + 1];
      i += 1;
    } else if (args[i] === '--no-bridge') {
      startBridge = false;
    } else if (args[i] === '--no-open') {
      shouldOpen = false;
    } else if (args[i] === '--dev') {
      devMode = true;
    }
  }

  ensureDependencies();

  const url = `http://localhost:${port}`;
  console.log(`[Shirube] v${readPackageVersion()} を起動しています (${url})...`);
  console.log('[Shirube] 終了するには Ctrl+C を押してください。');

  let bridgeChild = null;
  if (startBridge) {
    bridgeChild = spawn(
      process.execPath,
      [path.join(__dirname, 'agent-bridge.mjs'), '--port', bridgePort],
      {
        cwd: APP_DIR,
        stdio: 'inherit',
      }
    );
  }

  const cleanup = () => {
    if (bridgeChild && !bridgeChild.killed) {
      bridgeChild.kill('SIGTERM');
    }
  };

  if (!devMode) {
    const outDir = path.join(APP_DIR, 'out');
    if (!fs.existsSync(path.join(outDir, 'index.html'))) {
      console.log('[Shirube] 静的ビルド (out/) を初回生成しています...');
      const buildRes = spawnSync(npmCmd, ['run', 'build'], {
        cwd: APP_DIR,
        stdio: 'inherit',
        shell: isWin,
      });
      if (buildRes.status !== 0) {
        cleanup();
        console.error('[Shirube] ビルドに失敗しました。');
        process.exit(buildRes.status ?? 1);
      }
    }

    const server = await startStaticOutServer(outDir, port);
    console.log(`[Shirube] 静的サーバー起動完了: ${url} (IPv4/IPv6 両対応)`);
    if (shouldOpen) {
      openBrowser(url);
    }

    process.on('SIGINT', () => {
      cleanup();
      server.close(() => process.exit(0));
    });
    process.on('SIGTERM', () => {
      cleanup();
      server.close(() => process.exit(0));
    });
    return;
  }

  const child = spawn(npmCmd, ['run', 'dev', '--', '--hostname', '0.0.0.0', '--port', port], {
    cwd: APP_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });

  let opened = false;
  const maybeOpen = (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    if (shouldOpen && !opened && (text.includes('Ready in') || text.includes(url))) {
      opened = true;
      openBrowser(url);
    }
  };

  child.stdout.on('data', maybeOpen);
  child.stderr.on('data', (chunk) => process.stderr.write(chunk.toString()));

  child.on('exit', (code) => {
    cleanup();
    process.exit(code ?? 0);
  });

  process.on('SIGINT', () => {
    cleanup();
    child.kill('SIGINT');
  });
}

async function main() {
  const [, , rawCommand, ...rest] = process.argv;
  const command = rawCommand && !rawCommand.startsWith('--') ? rawCommand : 'start';
  const args = rawCommand && rawCommand.startsWith('--') ? [rawCommand, ...rest] : rest;

  switch (command) {
    case 'start':
      await handleStart(args);
      break;
    case 'bridge':
      await handleBridge(args);
      break;
    case 'update':
      handleUpdate();
      break;
    case 'inspect':
      await handleInspect(args);
      break;
    case 'validate':
      await handleValidate(args);
      break;
    case 'pack':
      await handlePack(args);
      break;
    case 'unpack':
      await handleUnpack(args);
      break;
    case 'version':
    case '-v':
    case '--version':
      showVersion();
      break;
    case 'help':
    case '-h':
    case '--help':
      showHelp();
      break;
    default:
      console.error(`不明なコマンドです: ${command}`);
      showHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[Shirube] エラー: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
