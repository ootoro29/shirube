'use client';

import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { EditorSettings } from '@/lib/editorSettings';
import { diagnoseMarkdownAndLatex } from '@/lib/editorDiagnostics';
import {
  getLatexCompletions,
  type LatexCompletionItem,
} from '@/lib/latexCompletions';

export interface WikilinkCandidate {
  title: string;
  subtitle?: string;
}

export interface CitationCandidate {
  citeKey: string;
  title: string;
  subtitle?: string;
}

interface SmartMarkdownTextareaProps {
  value: string;
  onChange: (next: string) => void;
  macros: Record<string, string>;
  settings: EditorSettings;
  diagnosticMode?: 'markdown' | 'formula';
  wikilinkCandidates?: WikilinkCandidate[];
  citationCandidates?: CitationCandidate[];
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  rows?: number;
  autoFocus?: boolean;
  onBlur?: () => void;
  onEscape?: () => void;
  onPasteImageFile?: (file: File) => void;
  textareaRefExternal?: React.RefObject<HTMLTextAreaElement | null>;
}

function getWikilinkTriggerAtCursor(
  value: string,
  cursorPos: number
): { start: number; query: string } | null {
  const before = value.slice(0, cursorPos);
  const match = before.match(/\[\[([^\]\n|]*)$/);
  if (!match) return null;
  const start = cursorPos - match[0].length;
  return { start, query: match[1] };
}

function getCitationTriggerAtCursor(
  value: string,
  cursorPos: number
): { start: number; query: string } | null {
  const before = value.slice(0, cursorPos);
  const match = before.match(/\[@([^\s\]\n]*)$/);
  if (!match) return null;
  const start = cursorPos - match[0].length;
  return { start, query: match[1] };
}

function getLatexTriggerAtCursor(
  value: string,
  cursorPos: number
): { start: number; prefix: string } | null {
  const before = value.slice(0, cursorPos);
  const match = before.match(/(\\[a-zA-Z{]*)$/);
  if (!match) return null;
  const prefix = match[1];
  // Avoid triggering right after escaped backslash "\\"
  const start = cursorPos - prefix.length;
  if (start > 0 && value[start - 1] === '\\') return null;
  return { start, prefix };
}

export default function SmartMarkdownTextarea({
  value,
  onChange,
  macros,
  settings,
  diagnosticMode = 'markdown',
  wikilinkCandidates,
  citationCandidates,
  placeholder,
  className = '',
  style,
  rows,
  autoFocus,
  onBlur,
  onEscape,
  onPasteImageFile,
  textareaRefExternal,
}: SmartMarkdownTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const taRef = textareaRefExternal ?? internalRef;

  const [completionTrigger, setCompletionTrigger] = useState<{
    kind: 'latex' | 'wikilink' | 'citation';
    start: number;
    end: number;
    prefix: string;
  } | null>(null);
  const [selectedCompletionIdx, setSelectedCompletionIdx] = useState(0);

  const completions = useMemo<LatexCompletionItem[]>(() => {
    if (!completionTrigger) return [];
    if (completionTrigger.kind === 'citation') {
      if (!citationCandidates || citationCandidates.length === 0) return [];
      const q = completionTrigger.prefix.trim().toLowerCase();
      return citationCandidates
        .filter(
          (c) =>
            !q ||
            c.citeKey.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q)
        )
        .slice(0, 12)
        .map((c) => ({
          command: `@${c.citeKey}`,
          insertText: `[@${c.citeKey}]`,
          description: c.title,
        }));
    }
    if (completionTrigger.kind === 'wikilink') {
      if (!wikilinkCandidates || wikilinkCandidates.length === 0) return [];
      const q = completionTrigger.prefix.trim().toLowerCase();
      return wikilinkCandidates
        .filter((c) => !q || c.title.toLowerCase().includes(q))
        .slice(0, 12)
        .map((c) => ({
          command: c.title,
          insertText: `[[${c.title}]]`,
          description: c.subtitle ?? 'ノート',
        }));
    }
    if (!settings.latexAutocomplete) return [];
    return getLatexCompletions(completionTrigger.prefix, macros);
  }, [
    settings.latexAutocomplete,
    completionTrigger,
    macros,
    wikilinkCandidates,
    citationCandidates,
  ]);

  const diagnostics = useMemo(() => {
    if (!settings.showLintErrors) return [];
    return diagnoseMarkdownAndLatex(value, macros, diagnosticMode);
  }, [settings.showLintErrors, value, macros, diagnosticMode]);

  const refreshCompletion = (nextValue: string, cursorPos: number) => {
    // 1. Check Pandoc/Obsidian [@citeKey] trigger
    if (citationCandidates && citationCandidates.length > 0) {
      const citeTrig = getCitationTriggerAtCursor(nextValue, cursorPos);
      if (citeTrig) {
        setCompletionTrigger({
          kind: 'citation',
          start: citeTrig.start,
          end: cursorPos,
          prefix: citeTrig.query,
        });
        setSelectedCompletionIdx(0);
        return;
      }
    }
    // 2. Check Obsidian [[Wikilink]] trigger
    if (wikilinkCandidates && wikilinkCandidates.length > 0) {
      const wikiTrig = getWikilinkTriggerAtCursor(nextValue, cursorPos);
      if (wikiTrig) {
        setCompletionTrigger({
          kind: 'wikilink',
          start: wikiTrig.start,
          end: cursorPos,
          prefix: wikiTrig.query,
        });
        setSelectedCompletionIdx(0);
        return;
      }
    }
    // 2. Check LaTeX \command trigger
    if (!settings.latexAutocomplete) {
      setCompletionTrigger(null);
      return;
    }
    const trig = getLatexTriggerAtCursor(nextValue, cursorPos);
    if (trig) {
      setCompletionTrigger({
        kind: 'latex',
        start: trig.start,
        end: cursorPos,
        prefix: trig.prefix,
      });
      setSelectedCompletionIdx(0);
    } else {
      setCompletionTrigger(null);
    }
  };

  const applyCompletion = (item: LatexCompletionItem) => {
    if (!completionTrigger) return;
    const before = value.slice(0, completionTrigger.start);
    const after = value.slice(completionTrigger.end);
    const next = `${before}${item.insertText}${after}`;
    onChange(next);
    setCompletionTrigger(null);
    const targetCursor =
      completionTrigger.start + item.insertText.length + (item.cursorOffset ?? 0);
    requestAnimationFrame(() => {
      const el = taRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(targetCursor, targetCursor);
      }
    });
  };

  const wrapSelection = (
    el: HTMLTextAreaElement,
    prefix: string,
    suffix: string,
    defaultInner: string
  ) => {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    const inner = selected || defaultInner;
    const next = `${value.slice(0, start)}${prefix}${inner}${suffix}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const selStart = start + prefix.length;
      const selEnd = selStart + inner.length;
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;

    // 1. LaTeX autocomplete navigation
    if (completions.length > 0 && completionTrigger) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCompletionIdx((i) => (i + 1) % completions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCompletionIdx(
          (i) => (i - 1 + completions.length) % completions.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const item = completions[selectedCompletionIdx] ?? completions[0];
        if (item) applyCompletion(item);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setCompletionTrigger(null);
        return;
      }
    }

    if (e.key === 'Escape' && onEscape) {
      onEscape();
      return;
    }

    // 2. Markdown formatting shortcuts
    if (settings.mdShortcuts && (e.metaKey || e.ctrlKey)) {
      const key = e.key.toLowerCase();
      if (!e.shiftKey && key === 'b') {
        e.preventDefault();
        wrapSelection(el, '**', '**', '太字');
        return;
      }
      if (!e.shiftKey && key === 'i') {
        e.preventDefault();
        wrapSelection(el, '*', '*', '斜体');
        return;
      }
      if (!e.shiftKey && key === 'e') {
        e.preventDefault();
        wrapSelection(el, '`', '`', 'code');
        return;
      }
      if (!e.shiftKey && key === 'k') {
        e.preventDefault();
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const selected = value.slice(start, end) || 'リンクテキスト';
        const inserted = `[${selected}](https://)`;
        const next = `${value.slice(0, start)}${inserted}${value.slice(end)}`;
        onChange(next);
        requestAnimationFrame(() => {
          el.focus();
          const urlStart = start + selected.length + 3;
          el.setSelectionRange(urlStart, urlStart + 8);
        });
        return;
      }
      if (e.shiftKey && key === 's') {
        e.preventDefault();
        wrapSelection(el, '~~', '~~', '取り消し');
        return;
      }
      if (e.shiftKey && key === 'q') {
        e.preventDefault();
        const start = el.selectionStart;
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const next = `${value.slice(0, lineStart)}> ${value.slice(lineStart)}`;
        onChange(next);
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(start + 2, start + 2);
        });
        return;
      }
    }

    // 3. List & newline assistance
    if (settings.listAndNewlineAssist) {
      // Tab / Shift+Tab indent
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = el.selectionStart;
        const end = el.selectionEnd;
        if (e.shiftKey) {
          const lineStart = value.lastIndexOf('\n', start - 1) + 1;
          if (value.slice(lineStart, lineStart + 2) === '  ') {
            const next = `${value.slice(0, lineStart)}${value.slice(lineStart + 2)}`;
            onChange(next);
            requestAnimationFrame(() => {
              el.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
            });
          }
        } else {
          const next = `${value.slice(0, start)}  ${value.slice(end)}`;
          onChange(next);
          requestAnimationFrame(() => {
            el.setSelectionRange(start + 2, start + 2);
          });
        }
        return;
      }

      // Shift+Enter: Markdown hard line break ("  \n")
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const next = `${value.slice(0, start)}  \n${value.slice(end)}`;
        onChange(next);
        requestAnimationFrame(() => {
          el.setSelectionRange(start + 3, start + 3);
        });
        return;
      }

      // Enter: auto-continue bullet / numbered list / blockquote
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        const curVal = el.value;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        if (start === end) {
          const lineStart = curVal.lastIndexOf('\n', start - 1) + 1;
          const currentLine = curVal.slice(lineStart, start);

          // Empty list item -> exit list cleanly
          const emptyListMatch = currentLine.match(/^(\s*)(?:[-*+]|\d+\.|>)\s*$/);
          if (emptyListMatch) {
            e.preventDefault();
            e.stopPropagation();
            const next = `${curVal.slice(0, lineStart)}\n${curVal.slice(end)}`;
            onChange(next);
            requestAnimationFrame(() => {
              el.setSelectionRange(lineStart + 1, lineStart + 1);
            });
            return;
          }

          // Unordered list continuation
          const ulMatch = currentLine.match(/^(\s*)([-*+])\s+/);
          if (ulMatch) {
            e.preventDefault();
            e.stopPropagation();
            const insert = `\n${ulMatch[1]}${ulMatch[2]} `;
            const next = `${curVal.slice(0, start)}${insert}${curVal.slice(end)}`;
            onChange(next);
            requestAnimationFrame(() => {
              el.setSelectionRange(start + insert.length, start + insert.length);
            });
            return;
          }

          // Ordered list continuation (auto-increment)
          const olMatch = currentLine.match(/^(\s*)(\d+)\.\s+/);
          if (olMatch) {
            e.preventDefault();
            e.stopPropagation();
            const nextNum = Number(olMatch[2]) + 1;
            const insert = `\n${olMatch[1]}${nextNum}. `;
            const next = `${curVal.slice(0, start)}${insert}${curVal.slice(end)}`;
            onChange(next);
            requestAnimationFrame(() => {
              el.setSelectionRange(start + insert.length, start + insert.length);
            });
            return;
          }

          // Blockquote continuation
          const quoteMatch = currentLine.match(/^(\s*>\s*)/);
          if (quoteMatch) {
            e.preventDefault();
            e.stopPropagation();
            const insert = `\n${quoteMatch[1]}`;
            const next = `${curVal.slice(0, start)}${insert}${curVal.slice(end)}`;
            onChange(next);
            requestAnimationFrame(() => {
              el.setSelectionRange(start + insert.length, start + insert.length);
            });
            return;
          }
        }
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onPasteImageFile) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        onPasteImageFile(file);
      }
    }
  };

  const syncScroll = () => {
    if (mirrorRef.current && taRef.current) {
      mirrorRef.current.scrollTop = taRef.current.scrollTop;
      mirrorRef.current.scrollLeft = taRef.current.scrollLeft;
    }
  };

  const newlineLines = useMemo(() => value.split('\n'), [value]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1">
        {/* Optional newline visualization mirror overlay */}
        {settings.showNewlines && (
          <div
            ref={mirrorRef}
            aria-hidden="true"
            style={style}
            className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words font-mono text-transparent ${className}`}
          >
            {newlineLines.map((line, idx) => {
              const isHardBreak = line.endsWith('  ');
              const isLast = idx === newlineLines.length - 1;
              return (
                <React.Fragment key={idx}>
                  <span>{isHardBreak ? line.slice(0, -2) : line}</span>
                  {isHardBreak && (
                    <span className="text-[#2B4C7E]/65">··</span>
                  )}
                  {!isLast && (
                    <>
                      <span className="text-[#B5B0A6] select-none">↵</span>
                      {'\n'}
                    </>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        <textarea
          ref={taRef}
          value={value}
          rows={rows}
          autoFocus={autoFocus}
          spellCheck={false}
          style={style}
          placeholder={placeholder}
          onBlur={onBlur}
          onScroll={syncScroll}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal);
            refreshCompletion(nextVal, e.target.selectionStart);
          }}
          onClick={(e) => refreshCompletion(value, e.currentTarget.selectionStart)}
          className={`relative z-10 w-full flex-1 resize-none bg-transparent font-mono text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none ${className}`}
        />

        {/* LaTeX / Wikilink Autocomplete Popup */}
        {completions.length > 0 && completionTrigger && (
          <div
            role="listbox"
            aria-label={
              completionTrigger.kind === 'citation'
                ? '文献引用補完候補'
                : completionTrigger.kind === 'wikilink'
                  ? 'ノートリンク補完候補'
                  : 'LaTeX 補完候補'
            }
            className="absolute bottom-3 left-4 z-30 max-h-52 w-72 overflow-y-auto border border-[#CFC9BC] bg-white shadow-lg"
          >
            <div className="border-b border-[#F0EDE6] bg-[#FAF9F6] px-2.5 py-1 text-[10px] text-[#8F8A80]">
              {completionTrigger.kind === 'citation'
                ? '文献引用補完 [@...]（↑↓ 選択 / Enter・Tab 確定）'
                : completionTrigger.kind === 'wikilink'
                  ? 'リンク補完 [[...]]（↑↓ 選択 / Enter・Tab 確定）'
                  : 'LaTeX 補完（↑↓ 選択 / Enter・Tab 確定）'}
            </div>
            <ul>
              {completions.map((item, idx) => (
                <li key={item.command}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyCompletion(item);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                      idx === selectedCompletionIdx
                        ? 'bg-[#2B4C7E] text-white'
                        : 'text-[#1B1A18] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <span className="font-mono font-medium">{item.command}</span>
                    <span
                      className={`truncate text-[10px] ${
                        idx === selectedCompletionIdx
                          ? 'text-white/80'
                          : 'text-[#8F8A80]'
                      }`}
                    >
                      {item.description}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Optional MD & LaTeX Real-time Diagnostics Bar */}
      {settings.showLintErrors && diagnostics.length > 0 && (
        <div
          aria-label="構文エラー診断"
          className="max-h-28 shrink-0 overflow-y-auto border-t border-[#9B2C2C]/25 bg-[#FDF2F2] px-4 py-2 text-[11px] text-[#9B2C2C]"
        >
          <ul className="space-y-1">
            {diagnostics.map((d, idx) => (
              <li key={`${d.line}-${idx}`} className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span className="font-mono shrink-0">
                  L{d.line} [{d.source === 'latex' ? 'LaTeX' : 'MD'}]
                </span>
                <span className="break-all">{d.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
