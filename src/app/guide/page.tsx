import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookMarked,
  Bot,
  Cloud,
  FileEdit,
  GraduationCap,
  Keyboard,
} from 'lucide-react';

const GUIDE_CARDS = [
  {
    href: '/guide/papers/',
    title: '論文読解・おすすめ勉強法',
    desc: 'arXiv / PDF の構造読解、骨格＋結論モード、図表インライン表示、和英メモ、AI を相棒にする勉強サイクル。',
    icon: GraduationCap,
  },
  {
    href: '/guide/editing/',
    title: '書く・構造化する',
    desc: '「全体 / ノート / メモ帳」の使い分け、数式・コード・図形作成、木構造マップ、スライド表示。',
    icon: FileEdit,
  },
  {
    href: '/guide/obsidian/',
    title: 'Obsidian 連携',
    desc: 'Vault フォルダ直接同期、通常の .md 取り込み、[[Wikilink]] クリック移動・バックリンク、00_INDEX.md（MOC）。',
    icon: BookMarked,
  },
  {
    href: '/guide/agent/',
    title: 'AI エージェント連携',
    desc: 'Antigravity / Claude Code / Codex / Gemini CLI とのチャット連携、参照 Obsidian Vault パス、Web 版 API 設定。',
    icon: Bot,
  },
  {
    href: '/guide/sync-export/',
    title: '保存・共有・PDF 出力',
    desc: 'ローカルフォルダ同期、.shirube / ZIP 出力、GitHub URL 共有、見返し用の「1構造まとめ PDF / 印刷」。',
    icon: Cloud,
  },
  {
    href: '/guide/shortcuts/',
    title: 'ショートカット一覧',
    desc: 'Windows 基準（Mac 切替可）の編集・ページ移動・スライド操作ショートカット早見表。',
    icon: Keyboard,
  },
];

export default function GuideHomePage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#E6E2D8] pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          GETTING STARTED
        </p>
        <h1 className="font-editorial mt-2 text-2xl font-semibold text-[#1B1A18] sm:text-3xl">
          導（Shirube）へようこそ
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#5C5850]">
          <strong>導（Shirube）</strong>は、勉強や研究開発の内容を
          <strong>「論理の骨格（構成）」</strong>と
          <strong>「根拠の詳細（ノート）」</strong>に分けて整理し、
          あとから全体像を数分で振り返れるローカルファーストの構造化エディタです。
        </p>
      </header>

      {/* Core Concept */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          基本の考え方：構成 × ノートの木構造
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-4">
            <div className="font-editorial text-sm font-semibold text-[#1B1A18]">
              1. 構成（Deck）
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
              見出しと短い要点・見出し数式だけを並べる「論理の背骨」。全体像を 1 画面やスライドで俯瞰できます。
            </p>
          </div>
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-4">
            <div className="font-editorial text-sm font-semibold text-[#1B1A18]">
              2. ノート（Node）
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
              証明・導出・長文コード・図形・文献などを自由に書く詳細ページ。普段は隠れており必要なときだけ開けます。
            </p>
          </div>
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-4">
            <div className="font-editorial text-sm font-semibold text-[#1B1A18]">
              3. メモ帳（Scratchpad）
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
              勉強中の書き殴り置き場。区切りがついたら「項目として追加」「ノートに保存」「AIでまとめる」で昇格できます。
            </p>
          </div>
        </div>
      </section>

      {/* 3-Step Quickstart */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          最初の 3 ステップ
        </h2>
        <ol className="space-y-2.5 text-xs leading-relaxed text-[#5C5850]">
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-2.5">
            <strong className="text-[#1B1A18]">Step 1：サンプル文書を開く</strong> —
            トップ画面の「実対称行列の直交対角化定理」を開くと、構成・数式・ノート・図形のイメージがすぐ掴めます。
          </li>
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-2.5">
            <strong className="text-[#1B1A18]">Step 2：自分のテーマを書き始める</strong> —
            まずは「メモ帳」に雑に書き出すか、「全体」画面で項目を並べて <code>+ ノート</code> で詳細を紐づけます。
          </li>
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-2.5">
            <strong className="text-[#1B1A18]">Step 3：見返す・同期する</strong> —
            「スライド」「木構造マップ」「PDF 出力」で振り返ったり、ローカルフォルダ／Obsidian Vault と同期して手元に残します。
          </li>
        </ol>
      </section>

      {/* Directory Cards */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          機能別ガイド
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {GUIDE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group flex flex-col justify-between border border-[#E6E2D8] bg-[#FAF9F6] p-4 transition hover:border-[#2B4C7E] hover:bg-white"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1B1A18] group-hover:text-[#2B4C7E]">
                    <Icon className="h-4 w-4 text-[#2B4C7E]" />
                    <span>{card.title}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
                    {card.desc}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#2B4C7E]">
                  読む
                  <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
