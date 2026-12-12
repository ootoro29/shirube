'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Bot,
  Cloud,
  FileEdit,
  GraduationCap,
  Keyboard,
} from 'lucide-react';
import ShirubeLogo from './ShirubeLogo';
import { SHIRUBE_APP_VERSION } from '@/lib/version';

export interface GuideNavItem {
  href: string;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const GUIDE_NAV_ITEMS: GuideNavItem[] = [
  {
    href: '/guide/',
    label: 'はじめに',
    shortDesc: '導（Shirube）の考え方と最初の 3 ステップ',
    icon: BookOpen,
  },
  {
    href: '/guide/papers/',
    label: '論文読解・勉強法',
    shortDesc: 'パラグラフライティング構造読解、和英メモ、AI と一緒に理解するコツ',
    icon: GraduationCap,
  },
  {
    href: '/guide/editing/',
    label: '書く・構造化する',
    shortDesc: '全体 / ノート / メモ帳、数式・図形・木構造マップ・スライド',
    icon: FileEdit,
  },
  {
    href: '/guide/obsidian/',
    label: 'Obsidian 連携',
    shortDesc: 'Vault 直接同期、.md 取り込み、[[Wikilink]] とバックリンク',
    icon: BookMarked,
  },
  {
    href: '/guide/agent/',
    label: 'AI エージェント連携',
    shortDesc: 'ローカル CLI ブリッジ、Web 版 API、参照 Vault 設定',
    icon: Bot,
  },
  {
    href: '/guide/sync-export/',
    label: '保存・共有・PDF 出力',
    shortDesc: 'フォルダ同期、.shirube / ZIP、GitHub 共有、1構造 PDF 印刷',
    icon: Cloud,
  },
  {
    href: '/guide/shortcuts/',
    label: 'ショートカット一覧',
    shortDesc: 'Windows / Mac 切替対応のキーボード操作ガイド',
    icon: Keyboard,
  },
];

function normalizePath(p: string): string {
  const clean = p.replace(/\/+$/, '') || '/';
  return `${clean}/`;
}

export default function GuideShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/guide/';
  const normalized = normalizePath(pathname);
  const currentIdx = GUIDE_NAV_ITEMS.findIndex(
    (item) => normalizePath(item.href) === normalized
  );
  const prevItem = currentIdx > 0 ? GUIDE_NAV_ITEMS[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < GUIDE_NAV_ITEMS.length - 1
      ? GUIDE_NAV_ITEMS[currentIdx + 1]
      : null;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1B1A18]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-[#E6E2D8] bg-[#FAF9F6]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="hover:opacity-80">
              <ShirubeLogo size="sm" />
            </Link>
            <span className="text-[#CFC9BC]">/</span>
            <Link
              href="/guide/"
              className="font-editorial text-xs font-semibold text-[#2B4C7E] hover:underline"
            >
              使い方ガイド
            </Link>
            <span className="hidden font-mono text-[10px] text-[#8F8A80] sm:inline">
              v{SHIRUBE_APP_VERSION}
            </span>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            エディタへ戻る
          </Link>
        </div>

        {/* Mobile horizontal tabs */}
        <nav
          aria-label="ガイド目次（モバイル）"
          className="flex gap-1 overflow-x-auto border-t border-[#ECE8DF] bg-white px-4 py-1.5 lg:hidden"
        >
          {GUIDE_NAV_ITEMS.map((item) => {
            const active = normalizePath(item.href) === normalized;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 px-2.5 py-1 text-[11px] transition ${
                  active
                    ? 'bg-[#2B4C7E] font-medium text-white'
                    : 'text-[#5C5850] hover:bg-[#FAF9F6] hover:text-[#1B1A18]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Layout: Sidebar + Content */}
      <div className="mx-auto flex max-w-6xl gap-8 px-5 py-8">
        {/* Desktop Left Sidebar */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav
            aria-label="ガイド目次"
            className="sticky top-20 space-y-1 border-r border-[#E6E2D8] pr-4"
          >
            <p className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
              Contents
            </p>
            {GUIDE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = normalizePath(item.href) === normalized;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 border-l-2 px-2.5 py-2 text-xs transition ${
                    active
                      ? 'border-[#2B4C7E] bg-white font-semibold text-[#2B4C7E]'
                      : 'border-transparent text-[#5C5850] hover:border-[#CFC9BC] hover:bg-white/60 hover:text-[#1B1A18]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Page Content */}
        <main className="min-w-0 flex-1">
          <article className="border border-[#E6E2D8] bg-white px-6 py-7 sm:px-10 sm:py-9">
            {children}
          </article>

          {/* Prev / Next Navigation */}
          <nav
            aria-label="前後のガイドページ"
            className="mt-6 flex items-center justify-between gap-4 text-xs"
          >
            {prevItem ? (
              <Link
                href={prevItem.href}
                className="inline-flex items-center gap-2 border border-[#CFC9BC] bg-white px-4 py-2.5 text-[#1B1A18] transition hover:border-[#1B1A18]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#6E6A63]" />
                <span>
                  <span className="block text-[10px] text-[#8F8A80]">前のページ</span>
                  <span className="font-medium">{prevItem.label}</span>
                </span>
              </Link>
            ) : (
              <span />
            )}

            {nextItem && (
              <Link
                href={nextItem.href}
                className="inline-flex items-center gap-2 border border-[#CFC9BC] bg-white px-4 py-2.5 text-right text-[#1B1A18] transition hover:border-[#1B1A18]"
              >
                <span>
                  <span className="block text-[10px] text-[#8F8A80]">次のページ</span>
                  <span className="font-medium">{nextItem.label}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#6E6A63]" />
              </Link>
            )}
          </nav>
        </main>
      </div>
    </div>
  );
}
