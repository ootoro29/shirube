import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Obsidian 連携',
};

export default function GuideObsidianPage() {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-[#5C5850]">
      <header className="border-b border-[#E6E2D8] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          OBSIDIAN INTEGRATION
        </p>
        <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[#1B1A18]">
          Obsidian 連携（木構造 × グラフ構造）
        </h1>
        <p className="mt-2 text-xs text-[#6E6A63]">
          Obsidian の「網状グラフ（長期蓄積）」と、導（Shirube）の「木構造（論理の骨格・復習）」をシームレスに併用できます。
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          1. Vault フォルダへの直接書き出し・同期
        </h2>
        <p className="text-xs">
          <code>⋯</code> → <strong>「フォルダ同期・共有」</strong> → <strong>「Obsidian」タブ</strong> から、Obsidian Vault 内の任意のサブフォルダ（例：<code>MyVault/Shirube/強化学習/</code>）を選んで直接書き出せます。
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-xs">
          <li>
            グラフビュー用の目次ファイル <code>00_INDEX.md</code>（<code>[[Wikilink]]</code> MOC）を自動生成します。
          </li>
          <li>
            各 <code>deck.md</code> / <code>nodes/*.node.md</code> の YAML Frontmatter に <code>aliases: [&quot;タイトル&quot;]</code> を自動付与するため、Obsidian 側で日本語タイトルのまま <code>[[固有ベクトルの直交性証明]]</code> とリンクしても正しくグラフ接続されます。
          </li>
          <li>
            Obsidian 側で付けた <code>tags</code>・<code>aliases</code>・カスタムプロパティは Shirube で編集・再保存しても消えずに保持されます。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          2. 通常の Obsidian ノート（.md）を取り込む
        </h2>
        <p className="text-xs">
          「Obsidian」タブの<strong>「Obsidian フォルダを取り込む」</strong>または<strong>「.md ファイルを選択（複数可）」</strong>を使うと、<code>deck.md</code> が無い通常の Obsidian ノート群でも、サブフォルダごとにセクション分けして「構成＋ノート」へ自動変換して取り込めます（Web 版・ローカル版どちらでも動作）。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          3. [[Wikilink]] 補完・クリックジャンプ・バックリンク
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs">
          <li>
            ノートやメモ帳で <code>[[</code> を入力すると、同じ文書内のノート・構成タイトルが候補表示され <code>Enter</code> / <code>Tab</code> で補完できます。
          </li>
          <li>
            プレビュー上の <code>[[リンク]]</code> をクリックすると、<strong>同じ文書内なら即座にそのノート・構成へ移動</strong>し、<strong>文書外の名前なら <code>obsidian://open</code> で Obsidian アプリ側のノートを直接開きます</strong>。
          </li>
          <li>
            同じ文書内の他ノートから <code>[[このノート]]</code> で参照されている場合、ノート下部に<strong>「参照元（バックリンク）」</strong>バーが表示され、1 クリックで参照元へ戻れます。
          </li>
        </ul>
      </section>
    </div>
  );
}
