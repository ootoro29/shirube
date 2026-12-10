#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const PKG_PATH = path.join(APP_DIR, 'package.json');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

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
  console.log(`導（Shirube） ローカルランチャー v${readPackageVersion()}

使い方:
  ./shirube.sh [command] [options]      (macOS / Linux / Git Bash)
  shirube.bat [command] [options]       (Windows)
  node scripts/shirube.mjs [command]    (OS共通)

コマンド:
  start      ローカルサーバーを起動してブラウザを開く（デフォルト）
  update     Git から最新版を取得し、依存関係を更新する
  version    現在のバージョンと環境情報を表示する
  help       このヘルプを表示する

オプション (start):
  --port <N>   使用するポート番号（既定: 3000）
  --no-open    起動時にブラウザを自動で開かない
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

function handleStart(args) {
  let port = '3000';
  let shouldOpen = true;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      port = args[i + 1];
      i += 1;
    } else if (args[i] === '--no-open') {
      shouldOpen = false;
    }
  }

  ensureDependencies();

  const url = `http://localhost:${port}`;
  console.log(`[Shirube] v${readPackageVersion()} を起動しています (${url})...`);
  console.log('[Shirube] 終了するには Ctrl+C を押してください。');

  const child = spawn(npmCmd, ['run', 'dev', '--', '--port', port], {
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
    process.exit(code ?? 0);
  });

  process.on('SIGINT', () => {
    child.kill('SIGINT');
  });
}

const [, , rawCommand, ...rest] = process.argv;
const command = rawCommand && !rawCommand.startsWith('--') ? rawCommand : 'start';
const args = rawCommand && rawCommand.startsWith('--') ? [rawCommand, ...rest] : rest;

switch (command) {
  case 'start':
    handleStart(args);
    break;
  case 'update':
    handleUpdate();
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
