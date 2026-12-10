'use client';

import React, { useState } from 'react';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { DEFAULT_MACROS } from '@/lib/demo';

interface MacroModalProps {
  macros: Record<string, string>;
  onSave: (nextMacros: Record<string, string>) => void;
  onClose: () => void;
}

interface MacroRow {
  key: string;
  value: string;
}

export default function MacroModal({ macros, onSave, onClose }: MacroModalProps) {
  const [rows, setRows] = useState<MacroRow[]>(() =>
    Object.entries(macros).map(([key, value]) => ({ key, value }))
  );

  const handleChange = (index: number, field: 'key' | 'value', val: string) => {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  const handleAdd = () => {
    setRows((prev) => [...prev, { key: '\\', value: '' }]);
  };

  const handleRemove = (index: number) => {
    setRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleResetDefaults = () => {
    setRows(Object.entries(DEFAULT_MACROS).map(([key, value]) => ({ key, value })));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    for (const row of rows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (!k || !v) continue;
      const normalizedKey = k.startsWith('\\') ? k : `\\${k}`;
      next[normalizedKey] = v;
    }
    onSave(next);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
            LaTeX カスタムマクロ設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto p-5">
            <p className="mb-4 text-xs text-[#6E6A63]">
              この文書全体の数式レンダリングに適用され、Markdown 出力時の Frontmatter に保存されます。
            </p>

            <div className="space-y-2">
              <div className="grid grid-cols-[140px_1fr_32px] gap-2 text-[11px] text-[#8F8A80]">
                <span>マクロ名</span>
                <span>展開先 LaTeX</span>
                <span />
              </div>

              {rows.map((row, index) => (
                <div key={index} className="grid grid-cols-[140px_1fr_32px] gap-2">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) => handleChange(index, 'key', e.target.value)}
                    placeholder="\R"
                    className="border border-[#CFC9BC] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) => handleChange(index, 'value', e.target.value)}
                    placeholder="\mathbb{R}"
                    className="border border-[#CFC9BC] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    title="削除"
                    className="flex items-center justify-center text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={handleAdd}
                className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                マクロを追加
              </button>

              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1 text-xs text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                標準マクロに戻す
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E6E2D8] bg-white px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#CFC9BC] bg-white px-3.5 py-1.5 text-xs text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
            >
              保存して反映
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
