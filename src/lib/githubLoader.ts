import type { ShirubeDocument } from '@/types/shirube';
import { buildDocumentFromFileMap } from './documentCodec';

export interface GitHubRepoTarget {
  owner: string;
  repo: string;
  branch?: string;
  path?: string;
}

/**
 * Parses either "owner/repo", "owner/repo/sub/path", or a full GitHub URL
 * like "https://github.com/owner/repo/tree/main/docs/math".
 */
export function parseGitHubInput(
  rawInput: string,
  explicitBranch?: string,
  explicitPath?: string
): GitHubRepoTarget {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('GitHub リポジトリ（例: owner/repo または URL）を入力してください。');
  }

  let owner = '';
  let repo = '';
  let branch = explicitBranch?.trim() || undefined;
  let subPath = explicitPath?.trim().replace(/^\/+|\/+$/g, '') || '';

  const urlMatch = trimmed.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?$/i
  );
  if (urlMatch) {
    owner = urlMatch[1];
    repo = urlMatch[2].replace(/\.git$/i, '');
    if (!branch && urlMatch[3]) branch = urlMatch[3];
    if (!subPath && urlMatch[4]) {
      subPath = urlMatch[4].replace(/\/deck\.md$/i, '').replace(/^\/+|\/+$/g, '');
    }
  } else {
    const parts = trimmed.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new Error('「owner/repo」または GitHub の URL 形式で入力してください。');
    }
    owner = parts[0];
    repo = parts[1].replace(/\.git$/i, '');
    if (!subPath && parts.length > 2) {
      subPath = parts.slice(2).join('/');
    }
  }

  return { owner, repo, branch, path: subPath };
}

/**
 * Builds a zero-backend share URL pointing Shirube at a public GitHub repository folder.
 * Uses NEXT_PUBLIC_SHIRUBE_PUBLIC_URL when configured (handy when generating share links from local),
 * falling back to window.location.origin.
 */
export function buildGitHubShareUrl(target: GitHubRepoTarget): string {
  const configuredOrigin = (
    process.env.NEXT_PUBLIC_SHIRUBE_PUBLIC_URL ?? ''
  )
    .trim()
    .replace(/\/+$/, '');
  const origin =
    configuredOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://shirube.example');
  const params = new URLSearchParams();
  params.set('repo', `${target.owner}/${target.repo}`);
  if (target.branch && target.branch !== 'main') {
    params.set('branch', target.branch);
  }
  if (target.path) {
    params.set('path', target.path);
  }
  return `${origin}/?${params.toString()}`;
}

/**
 * Loads a ShirubeDocument directly from a public GitHub repository using the GitHub Trees API + raw.githubusercontent.com.
 */
export async function loadDocumentFromGitHub(
  target: GitHubRepoTarget
): Promise<ShirubeDocument> {
  const { owner, repo } = target;
  let branch = target.branch;

  if (!branch) {
    const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
    if (!metaRes.ok) {
      throw new Error(
        `GitHub リポジトリ (${owner}/${repo}) にアクセスできませんでした (HTTP ${metaRes.status})。公開リポジトリか確認してください。`
      );
    }
    const metaJson = (await metaRes.json()) as { default_branch?: string };
    branch = metaJson.default_branch || 'main';
  }

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`
  );
  if (!treeRes.ok) {
    throw new Error(
      `ブランチ "${branch}" のファイル一覧取得に失敗しました (HTTP ${treeRes.status})。`
    );
  }

  const treeJson = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string }>;
  };
  const prefix = target.path ? `${target.path.replace(/^\/+|\/+$/g, '')}/` : '';

  const relevantFiles = (treeJson.tree ?? []).filter((item) => {
    if (item.type !== 'blob') return false;
    if (prefix && !item.path.startsWith(prefix)) return false;
    return (
      item.path.endsWith('.md') ||
      item.path.endsWith('.markdown') ||
      item.path.endsWith('/_macros.json') ||
      item.path === '_macros.json'
    );
  });

  if (relevantFiles.length === 0) {
    throw new Error(
      `指定されたパス (${owner}/${repo}${prefix ? `/${prefix}` : ''}) に Shirube ファイルが見つかりませんでした。`
    );
  }

  const fileMap = new Map<string, string>();
  await Promise.all(
    relevantFiles.map(async (item) => {
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(
        branch!
      )}/${item.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
      const res = await fetch(rawUrl);
      if (res.ok) {
        const relPath = prefix ? item.path.slice(prefix.length) : item.path;
        fileMap.set(relPath, await res.text());
      }
    })
  );

  return buildDocumentFromFileMap(fileMap);
}
