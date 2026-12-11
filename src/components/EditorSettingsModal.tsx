'use client';

import React from 'react';
import { Keyboard, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  DEFAULT_EDITOR_SETTINGS,
  formatKey,
  type EditorSettings,
  type KeyDisplayStyle,
} from '@/lib/editorSettings';

interface EditorSettingsModalProps {
  settings: EditorSettings;
  onChange: (next: EditorSettings) => void;
  onClose: () => void;
}

type BooleanSettingKey =
  | 'mdShortcuts'
  | 'listAndNewlineAssist'
  | 'showNewlines'
  | 'latexAutocomplete'
  | 'showLintErrors';

export default function EditorSettingsModal({
  settings,
  onChange,
  onClose,
}: EditorSettingsModalProps) {
  const style = settings.keyDisplayStyle;
  const k = (combo: { mod?: boolean; alt?: boolean; shift?: boolean; key: string }) =>
    formatKey(combo, style);

  const toggle = (key: BooleanSettingKey) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const setKeyStyle = (next: KeyDisplayStyle) => {
    onChange({ ...settings, keyDisplayStyle: next });
  };

  const settingItems: Array<{
    key: BooleanSettingKey;
    label: string;
    description: string;
  }> = [
    {
      key: 'mdShortcuts',
      label: 'Markdown ショートカット',
      description: `${k({ mod: true, key: 'B' })}（太字）、${k({ mod: true, key: 'I' })}（斜体）、${k({ mod: true, key: 'E' })}（コード）、${k({ mod: true, key: 'K' })}（リンク）、${k({ mod: true, shift: true, key: 'S' })}（打消）、${k({ mod: true, shift: true, key: 'Q' })}（引用）`,
    },
    {
      key: 'listAndNewlineAssist',
      label: '改行・箇条書き自動補完',
      description:
        'Enter で箇条書き・番号リスト・引用を自動継続、Shift+Enter で強制改行（末尾スペース2つ）、Tab / Shift+Tab でインデント調整',
    },
    {
      key: 'showNewlines',
      label: '改行の可視化（↵）',
      description:
        '編集中のテキストエリアに改行記号（↵）および強制改行（··↵）を表示します',
    },
    {
      key: 'latexAutocomplete',
      label: 'LaTeX コマンド補完（\\）',
      description:
        '\\ に続けて入力すると標準コマンドやカスタムマクロの候補ポップアップを表示します',
    },
    {
      key: 'showLintErrors',
      label: 'Markdown & LaTeX エラー表示',
      description:
        '閉じ忘れの $ / $$ / ``` や KaTeX 数式の構文エラーをリアルタイムに下段へ表示します',
    },
  ];

  const navShortcuts: Array<{ label: string; keys: string }> = [
    { label: '文書内を検索', keys: k({ mod: true, key: 'K' }) },
    { label: '全体 / ノート / メモ帳 を切替', keys: `${k({ alt: true, key: '1' })} / ${k({ alt: true, key: '2' })} / ${k({ alt: true, key: '3' })}` },
    { label: '元の構成・全体表示へ戻る', keys: k({ alt: true, key: '←' }) },
    { label: '前後のノートへ移動', keys: `${k({ alt: true, key: '↑' })} / ${k({ alt: true, key: '↓' })}` },
    { label: '木構造マップを開く', keys: k({ alt: true, key: 'T' }) },
    { label: 'スライド表示を開く', keys: k({ alt: true, key: 'S' }) },
    { label: 'スライド内ページ移動 / 先頭・末尾', keys: '← / → · Home / End' },
    { label: 'スライドで元の構成へ戻る', keys: `${k({ alt: true, key: '←' })} / Backspace` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <SlidersHorizontal className="h-4 w-4 text-[#2B4C7E]" />
            入力サポート・ショートカット設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 divide-y divide-[#E6E2D8] overflow-y-auto bg-white px-5 py-2">
          {/* OS Shortcut Display Style Switcher */}
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B1A18]">
                <Keyboard className="h-3.5 w-3.5 text-[#2B4C7E]" />
                ショートカットキー表記
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6A63]">
                画面内のショートカット表示を Windows 基準（Ctrl / Alt）または Mac 基準（⌘ / ⌥）で切り替えます
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="ショートカットキー表記"
              className="inline-flex shrink-0 border border-[#CFC9BC] bg-[#FAF9F6] p-0.5 text-[11px]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={style === 'windows'}
                onClick={() => setKeyStyle('windows')}
                className={`px-2.5 py-1 transition cursor-pointer ${
                  style === 'windows'
                    ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                    : 'text-[#6E6A63] hover:text-[#1B1A18]'
                }`}
              >
                Windows
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={style === 'mac'}
                onClick={() => setKeyStyle('mac')}
                className={`px-2.5 py-1 transition cursor-pointer ${
                  style === 'mac'
                    ? 'bg-white font-semibold text-[#1B1A18] shadow-2xs'
                    : 'text-[#6E6A63] hover:text-[#1B1A18]'
                }`}
              >
                Mac
              </button>
            </div>
          </div>

          {settingItems.map((item) => {
            const enabled = settings[item.key];
            return (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 py-3.5 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#1B1A18]">
                    {item.label}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6A63]">
                    {item.description}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggle(item.key)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#1B1A18] cursor-pointer"
                />
              </label>
            );
          })}

          {/* Navigation Shortcuts Reference */}
          <div className="py-3.5">
            <div className="mb-2 text-xs font-semibold text-[#1B1A18]">
              ページ移動ショートカット一覧
            </div>
            <div className="space-y-1.5 text-[11px]">
              {navShortcuts.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 text-[#5C5850]"
                >
                  <span>{row.label}</span>
                  <kbd className="shrink-0 border border-[#E6E2D8] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[10px] text-[#1B1A18]">
                    {row.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#E6E2D8] bg-[#FAF9F6] px-5 py-3">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_EDITOR_SETTINGS })}
            className="inline-flex items-center gap-1 text-xs text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            既定に戻す
          </button>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
