import React from 'react';
import Link from 'next/link';

export default function GuidePapersPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#E6E2D8] pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          STUDY METHOD &amp; PAPER READING
        </p>
        <h1 className="font-editorial mt-2 text-2xl font-semibold text-[#1B1A18]">
          論文読解 ＆ おすすめ勉強法
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5C5850]">
          Shirube は「最初から綺麗にまとめる」ための道具ではありません。
          <strong>
            まず気楽にメモ帳へ書き出し、自分の頭で理解した言葉だけを「構成（骨格）」へ昇格させる
          </strong>
          ことで、勉強の負担を下げながら復習しやすい知識資産を残せます。
        </p>
      </header>

      {/* Recommended 3-Pass Flow */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          1. 論文を 3 パスで読む実践フロー（arXiv / PDF）
        </h2>
        <ol className="space-y-3 text-xs leading-relaxed text-[#5C5850]">
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-3">
            <div className="font-semibold text-[#1B1A18]">
              Pass 1（5〜10分）：<code>骨格</code> モードで論理の幹だけを掴む
            </div>
            <p className="mt-1">
              ランチャーの「論文 PDF / arXiv から始める」から論文を開くと、左ペインに
              <strong>構造読解</strong>が表示されます。まずは <code>骨格</code>（第 1 文のみ）と
              <code>目次</code> を使って、Introduction → Method → Conclusion の主張の連鎖だけを追い、
              「この論文が何を解決し、何を提案しているか」を掴みます。実験節を読むときは
              <code>骨格＋結論</code> に切り替えると、各段落の最初の条件と最後の結果（数値）が一目で並びます。
            </p>
          </li>
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-3">
            <div className="font-semibold text-[#1B1A18]">
              Pass 2（20〜40分）：<code>和英</code> ON で重要箇所をメモへ送り、自分の言葉で 1 行書く
            </div>
            <p className="mt-1">
              重要な段落・定理・独立数式・図表だけ <code>+ 和英メモ</code> / <code>+ $$ メモへ</code> /{' '}
              <code>+ 表をメモへ</code> を押して右側のメモ帳へ送ります（取り込んだ段落は緑色の
              <code>メモ済 ✓</code> になり重複を防げます）。そして{' '}
              <code>- 要点（日本語）:</code> の後ろに、<strong>自分の言葉で 1 行だけ解釈を書きます</strong>。
              この 1 行を書くだけで理解の定着率が劇的に上がります。
            </p>
          </li>
          <li className="border-l-2 border-[#2B4C7E] bg-[#FAF9F6] px-4 py-3">
            <div className="font-semibold text-[#1B1A18]">
              Pass 3（定着・整理）：<code>構成へ変換</code> で木構造にして復習資産にする
            </div>
            <p className="mt-1">
              区切りがついたらメモ帳の <code>構成へ変換</code>（または範囲選択して{' '}
              <code>選択範囲を構造化</code>）を押します。<code>- 要点（日本語）:</code> に書いた自分の日本語が自動で主張（見出し）になり、英語原文や数式・根拠は詳細ノートへ綺麗に収まります。変換は追記式で、<code>履歴</code> からいつでも元に戻せます。
            </p>
          </li>
        </ol>
      </section>

      {/* Human + AI Collaboration */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          2. AI を「丸投げ先」ではなく「理解の相棒」にするコツ
        </h2>
        <p className="text-xs leading-relaxed text-[#5C5850]">
          AI に論文全部を要約させると読んだ気になりますが、自分の頭には残りません。
          おすすめは <strong>「骨格は自分の目で追い、詰まった箇所だけ AI をピンポイントで呼ぶ」</strong> 使い方です。
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-3.5">
            <div className="font-semibold text-[#1B1A18]">数式・記号で詰まったら</div>
            <p className="mt-1 leading-relaxed text-[#5C5850]">
              数式カードの <code>AI解説</code> を押し、「なぜ √d_k で割るのか直感的に教えて」など自分の疑問を 1 行書き足して質問します。
            </p>
          </div>
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-3.5">
            <div className="font-semibold text-[#1B1A18]">英語の長い段落で止まったら</div>
            <p className="mt-1 leading-relaxed text-[#5C5850]">
              段落カードの <code>AI和訳</code> で専門用語を残した日本語解説をもらい、腹落ちしたら自分の 1 行要約に書き直します。
            </p>
          </div>
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-3.5">
            <div className="font-semibold text-[#1B1A18]">証明の行間・検証コードが欲しいとき</div>
            <p className="mt-1 leading-relaxed text-[#5C5850]">
              メモ帳やノートの <code>AI アシスト ▾</code> から「数式・証明を補完」「検証コードを書く」「図解を作る」で、手で書くと重い部分だけ任せます。
            </p>
          </div>
          <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-3.5">
            <div className="font-semibold text-[#1B1A18]">自分の理解に誤りがないか確かめるとき</div>
            <p className="mt-1 leading-relaxed text-[#5C5850]">
              書き終わったメモに対して <code>論理チェック（誤り指摘＋差分修正）</code> を実行すると、前提抜けや符号ミスを差分で指摘してもらえます。
            </p>
          </div>
        </div>
      </section>

      {/* Structure Rule & Advanced JSON */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          3. 迷わないメモの書き方（4 つのルールだけ）
        </h2>
        <div className="border border-[#E6E2D8] bg-[#FAF9F6] p-4 font-mono text-[11.5px] leading-relaxed text-[#1B1A18]">
          <div># セクション見出し（章・テーマ）</div>
          <div>## 1 文で言える主張・要点（トピックセンテンス）</div>
          <div>$$ 代表数式（任意・最初に見つかった 1 つが見出し数式になる） $$</div>
          <div>### 詳細ノート（根拠・導出・引用・長文コード・図解）</div>
        </div>
        <p className="text-xs leading-relaxed text-[#5C5850]">
          メモ帳の「プレビュー・構造確認」タブでは、変換後の構成をリアルタイムで確認できます。
          さらに上級者や AI による一括再編を行いたい場合は、右端の <code>JSON (詳細)</code> から
          汎用構造仕様（<code>shirube-structure/v1</code>）を直接編集・AI 介入させることも可能です。
        </p>
      </section>

      <div className="border-t border-[#E6E2D8] pt-4 text-xs text-[#6E6A63]">
        詳しい実践手順（専門書・数理勉強・Obsidian 連携を含む完全版）はリポジトリ内の{' '}
        <code className="font-mono text-[#1B1A18]">docs/STUDY_METHOD.md</code> にもまとめています。
        エージェント設定は{' '}
        <Link href="/guide/agent/" className="text-[#2B4C7E] hover:underline">
          AI エージェント連携ガイド
        </Link>{' '}
        をご覧ください。
      </div>
    </div>
  );
}
