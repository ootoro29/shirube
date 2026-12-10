'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Maximize2,
  Minimize2,
  Sigma,
  Trash2,
  X,
} from 'lucide-react';
import type { ClaimItem, NodeItem, ProofStatus } from '@/types/shirube';
import { renderInlineMathText } from '@/lib/markdown';
import MarkdownPreview from './MarkdownPreview';

type PanelMode = 'read' | 'split' | 'write';

const CODE_LANGUAGES = [
  'python',
  'typescript',
  'javascript',
  'cpp',
  'rust',
  'bash',
  'sql',
  'latex',
  'text',
];

interface EvidencePanelProps {
  claim: ClaimItem;
  node: NodeItem;
  macros: Record<string, string>;
  zoomPercent: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onUpdateNode: (patch: Partial<NodeItem>) => void;
  onDeleteNode: () => void;
  onClose: () => void;
}

export default function EvidencePanel({
  claim,
  node,
  macros,
  zoomPercent,
  expanded,
  onToggleExpand,
  onUpdateNode,
  onDeleteNode,
  onClose,
}: EvidencePanelProps) {
  const [mode, setMode] = useState<PanelMode>(() =>
    node.content.trim() ? 'read' : 'write'
  );
  const [codeLang, setCodeLang] = useState('python');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const renderedTopic = useMemo(
    () => renderInlineMathText(claim.topicSentence || '（無題の主張）', macros),
    [claim.topicSentence, macros]
  );

  const isVerified = node.status === 'verified';

  const toggleStatus = () => {
    const next: ProofStatus = isVerified ? 'draft' : 'verified';
    onUpdateNode({ status: next });
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      const sep = node.content.trim().length > 0 ? '\n\n' : '';
      onUpdateNode({ content: `${node.content}${sep}${snippet}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = node.content.slice(0, start);
    const after = node.content.slice(end);
    const next = `${before}${snippet}${after}`;
    onUpdateNode({ content: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleInsertCodeBlock = () => {
    if (mode === 'read') setMode('write');
    insertAtCursor(`\n\`\`\`${codeLang}\n# ここにコードを書く\n\`\`\`\n`);
  };

  const handleInsertAlignedMath = () => {
    if (mode === 'read') setMode('write');
    insertAtCursor(`\n$$\n\\begin{aligned}\nA &= B \\\\\n&= C\n\\end{aligned}\n$$\n`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${node.content.slice(0, start)}  ${node.content.slice(end)}`;
      onUpdateNode({ content: next });
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-[#FAF9F6]">
      {/* Header */}
      <div className="shrink-0 border-b border-[#E6E2D8] bg-white px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#8F8A80]">
              Node
            </p>
            <input
              type="text"
              value={node.title}
              onChange={(e) => onUpdateNode({ title: e.target.value })}
              placeholder="Node タイトル"
              className="font-editorial mt-0.5 w-full bg-transparent text-sm font-semibold text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none sm:text-base"
            />
            <p
              className="mt-0.5 truncate text-[11px] text-[#6E6A63]"
              title={claim.topicSentence}
              dangerouslySetInnerHTML={{
                __html: `↳ ${renderedTopic}`,
              }}
            />
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleExpand}
              title={expanded ? '分割表示に戻す' : 'Node を広く表示'}
              className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
            >
              {expanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Node「${node.title || '無題'}」を削除しますか？`)) {
                  onDeleteNode();
                }
              }}
              title="この Node を削除"
              className="p-1 text-[#8F8A80] transition hover:text-[#9B2C2C] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="閉じる"
              className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode & Status */}
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F0EDE6] pt-2.5">
          <div className="flex items-center gap-3.5 text-xs">
            {(
              [
                ['write', '書く'],
                ['split', '分割'],
                ['read', '読む'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`pb-0.5 transition cursor-pointer ${
                  mode === key
                    ? 'border-b border-[#1B1A18] font-medium text-[#1B1A18]'
                    : 'text-[#8F8A80] hover:text-[#1B1A18]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleStatus}
            className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] transition cursor-pointer ${
              isVerified
                ? 'border-[#2C5E47] bg-[#2C5E47] text-white'
                : 'border-[#CFC9BC] bg-white text-[#5C5850] hover:border-[#1B1A18] hover:text-[#1B1A18]'
            }`}
          >
            {isVerified && <Check className="h-3 w-3" />}
            {isVerified ? '検証済' : '下書き'}
          </button>
        </div>

        {/* Long-code & Math insert helper bar (shown in write / split modes) */}
        {(mode === 'write' || mode === 'split') && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#F2EFE8] pt-2 text-[11px] text-[#5C5850]">
            <select
              value={codeLang}
              onChange={(e) => setCodeLang(e.target.value)}
              aria-label="コード言語"
              className="border border-[#CFC9BC] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[11px] text-[#1B1A18] focus:outline-none"
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleInsertCodeBlock}
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <Code2 className="h-3 w-3" />
              <span>コード挿入</span>
            </button>
            <button
              type="button"
              onClick={handleInsertAlignedMath}
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <Sigma className="h-3 w-3" />
              <span>aligned</span>
            </button>
            <span className="ml-auto hidden font-mono text-[10px] text-[#9E9990] xl:inline">
              Tab でインデント
            </span>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col">
        {mode === 'write' && (
          <textarea
            ref={textareaRef}
            value={node.content}
            onChange={(e) => onUpdateNode({ content: e.target.value })}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            style={{ fontSize: `${(13 * zoomPercent) / 100}px` }}
            placeholder="Markdown / LaTeX / 長文コードブロックを自由な粒度で記述..."
            className="h-full w-full flex-1 resize-none bg-[#FAF9F6] px-4 py-4 font-mono leading-relaxed text-[#1B1A18] placeholder:text-[#9E9990] focus:bg-white focus:outline-none sm:px-6 sm:py-5"
          />
        )}

        {mode === 'read' && (
          <div className="flex-1 overflow-y-auto bg-white px-5 py-5 sm:px-7 sm:py-6">
            {node.content.trim() ? (
              <div style={{ zoom: `${zoomPercent}%` }}>
                <MarkdownPreview markdown={node.content} macros={macros} />
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-xs text-[#8F8A80]">まだ内容が記述されていません。</p>
                <button
                  type="button"
                  onClick={() => setMode('write')}
                  className="mt-3 border border-[#CFC9BC] bg-white px-3.5 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
                >
                  書き始める
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'split' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <textarea
              ref={textareaRef}
              value={node.content}
              onChange={(e) => onUpdateNode({ content: e.target.value })}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              style={{ fontSize: `${(12.5 * zoomPercent) / 100}px` }}
              placeholder="Markdown + LaTeX + コード..."
              className="h-1/2 w-full resize-none border-b border-[#E6E2D8] bg-[#FAF9F6] px-4 py-3 font-mono leading-relaxed text-[#1B1A18] placeholder:text-[#9E9990] focus:bg-white focus:outline-none sm:px-6 sm:py-4"
            />
            <div className="h-1/2 overflow-y-auto bg-white px-5 py-4 sm:px-6 sm:py-5">
              {node.content.trim() ? (
                <div style={{ zoom: `${zoomPercent}%` }}>
                  <MarkdownPreview markdown={node.content} macros={macros} />
                </div>
              ) : (
                <p className="text-xs text-[#9E9990]">プレビュー</p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
