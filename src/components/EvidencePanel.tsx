'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  ImagePlus,
  Maximize2,
  Minimize2,
  Shapes,
  Sigma,
  Trash2,
  X,
} from 'lucide-react';
import type { ClaimItem, NodeItem, ProofStatus } from '@/types/shirube';
import type { EditorSettings } from '@/lib/editorSettings';
import { createImageAttachmentFromFile } from '@/lib/imageUtils';
import { renderInlineMathText } from '@/lib/markdown';
import DiagramStudioModal from './DiagramStudioModal';
import ImageGallery from './ImageGallery';
import MarkdownPreview from './MarkdownPreview';
import SmartMarkdownTextarea from './SmartMarkdownTextarea';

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
  editorSettings: EditorSettings;
  zoomPercent: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onUpdateNode: (patch: Partial<NodeItem>) => void;
  onPromoteFormulaToClaim?: (formula: string) => void;
  onDeleteNode: () => void;
  onClose: () => void;
}

const NOTE_MODE_STORAGE_KEY = 'shirube-note-panel-mode';

function loadPreferredNoteMode(hasContent: boolean): PanelMode {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(NOTE_MODE_STORAGE_KEY);
      if (saved === 'read' || saved === 'split' || saved === 'write') {
        return saved;
      }
    } catch {
      // ignore
    }
  }
  return hasContent ? 'read' : 'write';
}

export default function EvidencePanel({
  claim,
  node,
  macros,
  editorSettings,
  zoomPercent,
  expanded,
  onToggleExpand,
  onUpdateNode,
  onPromoteFormulaToClaim,
  onDeleteNode,
  onClose,
}: EvidencePanelProps) {
  const [mode, setModeState] = useState<PanelMode>(() =>
    loadPreferredNoteMode(
      Boolean(node.content.trim() || (node.images && node.images.length > 0))
    )
  );
  const setMode = (next: PanelMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(NOTE_MODE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };
  const [codeLang, setCodeLang] = useState('python');
  const [showDiagramStudio, setShowDiagramStudio] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleInsertTheoremBox = () => {
    if (mode === 'read') setMode('write');
    insertAtCursor(`\n> **定理 / 定義.** ここに命題・定義を記述する。\n\n`);
  };

  const handleInsertProofTemplate = () => {
    if (mode === 'read') setMode('write');
    insertAtCursor(`\n**証明.**\n\n仮定より、\n\n$$\n\n$$\n\nよって示された。 $\\blacksquare$\n`);
  };

  const handleInsertReference = () => {
    if (mode === 'read') setMode('write');
    insertAtCursor(`\n- [文献タイトル](https://) — 要点メモ\n`);
  };

  const handlePromoteFormula = () => {
    if (!onPromoteFormulaToClaim) return;
    const el = textareaRef.current;
    let candidate = '';
    if (el && el.selectionStart !== el.selectionEnd) {
      candidate = node.content.slice(el.selectionStart, el.selectionEnd).trim();
    }
    if (!candidate) {
      // Extract first display math block $$ ... $$ from the note
      const displayMatch = node.content.match(/\$\$([\s\S]*?)\$\$/);
      if (displayMatch) {
        candidate = displayMatch[1].trim();
      } else {
        const inlineMatch = node.content.match(/\$([^$\n]+?)\$/);
        if (inlineMatch) candidate = inlineMatch[1].trim();
      }
    }
    // Strip outer $$ or $ delimiters if selected directly
    candidate = candidate
      .replace(/^\$\$\s*/, '')
      .replace(/\s*\$\$$/, '')
      .replace(/^\$\s*/, '')
      .replace(/\s*\$$/, '')
      .trim();

    if (!candidate) {
      window.alert(
        'ノート内に数式（$$ ... $$ または $...$）が見つかりません。数式を選択するか記述してから押してください。'
      );
      return;
    }
    onPromoteFormulaToClaim(candidate);
  };

  const handleAddImageFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    const added = await Promise.all(list.map(createImageAttachmentFromFile));
    onUpdateNode({
      images: [...(node.images ?? []), ...added],
    });
  };

  const nodeImages = node.images ?? [];

  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-[#FAF9F6]">
      {/* Header */}
      <div className="shrink-0 border-b border-[#E6E2D8] bg-white px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] tracking-[0.12em] text-[#8F8A80]">
              ノート
            </p>
            <input
              type="text"
              value={node.title}
              onChange={(e) => onUpdateNode({ title: e.target.value })}
              placeholder="ノートのタイトル"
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
              title={expanded ? '分割表示に戻す' : 'ノートを広く表示'}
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
                if (window.confirm(`ノート「${node.title || '無題'}」を削除しますか？`)) {
                  onDeleteNode();
                }
              }}
              title="このノートを削除"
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

        {/* Insert helper bar (shown in write / split modes) */}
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
              <span>コード</span>
            </button>
            <button
              type="button"
              onClick={handleInsertAlignedMath}
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <Sigma className="h-3 w-3" />
              <span>aligned</span>
            </button>
            <button
              type="button"
              onClick={handleInsertTheoremBox}
              title="定義・定理の引用枠を挿入"
              className="border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              定義/定理
            </button>
            <button
              type="button"
              onClick={handleInsertProofTemplate}
              title="証明テンプレート（仮定→数式→■）を挿入"
              className="border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              証明枠
            </button>
            <button
              type="button"
              onClick={handleInsertReference}
              title="参考文献リンク行を挿入"
              className="border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              文献
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleAddImageFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
            >
              <ImagePlus className="h-3 w-3" />
              <span>画像</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDiagramStudio(true)}
              title="Mermaid / SVG でプログラマブルに図形を作成して挿入"
              className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 text-[#2B4C7E] transition hover:border-[#2B4C7E] cursor-pointer"
            >
              <Shapes className="h-3 w-3" />
              <span>図形作成</span>
            </button>
            {onPromoteFormulaToClaim && (
              <button
                type="button"
                onClick={handlePromoteFormula}
                title="選択中の数式（未選択ならノート内の最初の数式）を親主張の代表数式へ反映"
                className="inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2 py-0.5 text-[#2C5E47] transition hover:border-[#2C5E47] cursor-pointer"
              >
                <Sigma className="h-3 w-3" />
                <span>代表数式へ反映</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col">
        {mode === 'write' && (
          <div className="flex min-h-0 flex-1 flex-col bg-[#FAF9F6]">
            <SmartMarkdownTextarea
              textareaRefExternal={textareaRef}
              value={node.content}
              onChange={(next) => onUpdateNode({ content: next })}
              macros={macros}
              settings={editorSettings}
              onPasteImageFile={(file) => void handleAddImageFiles([file])}
              style={{ fontSize: `${(13 * zoomPercent) / 100}px` }}
              placeholder="Markdown / LaTeX / 長文コードブロックを記述（画像は貼り付けや「画像・図」から無制限に追加可）..."
              className="px-4 py-4 leading-relaxed sm:px-6 sm:py-5"
            />
            {nodeImages.length > 0 && (
              <div className="max-h-56 overflow-y-auto border-t border-[#E6E2D8] bg-white px-4 py-3 sm:px-6">
                <p className="mb-2 text-[10px] text-[#8F8A80]">
                  添付画像・図 ({nodeImages.length})
                </p>
                <ImageGallery
                  images={nodeImages}
                  editable
                  onUpdateCaption={(id, caption) =>
                    onUpdateNode({
                      images: nodeImages.map((img) =>
                        img.id === id ? { ...img, caption } : img
                      ),
                    })
                  }
                  onDelete={(id) =>
                    onUpdateNode({
                      images: nodeImages.filter((img) => img.id !== id),
                    })
                  }
                />
              </div>
            )}
          </div>
        )}

        {mode === 'read' && (
          <div className="flex-1 overflow-y-auto bg-white px-5 py-5 sm:px-7 sm:py-6">
            {node.content.trim() || nodeImages.length > 0 ? (
              <div style={{ zoom: `${zoomPercent}%` }} className="space-y-5">
                {node.content.trim() && (
                  <MarkdownPreview markdown={node.content} macros={macros} />
                )}
                <ImageGallery images={nodeImages} />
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
            <div className="flex h-1/2 min-h-0 flex-col border-b border-[#E6E2D8] bg-[#FAF9F6]">
              <SmartMarkdownTextarea
                textareaRefExternal={textareaRef}
                value={node.content}
                onChange={(next) => onUpdateNode({ content: next })}
                macros={macros}
                settings={editorSettings}
                onPasteImageFile={(file) => void handleAddImageFiles([file])}
                style={{ fontSize: `${(12.5 * zoomPercent) / 100}px` }}
                placeholder="Markdown + LaTeX + コード..."
                className="px-4 py-3 leading-relaxed sm:px-6 sm:py-4"
              />
            </div>
            <div className="h-1/2 overflow-y-auto bg-white px-5 py-4 sm:px-6 sm:py-5">
              {node.content.trim() || nodeImages.length > 0 ? (
                <div style={{ zoom: `${zoomPercent}%` }} className="space-y-4">
                  {node.content.trim() && (
                    <MarkdownPreview markdown={node.content} macros={macros} />
                  )}
                  <ImageGallery
                    images={nodeImages}
                    editable
                    onUpdateCaption={(id, caption) =>
                      onUpdateNode({
                        images: nodeImages.map((img) =>
                          img.id === id ? { ...img, caption } : img
                        ),
                      })
                    }
                    onDelete={(id) =>
                      onUpdateNode({
                        images: nodeImages.filter((img) => img.id !== id),
                      })
                    }
                  />
                </div>
              ) : (
                <p className="text-xs text-[#9E9990]">プレビュー</p>
              )}
            </div>
          </div>
        )}
      </div>
      {showDiagramStudio && (
        <DiagramStudioModal
          targetMode="note"
          onInsertMarkdownBlock={(block) => {
            if (mode === 'read') setMode('split');
            insertAtCursor(block);
          }}
          onInsertSvgImage={(attachment) => {
            onUpdateNode({
              images: [...(node.images ?? []), attachment],
            });
          }}
          onClose={() => setShowDiagramStudio(false)}
        />
      )}
    </aside>
  );
}
