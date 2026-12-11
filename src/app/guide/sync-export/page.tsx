import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '保存・共有・PDF 出力',
};

export default function GuideSyncExportPage() {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-[#5C5850]">
      <header className="border-b border-[#E6E2D8] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          STORAGE, SYNC &amp; PDF
        </p>
        <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[#1B1A18]">
          保存・同期・共有・PDF 出力
        </h1>
        <p className="mt-2 text-xs text-[#6E6A63]">
          自前サーバーに依存せず、自分の端末・クラウド同期フォルダ・GitHub・PDF で安全に管理・共有できます。
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          1. 自動保存とローカルフォルダ直接同期
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs">
          <li>
            編集内容はリアルタイムにブラウザの <strong>IndexedDB</strong> へ自動保存されます。
          </li>
          <li>
            <code>⋯</code> → <strong>「フォルダ同期・共有」</strong>で PC 上のフォルダ（Google Drive / Dropbox / iCloud / OneDrive / Git リポジトリ / Obsidian Vault）を紐づけると、そのままローカルへ自動上書き保存されます。前回紐づけたフォルダは次回以降ヘッダーから 1 クリックで再接続できます。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          2. 出力形式（.shirube / ZIP / Obsidian ZIP / PDF）
        </h2>
        <div className="overflow-x-auto border border-[#E6E2D8]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E2D8] bg-[#FAF9F6] text-[11px] text-[#6E6A63]">
              <tr>
                <th className="px-3.5 py-2">形式</th>
                <th className="px-3.5 py-2">おすすめ用途</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#1B1A18]">.shirube ファイル</td>
                <td className="px-3.5 py-2.5">1 ファイルで丸ごと受け渡し・保管（中身は標準 ZIP 構造）</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#1B1A18]">フォルダ構造 ZIP</td>
                <td className="px-3.5 py-2.5">解凍して Git 管理や外部エディタ・CLI エージェントで直接編集</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#1B1A18]">Obsidian 用フォルダ ZIP</td>
                <td className="px-3.5 py-2.5"><code>00_INDEX.md</code>（MOC）と <code>aliases</code> 付きで Obsidian Vault へそのまま配置</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#1B1A18]">印刷 / PDF 保存（1構造まとめ）</td>
                <td className="px-3.5 py-2.5">現在の構成・数式・図形・全ノート・子構成を 1 つの見返し用 PDF へ綺麗に組版して保存</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          3. GitHub 公開リポジトリによる URL 1 本共有
        </h2>
        <p className="text-xs">
          自分の GitHub 公開リポジトリに Shirube フォルダを置くと、<code>?repo=user/repo&amp;path=...</code> の URL 1 本でログイン不要の閲覧・スライドビューアとして共有できます（「フォルダ同期・共有」→「GitHub」タブから共有 URL を自動生成できます）。
        </p>
      </section>
    </div>
  );
}
