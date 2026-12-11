'use client';

import React from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  DEFAULT_EDITOR_SETTINGS,
  type EditorSettings,
} from '@/lib/editorSettings';

interface EditorSettingsModalProps {
  settings: EditorSettings;
  onChange: (next: EditorSettings) => void;
  onClose: () => void;
}

const SETTING_ITEMS: Array<{
  key: keyof EditorSettings;
  label: string;
  description: string;
}> = [
  {
    key: 'mdShortcuts',
    label: 'Markdown ショートカット',
    description:
      'Ctrl/Cmd + B（太字）、I（斜体）、E（コード）、K（リンク）、Shift+S（打消）、Shift+Q（引用）',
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

export default function EditorSettingsModal({
  settings,
  onChange,
  onClose,
}: EditorSettingsModalProps) {
  const toggle = (key: keyof EditorSettings) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <SlidersHorizontal className="h-4 w-4 text-[#2B4C7E]" />
            エディタ補助設定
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
          {SETTING_ITEMS.map((item) => {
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
