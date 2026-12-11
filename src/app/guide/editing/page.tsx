import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '書く・構造化する',
};

export default function GuideEditingPage() {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-[#5C5850]">
      <header className="border-b border-[#E6E2D8] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          EDITING &amp; STRUCTURE
        </p>
        <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[#1B1A18]">
          書く・構造化する
        </h1>
        <p className="mt-2 text-xs text-[#6E6A63]">
          「全体」「ノート」「メモ帳」の 3 つの画面と、木構造マップ・スライド・図形作成の使い方です。
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          1. 上部タブの使い分け（全体 / ノート / メモ帳）
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-xs">
          <li>
            <strong className="text-[#1B1A18]">全体（Alt+1）</strong>：構成（見出し・要点・見出し数式）を編集しながら、必要なノートだけ右／下に分割表示するメイン画面です。
          </li>
          <li>
            <strong className="text-[#1B1A18]">ノート（Alt+2）</strong>：左に文書全体の「ノート一覧サイドバー」、右にノートエディタを大きく開く画面です。証明やコードの執筆に集中したいときに使います。
          </li>
          <li>
            <strong className="text-[#1B1A18]">メモ帳（Alt+3）</strong>：Markdown + 数式のリアルタイム分割プレビュー付き書き殴り画面。書き終えたら「項目として追加」「ノートに保存」「AIでまとめる」で構造化できます。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          2. 構成の編集と粒度の組み替え
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-xs">
          <li>
            項目のテキスト・見出し数式は<strong className="text-[#1B1A18]">シングルクリック</strong>ですぐ編集でき、外側をクリックすると確定します。
          </li>
          <li>
            項目の編集中に <kbd className="border border-[#CFC9BC] bg-[#FAF9F6] px-1 font-mono text-[10px]">Ctrl+Enter</kbd> を押すと、すぐ下に次の項目を連続追加できます。
          </li>
          <li>
            ノートが増えてきたら<strong className="text-[#1B1A18]">「構成へまとめる」</strong>で子構成（サブ Deck）に昇格でき、逆に子構成が大きくなったら<strong className="text-[#1B1A18]">「独立文書として切り出す」</strong>で別文書へ分解できます。
          </li>
          <li>
            別々に作った文書同士も<strong className="text-[#1B1A18]">「別文書を子構成として取り込む」</strong>で後から合体できます。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          3. ノート編集：数式・コード・図形・スクロール同期
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-xs">
          <li>
            <strong className="text-[#1B1A18]">分割モード</strong>では、エディタとプレビューのスクロール位置が双方向に同期します。
          </li>
          <li>
            <strong className="text-[#1B1A18]">LaTeX 補完（<code>\</code>）</strong>と<strong className="text-[#1B1A18]">カスタムマクロ</strong>（<code>⋯</code> → 数式マクロ）に対応しています。
          </li>
          <li>
            ツールバーの<strong className="text-[#1B1A18]">「+ 挿入」</strong>からコードブロック・複数行の数式（<code>aligned</code>）・定義/定理枠・証明テンプレート・参考文献リンク・見出し数式への反映を 1 クリックで実行できます。
          </li>
          <li>
            <strong className="text-[#1B1A18]">図形スタジオ（Mermaid / インライン SVG）</strong>：コードとしてフローチャート・状態遷移図・数学の幾何図形を作成し、ライブプレビューしながらノートや構成へ挿入できます。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          4. 木構造マップとスライド表示
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-xs">
          <li>
            <strong className="text-[#1B1A18]">木構造マップ（Alt+T）</strong>：文書全体の構成・セクション・ノートをツリー図として可視化します。任意のカードをクリックするとその構成・ノートへ直接ジャンプでき、<code>[[Wikilink]]</code> による横断リンク線も重ねて表示できます。
          </li>
          <li>
            <strong className="text-[#1B1A18]">スライド表示（Alt+S）</strong>：各セクションを 1 枚のスライドとして俯瞰します。主張にカーソルを合わせると紐づくノートや子構成が展開され、子構成の中へ潜ったあとも <code>Alt+←</code>（または「元の構成へ戻る」）で元のスライド位置へ戻れます。
          </li>
        </ul>
      </section>
    </div>
  );
}
