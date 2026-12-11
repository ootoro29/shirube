'use client';

import React, { useEffect, useState } from 'react';
import {
  formatKey,
  loadEditorSettings,
  saveEditorSettings,
  type KeyDisplayStyle,
} from '@/lib/editorSettings';

export default function GuideShortcutsPage() {
  const [style, setStyle] = useState<KeyDisplayStyle>('windows');

  useEffect(() => {
    setStyle(loadEditorSettings().keyDisplayStyle);
  }, []);

  const switchStyle = (next: KeyDisplayStyle) => {
    setStyle(next);
    const curr = loadEditorSettings();
    saveEditorSettings({ ...curr, keyDisplayStyle: next });
  };

  const k = (combo: { mod?: boolean; alt?: boolean; shift?: boolean; key: string }) =>
    formatKey(combo, style);

  const groups: Array<{
    title: string;
    rows: Array<{ keys: string; desc: string }>;
  }> = [
    {
      title: 'ページ・画面移動',
      rows: [
        { keys: k({ mod: true, key: 'K' }), desc: '文書内を横断検索（クイック検索）' },
        {
          keys: `${k({ alt: true, key: '1' })} / ${k({ alt: true, key: '2' })} / ${k({ alt: true, key: '3' })}`,
          desc: '「全体」/「ノート」/「メモ帳」画面を切替',
        },
        { keys: k({ alt: true, key: '←' }), desc: '元の構成へ戻る / 全体表示へ戻る' },
        {
          keys: `${k({ alt: true, key: '↑' })} / ${k({ alt: true, key: '↓' })}`,
          desc: '同じ構成内の前後のノートへ移動',
        },
        { keys: k({ alt: true, key: 'T' }), desc: '木構造マップ（ビジュアライザー）を開く' },
        { keys: k({ alt: true, key: 'S' }), desc: 'スライド表示を開く' },
      ],
    },
    {
      title: 'スライド表示内',
      rows: [
        { keys: '← / →（PageUp / PageDown）', desc: '前のページ / 次のページへ移動' },
        { keys: 'Home / End', desc: '最初のページ / 最後のページへ移動' },
        { keys: `${k({ alt: true, key: '←' })} / Backspace`, desc: '子構成から元の構成の元のスライドへ戻る' },
        { keys: 'Esc', desc: '開いているノートを閉じる（閉じていればスライドを終了）' },
      ],
    },
    {
      title: '執筆・Markdown・数式',
      rows: [
        { keys: k({ mod: true, key: 'Enter' }), desc: '項目の編集中にすぐ下へ新しい項目を追加' },
        { keys: k({ mod: true, key: 'B' }), desc: '選択テキストを太字（**...**）にする' },
        { keys: k({ mod: true, key: 'I' }), desc: '選択テキストを斜体（*...*）にする' },
        { keys: k({ mod: true, key: 'E' }), desc: 'インラインコード（`...`）にする' },
        { keys: k({ mod: true, key: 'K' }), desc: 'テキストエリア内で Markdown リンクを挿入' },
        { keys: '\\（バックスラッシュ）', desc: 'LaTeX コマンド・カスタムマクロ補完ポップアップ' },
        { keys: '[[', desc: '文書内ノート・構成への Wikilink 補完ポップアップ' },
        { keys: 'Shift+Enter', desc: 'Markdown の強制改行（末尾スペース 2 つ）' },
      ],
    },
    {
      title: '保存・操作・表示倍率',
      rows: [
        { keys: k({ mod: true, key: 'S' }), desc: '保存（ローカルフォルダ同期中は上書き保存）' },
        {
          keys: `${k({ mod: true, key: 'Z' })} / ${style === 'mac' ? k({ mod: true, shift: true, key: 'Z' }) : k({ mod: true, key: 'Y' })}`,
          desc: '元に戻す / やり直す',
        },
        {
          keys: `${k({ mod: true, key: '+' })} / ${k({ mod: true, key: '-' })} / ${k({ mod: true, key: '0' })}`,
          desc: 'エディタ表示の拡大 / 縮小 / 100% リセット',
        },
      ],
    },
  ];

  return (
    <div className="space-y-8 text-sm leading-relaxed text-[#5C5850]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E2D8] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
            KEYBOARD SHORTCUTS
          </p>
          <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[#1B1A18]">
            ショートカット一覧
          </h1>
          <p className="mt-2 text-xs text-[#6E6A63]">
            右の切替ボタンで Windows / Mac の表記を切り替えられます（エディタ本体の設定にも反映されます）。
          </p>
        </div>

        <div className="inline-flex border border-[#CFC9BC] bg-[#FAF9F6] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => switchStyle('windows')}
            className={`px-3 py-1 transition cursor-pointer ${
              style === 'windows'
                ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                : 'text-[#6E6A63] hover:text-[#1B1A18]'
            }`}
          >
            Windows
          </button>
          <button
            type="button"
            onClick={() => switchStyle('mac')}
            className={`px-3 py-1 transition cursor-pointer ${
              style === 'mac'
                ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                : 'text-[#6E6A63] hover:text-[#1B1A18]'
            }`}
          >
            Mac
          </button>
        </div>
      </header>

      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.title} className="space-y-2.5">
            <h2 className="font-editorial text-base font-semibold text-[#1B1A18]">
              {group.title}
            </h2>
            <div className="overflow-x-auto border border-[#E6E2D8]">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-[#F0EDE6]">
                  {group.rows.map((row) => (
                    <tr key={row.desc}>
                      <td className="w-56 px-3.5 py-2.5 font-mono text-[11px] font-medium text-[#1B1A18]">
                        {row.keys}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#5C5850]">{row.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
