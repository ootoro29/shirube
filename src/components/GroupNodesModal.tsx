'use client';

import React, { useState } from 'react';
import { Check, FileText, FolderPlus, X } from 'lucide-react';
import type { NodeItem } from '@/types/shirube';

interface GroupNodesModalProps {
  parentTopicSentence: string;
  nodes: NodeItem[];
  onConfirm: (params: { title: string; selectedNodeIds: string[] }) => void;
  onClose: () => void;
}

export default function GroupNodesModal({
  parentTopicSentence,
  nodes,
  onConfirm,
  onClose,
}: GroupNodesModalProps) {
  const defaultTitle =
    parentTopicSentence.replace(/\$[^$]+\$/g, '').trim().slice(0, 36) ||
    'まとめた構成';
  const [title, setTitle] = useState(defaultTitle);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(nodes.map((n) => n.id))
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.size === 0 || !title.trim()) return;
    // Preserve original ordering
    const ordered = nodes
      .filter((n) => selectedIds.has(n.id))
      .map((n) => n.id);
    onConfirm({ title: title.trim(), selectedNodeIds: ordered });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <FolderPlus className="h-4 w-4 text-[#2B4C7E]" />
            ノートを新しい「構成」にまとめる
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-[#5C5850]">
                新しい構成のタイトル
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例: 直交対角化の証明詳細"
                className="mt-1.5 w-full border border-[#CFC9BC] bg-white px-3 py-2 text-sm text-[#1B1A18] focus:border-[#1B1A18] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#5C5850]">
                <span className="font-semibold">
                  まとめるノートを選択（{selectedIds.size} / {nodes.length} 件）
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.size === nodes.length
                        ? new Set()
                        : new Set(nodes.map((n) => n.id))
                    )
                  }
                  className="text-[#2B4C7E] hover:underline cursor-pointer"
                >
                  {selectedIds.size === nodes.length ? 'すべて解除' : 'すべて選択'}
                </button>
              </div>

              <ul className="divide-y divide-[#E6E2D8] border border-[#E6E2D8] bg-white">
                {nodes.map((node) => {
                  const checked = selectedIds.has(node.id);
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => toggle(node.id)}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center border ${
                            checked
                              ? 'border-[#1B1A18] bg-[#1B1A18] text-white'
                              : 'border-[#CFC9BC] bg-white'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#6E6A63]" />
                        <span className="min-w-0 flex-1 truncate text-xs text-[#1B1A18]">
                          {node.title || '無題のノート'}
                        </span>
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            node.status === 'verified'
                              ? 'bg-[#2C5E47]'
                              : 'bg-[#B07D36]'
                          }`}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[11px] text-[#8F8A80]">
                選択したノートは新しい「構成」の中のトピックセンテンスへ整理され、選択しなかったノートは現在の位置に残ります。
              </p>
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
              disabled={selectedIds.size === 0 || !title.trim()}
              className="border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
            >
              {selectedIds.size} 件を構成にまとめる
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
