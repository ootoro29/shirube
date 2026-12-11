import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowLeft,
  Bot,
  FolderSync,
  GitBranch,
  Keyboard,
  Package,
  Shapes,
  SlidersHorizontal,
} from 'lucide-react';
import ShirubeLogo from '@/components/ShirubeLogo';
import { SHIRUBE_APP_VERSION } from '@/lib/version';

export const metadata: Metadata = {
  title: '使い方ガイド — 導（Shirube）',
  description:
    '導（Shirube）の全機能リファレンス、プログラマブル図形作成、コーディングエージェント連携＆Web版Tips',
};

const TOC = [
  { id: 'tree', label: '1. 木構造（構成とノート）' },
  { id: 'editor', label: '2. 執筆・数式・エディタ補助' },
  { id: 'diagrams', label: '3. プログラマブル図形（Mermaid / SVG）' },
  { id: 'agent-tips', label: '4. エージェント連携 & Web版 Tips' },
  { id: 'storage', label: '5. 保存・自動同期・.shirube・共有' },
  { id: 'shortcuts', label: '6. ショートカット一覧' },
];

export default function GuidePage() {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1B1A18]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-20 border-b border-[#E6E2D8] bg-[#FAF9F6]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-[#5C5850] transition hover:text-[#1B1A18]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              エディタへ戻る
            </Link>
            <span className="text-[#CFC9BC]">/</span>
            <ShirubeLogo size="sm" showWordmark />
          </div>
          <span className="font-mono text-[11px] text-[#8F8A80]">
            Guide · v{SHIRUBE_APP_VERSION}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
        {/* Title & TOC */}
        <section className="border-b border-[#CFC9BC] pb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#2B4C7E]">
            Documentation &amp; Tips
          </p>
          <h1 className="font-editorial mt-2 text-2xl font-bold tracking-tight text-[#1B1A18] sm:text-3xl">
            導（Shirube）使い方ガイド
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#5C5850]">
            論理の骨格（「構成」）と根拠・導出・コード・図版（「ノート」）を再帰的な木構造で整理し、コーディングエージェントと協調編集するための全機能リファレンスです。
          </p>

          <nav
            aria-label="目次"
            className="mt-6 grid gap-2 sm:grid-cols-2 md:grid-cols-3"
          >
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="border border-[#E6E2D8] bg-white px-3 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </section>

        <div className="divide-y divide-[#E6E2D8]">
          {/* 1. Tree Model */}
          <section id="tree" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <GitBranch className="h-4 w-4 text-[#2B4C7E]" />
              1. 木構造モデル（「構成」と「ノート」）
            </h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#3E3B35]">
              <p>
                導（Shirube）では、文書全体を <strong>1 つの木構造</strong> として管理します。
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-[#E6E2D8] bg-white p-4">
                  <div className="text-xs font-semibold text-[#1B1A18]">
                    構成（内部形式: <code className="font-mono">deck.md</code>）
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
                    ルート（根）と中間ノード（節）はすべて「構成」です。セクション見出しとトピックセンテンス（主張）の骨格を並べ、必要に応じて代表数式・短いコード・箇条書き・図版を添えます。
                  </p>
                </div>
                <div className="border border-[#E6E2D8] bg-white p-4">
                  <div className="text-xs font-semibold text-[#2B4C7E]">
                    ノート（内部形式: <code className="font-mono">nodes/*.node.md</code>）
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">
                    葉（末端）にあたる自由記述の Markdown + LaTeX 文書です。証明・導出・長文コード・プログラマブル図形・参考文献を好きな粒度で書けます。
                  </p>
                </div>
              </div>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#5C5850]">
                <li>
                  <strong>ホバーで静かに展開</strong>: トピックセンテンスにマウスを合わせる（または子件数をクリックする）と、紐づくノート・子構成の一覧が開きます。子の紐付けは必須ではありません。
                </li>
                <li>
                  <strong>あとから構造化（ノートを構成にまとめる）</strong>: 最初は 1 つの主張の下に複数ノートを気軽に書き溜め、増えてきたら「ノートを構成にまとめる」から対象を選んで子構成へ昇格できます。
                </li>
                <li>
                  <strong>文書の融合と分解</strong>: 別文書やローカルフォルダを任意の主張の子構成として融合でき、逆に育った子構成を独立した 1 文書へ切り出すこともできます。
                </li>
                <li>
                  <strong>Colab 風セクション間インサート &amp; 木構造ドロワー</strong>: セクション間の境界にマウスを合わせて任意位置へ挿入できます。ヘッダーの「木構造」から全体階層を一望・ジャンプできます。
                </li>
              </ul>
            </div>
          </section>

          {/* 2. Editor & Math */}
          <section id="editor" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <SlidersHorizontal className="h-4 w-4 text-[#2B4C7E]" />
              2. 執筆・LaTeX 数式・エディタ補助
            </h2>
            <div className="mt-4 grid gap-3 text-xs leading-relaxed text-[#5C5850] sm:grid-cols-2">
              <div className="border border-[#E6E2D8] bg-white p-4">
                <div className="font-semibold text-[#1B1A18]">
                  エディタ補助（ヘッダー「補助」から個別 ON/OFF）
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Markdown ショートカット（太字・斜体・コード・リンク等）</li>
                  <li>箇条書き・改行の自動補完（Enter / Shift+Enter / Tab）</li>
                  <li>改行の可視化（<code className="font-mono">↵</code>）</li>
                  <li>LaTeX <code className="font-mono">\</code> コマンド補完ポップアップ</li>
                  <li>Markdown / LaTeX（KaTeX）のリアルタイム構文エラー表示</li>
                </ul>
              </div>
              <div className="border border-[#E6E2D8] bg-white p-4">
                <div className="font-semibold text-[#1B1A18]">
                  カスタム LaTeX マクロ &amp; 構造可視化スライド
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>
                    ヘッダー「マクロ」から <code className="font-mono">\R</code> や{' '}
                    <code className="font-mono">\bm</code> 等の文書共通マクロを定義できます（<code className="font-mono">_macros.json</code> に保存）。
                  </li>
                  <li>
                    ヘッダー「スライド」で現在の構成をセクション単位で通読できます。大きな図や数式はスライド内でスクロール閲覧できます。
                  </li>
                  <li>
                    ヘッダーの <code className="font-mono">- / 100% / +</code> でエディタ表示倍率を 75%〜150% に調整できます（分割画面での利用に便利）。
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 3. Programmable Diagrams */}
          <section id="diagrams" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <Shapes className="h-4 w-4 text-[#2B4C7E]" />
              3. プログラマブル図形（図形スタジオ / Mermaid / SVG）
            </h2>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#5C5850]">
              <p>
                構成の「図形作成」ボタンまたはノート編集バーの「図形作成」ボタンから、<strong>図形スタジオ</strong>を開いてコードからリアルタイムに図形を作成・挿入できます。画像ファイルを別途作らずテキストのまま管理できるため、<strong>コーディングエージェントによる自動作図・修正とも非常に相性が良い</strong>形式です。
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-[#E6E2D8] bg-white p-4">
                  <div className="font-semibold text-[#1B1A18]">
                    Mermaid（<code className="font-mono">```mermaid</code>）
                  </div>
                  <p className="mt-1">
                    フローチャート、証明の依存関係グラフ、シーケンス図、状態遷移図などを簡潔に記述できます。ノート内では自動で SVG 描画され、ソース表示・コピーも可能です。
                  </p>
                </div>
                <div className="border border-[#E6E2D8] bg-white p-4">
                  <div className="font-semibold text-[#1B1A18]">
                    インライン SVG（<code className="font-mono">```svg</code>）
                  </div>
                  <p className="mt-1">
                    数学の座標・直交ベクトル図・可換図式・ブロック構成図など、自由な精密作図に使えます。危険なタグは自動サニタイズされ、構成へも高精細 SVG 図版として添付できます。
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Coding Agent & Web Tips */}
          <section id="agent-tips" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <Bot className="h-4 w-4 text-[#2B4C7E]" />
              4. コーディングエージェント連携 &amp; Web 版活用 Tips
            </h2>
            <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#5C5850]">
              <p>
                エディタ右上の <strong>「AIチャット」</strong> から、画面を見たままでチャット形式の構成・ノート編集ができます。変更されたファイルは自動反映され、VS Code のチェックポイントのように <strong>1 クリック「元に戻す」</strong> が可能です。
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-[#CFC9BC] bg-white p-4">
                  <div className="font-semibold text-[#1B1A18]">
                    方法 A: ローカル CLI ブリッジ（サブスク契約をそのまま利用）
                  </div>
                  <p className="mt-1.5">
                    手元でログイン済みの <strong>Antigravity</strong>（<code className="font-mono">agy</code>）・<strong>Claude Code</strong>（<code className="font-mono">claude</code> Pro/Max）・<strong>Codex CLI</strong>・<strong>Gemini CLI</strong>・カスタム CLI を API 従量課金なしでそのまま呼び出せます。
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    <li>
                      <strong>ローカル版（<code className="font-mono">./shirube.sh</code> / <code className="font-mono">shirube.bat</code>）</strong>: 起動時にブリッジ（<code className="font-mono">:3001</code>）が自動で立ち上がるため設定不要です。
                    </li>
                    <li>
                      <strong>Web 版から手元の CLI へ繋ぐ Tip</strong>: 手元の端末で以下を実行し、チャット内 <code className="font-mono">⚙</code> に URL（<code className="font-mono">http://localhost:3001</code>）とトークンを入力します：
                      <pre className="mt-1 overflow-x-auto border border-[#E6E2D8] bg-[#FAF9F6] p-2 font-mono text-[10.5px] text-[#1B1A18]">
                        ./shirube.sh bridge --token my-secret
                      </pre>
                    </li>
                  </ul>
                </div>

                <div className="border border-[#CFC9BC] bg-white p-4">
                  <div className="font-semibold text-[#1B1A18]">
                    方法 B: 直接 API 接続（Web 版単体・ブリッジ不要）
                  </div>
                  <p className="mt-1.5">
                    ローカルに何も起動せず Web ブラウザだけで完結させたい場合は、チャット内 <code className="font-mono">⚙</code> → <strong>「直接 API（Web単体可）」</strong> を選びます。
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    <li>
                      Google Gemini（OpenAI 互換）・OpenAI・OpenRouter・Ollama（<code className="font-mono">http://localhost:11434/v1</code>）等に対応。
                    </li>
                    <li>
                      <strong>「一覧取得」</strong> ボタンでプロバイダから利用可能なモデル一覧を取得して切り替えられます。
                    </li>
                    <li>
                      API キーはお使いのブラウザの <code className="font-mono">localStorage</code> のみに保存され、Shirube のサーバーへは送信されません。
                    </li>
                  </ul>
                </div>
              </div>

              <div className="border border-[#2B4C7E]/30 bg-[#2B4C7E]/5 p-4">
                <div className="font-semibold text-[#2B4C7E]">
                  Tip: コーディングエージェントに自動セットアップ・直接編集を任せる
                </div>
                <p className="mt-1 text-[#3E3B35]">
                  チャット右上の同期ボタン（またはヘッダーのフォルダ連携）から作業フォルダを接続し、<strong><code className="font-mono">AGENTS.md</code> / <code className="font-mono">CLAUDE.md</code> / <code className="font-mono">.cursor/rules/shirube.mdc</code></strong> を 1 クリックで配置すると、エージェントは Shirube のファイル記法・図形記法・CLI 検証コマンド（<code className="font-mono">./shirube.sh inspect / validate / pack / unpack</code>）・ブリッジ起動方法まですべて自動認識します。
                </p>
              </div>
            </div>
          </section>

          {/* 5. Storage, .shirube, Sharing */}
          <section id="storage" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <FolderSync className="h-4 w-4 text-[#2B4C7E]" />
              5. 保存・自動同期フォルダ・<code className="font-mono text-base">.shirube</code>・共有
            </h2>
            <div className="mt-4 grid gap-3 text-xs leading-relaxed text-[#5C5850] sm:grid-cols-2">
              <div className="border border-[#E6E2D8] bg-white p-4">
                <div className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
                  <FolderSync className="h-3.5 w-3.5 text-[#2C5E47]" />
                  自動保存フォルダ紐付け &amp; 1クリック再接続
                </div>
                <p className="mt-1.5">
                  Chrome / Edge で文書にローカルフォルダ（Git リポジトリや Google Drive / Dropbox / iCloud の同期フォルダ等）を紐付けると、<strong>通常の自動保存先がそのフォルダ</strong>になります。ブラウザ再起動後もフォルダ紐付けを記憶しており、ヘッダーの <strong>「再接続」</strong> ボタン 1 回で復帰できます。
                </p>
              </div>

              <div className="border border-[#E6E2D8] bg-white p-4">
                <div className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
                  <Package className="h-3.5 w-3.5 text-[#2B4C7E]" />
                  <code className="font-mono">.shirube</code> 単一ファイル &amp; ダブルクリック起動
                </div>
                <p className="mt-1.5">
                  ヘッダー「出力」から <code className="font-mono">.shirube</code>（中身は標準 ZIP 構造）またはフォルダ構造 <code className="font-mono">.zip</code> で書き出せます。Chrome / Edge のアドレスバーから <strong>PWA としてインストール</strong>すると、OS 上で <code className="font-mono">.shirube</code> ファイルをダブルクリックするだけで直接開けます。
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#5C5850]">
              <strong>URL 1 本での閲覧共有（GitHub 公開リポジトリ連携）</strong>: GitHub に配置した Shirube フォルダは{' '}
              <code className="font-mono text-[#1B1A18]">
                https://&lt;ドメイン&gt;/?repo=owner/repo&amp;path=folder
              </code>{' '}
              の URL だけで読み込んで共有できます（ヘッダー「連携」から URL を自動生成できます）。
            </p>
          </section>

          {/* 6. Shortcuts */}
          <section id="shortcuts" className="scroll-mt-16 py-9">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B1A18]">
              <Keyboard className="h-4 w-4 text-[#2B4C7E]" />
              6. 主なキーボードショートカット
            </h2>
            <div className="mt-4 overflow-x-auto border border-[#E6E2D8] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E2D8] bg-[#FAF9F6] text-[11px] text-[#6E6A63]">
                  <tr>
                    <th className="px-4 py-2 font-medium">キー</th>
                    <th className="px-4 py-2 font-medium">動作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8] text-[#3E3B35]">
                  <tr>
                    <td className="px-4 py-2 font-mono">Ctrl/Cmd + S</td>
                    <td className="px-4 py-2">即時保存（フォルダ紐付け中はローカルへ上書き保存）</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-mono">Ctrl/Cmd + + / - / 0</td>
                    <td className="px-4 py-2">エディタの拡大・縮小・100% リセット</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-mono">Ctrl/Cmd + B / I / E / K</td>
                    <td className="px-4 py-2">太字 / 斜体 / インラインコード / リンク（補助 ON 時）</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-mono">\ (バックスラッシュ)</td>
                    <td className="px-4 py-2">LaTeX コマンド補完ポップアップを表示（補助 ON 時）</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-mono">← / → / Esc</td>
                    <td className="px-4 py-2">スライド表示中のページ送り・終了</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <footer className="mt-4 flex items-center justify-between border-t border-[#CFC9BC] pt-6 text-xs text-[#6E6A63]">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[#1B1A18] underline underline-offset-4"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            導（Shirube）エディタへ戻る
          </Link>
          <span className="font-mono text-[11px] text-[#8F8A80]">
            v{SHIRUBE_APP_VERSION}
          </span>
        </footer>
      </main>
    </div>
  );
}
