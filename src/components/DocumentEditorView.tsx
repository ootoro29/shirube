'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookMarked,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileText,
  Folder,
  FolderPlus,
  GitBranch,
  GripVertical,
  History,
  ImagePlus,
  Minus,
  MoreHorizontal,
  Package,
  Plus,
  Presentation,
  Printer,
  Redo2,
  Search,
  Shapes,
  Share2,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type {
  ClaimItem,
  DeckItem,
  DeckSection,
  NodeItem,
  PaperReference,
  ShirubeDocument,
} from '@/types/shirube';
import type { CloudAccountState } from '@/lib/cloudAccount';
import {
  DEFAULT_EDITOR_SETTINGS,
  formatKey,
  loadEditorSettings,
  saveEditorSettings,
  type EditorSettings,
} from '@/lib/editorSettings';
import type { ShirubeFeatureConfig } from '@/lib/features';
import { createImageAttachmentFromFile } from '@/lib/imageUtils';
import {
  writeDocumentToDirectoryHandle,
  type FsDirectoryHandleLike,
} from '@/lib/fsSync';
import {
  exportDocumentToFolderZip,
  exportDocumentToShirubePackage,
} from '@/lib/documentCodec';
import {
  buildObsidianOpenUri,
  exportDocumentToObsidianZip,
  loadSavedObsidianVaultName,
} from '@/lib/obsidian';
import {
  collectWikilinkTargets,
  findBacklinksForNode,
  resolveWikilinkTarget,
  type WikilinkTarget,
} from '@/lib/wikilinks';
import { renderFormulaToHtml, renderInlineMathText } from '@/lib/markdown';
import {
  cloneDeckWithFreshIds,
  countClaimChildren,
  findDirectNodeInDeck,
  makeId,
  resolveDeckTrail,
  updateDeckById,
} from '@/lib/tree';
import { buildPaperReadingNote } from '@/lib/citations';
import {
  buildStudyAssistPrompt,
  convertMarkdownMemoToSections,
  type StudyAssistAction,
} from '@/lib/scratchpadStructurer';
import {
  buildStructureSpecInterventionPrompt,
  formatStructureSpec,
  parseStructureSpec,
  renderStructureSpecToDeckSections,
  type StructureLanguageMode,
} from '@/lib/structureLanguage';
import AgentBridgeModal, { type LiveSyncState } from './AgentBridgeModal';
import AgentChatPopup from './AgentChatPopup';
import AttachDeckModal from './AttachDeckModal';
import CitationsModal from './CitationsModal';
import CodeBlockView from './CodeBlockView';
import DiagramStudioModal from './DiagramStudioModal';
import EditorSettingsModal from './EditorSettingsModal';
import EvidencePanel from './EvidencePanel';
import GroupNodesModal from './GroupNodesModal';
import ImageGallery from './ImageGallery';
import MacroModal from './MacroModal';
import MarkdownPreview from './MarkdownPreview';
import PaperReaderPane, { type ReferencePdfTarget } from './PaperReaderPane';
import { useLocale } from './LocaleProvider';
import PrintPreviewModal from './PrintPreviewModal';
import QuickSearchModal from './QuickSearchModal';
import ShareModal from './ShareModal';
import type { SearchHit } from '@/lib/search';
import ShirubeLogo from './ShirubeLogo';
import SlideViewerModal from './SlideViewerModal';
import SmartMarkdownTextarea from './SmartMarkdownTextarea';
import TreeVisualizerModal from './TreeVisualizerModal';

const ZOOM_STEPS = [75, 85, 90, 100, 110, 120, 130, 140, 150];
const ZOOM_STORAGE_KEY = 'shirube-editor-zoom';

const SNIPPET_LANGUAGES = [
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

interface DocumentEditorViewProps {
  document: ShirubeDocument;
  allDocuments: ShirubeDocument[];
  initialFocusMode?: 'normal' | 'scratchpad';
  initialReferencePdf?: ReferencePdfTarget | null;
  saveState: 'saved' | 'saving';
  featureConfig: ShirubeFeatureConfig;
  account: CloudAccountState;
  linkedDirHandle: FsDirectoryHandleLike | null;
  rememberedDirName: string | null;
  liveSync: LiveSyncState;
  onLinkDirectory: (
    dirHandle: FsDirectoryHandleLike,
    options?: { enableLiveSync?: boolean; loadedDoc?: ShirubeDocument }
  ) => Promise<void>;
  onUnlinkDirectory: () => void;
  onReconnectRememberedDir: () => Promise<boolean>;
  onForgetRememberedDir: () => Promise<void>;
  onToggleLiveSync: (enabled: boolean) => void;
  onPushNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onOpenExternalSync: () => void;
  onOpenPlanModal: () => void;
  onChangeDocument: (updater: (prev: ShirubeDocument) => ShirubeDocument) => void;
  onExtractSubDeck: (
    subDeck: DeckItem,
    macros: Record<string, string>
  ) => Promise<ShirubeDocument>;
  onOpenDocument: (doc: ShirubeDocument) => void;
  onGoHome: () => void;
}

/**
 * Colab-style divider between sections that reveals an inline "+ セクションを挿入" action on hover.
 */
function SectionInsertDivider({
  onInsert,
  alwaysVisible = false,
}: {
  onInsert: () => void;
  alwaysVisible?: boolean;
}) {
  return (
    <div className="group/ins relative my-3 flex h-6 items-center justify-center">
      <div
        className={`h-px w-full transition ${
          alwaysVisible
            ? 'border-t border-dashed border-[#CFC9BC]'
            : 'bg-transparent group-hover/ins:bg-[#CFC9BC]'
        }`}
      />
      <button
        type="button"
        onClick={onInsert}
        className={`absolute inline-flex items-center gap-1 border border-[#CFC9BC] bg-white px-2.5 py-0.5 text-[11px] text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer ${
          alwaysVisible
            ? 'opacity-100'
            : 'opacity-0 group-hover/ins:opacity-100 focus:opacity-100'
        }`}
      >
        <Plus className="h-3 w-3" />
        セクションを挿入
      </button>
    </div>
  );
}

interface ClaimRowProps {
  sectionId: string;
  allSections: Array<{ id: string; heading: string }>;
  claim: ClaimItem;
  index: number;
  total: number;
  selectedNodeId: string | null;
  alwaysShowChildren: boolean;
  macros: Record<string, string>;
  editorSettings: EditorSettings;
  onUpdate: (patch: Partial<ClaimItem>) => void;
  onInsertAfter: () => void;
  onMove: (dir: -1 | 1) => void;
  onMoveToSection: (targetSectionId: string) => void;
  onDragStartClaim: () => void;
  onDropOnClaim: () => void;
  onDelete: () => void;
  onOpenNode: (nodeId: string) => void;
  onOpenSubDeck: (deckId: string) => void;
  onAddChildNode: () => void;
  onAddChildDeck: () => void;
  onRequestAttachDeck: () => void;
  onRequestGroupNodes: () => void;
  onExtractChildDeck: (deck: DeckItem) => void;
  onDeleteChild: (childId: string) => void;
}

function ClaimRow({
  sectionId,
  allSections,
  claim,
  index,
  total,
  selectedNodeId,
  alwaysShowChildren,
  macros,
  editorSettings,
  onUpdate,
  onInsertAfter,
  onMove,
  onMoveToSection,
  onDragStartClaim,
  onDropOnClaim,
  onDelete,
  onOpenNode,
  onOpenSubDeck,
  onAddChildNode,
  onAddChildDeck,
  onRequestAttachDeck,
  onRequestGroupNodes,
  onExtractChildDeck,
  onDeleteChild,
}: ClaimRowProps) {
  const [editingSentence, setEditingSentence] = useState(
    () => claim.topicSentence.trim().length === 0
  );
  const [editingFormula, setEditingFormula] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [editingBullets, setEditingBullets] = useState(false);
  const [showDiagramStudio, setShowDiagramStudio] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pinnedTray, setPinnedTray] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const claimImageInputRef = useRef<HTMLInputElement | null>(null);
  const sentenceRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editingSentence && sentenceRef.current) {
      const el = sentenceRef.current;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [editingSentence, claim.topicSentence]);

  const renderedSentence = useMemo(
    () => renderInlineMathText(claim.topicSentence, macros),
    [claim.topicSentence, macros]
  );

  const renderedFormula = useMemo(
    () => renderFormulaToHtml(claim.keyFormula, macros),
    [claim.keyFormula, macros]
  );

  const childCounts = useMemo(() => countClaimChildren(claim), [claim]);
  const hasSelectedNode = claim.children.some(
    (c) => c.kind === 'node' && c.id === selectedNodeId
  );

  const showChildrenTray = hovered || pinnedTray || hasSelectedNode;

  const summaryLabel = (() => {
    if (childCounts.total === 0) return 'ノートなし';
    const parts: string[] = [];
    if (childCounts.decks > 0) parts.push(`構成 ${childCounts.decks}`);
    if (childCounts.nodes > 0) parts.push(`ノート ${childCounts.nodes}`);
    return parts.join(' · ');
  })();

  const handleOpenCodeEditor = () => {
    if (!claim.keyCode) {
      onUpdate({ keyCode: { language: 'python', code: '' } });
    }
    setEditingCode(true);
  };

  const handleCloseCodeEditor = () => {
    setEditingCode(false);
    if (claim.keyCode && !claim.keyCode.code.trim()) {
      onUpdate({ keyCode: undefined });
    }
  };

  const handleOpenBulletsEditor = () => {
    if (!claim.keyBullets) {
      onUpdate({ keyBullets: '- ' });
    }
    setEditingBullets(true);
  };

  const handleCloseBulletsEditor = () => {
    setEditingBullets(false);
    if (claim.keyBullets && !claim.keyBullets.replace(/[-*+\s]/g, '').trim()) {
      onUpdate({ keyBullets: undefined });
    }
  };

  const handleAddClaimImages = async (files: FileList | File[]) => {
    const imgs = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imgs.length === 0) return;
    const added = await Promise.all(imgs.map(createImageAttachmentFromFile));
    onUpdate({ images: [...(claim.images ?? []), ...added] });
  };

  const claimImages = claim.images ?? [];

  return (
    <div
      draggable={!editingSentence && !editingFormula && !editingCode && !editingBullets}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `${sectionId}:${claim.id}`);
        onDragStartClaim();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onDropOnClaim();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group relative border-l-2 py-4 pl-5 pr-3 transition ${
        dragOver
          ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 ring-1 ring-[#2B4C7E]/40'
          : hasSelectedNode
            ? 'border-[#2B4C7E] bg-[#FAF9F6]'
            : 'border-transparent hover:border-[#CFC9BC] hover:bg-[#FCFBF9]'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {/* Topic Sentence — single-click immediate editing + auto-resizing textarea */}
          {editingSentence ? (
            <textarea
              ref={sentenceRef}
              rows={1}
              autoFocus
              value={claim.topicSentence}
              onChange={(e) => onUpdate({ topicSentence: e.target.value })}
              onBlur={() => {
                if (claim.topicSentence.trim()) setEditingSentence(false);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  if (claim.topicSentence.trim()) setEditingSentence(false);
                  onInsertAfter();
                } else if (e.key === 'Enter' && !e.shiftKey && claim.topicSentence.trim()) {
                  e.preventDefault();
                  setEditingSentence(false);
                } else if (e.key === 'Escape' && claim.topicSentence.trim()) {
                  e.preventDefault();
                  setEditingSentence(false);
                }
              }}
              placeholder={`見出し・要点を入力（$...$ で数式可 · ${formatKey({ mod: true, key: 'Enter' }, editorSettings.keyDisplayStyle)} で次の項目を追加）`}
              className="font-editorial w-full resize-none overflow-hidden border-b border-[#2B4C7E] bg-transparent pb-0.5 text-[16px] leading-relaxed text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none"
            />
          ) : (
            <div
              onClick={() => setEditingSentence(true)}
              title="クリックして編集"
              className="font-editorial cursor-text text-[16px] leading-relaxed text-[#1B1A18]"
              dangerouslySetInnerHTML={{
                __html:
                  renderedSentence ||
                  '<span class="text-[#9E9990]">（クリックして入力）</span>',
              }}
            />
          )}

          {/* Optional Key Formula (click to edit, auto-commit on focus-out) */}
          {editingFormula ? (
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setEditingFormula(false);
                }
              }}
              className="mt-2.5 border border-[#CFC9BC] bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#F0EDE6] bg-[#FAF9F6] px-2.5 py-1 text-[10px] text-[#8F8A80]">
                <span>見出し数式（LaTeX、$$不要 ・ \ で補完 ・ 外クリックで確定）</span>
                <button
                  type="button"
                  onClick={() => setEditingFormula(false)}
                  className="text-[#1B1A18] hover:underline cursor-pointer"
                >
                  完了
                </button>
              </div>
              <SmartMarkdownTextarea
                autoFocus
                rows={2}
                value={claim.keyFormula}
                onChange={(next) => onUpdate({ keyFormula: next })}
                macros={macros}
                settings={editorSettings}
                diagnosticMode="formula"
                onEscape={() => setEditingFormula(false)}
                placeholder="例: P^\top A P = \Lambda"
                className="px-2.5 py-1.5 text-xs leading-relaxed"
              />
            </div>
          ) : renderedFormula ? (
            <div
              onClick={() => setEditingFormula(true)}
              title="クリックして数式を編集"
              className="shirube-formula mt-2 cursor-text text-[#2C2A27]"
              dangerouslySetInnerHTML={{ __html: renderedFormula }}
            />
          ) : null}

          {/* Optional Short Code Block on Deck (auto-commit on focus-out) */}
          {editingCode && claim.keyCode ? (
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  handleCloseCodeEditor();
                }
              }}
              className="mt-2.5 border border-[#CFC9BC] bg-[#FAF9F6] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <select
                    value={claim.keyCode.language}
                    onChange={(e) =>
                      onUpdate({
                        keyCode: { ...claim.keyCode!, language: e.target.value },
                      })
                    }
                    className="border border-[#CFC9BC] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#1B1A18] focus:outline-none"
                  >
                    {SNIPPET_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-[#8F8A80]">
                    短いスニペット向け（長文コードはノートに記述）
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate({ keyCode: undefined });
                      setEditingCode(false);
                    }}
                    className="text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
                  >
                    削除
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseCodeEditor}
                    className="border border-[#1B1A18] bg-[#1B1A18] px-2 py-0.5 text-[#FAF9F6] cursor-pointer"
                  >
                    完了
                  </button>
                </div>
              </div>
              <textarea
                autoFocus
                rows={4}
                value={claim.keyCode.code}
                onChange={(e) =>
                  onUpdate({
                    keyCode: { ...claim.keyCode!, code: e.target.value },
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const val = claim.keyCode!.code;
                    onUpdate({
                      keyCode: {
                        ...claim.keyCode!,
                        code: `${val.slice(0, start)}  ${val.slice(end)}`,
                      },
                    });
                    requestAnimationFrame(() => {
                      el.setSelectionRange(start + 2, start + 2);
                    });
                  } else if (e.key === 'Escape') {
                    handleCloseCodeEditor();
                  }
                }}
                spellCheck={false}
                placeholder="短いコードスニペット..."
                className="w-full resize-y border border-[#E6E2D8] bg-white p-2 font-mono text-xs leading-relaxed text-[#1B1A18] focus:border-[#2B4C7E] focus:outline-none"
              />
            </div>
          ) : claim.keyCode && claim.keyCode.code.trim() ? (
            <div className="mt-2.5">
              <CodeBlockView
                snippet={claim.keyCode}
                onClick={() => setEditingCode(true)}
                className="cursor-text"
              />
            </div>
          ) : null}

          {/* Optional Bullets Group (1 block per topic sentence, auto-commit on focus-out) */}
          {editingBullets ? (
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  handleCloseBulletsEditor();
                }
              }}
              className="mt-2.5 border border-[#CFC9BC] bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#F0EDE6] bg-[#FAF9F6] px-2.5 py-1 text-[10px] text-[#8F8A80]">
                <span>箇条書きのまとまり（Enter で自動継続・Markdown / LaTeX 対応）</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate({ keyBullets: undefined });
                      setEditingBullets(false);
                    }}
                    className="text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
                  >
                    削除
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseBulletsEditor}
                    className="border border-[#1B1A18] bg-[#1B1A18] px-2 py-0.5 text-[#FAF9F6] cursor-pointer"
                  >
                    完了
                  </button>
                </div>
              </div>
              <SmartMarkdownTextarea
                autoFocus
                rows={4}
                value={claim.keyBullets ?? ''}
                onChange={(next) => onUpdate({ keyBullets: next })}
                macros={macros}
                settings={editorSettings}
                onEscape={handleCloseBulletsEditor}
                placeholder="- 要点 1&#10;- 要点 2"
                className="px-2.5 py-2 text-xs leading-relaxed"
              />
            </div>
          ) : claim.keyBullets && claim.keyBullets.trim() ? (
            <div
              onClick={() => setEditingBullets(true)}
              title="クリックして箇条書きを編集"
              className="mt-2 cursor-text text-sm"
            >
              <MarkdownPreview markdown={claim.keyBullets} macros={macros} />
            </div>
          ) : null}

          {/* Attached Images / Diagrams (unlimited count on claim) */}
          {claimImages.length > 0 && (
            <div className="mt-2.5">
              <ImageGallery
                images={claimImages}
                editable
                onUpdateCaption={(id, caption) =>
                  onUpdate({
                    images: claimImages.map((img) =>
                      img.id === id ? { ...img, caption } : img
                    ),
                  })
                }
                onDelete={(id) =>
                  onUpdate({
                    images: claimImages.filter((img) => img.id !== id),
                  })
                }
              />
            </div>
          )}

          {/* Quiet Child Count Indicator & Inline Controls */}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8F8A80]">
            <button
              type="button"
              onClick={() => setPinnedTray((v) => !v)}
              title="クリックして子一覧を開閉"
              className={`inline-flex items-center gap-1.5 transition cursor-pointer ${
                pinnedTray
                  ? 'font-medium text-[#2B4C7E]'
                  : childCounts.total > 0
                  ? 'text-[#5C5850] hover:text-[#1B1A18]'
                  : 'text-[#A6A198] hover:text-[#1B1A18]'
              }`}
            >
              {childCounts.total > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#2B4C7E]/70" />
              )}
              <span>{summaryLabel}</span>
            </button>

            <button
              type="button"
              onClick={onAddChildNode}
              title="この主張に新しいノートを即追加して開く"
              className="inline-flex items-center gap-0.5 font-medium text-[#2B4C7E] opacity-80 transition sm:opacity-0 sm:group-hover:opacity-100 hover:underline cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              <span>ノート</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ needsReview: !claim.needsReview })}
              title={claim.needsReview ? '要復習マークを外す' : '復習マークをつける'}
              className={`inline-flex items-center gap-0.5 transition cursor-pointer ${
                claim.needsReview
                  ? 'bg-[#B7791F]/15 px-1.5 py-0.2 font-medium text-[#8A5A12]'
                  : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#8A5A12]'
              }`}
            >
              <Bookmark className="h-3 w-3" />
              <span>{claim.needsReview ? '要復習' : '復習'}</span>
            </button>

            <button
              type="button"
              onClick={() => setEditingSentence(true)}
              className="opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#1B1A18] cursor-pointer"
            >
              文を編集
            </button>

            <button
              type="button"
              onClick={() => setEditingFormula(true)}
              className="opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#1B1A18] cursor-pointer"
            >
              {claim.keyFormula.trim() ? '数式を編集' : '+ 数式'}
            </button>

            <button
              type="button"
              onClick={handleOpenCodeEditor}
              className="opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#1B1A18] cursor-pointer"
            >
              {claim.keyCode?.code.trim() ? 'コードを編集' : '+ コード'}
            </button>

            <button
              type="button"
              onClick={handleOpenBulletsEditor}
              className="opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#1B1A18] cursor-pointer"
            >
              {claim.keyBullets?.trim() ? '箇条書きを編集' : '+ 箇条書き'}
            </button>

            <input
              ref={claimImageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleAddClaimImages(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => claimImageInputRef.current?.click()}
              className="inline-flex items-center gap-0.5 opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#1B1A18] cursor-pointer"
            >
              <ImagePlus className="h-3 w-3" />
              <span>画像</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDiagramStudio(true)}
              title="Mermaid / SVG でプログラマブルに図形を作成して添付"
              className="inline-flex items-center gap-0.5 opacity-70 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#2B4C7E] cursor-pointer"
            >
              <Shapes className="h-3 w-3" />
              <span>図形作成</span>
            </button>
          </div>

          {showDiagramStudio && (
            <DiagramStudioModal
              targetMode="claim"
              onInsertSvgImage={(attachment) =>
                onUpdate({
                  images: [...claimImages, attachment],
                })
              }
              onClose={() => setShowDiagramStudio(false)}
            />
          )}

          {/* Compact Always-Visible Child Pills (when "子ノート常時表示" toggle is ON and tray is closed) */}
          {alwaysShowChildren && !showChildrenTray && claim.children.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {claim.children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => {
                    if (child.kind === 'node') {
                      onOpenNode(child.id);
                    } else {
                      onOpenSubDeck(child.id);
                    }
                  }}
                  className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] transition cursor-pointer ${
                    child.kind === 'node' && selectedNodeId === child.id
                      ? 'border-[#2B4C7E] bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                      : 'border-[#E6E2D8] bg-[#FAF9F6] text-[#5C5850] hover:border-[#2B4C7E] hover:text-[#2B4C7E]'
                  }`}
                >
                  {child.kind === 'deck' ? (
                    <Folder className="h-3 w-3 text-[#2B4C7E]" />
                  ) : (
                    <FileText className="h-3 w-3 text-[#8F8A80]" />
                  )}
                  <span className="max-w-[200px] truncate">
                    {child.title || (child.kind === 'deck' ? '無題の構成' : '無題のノート')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Hover-Revealed Children Tray (Nodes & Sub-Decks) */}
          {showChildrenTray && (
            <div className="mt-2.5 border-t border-[#ECE8DF] pt-2.5">
              {claim.children.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {claim.children.map((child) => {
                    const isActiveNode =
                      child.kind === 'node' && child.id === selectedNodeId;
                    return (
                      <li
                        key={child.id}
                        className="group/child flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            child.kind === 'node'
                              ? onOpenNode(child.id)
                              : onOpenSubDeck(child.id)
                          }
                          className={`flex min-w-0 flex-1 items-center gap-2 px-2 py-1 -ml-2 text-left text-xs transition cursor-pointer ${
                            isActiveNode
                              ? 'bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                              : 'text-[#3A3732] hover:bg-[#F0EDE6] hover:text-[#1B1A18]'
                          }`}
                        >
                          {child.kind === 'deck' ? (
                            <Folder className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[#6E6A63]" />
                          )}
                          <span className="truncate">
                            {child.title ||
                              (child.kind === 'deck' ? '無題の構成' : '無題のノート')}
                          </span>
                          {child.kind === 'node' && (
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                child.status === 'verified'
                                  ? 'bg-[#2C5E47]'
                                  : 'bg-[#B07D36]'
                              }`}
                              title={child.status === 'verified' ? '検証済' : '下書き'}
                            />
                          )}
                          {child.kind === 'deck' && (
                            <ChevronRight className="ml-auto h-3 w-3 shrink-0 text-[#8F8A80]" />
                          )}
                        </button>
                        {child.kind === 'deck' && (
                          <button
                            type="button"
                            onClick={() => onExtractChildDeck(child)}
                            title="独立した別文書として切り出す"
                            className="p-1 text-[#9E9990] opacity-0 transition group-hover/child:opacity-100 hover:text-[#2B4C7E] cursor-pointer"
                          >
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `${child.kind === 'deck' ? '構成' : 'ノート'}「${child.title || '無題'}」を削除しますか？`
                              )
                            ) {
                              onDeleteChild(child.id);
                            }
                          }}
                          title="削除"
                          className="p-1 text-[#9E9990] opacity-0 transition group-hover/child:opacity-100 hover:text-[#9B2C2C] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E6A63]">
                <button
                  type="button"
                  onClick={onAddChildNode}
                  className="inline-flex items-center gap-1 transition hover:text-[#1B1A18] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  ノートを追加
                </button>
                <button
                  type="button"
                  onClick={onAddChildDeck}
                  className="inline-flex items-center gap-1 transition hover:text-[#2B4C7E] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  構成を追加
                </button>
                <button
                  type="button"
                  onClick={onRequestAttachDeck}
                  className="inline-flex items-center gap-1 transition hover:text-[#2B4C7E] cursor-pointer"
                >
                  <Folder className="h-3 w-3" />
                  別ファイルを子構成に
                </button>
                {childCounts.nodes > 0 && (
                  <button
                    type="button"
                    onClick={onRequestGroupNodes}
                    className="inline-flex items-center gap-1 text-[#2B4C7E] transition hover:underline cursor-pointer"
                  >
                    <FolderPlus className="h-3 w-3" />
                    ノートを構成にまとめる
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Drag Handle, Cross-Section Move, Reorder & Delete Claim */}
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
          <span
            title="ドラッグして別の位置・別セクションへ移動"
            className="cursor-grab p-1 text-[#A6A198] hover:text-[#1B1A18]"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
          {allSections.length > 1 && (
            <select
              value={sectionId}
              onChange={(e) => {
                if (e.target.value !== sectionId) {
                  onMoveToSection(e.target.value);
                }
              }}
              aria-label="別のセクションへ移動"
              title="別のセクションへ移動"
              className="max-w-[90px] truncate border border-[#E6E2D8] bg-white px-1 py-0.5 text-[10px] text-[#5C5850] focus:border-[#1B1A18] focus:outline-none cursor-pointer"
            >
              {allSections.map((s, sIdx) => (
                <option key={s.id} value={s.id}>
                  {String(sIdx + 1).padStart(2, '0')} {s.heading || '無題'}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title="上へ移動"
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            title="下へ移動"
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="この主張を削除"
            className="p-1 text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DocumentEditorView({
  document,
  allDocuments,
  initialFocusMode = 'normal',
  initialReferencePdf = null,
  saveState,
  featureConfig,
  account,
  linkedDirHandle,
  rememberedDirName,
  liveSync,
  onLinkDirectory,
  onUnlinkDirectory,
  onReconnectRememberedDir,
  onForgetRememberedDir,
  onToggleLiveSync,
  onPushNow,
  onPullNow,
  onOpenExternalSync,
  onOpenPlanModal,
  onChangeDocument,
  onExtractSubDeck,
  onOpenDocument,
  onGoHome,
}: DocumentEditorViewProps) {
  const [deckPath, setDeckPath] = useState<string[]>([document.root.id]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showTreeDrawer, setShowTreeDrawer] = useState(false);
  const [showMacroModal, setShowMacroModal] = useState(false);
  const [showSlideViewer, setShowSlideViewer] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [focusMode, setFocusMode] = useState<'normal' | 'note' | 'scratchpad'>(
    initialFocusMode
  );
  const [showScratchpadAiMenu, setShowScratchpadAiMenu] = useState(false);
  const [showNoteAiMenu, setShowNoteAiMenu] = useState(false);
  const [showConversionHistory, setShowConversionHistory] = useState(false);
  const [scratchpadHasSelection, setScratchpadHasSelection] = useState(false);
  const { locale, setLocale, t } = useLocale();
  const [scratchpadPreviewTab, setScratchpadPreviewTab] = useState<'markdown' | 'structure' | 'spec'>('markdown');
  const [scratchpadReaderPane, setScratchpadReaderPane] = useState<'write' | 'preview'>('write');
  const [structureLangMode, setStructureLangMode] = useState<StructureLanguageMode>('auto');
  const [customSpecDraft, setCustomSpecDraft] = useState<string | null>(null);
  const [customSpecError, setCustomSpecError] = useState<string | null>(null);
  const conversionUndoSnapshotsRef = useRef<Record<string, ShirubeDocument>>({});
  const [showNoteSidebar, setShowNoteSidebar] = useState(true);
  const [noteSidebarQuery, setNoteSidebarQuery] = useState('');
  const [alwaysShowChildren, setAlwaysShowChildren] = useState(false);
  const [agentInitialDraft, setAgentInitialDraft] = useState<string | null>(null);
  const [showAgentChat, setShowAgentChat] = useState(false);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [showCitationsModal, setShowCitationsModal] = useState(false);
  const [highlightCiteKey, setHighlightCiteKey] = useState<string | null>(null);
  const [referencePdf, setReferencePdf] = useState<ReferencePdfTarget | null>(
    initialReferencePdf
  );
  const [undoStack, setUndoStack] = useState<ShirubeDocument[]>([]);
  const [redoStack, setRedoStack] = useState<ShirubeDocument[]>([]);
  const lastUndoAtRef = useRef<number>(0);
  const dragClaimRef = useRef<{ sectionId: string; claimId: string } | null>(null);
  const deckScrollRef = useRef<HTMLElement | null>(null);
  const scrollTopByDeckRef = useRef<Record<string, number>>({});
  const scratchpadTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scratchpadPreviewRef = useRef<HTMLDivElement | null>(null);
  const scratchpadScrollLockRef = useRef<'editor' | 'preview' | null>(null);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(
    DEFAULT_EDITOR_SETTINGS
  );
  const [attachTarget, setAttachTarget] = useState<{
    sectionId: string;
    claimId: string;
  } | null>(null);
  const [groupTarget, setGroupTarget] = useState<{
    sectionId: string;
    claimId: string;
  } | null>(null);
  const [extractedDoc, setExtractedDoc] = useState<ShirubeDocument | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isWide, setIsWide] = useState(true);
  const [nodeExpanded, setNodeExpanded] = useState(false);
  /** Split percentage allocated to the Deck pane (horizontal on wide, vertical on narrow/half-screen) */
  const [splitPercent, setSplitPercent] = useState(54);
  const [zoomPercent, setZoomPercent] = useState(100);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const lastPullNotifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      liveSync.lastDirection === 'pull' &&
      liveSync.lastSyncAt &&
      liveSync.lastSyncAt !== lastPullNotifiedRef.current
    ) {
      lastPullNotifiedRef.current = liveSync.lastSyncAt;
      setToast('エージェントの編集を自動反映しました');
      const t = setTimeout(() => {
        setToast((curr) =>
          curr === 'エージェントの編集を自動反映しました' ? null : curr
        );
      }, 2800);
      return () => clearTimeout(t);
    }
  }, [liveSync.lastDirection, liveSync.lastSyncAt]);

  useEffect(() => {
    setEditorSettings(loadEditorSettings());
    try {
      const saved = Number(window.localStorage.getItem(ZOOM_STORAGE_KEY));
      if (ZOOM_STEPS.includes(saved)) {
        setZoomPercent(saved);
      }
      setAlwaysShowChildren(
        window.localStorage.getItem('shirube-always-show-children') === '1'
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleAlwaysShowChildren = () => {
    setAlwaysShowChildren((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('shirube-always-show-children', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleUpdateEditorSettings = (next: EditorSettings) => {
    setEditorSettings(next);
    saveEditorSettings(next);
  };

  const updateZoom = (next: number) => {
    setZoomPercent(next);
    try {
      window.localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const stepZoom = (dir: -1 | 1) => {
    setZoomPercent((curr) => {
      const idx = ZOOM_STEPS.indexOf(curr);
      const baseIdx = idx === -1 ? ZOOM_STEPS.indexOf(100) : idx;
      const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, baseIdx + dir))];
      try {
        window.localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const handleStartResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      const ratio = isWide
        ? ((ev.clientX - rect.left) / rect.width) * 100
        : ((ev.clientY - rect.top) / rect.height) * 100;
      const clamped = Math.min(72, Math.max(28, ratio));
      setSplitPercent(clamped);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const trail = useMemo(
    () => resolveDeckTrail(document.root, deckPath),
    [document.root, deckPath]
  );
  const currentDeck = trail[trail.length - 1];

  const activeNodeContext = useMemo(
    () =>
      selectedNodeId ? findDirectNodeInDeck(currentDeck, selectedNodeId) : null,
    [currentDeck, selectedNodeId]
  );

  // All direct notes in the current deck (for Note-only focus switcher)
  const currentDeckNotes = useMemo(() => {
    const list: Array<{
      sectionId: string;
      sectionHeading: string;
      claimId: string;
      node: NodeItem;
    }> = [];
    for (const sec of currentDeck.sections) {
      for (const claim of sec.claims) {
        for (const ch of claim.children) {
          if (ch.kind === 'node') {
            list.push({
              sectionId: sec.id,
              sectionHeading: sec.heading || '無題セクション',
              claimId: claim.id,
              node: ch,
            });
          }
        }
      }
    }
    return list;
  }, [currentDeck]);

  // All notes across the entire document (including nested sub-Decks) for the Note Explorer Sidebar
  const allDocumentNotes = useMemo(() => {
    const list: Array<{
      deckId: string;
      deckTitle: string;
      deckPath: string[];
      sectionHeading: string;
      node: NodeItem;
    }> = [];
    const walk = (deck: DeckItem, path: string[]) => {
      const deckTitle = deck.title.trim() || '無題の構成';
      for (const sec of deck.sections) {
        const sectionHeading = sec.heading.trim() || '無題のセクション';
        for (const claim of sec.claims) {
          for (const ch of claim.children) {
            if (ch.kind === 'node') {
              list.push({
                deckId: deck.id,
                deckTitle,
                deckPath: path,
                sectionHeading,
                node: ch,
              });
            } else {
              walk(ch, [...path, ch.id]);
            }
          }
        }
      }
    };
    walk(document.root, [document.root.id]);
    return list;
  }, [document.root]);

  const filteredDocumentNotes = useMemo(() => {
    const q = noteSidebarQuery.trim().toLowerCase();
    if (!q) return allDocumentNotes;
    return allDocumentNotes.filter(
      (item) =>
        item.node.title.toLowerCase().includes(q) ||
        item.sectionHeading.toLowerCase().includes(q) ||
        item.deckTitle.toLowerCase().includes(q)
    );
  }, [allDocumentNotes, noteSidebarQuery]);

  // Direct notes list formatted for EvidencePanel note-to-note navigation
  const deckNoteLinks = useMemo(
    () =>
      currentDeckNotes.map((n) => ({
        id: n.node.id,
        title: n.node.title,
        sectionHeading: n.sectionHeading,
      })),
    [currentDeckNotes]
  );

  // All navigable Decks & Notes across the whole document for [[Wikilink]] autocomplete & click-to-jump
  const allWikilinkTargets = useMemo(
    () => collectWikilinkTargets(document.root),
    [document.root]
  );

  const wikilinkCandidates = useMemo(
    () =>
      allWikilinkTargets.map((t) => ({
        title: t.title,
        subtitle: t.kind === 'deck' ? '構成' : t.sectionHeading ?? 'ノート',
      })),
    [allWikilinkTargets]
  );

  const citationCandidates = useMemo(
    () =>
      (document.references ?? []).map((r) => ({
        citeKey: r.citeKey,
        title: r.title,
        subtitle: r.year || r.venue,
      })),
    [document.references]
  );

  const handleOpenCitation = (citeKey: string) => {
    setHighlightCiteKey(citeKey);
    setShowCitationsModal(true);
  };

  const handleUpdateReferences = (nextRefs: PaperReference[]) => {
    onChangeDocument((prev) => ({
      ...prev,
      references: nextRefs,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleCreatePaperReadingNote = (ref: PaperReference) => {
    const built = buildPaperReadingNote(ref);
    const targetSec = currentDeck.sections[0];
    const targetClaim = targetSec?.claims[0];
    if (!targetSec || !targetClaim) return;

    const newNode: NodeItem = {
      kind: 'node',
      id: makeId('node'),
      title: built.title,
      status: 'draft',
      content: built.content,
      extraFrontmatter: built.extraFrontmatter,
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === targetSec.id
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === targetClaim.id
                  ? { ...c, children: [...c.children, newNode] }
                  : c
              ),
            }
          : s
      ),
    }));
    setSelectedNodeId(newNode.id);
    notify(`精読ノート「${newNode.title}」を作成しました`);
  };

  const handleOpenPdfSideBySide = (
    title: string,
    url: string,
    options?: { isObjectUrl?: boolean; arxivId?: string; file?: File }
  ) => {
    if (referencePdf?.isObjectUrl && referencePdf.url !== url) {
      URL.revokeObjectURL(referencePdf.url);
    }
    setReferencePdf({
      title,
      url,
      isObjectUrl: options?.isObjectUrl,
      arxivId: options?.arxivId,
      file: options?.file,
    });
  };

  const handleAppendSnippetToMemo = (snippet: string, noticeMsg?: string) => {
    if (!snippet.trim()) {
      if (noticeMsg) notify(noticeMsg);
      return;
    }
    const current = (document.scratchpad ?? '').trimEnd();
    const next = current ? `${current}\n\n${snippet.trim()}` : snippet.trim();
    updateScratchpad(next);
    if (focusMode !== 'scratchpad') {
      setFocusMode('scratchpad');
    }
    setScratchpadReaderPane('write');
    if (noticeMsg) notify(noticeMsg);
  };

  const insertIntoScratchpadAtCursor = (template: string) => {
    const current = document.scratchpad ?? '';
    const el = scratchpadTextareaRef.current;
    if (el) {
      const start = el.selectionStart ?? current.length;
      const end = el.selectionEnd ?? current.length;
      const next = `${current.slice(0, start)}${template}${current.slice(end)}`;
      updateScratchpad(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + template.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      updateScratchpad(current ? `${current}\n${template}` : template);
    }
  };

  const liveScratchpadStructure = useMemo(
    () =>
      convertMarkdownMemoToSections(document.scratchpad ?? '', {
        defaultSectionHeading: currentDeck.title || 'メモからの構成',
        languageMode: structureLangMode,
      }),
    [document.scratchpad, currentDeck.title, structureLangMode]
  );

  const generatedSpecJson = useMemo(
    () => formatStructureSpec(liveScratchpadStructure.spec),
    [liveScratchpadStructure.spec]
  );

  const handleCloseReferencePdf = () => {
    if (referencePdf?.isObjectUrl) {
      URL.revokeObjectURL(referencePdf.url);
    }
    setReferencePdf(null);
  };

  const activeNodeBacklinks = useMemo(() => {
    if (!activeNodeContext) return [];
    return findBacklinksForNode(
      document.root,
      activeNodeContext.node.id,
      activeNodeContext.node.title
    );
  }, [document.root, activeNodeContext]);

  const jumpToWikilinkTarget = (target: WikilinkTarget) => {
    saveCurrentDeckScroll();
    setDeckPath(target.deckPath);
    if (target.kind === 'node' && target.nodeId) {
      setSelectedNodeId(target.nodeId);
      if (focusMode === 'scratchpad') {
        setFocusMode('normal');
      }
      notify(`ノート「${target.title}」へ移動しました`);
    } else {
      setSelectedNodeId(null);
      setFocusMode('normal');
      notify(`構成「${target.title}」へ移動しました`);
    }
  };

  const handleWikilinkClick = (targetName: string) => {
    const hit = resolveWikilinkTarget(targetName, allWikilinkTargets);
    if (hit) {
      jumpToWikilinkTarget(hit);
      return;
    }
    // External note not inside this Shirube document -> launch Obsidian via URI
    const vaultName = loadSavedObsidianVaultName();
    const uri = buildObsidianOpenUri(vaultName, targetName);
    const a = window.document.createElement('a');
    a.href = uri;
    a.style.display = 'none';
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    notify(
      vaultName
        ? `Obsidian (${vaultName}) で「${targetName}」を開きます`
        : `Obsidian で「${targetName}」を開きます（Vault名は「フォルダ同期・共有 → Obsidian」で設定可）`
    );
  };

  // Bidirectional proportional scroll sync for the Scratchpad split view
  useEffect(() => {
    if (focusMode !== 'scratchpad') return;
    const editor = scratchpadTextareaRef.current;
    const preview = scratchpadPreviewRef.current;
    if (!editor || !preview) return;

    let unlockTimer: number | null = null;
    const scheduleUnlock = () => {
      if (unlockTimer !== null) window.clearTimeout(unlockTimer);
      unlockTimer = window.setTimeout(() => {
        scratchpadScrollLockRef.current = null;
      }, 70);
    };

    const onEditorScroll = () => {
      if (scratchpadScrollLockRef.current === 'preview') return;
      scratchpadScrollLockRef.current = 'editor';
      const maxEditor = editor.scrollHeight - editor.clientHeight;
      const maxPreview = preview.scrollHeight - preview.clientHeight;
      if (maxEditor > 0 && maxPreview > 0) {
        preview.scrollTop = (editor.scrollTop / maxEditor) * maxPreview;
      }
      scheduleUnlock();
    };

    const onPreviewScroll = () => {
      if (scratchpadScrollLockRef.current === 'editor') return;
      scratchpadScrollLockRef.current = 'preview';
      const maxEditor = editor.scrollHeight - editor.clientHeight;
      const maxPreview = preview.scrollHeight - preview.clientHeight;
      if (maxEditor > 0 && maxPreview > 0) {
        editor.scrollTop = (preview.scrollTop / maxPreview) * maxEditor;
      }
      scheduleUnlock();
    };

    editor.addEventListener('scroll', onEditorScroll, { passive: true });
    preview.addEventListener('scroll', onPreviewScroll, { passive: true });
    return () => {
      editor.removeEventListener('scroll', onEditorScroll);
      preview.removeEventListener('scroll', onPreviewScroll);
      if (unlockTimer !== null) window.clearTimeout(unlockTimer);
      scratchpadScrollLockRef.current = null;
    };
  }, [focusMode]);

  // Restore saved scroll position whenever returning to a Deck or switching back from focus mode
  useEffect(() => {
    if (focusMode !== 'normal') return;
    const targetTop = scrollTopByDeckRef.current[currentDeck.id] ?? 0;
    const raf = requestAnimationFrame(() => {
      if (deckScrollRef.current) {
        deckScrollRef.current.scrollTop = targetTop;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [currentDeck.id, focusMode]);

  const saveCurrentDeckScroll = () => {
    if (deckScrollRef.current) {
      scrollTopByDeckRef.current[currentDeck.id] = deckScrollRef.current.scrollTop;
    }
  };

  const navigateDeckPath = (nextPath: string[], nextNodeId: string | null = null) => {
    saveCurrentDeckScroll();
    setDeckPath(nextPath);
    setSelectedNodeId(nextNodeId);
    setNodeExpanded(false);
    setFocusMode('normal');
  };

  const enterNoteFocusMode = () => {
    saveCurrentDeckScroll();
    if (!selectedNodeId) {
      if (currentDeckNotes.length > 0) {
        setSelectedNodeId(currentDeckNotes[0].node.id);
      } else if (allDocumentNotes.length > 0) {
        setDeckPath(allDocumentNotes[0].deckPath);
        setSelectedNodeId(allDocumentNotes[0].node.id);
      }
    }
    setFocusMode('note');
  };

  const enterScratchpadFocusMode = () => {
    saveCurrentDeckScroll();
    setFocusMode('scratchpad');
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const handleUndo = React.useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-39), structuredClone(document)]);
      onChangeDocument(() => target);
      notify('直前の操作を元に戻しました');
      return prev.slice(0, -1);
    });
  }, [document, onChangeDocument]);

  const handleRedo = React.useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-39), structuredClone(document)]);
      onChangeDocument(() => target);
      notify('操作をやり直しました');
      return prev.slice(0, -1);
    });
  }, [document, onChangeDocument]);

  const keyStyle = editorSettings.keyDisplayStyle;
  const fk = (combo: { mod?: boolean; alt?: boolean; shift?: boolean; key: string }) =>
    formatKey(combo, keyStyle);

  // Keyboard shortcuts:
  // - Ctrl+K / ⌘K (Quick Search), Ctrl+S / ⌘S (Save), Ctrl+Z/Y / ⌘Z/⌘⇧Z (Undo/Redo), Ctrl+/-/0 (Zoom)
  // - Alt+← (Back to parent deck / back to 全体), Alt+1/2/3 (全体/ノート/メモ帳), Alt+↑/↓ (Prev/Next note), Alt+S (Slides)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSlideViewer) return; // SlideViewerModal owns its own keyboard shortcuts
      const key = e.key.toLowerCase();
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA';

      // Alt-based navigation shortcuts (Windows: Alt+..., Mac: ⌥...)
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (focusMode !== 'normal') {
            setFocusMode('normal');
          } else if (trail.length > 1) {
            navigateDeckPath(trail.slice(0, -1).map((t) => t.id));
          }
          return;
        }
        if (e.key === '1') {
          e.preventDefault();
          setFocusMode('normal');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          enterNoteFocusMode();
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          enterScratchpadFocusMode();
          return;
        }
        if (key === 's') {
          e.preventDefault();
          setShowSlideViewer(true);
          return;
        }
        if (key === 't') {
          e.preventDefault();
          setShowTreeDrawer((v) => !v);
          return;
        }
        if (
          (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
          currentDeckNotes.length > 1 &&
          selectedNodeId
        ) {
          e.preventDefault();
          const idx = currentDeckNotes.findIndex((n) => n.node.id === selectedNodeId);
          if (idx !== -1) {
            const nextIdx =
              e.key === 'ArrowUp'
                ? Math.max(0, idx - 1)
                : Math.min(currentDeckNotes.length - 1, idx + 1);
            if (nextIdx !== idx) {
              setSelectedNodeId(currentDeckNotes[nextIdx].node.id);
            }
          }
          return;
        }
      }

      if (!(e.metaKey || e.ctrlKey)) return;

      if (key === 'k') {
        e.preventDefault();
        setShowQuickSearch((v) => !v);
      } else if (key === 'z' && !isTextInput) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (key === 'y' && !isTextInput) {
        e.preventDefault();
        handleRedo();
      } else if (key === 's') {
        e.preventDefault();
        if (linkedDirHandle) {
          void writeDocumentToDirectoryHandle(linkedDirHandle, document)
            .then(({ fileCount }) => {
              notify(`フォルダ「${linkedDirHandle.name}」へ上書き保存しました (${fileCount} ファイル)`);
            })
            .catch(() => {
              notify('ローカルフォルダへの保存に失敗しました');
            });
        } else {
          notify('IndexedDB に自動保存されています');
        }
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        stepZoom(1);
      } else if (e.key === '-') {
        e.preventDefault();
        stepZoom(-1);
      } else if (e.key === '0') {
        e.preventDefault();
        updateZoom(100);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showSlideViewer,
    focusMode,
    trail,
    currentDeckNotes,
    selectedNodeId,
    linkedDirHandle,
    document,
    handleUndo,
    handleRedo,
  ]);

  const mutateCurrentDeck = (updater: (d: DeckItem) => DeckItem) => {
    const now = Date.now();
    if (now - lastUndoAtRef.current > 700) {
      lastUndoAtRef.current = now;
      setUndoStack((prev) => [...prev.slice(-39), structuredClone(document)]);
      setRedoStack([]);
    }
    onChangeDocument((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      root: updateDeckById(prev.root, currentDeck.id, updater),
    }));
  };

  const insertClaimAfter = (sectionId: string, afterIndex: number) => {
    const newClaim: ClaimItem = {
      id: makeId('claim'),
      topicSentence: '',
      keyFormula: '',
      children: [],
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) => {
        if (s.id !== sectionId) return s;
        const next = [...s.claims];
        next.splice(afterIndex + 1, 0, newClaim);
        return { ...s, claims: next };
      }),
    }));
  };

  const toggleClaimReviewInDeck = (targetDeckId: string, claimId: string) => {
    onChangeDocument((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      root: updateDeckById(prev.root, targetDeckId, (d) => ({
        ...d,
        sections: d.sections.map((s) => ({
          ...s,
          claims: s.claims.map((c) =>
            c.id === claimId ? { ...c, needsReview: !c.needsReview } : c
          ),
        })),
      })),
    }));
  };

  const handleSelectSearchHit = (hit: SearchHit) => {
    setDeckPath(hit.deckPath);
    if (hit.nodeId) {
      setSelectedNodeId(hit.nodeId);
    } else {
      setSelectedNodeId(null);
    }
  };

  const moveClaimToPosition = (
    fromSectionId: string,
    claimId: string,
    toSectionId: string,
    toIndex?: number
  ) => {
    mutateCurrentDeck((d) => {
      let movingClaim: ClaimItem | null = null;
      const without = d.sections.map((s) => {
        if (s.id !== fromSectionId) return s;
        const found = s.claims.find((c) => c.id === claimId);
        if (found) movingClaim = found;
        return { ...s, claims: s.claims.filter((c) => c.id !== claimId) };
      });
      if (!movingClaim) return d;
      const picked: ClaimItem = movingClaim;
      return {
        ...d,
        sections: without.map((s) => {
          if (s.id !== toSectionId) return s;
          const next = [...s.claims];
          if (typeof toIndex === 'number' && toIndex >= 0 && toIndex <= next.length) {
            next.splice(toIndex, 0, picked);
          } else {
            next.push(picked);
          }
          return { ...s, claims: next };
        }),
      };
    });
  };

  const updateScratchpad = (nextText: string) => {
    onChangeDocument((prev) => ({
      ...prev,
      scratchpad: nextText,
      updatedAt: new Date().toISOString(),
    }));
  };

  const promoteScratchpadToClaims = () => {
    const raw = (document.scratchpad ?? '').trim();
    if (!raw) return;
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•]\s+/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const targetSec = currentDeck.sections[currentDeck.sections.length - 1];
    if (!targetSec) return;

    const newClaims: ClaimItem[] = lines.map((line) => ({
      id: makeId('claim'),
      topicSentence: line,
      keyFormula: '',
      children: [],
    }));
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === targetSec.id ? { ...s, claims: [...s.claims, ...newClaims] } : s
      ),
    }));
    updateScratchpad('');
    notify(`${newClaims.length} 件の仮メモを主張として追加しました`);
  };

  const promoteScratchpadToNote = () => {
    const raw = (document.scratchpad ?? '').trim();
    if (!raw) return;
    const targetSec = currentDeck.sections[currentDeck.sections.length - 1];
    const targetClaim = targetSec?.claims[targetSec.claims.length - 1];
    if (!targetSec || !targetClaim) return;

    const firstLine = raw.split(/\r?\n/).find((l) => l.trim())?.replace(/^#+\s*/, '').trim() || '仮メモからのノート';
    const newNode: NodeItem = {
      kind: 'node',
      id: makeId('node'),
      title: firstLine.slice(0, 40),
      status: 'draft',
      content: raw,
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === targetSec.id
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === targetClaim.id
                  ? { ...c, children: [...c.children, newNode] }
                  : c
              ),
            }
          : s
      ),
    }));
    updateScratchpad('');
    setSelectedNodeId(newNode.id);
    notify(`仮メモをノート「${newNode.title}」として保存しました`);
  };

  const getScratchpadTargetRange = (): {
    scope: 'selection' | 'full';
    start: number;
    end: number;
    text: string;
  } => {
    const full = document.scratchpad ?? '';
    const el = scratchpadTextareaRef.current;
    if (el && el.selectionEnd > el.selectionStart) {
      const slice = full.slice(el.selectionStart, el.selectionEnd);
      if (slice.trim()) {
        return {
          scope: 'selection',
          start: el.selectionStart,
          end: el.selectionEnd,
          text: slice,
        };
      }
    }
    return { scope: 'full', start: 0, end: full.length, text: full };
  };

  const syncScratchpadSelectionFlag = () => {
    const el = scratchpadTextareaRef.current;
    const hasSel = Boolean(
      el &&
        el.selectionEnd > el.selectionStart &&
        (document.scratchpad ?? '').slice(el.selectionStart, el.selectionEnd).trim()
    );
    setScratchpadHasSelection(hasSel);
  };

  const handleMechanicalStructureScratchpad = () => {
    const range = getScratchpadTargetRange();
    if (!range.text.trim()) return;

    const { sections: newSections, stats } = convertMarkdownMemoToSections(
      range.text,
      {
        defaultSectionHeading: currentDeck.title || 'メモからの構成',
        languageMode: structureLangMode,
      }
    );
    if (newSections.length === 0) {
      notify('変換できる内容が見つかりませんでした');
      return;
    }

    const recordId = makeId('conv');
    const beforeSnapshot = structuredClone(document);
    conversionUndoSnapshotsRef.current[recordId] = beforeSnapshot;
    setUndoStack((prev) => [...prev.slice(-39), beforeSnapshot]);
    setRedoStack([]);

    const full = document.scratchpad ?? '';
    const remainingScratchpad =
      range.scope === 'selection'
        ? `${full.slice(0, range.start).trimEnd()}\n\n${full.slice(range.end).trimStart()}`.trim()
        : '';

    const isSingleBlankSection =
      currentDeck.sections.length === 1 &&
      !currentDeck.sections[0].heading.trim() &&
      currentDeck.sections[0].claims.length === 1 &&
      !currentDeck.sections[0].claims[0].topicSentence.trim() &&
      !currentDeck.sections[0].claims[0].keyFormula.trim() &&
      currentDeck.sections[0].claims[0].children.length === 0;

    const record = {
      id: recordId,
      timestamp: new Date().toISOString(),
      mode: 'mechanical' as const,
      scope: range.scope,
      sourcePreview: range.text.trim().slice(0, 80),
      addedSections: stats.sections,
      addedClaims: stats.claims,
      addedNotes: stats.notes,
    };

    onChangeDocument((prev) => ({
      ...prev,
      scratchpad: remainingScratchpad,
      scratchpadHistory: [record, ...(prev.scratchpadHistory ?? [])].slice(0, 20),
      updatedAt: new Date().toISOString(),
      root: updateDeckById(prev.root, currentDeck.id, (d) => ({
        ...d,
        sections: isSingleBlankSection
          ? newSections
          : [...d.sections, ...newSections],
      })),
    }));
    setScratchpadHasSelection(false);
    notify(
      `${range.scope === 'selection' ? '選択範囲' : 'メモ全文'}を構造化しました（+${stats.sections} セクション / ${stats.claims} 項目 / ${stats.notes} ノート）`
    );
  };

  const handleRevertConversionRecord = (recordId: string) => {
    const snap = conversionUndoSnapshotsRef.current[recordId];
    if (!snap) {
      notify('この変換履歴のスナップショットは現在セッション外のため復元できません');
      return;
    }
    onChangeDocument(() => ({
      ...snap,
      scratchpadHistory: (document.scratchpadHistory ?? []).map((r) =>
        r.id === recordId ? { ...r, reverted: true } : r
      ),
    }));
    setShowConversionHistory(false);
    notify('変換前の状態へ戻しました');
  };

  const handleApplyStructureSpecJson = () => {
    const rawJson = customSpecDraft ?? generatedSpecJson;
    const parsed = parseStructureSpec(rawJson);
    if (!parsed.ok) {
      setCustomSpecError(parsed.error);
      return;
    }
    setCustomSpecError(null);
    const { sections: newSections, stats } = renderStructureSpecToDeckSections(
      parsed.spec,
      { languageMode: structureLangMode }
    );
    if (newSections.length === 0) {
      setCustomSpecError('適用可能なセクションまたは項目が含まれていません。');
      return;
    }

    const recordId = makeId('conv');
    const beforeSnapshot = structuredClone(document);
    conversionUndoSnapshotsRef.current[recordId] = beforeSnapshot;
    setUndoStack((prev) => [...prev.slice(-39), beforeSnapshot]);
    setRedoStack([]);

    const isSingleBlankSection =
      currentDeck.sections.length === 1 &&
      !currentDeck.sections[0].heading.trim() &&
      currentDeck.sections[0].claims.length === 1 &&
      !currentDeck.sections[0].claims[0].topicSentence.trim() &&
      !currentDeck.sections[0].claims[0].keyFormula.trim() &&
      currentDeck.sections[0].claims[0].children.length === 0;

    const record = {
      id: recordId,
      timestamp: new Date().toISOString(),
      mode: 'mechanical' as const,
      scope: 'full' as const,
      sourcePreview: `[構造仕様 JSON] ${parsed.spec.sections.map((s) => s.heading).join(', ').slice(0, 65)}`,
      addedSections: stats.sections,
      addedClaims: stats.claims,
      addedNotes: stats.notes,
    };

    onChangeDocument((prev) => ({
      ...prev,
      scratchpadHistory: [record, ...(prev.scratchpadHistory ?? [])].slice(0, 20),
      updatedAt: new Date().toISOString(),
      root: updateDeckById(prev.root, currentDeck.id, (d) => ({
        ...d,
        sections: isSingleBlankSection
          ? newSections
          : [...d.sections, ...newSections],
      })),
    }));
    setCustomSpecDraft(null);
    setFocusMode('normal');
    notify(
      `構造仕様から ${stats.sections} 節・${stats.claims} 項目・${stats.notes} ノートを適用しました`
    );
  };

  const handleInterveneStructureSpecWithAi = (
    goal: 'refine-ja' | 'bilingual' | 'reorganize'
  ) => {
    const rawJson = customSpecDraft ?? generatedSpecJson;
    const parsed = parseStructureSpec(rawJson);
    const spec = parsed.ok ? parsed.spec : liveScratchpadStructure.spec;
    const prompt = buildStructureSpecInterventionPrompt({
      spec,
      goal,
      paperTitle: currentDeck.title || document.root.title,
    });
    setAgentInitialDraft(prompt);
    setShowAgentChat(true);
  };

  const triggerStudyAssist = (
    action: StudyAssistAction,
    surface: 'scratchpad' | 'note' | 'deck'
  ) => {
    setShowScratchpadAiMenu(false);
    setShowNoteAiMenu(false);
    setShowMoreMenu(false);

    if (surface === 'scratchpad') {
      const range = getScratchpadTargetRange();
      const prompt = buildStudyAssistPrompt({
        action,
        targetLabel:
          range.scope === 'selection'
            ? 'メモ帳の選択範囲'
            : 'メモ帳（scratchpad.md）',
        targetFileHint: 'scratchpad.md',
        excerpt: range.text,
      });
      setAgentInitialDraft(prompt);
      setShowAgentChat(true);
      return;
    }

    if (surface === 'note' && activeNodeContext) {
      const prompt = buildStudyAssistPrompt({
        action,
        targetLabel: `現在のノート「${activeNodeContext.node.title}」`,
        targetFileHint: `nodes/*.node.md（タイトル: ${activeNodeContext.node.title}）`,
        excerpt: activeNodeContext.node.content.slice(0, 1500),
      });
      setAgentInitialDraft(prompt);
      setShowAgentChat(true);
      return;
    }

    const prompt = buildStudyAssistPrompt({
      action,
      targetLabel: `現在の構成「${currentDeck.title || '無題の構成'}」全体`,
      targetFileHint: 'deck.md および紐づく nodes/*.node.md',
    });
    setAgentInitialDraft(prompt);
    setShowAgentChat(true);
  };

  const sendScratchpadToAgent = () => {
    const range = getScratchpadTargetRange();
    if (!range.text.trim()) return;
    setShowScratchpadAiMenu(false);
    setAgentInitialDraft(
      `以下のメモ（${range.scope === 'selection' ? '選択範囲' : '全文'}）の内容を、既存の構成を上書きせず追記する形で、現在の deck.md と nodes/*.node.md へ体系的に構造化してください:\n\n${range.text.trim()}`
    );
    setShowAgentChat(true);
  };

  // --- Deck & Section Mutations ---

  const updateDeckMeta = (patch: Partial<Pick<DeckItem, 'title' | 'subtitle'>>) => {
    mutateCurrentDeck((d) => ({ ...d, ...patch }));
  };

  const updateSectionHeading = (sectionId: string, heading: string) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId ? { ...s, heading } : s
      ),
    }));
  };

  const insertSectionAt = (index: number) => {
    const newSec: DeckSection = {
      id: makeId('sec'),
      heading: '',
      claims: [
        {
          id: makeId('claim'),
          topicSentence: '',
          keyFormula: '',
          children: [],
        },
      ],
    };
    mutateCurrentDeck((d) => {
      const next = [...d.sections];
      next.splice(index, 0, newSec);
      return { ...d, sections: next };
    });
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= currentDeck.sections.length) return;
    mutateCurrentDeck((d) => {
      const next = [...d.sections];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...d, sections: next };
    });
  };

  const deleteSection = (sectionId: string) => {
    if (currentDeck.sections.length <= 1) return;
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.filter((s) => s.id !== sectionId),
    }));
  };

  // --- Claim & Tree Child Mutations ---

  const addClaim = (sectionId: string) => {
    const newClaim: ClaimItem = {
      id: makeId('claim'),
      topicSentence: '',
      keyFormula: '',
      children: [],
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId ? { ...s, claims: [...s.claims, newClaim] } : s
      ),
    }));
  };

  const updateClaim = (
    sectionId: string,
    claimId: string,
    patch: Partial<ClaimItem>
  ) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === claimId ? { ...c, ...patch } : c
              ),
            }
          : s
      ),
    }));
  };

  const moveClaim = (sectionId: string, index: number, dir: -1 | 1) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) => {
        if (s.id !== sectionId) return s;
        const target = index + dir;
        if (target < 0 || target >= s.claims.length) return s;
        const nextClaims = [...s.claims];
        const [item] = nextClaims.splice(index, 1);
        nextClaims.splice(target, 0, item);
        return { ...s, claims: nextClaims };
      }),
    }));
  };

  const deleteClaim = (sectionId: string, claimId: string) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? { ...s, claims: s.claims.filter((c) => c.id !== claimId) }
          : s
      ),
    }));
  };

  const addChildNode = (sectionId: string, claimId: string) => {
    const newNode: NodeItem = {
      kind: 'node',
      id: makeId('node'),
      title: '新しいノート',
      status: 'draft',
      content: '',
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === claimId
                  ? { ...c, children: [...c.children, newNode] }
                  : c
              ),
            }
          : s
      ),
    }));
    setSelectedNodeId(newNode.id);
  };

  const addChildDeck = (sectionId: string, claimId: string) => {
    const newDeck: DeckItem = {
      kind: 'deck',
      id: makeId('deck'),
      title: '新しい構成',
      subtitle: '',
      sections: [
        {
          id: makeId('sec'),
          heading: '',
          claims: [
            {
              id: makeId('claim'),
              topicSentence: '',
              keyFormula: '',
              children: [],
            },
          ],
        },
      ],
    };
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === claimId
                  ? { ...c, children: [...c.children, newDeck] }
                  : c
              ),
            }
          : s
      ),
    }));
    setDeckPath([...trail.map((t) => t.id), newDeck.id]);
    setSelectedNodeId(null);
  };

  const updateChildNode = (
    sectionId: string,
    claimId: string,
    nodeId: string,
    patch: Partial<NodeItem>
  ) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === claimId
                  ? {
                      ...c,
                      children: c.children.map((ch) =>
                        ch.kind === 'node' && ch.id === nodeId
                          ? { ...ch, ...patch }
                          : ch
                      ),
                    }
                  : c
              ),
            }
          : s
      ),
    }));
  };

  const deleteChild = (sectionId: string, claimId: string, childId: string) => {
    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) =>
                c.id === claimId
                  ? {
                      ...c,
                      children: c.children.filter((ch) => ch.id !== childId),
                    }
                  : c
              ),
            }
          : s
      ),
    }));
    if (selectedNodeId === childId) {
      setSelectedNodeId(null);
    }
  };

  const attachExternalDeck = (
    sectionId: string,
    claimId: string,
    sourceDeck: DeckItem,
    sourceMacros: Record<string, string>
  ) => {
    const cloned = cloneDeckWithFreshIds(sourceDeck);
    onChangeDocument((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      macros: { ...sourceMacros, ...prev.macros },
      root: updateDeckById(prev.root, currentDeck.id, (d) => ({
        ...d,
        sections: d.sections.map((s) =>
          s.id === sectionId
            ? {
                ...s,
                claims: s.claims.map((c) =>
                  c.id === claimId
                    ? { ...c, children: [...c.children, cloned] }
                    : c
                ),
              }
            : s
        ),
      })),
    }));
    notify(`「${cloned.title || '無題の構成'}」を子構成として取り込みました`);
  };

  const groupNodesIntoSubDeck = (
    sectionId: string,
    claimId: string,
    title: string,
    selectedNodeIds: string[]
  ) => {
    const sec = currentDeck.sections.find((s) => s.id === sectionId);
    const claim = sec?.claims.find((c) => c.id === claimId);
    if (!claim) return;

    const idSet = new Set(selectedNodeIds);
    const pickedNodes = claim.children.filter(
      (ch): ch is NodeItem => ch.kind === 'node' && idSet.has(ch.id)
    );
    if (pickedNodes.length === 0) return;

    const newSubDeck: DeckItem = {
      kind: 'deck',
      id: makeId('deck'),
      title,
      subtitle: '',
      sections: [
        {
          id: makeId('sec'),
          heading: title,
          claims: pickedNodes.map((n) => ({
            id: makeId('claim'),
            topicSentence: n.title || '無題の主張',
            keyFormula: '',
            children: [n],
          })),
        },
      ],
    };

    mutateCurrentDeck((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              claims: s.claims.map((c) => {
                if (c.id !== claimId) return c;
                const remaining = c.children.filter(
                  (ch) => !(ch.kind === 'node' && idSet.has(ch.id))
                );
                return { ...c, children: [...remaining, newSubDeck] };
              }),
            }
          : s
      ),
    }));

    if (selectedNodeId && idSet.has(selectedNodeId)) {
      setSelectedNodeId(null);
    }
    setGroupTarget(null);
    notify(`${pickedNodes.length} 件のノートを新しい構成「${title}」にまとめました`);
  };

  const handleExtractDeckToStandalone = async (deck: DeckItem) => {
    const created = await onExtractSubDeck(deck, document.macros);
    setExtractedDoc(created);
    setToast(`「${created.root.title || '無題の構成'}」を独立文書として切り出しました`);
    setTimeout(() => {
      setExtractedDoc((curr) => (curr?.id === created.id ? null : curr));
      setToast((curr) =>
        curr === `「${created.root.title || '無題の構成'}」を独立文書として切り出しました`
          ? null
          : curr
      );
    }, 6000);
  };

  const handleOpenSubDeck = (subDeckId: string) => {
    saveCurrentDeckScroll();
    scrollTopByDeckRef.current[subDeckId] = scrollTopByDeckRef.current[subDeckId] ?? 0;
    setDeckPath([...trail.map((t) => t.id), subDeckId]);
    setSelectedNodeId(null);
  };

  const handleSaveMacros = (macros: Record<string, string>) => {
    onChangeDocument((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      macros,
    }));
    notify('LaTeX マクロを更新しました');
  };

  const handleExportZip = async () => {
    setShowExportMenu(false);
    await exportDocumentToFolderZip(document);
    notify('フォルダ構造の ZIP ファイルを書き出しました');
  };

  const handleExportShirube = async () => {
    setShowExportMenu(false);
    await exportDocumentToShirubePackage(document);
    notify('.shirube パッケージファイルを書き出しました');
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F7F5F0] text-[#1B1A18]">
      {/* Minimal Editorial Top Bar */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#E6E2D8] bg-[#FAF9F6] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs text-[#5C5850] transition hover:text-[#1B1A18] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            一覧
          </button>
          <span className="text-[#CFC9BC]">/</span>
          <ShirubeLogo size="sm" showWordmark={false} />
          <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
            {saveState === 'saving' ? '保存中...' : '保存済'}
          </span>
          {linkedDirHandle ? (
            <button
              type="button"
              onClick={() => setShowAgentModal(true)}
              title={`通常の自動保存先: ${linkedDirHandle.name}/`}
              className="hidden max-w-[160px] items-center gap-1 truncate border border-[#2C5E47]/30 bg-[#2C5E47]/5 px-1.5 py-0.5 font-mono text-[10px] text-[#2C5E47] transition hover:bg-[#2C5E47]/10 md:inline-flex cursor-pointer"
            >
              <Folder className="h-3 w-3 shrink-0" />
              <span className="truncate">{linkedDirHandle.name}/</span>
            </button>
          ) : rememberedDirName ? (
            <button
              type="button"
              onClick={() => {
                void onReconnectRememberedDir().then((ok) => {
                  if (ok) {
                    notify(`「${rememberedDirName}/」へ再接続し、自動保存を再開しました`);
                  }
                });
              }}
              title={`前回紐付けたフォルダ「${rememberedDirName}/」へ1クリックで再接続`}
              className="hidden max-w-[180px] items-center gap-1 truncate border border-[#B7791F]/40 bg-[#B7791F]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#8A5A12] transition hover:border-[#8A5A12] md:inline-flex cursor-pointer"
            >
              <Folder className="h-3 w-3 shrink-0" />
              <span className="truncate">再接続: {rememberedDirName}/</span>
            </button>
          ) : null}

          {/* Quiet Undo / Redo */}
          <div className="hidden items-center gap-0.5 pl-1 sm:inline-flex">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title={`元に戻す (${fk({ mod: true, key: 'Z' })})`}
              className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title={`やり直す (${keyStyle === 'mac' ? fk({ mod: true, shift: true, key: 'Z' }) : fk({ mod: true, key: 'Y' })})`}
              className="p-1 text-[#8F8A80] transition hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs sm:gap-3">
          {/* Compact Workspace View Switcher: 全体 / ノート / メモ帳 */}
          <div
            role="tablist"
            aria-label="表示切替"
            className="inline-flex items-center border border-[#E6E2D8] bg-[#FAF9F6] p-0.5 text-[11px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={focusMode === 'normal'}
              onClick={() => setFocusMode('normal')}
              title={`全体表示 (${fk({ alt: true, key: '1' })})`}
              className={`px-2 py-0.5 transition cursor-pointer ${
                focusMode === 'normal'
                  ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              {t('全体', 'Overview')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={focusMode === 'note'}
              onClick={enterNoteFocusMode}
              title={`ノートを大きく表示 (${fk({ alt: true, key: '2' })})`}
              className={`px-2 py-0.5 transition cursor-pointer ${
                focusMode === 'note'
                  ? 'bg-white font-medium text-[#2B4C7E] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              {t('ノート', 'Notes')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={focusMode === 'scratchpad'}
              onClick={enterScratchpadFocusMode}
              title={`メモ帳を大きく表示 (${fk({ alt: true, key: '3' })})`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 transition cursor-pointer ${
                focusMode === 'scratchpad'
                  ? 'bg-white font-medium text-[#2B4C7E] shadow-2xs'
                  : 'text-[#6E6A63] hover:text-[#1B1A18]'
              }`}
            >
              {t('メモ帳', 'Scratchpad')}
              {document.scratchpad?.trim() && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#2B4C7E]" />
              )}
            </button>
          </div>

          {/* Quick Search */}
          <button
            type="button"
            onClick={() => setShowQuickSearch(true)}
            title={`文書内を横断検索 (${fk({ mod: true, key: 'K' })})`}
            className="inline-flex items-center gap-1.5 border border-[#E6E2D8] bg-white px-2 py-0.5 text-[11px] text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
          >
            <Search className="h-3 w-3" />
            <span className="hidden sm:inline">{t('検索', 'Search')}</span>
            <kbd className="hidden font-mono text-[9.5px] text-[#9E9990] md:inline">
              {fk({ mod: true, key: 'K' })}
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowTreeDrawer((v) => !v)}
            title={`木構造マップを開く (${fk({ alt: true, key: 'T' })})`}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              showTreeDrawer
                ? 'font-medium text-[#2B4C7E]'
                : 'text-[#5C5850] hover:text-[#1B1A18]'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('木構造', 'Tree')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSlideViewer(true)}
            title={`スライド表示を開く (${fk({ alt: true, key: 'S' })})`}
            className="inline-flex items-center gap-1.5 text-[#5C5850] transition hover:text-[#1B1A18] cursor-pointer"
          >
            <Presentation className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('スライド', 'Slides')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAgentChat((v) => !v)}
            title={
              linkedDirHandle && liveSync.enabled
                ? `エージェントチャット / 自動同期中: ${linkedDirHandle.name}`
                : 'エージェントチャット（Antigravity / Claude Code / Codex / Gemini CLI / 直接API）'
            }
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              showAgentChat || (linkedDirHandle && liveSync.enabled)
                ? 'font-medium text-[#2B4C7E]'
                : 'text-[#5C5850] hover:text-[#2B4C7E]'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {linkedDirHandle && liveSync.enabled
                ? t('AI同期中', 'AI Sync')
                : t('AIチャット', 'AI Chat')}
            </span>
          </button>

          {featureConfig.cloudFeaturesEnabled && (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1 text-[#5C5850] transition hover:text-[#1B1A18] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">共有</span>
            </button>
          )}

          {/* Secondary Tools / Settings Menu (keeps header serene while keeping all tools 1 click away) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              title="表示倍率・マクロ・エディタ補助・外部連携・使い方"
              aria-label="設定とその他メニュー"
              className="inline-flex items-center gap-1 p-1 text-[#5C5850] transition hover:text-[#1B1A18] cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {showMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowMoreMenu(false)}
                />
                <div className="absolute right-0 z-30 mt-1.5 w-56 border border-[#CFC9BC] bg-white p-1.5 shadow-lg text-xs">
                  {/* Zoom row */}
                  <div className="flex items-center justify-between border-b border-[#ECE8DF] px-2 py-1.5 text-[11px] text-[#6E6A63]">
                    <span>表示倍率</span>
                    <div className="inline-flex items-center border border-[#E6E2D8] bg-[#FAF9F6]">
                      <button
                        type="button"
                        onClick={() => stepZoom(-1)}
                        disabled={zoomPercent <= ZOOM_STEPS[0]}
                        className="px-1.5 py-0.5 hover:text-[#1B1A18] disabled:opacity-30 cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateZoom(100)}
                        className="min-w-[36px] border-x border-[#E6E2D8] px-1 py-0.5 text-center font-mono text-[10px] text-[#1B1A18] cursor-pointer"
                      >
                        {zoomPercent}%
                      </button>
                      <button
                        type="button"
                        onClick={() => stepZoom(1)}
                        disabled={zoomPercent >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                        className="px-1.5 py-0.5 hover:text-[#1B1A18] disabled:opacity-30 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Quick UI Language Switcher (JA / EN) */}
                  <div className="flex items-center justify-between border-b border-[#ECE8DF] px-2 py-1.5 text-[11px] text-[#6E6A63]">
                    <span>{t('表示言語', 'Language')}</span>
                    <div className="inline-flex items-center border border-[#E6E2D8] bg-[#FAF9F6] text-[10px]">
                      <button
                        type="button"
                        onClick={() => setLocale('ja')}
                        className={`px-2 py-0.5 transition cursor-pointer ${
                          locale === 'ja'
                            ? 'bg-white font-semibold text-[#1B1A18]'
                            : 'text-[#6E6A63] hover:text-[#1B1A18]'
                        }`}
                      >
                        JA
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocale('en')}
                        className={`border-l border-[#E6E2D8] px-2 py-0.5 transition cursor-pointer ${
                          locale === 'en'
                            ? 'bg-white font-semibold text-[#1B1A18]'
                            : 'text-[#6E6A63] hover:text-[#1B1A18]'
                        }`}
                      >
                        EN
                      </button>
                    </div>
                  </div>

                  {/* Quick Key Label Style Switcher (Windows / Mac) */}
                  <div className="flex items-center justify-between border-b border-[#ECE8DF] px-2 py-1.5 text-[11px] text-[#6E6A63]">
                    <span>キー表記</span>
                    <div className="inline-flex items-center border border-[#E6E2D8] bg-[#FAF9F6] text-[10px]">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateEditorSettings({
                            ...editorSettings,
                            keyDisplayStyle: 'windows',
                          })
                        }
                        className={`px-2 py-0.5 transition cursor-pointer ${
                          keyStyle === 'windows'
                            ? 'bg-white font-semibold text-[#1B1A18]'
                            : 'text-[#6E6A63] hover:text-[#1B1A18]'
                        }`}
                      >
                        Win
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateEditorSettings({
                            ...editorSettings,
                            keyDisplayStyle: 'mac',
                          })
                        }
                        className={`border-l border-[#E6E2D8] px-2 py-0.5 transition cursor-pointer ${
                          keyStyle === 'mac'
                            ? 'bg-white font-semibold text-[#1B1A18]'
                            : 'text-[#6E6A63] hover:text-[#1B1A18]'
                        }`}
                      >
                        Mac
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => triggerStudyAssist('logic-check', 'deck')}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#2C5E47]" />
                    論理チェック（AI 差分修正）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setHighlightCiteKey(null);
                      setShowCitationsModal(true);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <BookMarked className="h-3.5 w-3.5 text-[#5C5850]" />
                      文献・論文ライブラリ
                    </span>
                    {(document.references?.length ?? 0) > 0 && (
                      <span className="font-mono text-[10px] text-[#2B4C7E]">
                        {document.references?.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowMacroModal(true);
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <Sigma className="h-3.5 w-3.5 text-[#5C5850]" />
                    数式マクロ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowSettingsModal(true);
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#5C5850]" />
                    入力サポート
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onOpenExternalSync();
                    }}
                    className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Cloud className="h-3.5 w-3.5 text-[#5C5850]" />
                      フォルダ同期・共有
                    </span>
                    {linkedDirHandle && (
                      <span className="text-[10px] text-[#2C5E47]">接続中</span>
                    )}
                  </button>
                  <a
                    href="/guide/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowMoreMenu(false)}
                    className="flex w-full items-center gap-2 border-t border-[#ECE8DF] mt-1 pt-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#2B4C7E]" />
                    使い方ガイド・Web版Tips
                  </a>
                </div>
              </>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] cursor-pointer"
            >
              <Download className="h-3 w-3" />
              <span>{t('出力', 'Export')}</span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </button>

            {showExportMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowExportMenu(false)}
                />
                <div className="absolute right-0 z-30 mt-1.5 w-64 border border-[#CFC9BC] bg-white p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => void handleExportShirube()}
                    className="flex w-full items-start gap-2.5 px-2.5 py-2 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#2B4C7E]" />
                    <div>
                      <div className="text-xs font-semibold text-[#1B1A18]">
                        .shirube ファイル出力
                      </div>
                      <div className="text-[11px] text-[#6E6A63]">
                        1ファイルでやり取り（中身は標準 ZIP 構造）
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportZip()}
                    className="mt-0.5 flex w-full items-start gap-2.5 px-2.5 py-2 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-[#5C5850]" />
                    <div>
                      <div className="text-xs font-semibold text-[#1B1A18]">
                        フォルダ構造 ZIP 出力
                      </div>
                      <div className="text-[11px] text-[#6E6A63]">
                        解凍して Git / エージェントで直接編集
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      void exportDocumentToObsidianZip(document).then(() => {
                        notify('Obsidian 用 ZIP（00_INDEX.md MOC 付き）を出力しました');
                      });
                    }}
                    className="mt-0.5 flex w-full items-start gap-2.5 border-t border-[#F0EDE6] px-2.5 py-2 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#2B4C7E]" />
                    <div>
                      <div className="text-xs font-semibold text-[#1B1A18]">
                        Obsidian 用フォルダ ZIP 出力
                      </div>
                      <div className="text-[11px] text-[#6E6A63]">
                        [[Wikilink]] 目次 00_INDEX.md 付きで Vault へそのまま配置
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowPrintPreview(true);
                    }}
                    className="mt-0.5 flex w-full items-start gap-2.5 border-t border-[#F0EDE6] px-2.5 py-2 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <Printer className="mt-0.5 h-4 w-4 shrink-0 text-[#1B1A18]" />
                    <div>
                      <div className="text-xs font-semibold text-[#1B1A18]">
                        印刷 / PDF 保存（1構造まとめ）
                      </div>
                      <div className="text-[11px] text-[#6E6A63]">
                        A4 プレビューを確認して「文書名.pdf」で保存
                      </div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Tree Breadcrumb Bar (shown when inside a nested sub-Deck) */}
      {trail.length > 1 && (
        <nav
          aria-label="構成の階層"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E6E2D8] bg-white px-6 py-2 text-xs text-[#6E6A63]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                navigateDeckPath(trail.slice(0, -1).map((t) => t.id))
              }
              title={`元の構成「${trail[trail.length - 2].title || '無題の構成'}」へ戻る (${fk({ alt: true, key: '←' })})`}
              className="inline-flex shrink-0 items-center gap-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>元の構成へ戻る</span>
              <kbd className="hidden font-mono text-[9.5px] text-[#8F8A80] sm:inline">
                {fk({ alt: true, key: '←' })}
              </kbd>
            </button>
            <span className="text-[#E6E2D8]">|</span>
            <div className="flex min-w-0 items-center gap-1.5">
              {trail.map((item, idx) => {
              const isLast = idx === trail.length - 1;
              return (
                <React.Fragment key={item.id}>
                  {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-[#CFC9BC]" />}
                  {isLast ? (
                    <span className="font-editorial truncate font-medium text-[#1B1A18]">
                      {item.title || '無題の構成'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        navigateDeckPath(trail.slice(0, idx + 1).map((t) => t.id));
                      }}
                      className="font-editorial truncate hover:text-[#2B4C7E] cursor-pointer"
                    >
                      {item.title || '無題の構成'}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleExtractDeckToStandalone(currentDeck)}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#2B4C7E] transition hover:underline cursor-pointer"
          >
            <ArrowUpRight className="h-3 w-3" />
            独立文書として切り出す
          </button>
        </nav>
      )}

      {/* Main Body: Optional Side-by-Side Structural Paper/PDF Reader + Responsive Workspace */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {referencePdf && (
          <PaperReaderPane
            target={referencePdf}
            macros={document.macros}
            memoText={document.scratchpad ?? ''}
            onAppendToMemo={handleAppendSnippetToMemo}
            onAskAgent={(prompt) => {
              setAgentInitialDraft(prompt);
              setShowAgentChat(true);
            }}
            onClose={handleCloseReferencePdf}
          />
        )}

        {/* VIEW A: Scratchpad Split Editor */}
        {focusMode === 'scratchpad' ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#FAF9F6]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-5 py-2 text-xs">
              <div className="flex items-center gap-2">
                <StickyNote className="h-3.5 w-3.5 text-[#2B4C7E]" />
                <span className="font-editorial font-medium text-[#1B1A18]">
                  メモ帳
                </span>
                <span className="hidden text-[11px] text-[#8F8A80] md:inline">
                  {scratchpadHasSelection
                    ? '選択範囲だけを構成へ変換・AI 補助できます'
                    : 'Markdown で雑に書いて、範囲選択または全文を機械的に構造化できます'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!document.scratchpad?.trim()}
                  onClick={handleMechanicalStructureScratchpad}
                  title="Markdown の見出し・数式・コード・本文を機械的に「構成＋ノート」へ追記変換します（選択範囲があればその範囲のみ）"
                  className="inline-flex items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-2.5 py-0.5 text-[11px] text-[#FAF9F6] transition hover:bg-[#33312D] disabled:opacity-40 cursor-pointer"
                >
                  <GitBranch className="h-3 w-3" />
                  {scratchpadHasSelection ? '選択範囲を構造化' : '構成へ変換'}
                </button>

                <button
                  type="button"
                  disabled={!document.scratchpad?.trim()}
                  onClick={() => {
                    promoteScratchpadToNote();
                    setFocusMode('note');
                  }}
                  className="border border-[#E6E2D8] bg-white px-2 py-0.5 text-[11px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                >
                  ノートに保存
                </button>

                {/* AI Study Assist Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    disabled={!document.scratchpad?.trim()}
                    onClick={() => setShowScratchpadAiMenu((v) => !v)}
                    className="inline-flex items-center gap-1 border border-[#2B4C7E] bg-[#2B4C7E] px-2 py-0.5 text-[11px] text-white transition hover:bg-[#223D66] disabled:opacity-40 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    AI アシスト
                    <ChevronDown className="h-3 w-3 opacity-80" />
                  </button>
                  {showScratchpadAiMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setShowScratchpadAiMenu(false)}
                      />
                      <div className="absolute right-0 z-30 mt-1 w-60 border border-[#CFC9BC] bg-white p-1 text-xs shadow-lg">
                        <div className="border-b border-[#F0EDE6] px-2 py-1 text-[10px] text-[#8F8A80]">
                          {scratchpadHasSelection
                            ? '選択範囲に対して AI へ依頼'
                            : 'メモ全体に対して AI へ依頼'}
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerStudyAssist('proof', 'scratchpad')}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <Sigma className="h-3.5 w-3.5 text-[#2B4C7E]" />
                          数式・証明を補完
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerStudyAssist('code', 'scratchpad')}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#2B4C7E]" />
                          検証コードを書く
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerStudyAssist('diagram', 'scratchpad')}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <Shapes className="h-3.5 w-3.5 text-[#2B4C7E]" />
                          図解（Mermaid/SVG）を作る
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerStudyAssist('logic-check', 'scratchpad')}
                          className="flex w-full items-center gap-2 border-t border-[#F0EDE6] px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#2C5E47]" />
                          論理チェック（誤り指摘＋差分修正）
                        </button>
                        <button
                          type="button"
                          onClick={sendScratchpadToAgent}
                          className="flex w-full items-center gap-2 border-t border-[#F0EDE6] px-2 py-1.5 text-left font-medium text-[#2B4C7E] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          AI でまとめて構造化
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Conversion History Popover */}
                {(document.scratchpadHistory?.length ?? 0) > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowConversionHistory((v) => !v)}
                      title="メモ → 構成・ノートへの変換履歴を確認・復元"
                      className="inline-flex items-center gap-1 border border-[#E6E2D8] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#5C5850] transition hover:border-[#1B1A18] hover:text-[#1B1A18] cursor-pointer"
                    >
                      <History className="h-3 w-3" />
                      履歴 ({document.scratchpadHistory?.length})
                    </button>
                    {showConversionHistory && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setShowConversionHistory(false)}
                        />
                        <div className="absolute right-0 z-30 mt-1 max-h-72 w-72 overflow-y-auto border border-[#CFC9BC] bg-white p-2 text-[11px] shadow-lg">
                          <div className="mb-1.5 border-b border-[#F0EDE6] pb-1 font-semibold text-[#1B1A18]">
                            メモ → 構造 変換履歴
                          </div>
                          <ul className="divide-y divide-[#F0EDE6]">
                            {(document.scratchpadHistory ?? []).map((rec) => (
                              <li key={rec.id} className="py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] text-[#8F8A80]">
                                    {rec.scope === 'selection' ? '選択範囲' : '全文'} · +{rec.addedSections}節/{rec.addedClaims}項/{rec.addedNotes}ノート
                                  </span>
                                  {!rec.reverted &&
                                    conversionUndoSnapshotsRef.current[rec.id] && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRevertConversionRecord(rec.id)
                                        }
                                        className="text-[10.5px] font-medium text-[#2B4C7E] hover:underline cursor-pointer"
                                      >
                                        元に戻す
                                      </button>
                                    )}
                                  {rec.reverted && (
                                    <span className="text-[10px] text-[#8F8A80]">
                                      復元済
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-[#5C5850]">
                                  {rec.sourcePreview}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setFocusMode('normal')}
                  className="px-2 py-0.5 text-[11px] text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                >
                  全体表示へ
                </button>
              </div>
            </div>

            {/* When Paper Reader is open side-by-side, switch right pane between Write / Preview
                so the memo editor keeps full vertical & horizontal breathing room on 1280px laptops */}
            {referencePdf && (
              <div className="flex items-center justify-between gap-2 border-b border-[#E6E2D8] bg-[#FAF9F6] px-4 py-1 text-[11px]">
                <div className="inline-flex border border-[#E6E2D8] bg-white p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setScratchpadReaderPane('write')}
                    className={`px-2.5 py-0.5 transition cursor-pointer ${
                      scratchpadReaderPane === 'write'
                        ? 'bg-[#1B1A18] font-medium text-white'
                        : 'text-[#6E6A63] hover:text-[#1B1A18]'
                    }`}
                  >
                    メモを書く
                  </button>
                  <button
                    type="button"
                    onClick={() => setScratchpadReaderPane('preview')}
                    className={`px-2.5 py-0.5 transition cursor-pointer ${
                      scratchpadReaderPane === 'preview'
                        ? 'bg-[#2B4C7E] font-medium text-white'
                        : 'text-[#6E6A63] hover:text-[#1B1A18]'
                    }`}
                  >
                    プレビュー・構造確認
                  </button>
                </div>
                {liveScratchpadStructure.stats.claims > 0 && (
                  <span className="font-mono text-[10px] text-[#6E6A63]">
                    変換予定: {liveScratchpadStructure.stats.sections}節·
                    {liveScratchpadStructure.stats.claims}項·
                    {liveScratchpadStructure.stats.notes}ノート
                  </span>
                )}
              </div>
            )}

            <div
              className={`grid min-h-0 flex-1 overflow-hidden ${
                referencePdf
                  ? 'grid-cols-1'
                  : 'grid-cols-1 divide-y divide-[#E6E2D8] lg:grid-cols-2 lg:divide-x lg:divide-y-0'
              }`}
            >
              <div
                onSelect={syncScratchpadSelectionFlag}
                onKeyUp={syncScratchpadSelectionFlag}
                onMouseUp={syncScratchpadSelectionFlag}
                className={`flex min-h-0 flex-col bg-white ${
                  referencePdf && scratchpadReaderPane !== 'write' ? 'hidden' : ''
                }`}
              >
                {/* Structure-Rule Guided Memo Assist Chips */}
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[#F0EDE6] bg-[#FAF9F6] px-4 py-1.5 text-[10.5px]">
                  <span className="text-[#8F8A80]">構造ルール挿入:</span>
                  <button
                    type="button"
                    onClick={() => insertIntoScratchpadAtCursor('\n# セクション見出し\n')}
                    title="# で新しいセクションを作成"
                    className="border border-[#E6E2D8] bg-white px-1.5 py-0.5 font-mono text-[#1B1A18] transition hover:border-[#2B4C7E] hover:text-[#2B4C7E] cursor-pointer"
                  >
                    # セクション
                  </button>
                  <button
                    type="button"
                    onClick={() => insertIntoScratchpadAtCursor('\n## 主張・要点（トピックセンテンス）\n')}
                    title="## で新しい項目（主張）を作成"
                    className="border border-[#E6E2D8] bg-white px-1.5 py-0.5 font-mono text-[#1B1A18] transition hover:border-[#2B4C7E] hover:text-[#2B4C7E] cursor-pointer"
                  >
                    ## 項目
                  </button>
                  <button
                    type="button"
                    onClick={() => insertIntoScratchpadAtCursor('\n$$\n\n$$\n')}
                    title="最初の $$...$$ は見出し数式になります"
                    className="border border-[#E6E2D8] bg-white px-1.5 py-0.5 font-mono text-[#1B1A18] transition hover:border-[#2B4C7E] hover:text-[#2B4C7E] cursor-pointer"
                  >
                    $$ 見出し数式
                  </button>
                  <button
                    type="button"
                    onClick={() => insertIntoScratchpadAtCursor('\n### 根拠・詳細ノート\n')}
                    title="### や本文は自動で子ノートになります"
                    className="border border-[#E6E2D8] bg-white px-1.5 py-0.5 font-mono text-[#1B1A18] transition hover:border-[#2B4C7E] hover:text-[#2B4C7E] cursor-pointer"
                  >
                    ### ノート
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertIntoScratchpadAtCursor(
                        '\n# 1. 課題と主な貢献\n## 従来手法の限界と本論文の主張\n### 根拠メモ\n- \n\n# 2. 手法・主要数式\n## 提案手法の核心\n$$\n\n$$\n### 導出・実装メモ\n- \n\n# 3. 実験・限界\n## 主要な検証結果\n### 考察・自分の研究への示唆\n- \n'
                      )
                    }
                    title="論文読解用の # / ## / ### テンプレートを挿入"
                    className="ml-auto border border-[#2B4C7E]/30 bg-white px-1.5 py-0.5 text-[#2B4C7E] transition hover:border-[#2B4C7E] cursor-pointer"
                  >
                    + 論文テンプレ
                  </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col p-5">
                  <SmartMarkdownTextarea
                    autoFocus
                    textareaRefExternal={scratchpadTextareaRef}
                    value={document.scratchpad ?? ''}
                    onChange={updateScratchpad}
                    macros={document.macros}
                    settings={editorSettings}
                    wikilinkCandidates={wikilinkCandidates}
                    citationCandidates={citationCandidates}
                    placeholder="# セクション / ## 項目（主張） / $$ 見出し数式 $$ / ### 詳細ノート のルールで書くと、そのまま綺麗に構造化されます..."
                    className="min-h-0 flex-1 resize-none border-0 bg-transparent text-sm leading-relaxed focus:outline-none"
                  />
                </div>
              </div>

              {/* Right Pane: Toggle between Markdown Preview & Live Structure Preview (+ collapsible JSON Spec) */}
              <div
                className={`flex min-h-0 flex-col bg-[#FAF9F6] ${
                  referencePdf && scratchpadReaderPane !== 'preview' ? 'hidden' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-4 py-1.5 text-[11px]">
                  <div className="inline-flex border border-[#E6E2D8] bg-[#FAF9F6] p-0.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setScratchpadPreviewTab('markdown')}
                      className={`px-2 py-0.5 transition cursor-pointer ${
                        scratchpadPreviewTab === 'markdown'
                          ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                          : 'text-[#6E6A63] hover:text-[#1B1A18]'
                      }`}
                    >
                      Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => setScratchpadPreviewTab('structure')}
                      className={`px-2 py-0.5 transition cursor-pointer ${
                        scratchpadPreviewTab === 'structure'
                          ? 'bg-white font-medium text-[#2B4C7E] shadow-2xs'
                          : 'text-[#6E6A63] hover:text-[#1B1A18]'
                      }`}
                    >
                      構造プレビュー
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="変換言語モード"
                      value={structureLangMode}
                      onChange={(e) =>
                        setStructureLangMode(e.target.value as StructureLanguageMode)
                      }
                      className="border border-[#E6E2D8] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] text-[#5C5850] focus:border-[#2B4C7E] focus:outline-none"
                    >
                      <option value="auto">言語: 自動（日本語優先）</option>
                      <option value="ja">日本語のみ優先</option>
                      <option value="bilingual">和英併記</option>
                      <option value="en">英語原文のまま</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSpecError(null);
                        setScratchpadPreviewTab((prev) =>
                          prev === 'spec' ? 'structure' : 'spec'
                        );
                      }}
                      title="上級者・AI介入向け：自動生成された汎用構造仕様 (shirube-structure/v1 JSON) を直接編集"
                      className={`border px-1.5 py-0.5 font-mono text-[10px] transition cursor-pointer ${
                        scratchpadPreviewTab === 'spec'
                          ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                          : 'border-[#E6E2D8] bg-[#FAF9F6] text-[#8F8A80] hover:border-[#1B1A18] hover:text-[#1B1A18]'
                      }`}
                    >
                      JSON (詳細)
                    </button>
                  </div>
                </div>

                <div
                  ref={scratchpadPreviewRef}
                  style={{ zoom: `${zoomPercent}%` }}
                  className="min-h-0 flex-1 overflow-y-auto p-6"
                >
                  {scratchpadPreviewTab === 'spec' ? (
                    <div className="flex h-full min-h-[260px] flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#5C5850]">
                          汎用構造言語（<code className="font-mono text-[10.5px]">shirube-structure/v1</code>）— 手編集・AI 介入が可能
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInterveneStructureSpecWithAi('refine-ja')}
                            className="border border-[#2B4C7E]/40 bg-white px-2 py-0.5 text-[10.5px] text-[#2B4C7E] hover:border-[#2B4C7E] cursor-pointer"
                          >
                            AIで日本語化
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInterveneStructureSpecWithAi('bilingual')}
                            className="border border-[#2B4C7E]/40 bg-white px-2 py-0.5 text-[10.5px] text-[#2B4C7E] hover:border-[#2B4C7E] cursor-pointer"
                          >
                            AIで和英対訳
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInterveneStructureSpecWithAi('reorganize')}
                            className="border border-[#2B4C7E]/40 bg-white px-2 py-0.5 text-[10.5px] text-[#2B4C7E] hover:border-[#2B4C7E] cursor-pointer"
                          >
                            AIで構造再編
                          </button>
                          {customSpecDraft !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomSpecDraft(null);
                                setCustomSpecError(null);
                              }}
                              className="border border-[#CFC9BC] bg-white px-2 py-0.5 text-[10.5px] text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                            >
                              自動生成へ戻す
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleApplyStructureSpecJson}
                            className="border border-[#1B1A18] bg-[#1B1A18] px-2.5 py-0.5 text-[10.5px] text-white hover:bg-[#33312D] cursor-pointer"
                          >
                            仕様から構成へ適用
                          </button>
                        </div>
                      </div>
                      {customSpecError && (
                        <div className="border border-[#9B2C2C]/30 bg-[#FFF5F5] px-2.5 py-1.5 text-[11px] text-[#9B2C2C]">
                          {customSpecError}
                        </div>
                      )}
                      <textarea
                        value={customSpecDraft ?? generatedSpecJson}
                        onChange={(e) => {
                          setCustomSpecDraft(e.target.value);
                          setCustomSpecError(null);
                        }}
                        spellCheck={false}
                        className="min-h-[240px] flex-1 resize-none border border-[#CFC9BC] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#1B1A18] focus:border-[#2B4C7E] focus:outline-none"
                      />
                    </div>
                  ) : !document.scratchpad?.trim() ? (
                    <p className="text-xs text-[#8F8A80]">
                      左ペインに入力すると、ここに数式・Markdown・変換後の構造プレビューがリアルタイム表示されます。
                    </p>
                  ) : scratchpadPreviewTab === 'markdown' ? (
                    <MarkdownPreview
                      markdown={document.scratchpad}
                      macros={document.macros}
                      onWikilinkClick={handleWikilinkClick}
                      onCitationClick={handleOpenCitation}
                    />
                  ) : (
                    <div className="space-y-4">
                      {liveScratchpadStructure.sections.map((sec, sIdx) => (
                        <div
                          key={sec.id}
                          className="border border-[#E6E2D8] bg-white p-4"
                        >
                          <div className="font-editorial border-b border-[#ECE8DF] pb-2 text-sm font-semibold text-[#1B1A18]">
                            <span className="mr-2 font-mono text-xs text-[#2B4C7E]">
                              {String(sIdx + 1).padStart(2, '0')}
                            </span>
                            {sec.heading}
                          </div>
                          <div className="mt-3 space-y-3">
                            {sec.claims.map((claim) => (
                              <div
                                key={claim.id}
                                className="border-l-2 border-[#2B4C7E]/50 pl-3"
                              >
                                <div
                                  className="font-editorial text-xs font-medium text-[#1B1A18]"
                                  dangerouslySetInnerHTML={{
                                    __html: renderInlineMathText(
                                      claim.topicSentence,
                                      document.macros
                                    ),
                                  }}
                                />
                                {claim.keyFormula && (
                                  <div
                                    className="shirube-formula mt-1 text-xs"
                                    dangerouslySetInnerHTML={{
                                      __html: renderFormulaToHtml(
                                        claim.keyFormula,
                                        document.macros
                                      ),
                                    }}
                                  />
                                )}
                                {claim.children.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {claim.children.map((ch) => (
                                      <span
                                        key={ch.id}
                                        className="inline-flex items-center gap-1 border border-[#E6E2D8] bg-[#FAF9F6] px-2 py-0.5 text-[10.5px] text-[#2B4C7E]"
                                      >
                                        <FileText className="h-2.5 w-2.5" />
                                        {ch.title}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : focusMode === 'note' ? (
          /* VIEW B: Full-width Note Editor with collapsible all-document Note Picker Sidebar */
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#FAF9F6]">
            <div className="flex items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-4 py-1.5 text-xs sm:px-5">
              <div className="flex min-w-0 items-center gap-2 text-[#6E6A63]">
                <button
                  type="button"
                  onClick={() => setShowNoteSidebar((v) => !v)}
                  title="ノート一覧サイドバーを表示 / 隠す"
                  className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[11px] transition cursor-pointer ${
                    showNoteSidebar
                      ? 'border-[#2B4C7E]/40 bg-[#2B4C7E]/8 font-medium text-[#2B4C7E]'
                      : 'border-[#E6E2D8] bg-white text-[#5C5850] hover:border-[#1B1A18] hover:text-[#1B1A18]'
                  }`}
                >
                  <FileText className="h-3 w-3" />
                  <span>ノート一覧 ({allDocumentNotes.length})</span>
                </button>
                <span className="font-editorial hidden truncate text-[#1B1A18] sm:inline">
                  {currentDeck.title || '無題の文書'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeNodeContext && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowNoteAiMenu((v) => !v)}
                      className="inline-flex items-center gap-1 border border-[#2B4C7E]/40 bg-white px-2 py-0.5 text-[11px] text-[#2B4C7E] transition hover:border-[#2B4C7E] cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      AI アシスト
                      <ChevronDown className="h-3 w-3 opacity-75" />
                    </button>
                    {showNoteAiMenu && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setShowNoteAiMenu(false)}
                        />
                        <div className="absolute right-0 z-30 mt-1 w-56 border border-[#CFC9BC] bg-white p-1 text-xs shadow-lg">
                          <button
                            type="button"
                            onClick={() => triggerStudyAssist('proof', 'note')}
                            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <Sigma className="h-3.5 w-3.5 text-[#2B4C7E]" />
                            数式・証明を補完
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerStudyAssist('code', 'note')}
                            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#2B4C7E]" />
                            検証コードを書く
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerStudyAssist('diagram', 'note')}
                            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <Shapes className="h-3.5 w-3.5 text-[#2B4C7E]" />
                            図解（Mermaid/SVG）を作る
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerStudyAssist('logic-check', 'note')}
                            className="flex w-full items-center gap-2 border-t border-[#F0EDE6] px-2 py-1.5 text-left text-[#1B1A18] hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-[#2C5E47]" />
                            論理チェック（誤り指摘＋差分修正）
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const targetSec = currentDeck.sections[0];
                    const targetClaim = targetSec?.claims[0];
                    if (targetSec && targetClaim) {
                      addChildNode(targetSec.id, targetClaim.id);
                    }
                  }}
                  className="inline-flex items-center gap-1 border border-[#E6E2D8] bg-white px-2 py-0.5 text-[11px] text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  新しいノート
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode('normal')}
                  className="px-2 py-0.5 text-[11px] text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                >
                  全体表示へ
                </button>
              </div>
            </div>

            <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {/* Collapsible Note Picker Sidebar */}
              {showNoteSidebar && (
                <aside
                  aria-label="ノート一覧"
                  className="flex w-56 shrink-0 flex-col border-r border-[#E6E2D8] bg-[#FAF9F6] sm:w-64"
                >
                  <div className="border-b border-[#E6E2D8] p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#9E9990]" />
                      <input
                        type="text"
                        value={noteSidebarQuery}
                        onChange={(e) => setNoteSidebarQuery(e.target.value)}
                        placeholder="ノートを検索..."
                        className="w-full border border-[#E6E2D8] bg-white py-1 pl-6 pr-2 text-[11px] text-[#1B1A18] placeholder:text-[#9E9990] focus:border-[#1B1A18] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto py-1.5">
                    {filteredDocumentNotes.length === 0 ? (
                      <p className="px-3 py-4 text-center text-[11px] text-[#8F8A80]">
                        該当するノートがありません
                      </p>
                    ) : (
                      filteredDocumentNotes.map((item) => {
                        const isSelected = activeNodeContext?.node.id === item.node.id;
                        return (
                          <button
                            key={item.node.id}
                            type="button"
                            onClick={() => {
                              setDeckPath(item.deckPath);
                              setSelectedNodeId(item.node.id);
                            }}
                            className={`flex w-full flex-col gap-0.5 border-l-2 px-3 py-2 text-left transition cursor-pointer ${
                              isSelected
                                ? 'border-[#2B4C7E] bg-white font-medium text-[#2B4C7E]'
                                : 'border-transparent text-[#1B1A18] hover:bg-white/70'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <FileText
                                className={`h-3 w-3 shrink-0 ${
                                  isSelected ? 'text-[#2B4C7E]' : 'text-[#8F8A80]'
                                }`}
                              />
                              <span className="truncate text-xs">
                                {item.node.title || '無題のノート'}
                              </span>
                              <span
                                title={item.node.status === 'verified' ? '完了' : '下書き'}
                                className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${
                                  item.node.status === 'verified'
                                    ? 'bg-[#2C5E47]'
                                    : 'bg-[#B07D36]'
                                }`}
                              />
                            </div>
                            <span className="truncate pl-4 text-[10px] text-[#8F8A80]">
                              {item.deckPath.length > 1 ? `${item.deckTitle} / ` : ''}
                              {item.sectionHeading}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </aside>
              )}

              {activeNodeContext ? (
                <div className="flex min-h-0 min-w-0 flex-1">
                  <EvidencePanel
                    key={activeNodeContext.node.id}
                    claim={activeNodeContext.claim}
                    node={activeNodeContext.node}
                    deckNotes={deckNoteLinks}
                    onSelectNode={(id) => setSelectedNodeId(id)}
                    wikilinkCandidates={wikilinkCandidates}
                  citationCandidates={citationCandidates}
                    backlinks={activeNodeBacklinks}
                    onWikilinkClick={handleWikilinkClick}
                    onCitationClick={handleOpenCitation}
                    onSelectBacklink={jumpToWikilinkTarget}
                    macros={document.macros}
                    editorSettings={editorSettings}
                    zoomPercent={zoomPercent}
                    expanded={true}
                    onToggleExpand={() => setFocusMode('normal')}
                    onUpdateNode={(patch) =>
                      updateChildNode(
                        activeNodeContext.sectionId,
                        activeNodeContext.claim.id,
                        activeNodeContext.node.id,
                        patch
                      )
                    }
                    onPromoteFormulaToClaim={(formula) => {
                      updateClaim(
                        activeNodeContext.sectionId,
                        activeNodeContext.claim.id,
                        { keyFormula: formula }
                      );
                      notify('ノートの数式を見出し数式へ反映しました');
                    }}
                    onDeleteNode={() => {
                      deleteChild(
                        activeNodeContext.sectionId,
                        activeNodeContext.claim.id,
                        activeNodeContext.node.id
                      );
                      setSelectedNodeId(null);
                    }}
                    onClose={() => setFocusMode('normal')}
                  />
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-xs text-[#6E6A63]">
                  <p>まだノートがありません。</p>
                  <button
                    type="button"
                    onClick={() => {
                      const targetSec = currentDeck.sections[0];
                      const targetClaim = targetSec?.claims[0];
                      if (targetSec && targetClaim) {
                        addChildNode(targetSec.id, targetClaim.id);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-4 py-2 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    最初のノートを作成する
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
        <div
          ref={splitContainerRef}
          className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${
            isWide ? 'flex-row' : 'flex-col'
          }`}
        >
          {/* Deck Paper Sheet (hidden only when Node is explicitly expanded to full view) */}
          {!(activeNodeContext && nodeExpanded) && (
            <main
              ref={deckScrollRef}
              onScroll={(e) => {
                scrollTopByDeckRef.current[currentDeck.id] = e.currentTarget.scrollTop;
              }}
              style={
                activeNodeContext
                  ? isWide
                    ? { width: `${splitPercent}%` }
                    : { height: `${splitPercent}%` }
                  : undefined
              }
              className={`min-h-0 min-w-0 overflow-y-auto bg-white ${
                activeNodeContext ? 'shrink-0' : 'flex-1'
              }`}
            >
              <article
                style={{ zoom: `${zoomPercent}%` }}
                className="mx-auto max-w-3xl px-4 py-7 sm:px-8 sm:py-10 lg:px-14 lg:py-12"
              >
            {/* Deck Title Block */}
            <header className="border-b border-[#CFC9BC] pb-5 sm:pb-6">
              <input
                type="text"
                value={currentDeck.title}
                onChange={(e) => updateDeckMeta({ title: e.target.value })}
                placeholder="構成のタイトル"
                className="font-editorial w-full bg-transparent text-xl font-semibold tracking-tight text-[#1B1A18] placeholder:text-[#9E9990] focus:outline-none sm:text-2xl lg:text-[28px]"
              />
              <input
                type="text"
                value={currentDeck.subtitle}
                onChange={(e) => updateDeckMeta({ subtitle: e.target.value })}
                placeholder="副題（任意）"
                className="mt-1.5 w-full bg-transparent text-xs text-[#6E6A63] placeholder:text-[#B5B0A6] focus:outline-none"
              />

              {/* Quiet Study Utilities: Scratchpad & Always-Show-Children */}
              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#6E6A63]">
                <button
                  type="button"
                  onClick={() => setShowScratchpad((v) => !v)}
                  className={`inline-flex items-center gap-1.5 border px-2 py-0.5 transition cursor-pointer ${
                    showScratchpad
                      ? 'border-[#1B1A18] bg-[#FAF9F6] font-medium text-[#1B1A18]'
                      : 'border-[#E6E2D8] bg-white hover:border-[#CFC9BC] hover:text-[#1B1A18]'
                  }`}
                >
                  <StickyNote className="h-3 w-3 text-[#2B4C7E]" />
                  <span>メモ帳</span>
                  {document.scratchpad?.trim() && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2B4C7E]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleAlwaysShowChildren}
                  title="ON にすると各項目に紐づくノート一覧を常に表示します"
                  className={`inline-flex items-center gap-1.5 border px-2 py-0.5 transition cursor-pointer ${
                    alwaysShowChildren
                      ? 'border-[#2B4C7E] bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                      : 'border-[#E6E2D8] bg-white hover:border-[#CFC9BC] hover:text-[#1B1A18]'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>ノート一覧を表示</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHighlightCiteKey(null);
                    setShowCitationsModal(true);
                  }}
                  title="arXiv / BibTeX の書誌管理・精読ノート作成・参照PDFリーダー"
                  className={`inline-flex items-center gap-1.5 border px-2 py-0.5 transition cursor-pointer ${
                    (document.references?.length ?? 0) > 0 || referencePdf
                      ? 'border-[#2C5E47]/40 bg-[#2C5E47]/8 font-medium text-[#2C5E47]'
                      : 'border-[#E6E2D8] bg-white hover:border-[#CFC9BC] hover:text-[#1B1A18]'
                  }`}
                >
                  <BookMarked className="h-3 w-3" />
                  <span>
                    文献・PDF
                    {(document.references?.length ?? 0) > 0
                      ? ` (${document.references?.length})`
                      : ''}
                  </span>
                </button>
              </div>
            </header>

            {/* Collapsible Study Scratchpad (for messy real-time notes before structuring) */}
            {showScratchpad && (
              <section className="mt-5 border border-[#CFC9BC] bg-[#FAF9F6] p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B1A18]">
                    <StickyNote className="h-3.5 w-3.5 text-[#2B4C7E]" />
                    メモ帳（書き留め・未整理メモ）
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!document.scratchpad?.trim()}
                      onClick={promoteScratchpadToClaims}
                      title="各行をそのまま末尾セクションの新しい項目として追加"
                      className="border border-[#CFC9BC] bg-white px-2 py-0.5 text-[10.5px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                    >
                      項目として追加
                    </button>
                    <button
                      type="button"
                      disabled={!document.scratchpad?.trim()}
                      onClick={promoteScratchpadToNote}
                      title="全文を末尾の項目の新しいノートとして保存"
                      className="border border-[#CFC9BC] bg-white px-2 py-0.5 text-[10.5px] text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-40 cursor-pointer"
                    >
                      ノートに保存
                    </button>
                    <button
                      type="button"
                      disabled={!document.scratchpad?.trim()}
                      onClick={sendScratchpadToAgent}
                      title="メモ帳の内容を AI チャットへ渡して構成・ノートに整理"
                      className="inline-flex items-center gap-1 border border-[#2B4C7E] bg-[#2B4C7E] px-2 py-0.5 text-[10.5px] text-white transition hover:bg-[#223D66] disabled:opacity-40 cursor-pointer"
                    >
                      <Bot className="h-3 w-3" />
                      AIでまとめる
                    </button>
                  </div>
                </div>
                <SmartMarkdownTextarea
                  rows={4}
                  value={document.scratchpad ?? ''}
                  onChange={updateScratchpad}
                  macros={document.macros}
                  settings={editorSettings}
                  placeholder="まずはここに式や気づきを自由に書き留めて、あとから「項目として追加」「ノートに保存」「AIでまとめる」で整理できます（LaTeX \ 補完対応）"
                  className="bg-white px-2.5 py-2 text-xs leading-relaxed"
                />
              </section>
            )}

            {/* Sections with Colab-style between-section insertion dividers */}
            <div className="mt-6">
              <SectionInsertDivider onInsert={() => insertSectionAt(0)} />

              {currentDeck.sections.map((section, sIdx) => (
                <React.Fragment key={section.id}>
                  <section className="group/sec py-3">
                    {/* Section Heading */}
                    <div className="flex items-start gap-3 border-b border-[#E6E2D8] pb-3">
                      <span className="mt-1 font-mono text-xs text-[#8F8A80]">
                        {String(sIdx + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        value={section.heading}
                        onChange={(e) =>
                          updateSectionHeading(section.id, e.target.value)
                        }
                        placeholder="セクションの大主張（スライドの見出し）"
                        className="font-editorial min-w-0 flex-1 bg-transparent text-base font-semibold leading-snug text-[#1B1A18] placeholder:text-[#B5B0A6] focus:outline-none sm:text-lg"
                      />
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover/sec:opacity-100">
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() => moveSection(sIdx, -1)}
                          title="上へ"
                          className="p-1 text-[#8F8A80] hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === currentDeck.sections.length - 1}
                          onClick={() => moveSection(sIdx, 1)}
                          title="下へ"
                          className="p-1 text-[#8F8A80] hover:text-[#1B1A18] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {currentDeck.sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('このセクションを削除しますか？')) {
                                deleteSection(section.id);
                              }
                            }}
                            title="削除"
                            className="p-1 text-[#8F8A80] hover:text-[#9B2C2C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Topic Sentences */}
                    <div className="mt-3 divide-y divide-[#F2EFE8]">
                      {section.claims.map((claim, cIdx) => (
                        <ClaimRow
                          key={claim.id}
                          sectionId={section.id}
                          allSections={currentDeck.sections.map((s) => ({
                            id: s.id,
                            heading: s.heading,
                          }))}
                          claim={claim}
                          index={cIdx}
                          total={section.claims.length}
                          selectedNodeId={selectedNodeId}
                          alwaysShowChildren={alwaysShowChildren}
                          macros={document.macros}
                          editorSettings={editorSettings}
                          onUpdate={(patch) =>
                            updateClaim(section.id, claim.id, patch)
                          }
                          onInsertAfter={() => insertClaimAfter(section.id, cIdx)}
                          onMove={(dir) => moveClaim(section.id, cIdx, dir)}
                          onMoveToSection={(targetSecId) => {
                            moveClaimToPosition(section.id, claim.id, targetSecId);
                            notify('主張を別のセクションへ移動しました');
                          }}
                          onDragStartClaim={() => {
                            dragClaimRef.current = {
                              sectionId: section.id,
                              claimId: claim.id,
                            };
                          }}
                          onDropOnClaim={() => {
                            const src = dragClaimRef.current;
                            dragClaimRef.current = null;
                            if (!src) return;
                            if (src.claimId === claim.id) return;
                            moveClaimToPosition(src.sectionId, src.claimId, section.id, cIdx);
                          }}
                          onDelete={() => deleteClaim(section.id, claim.id)}
                          onOpenNode={(nodeId) => setSelectedNodeId(nodeId)}
                          onOpenSubDeck={handleOpenSubDeck}
                          onAddChildNode={() => addChildNode(section.id, claim.id)}
                          onAddChildDeck={() => addChildDeck(section.id, claim.id)}
                          onRequestAttachDeck={() =>
                            setAttachTarget({
                              sectionId: section.id,
                              claimId: claim.id,
                            })
                          }
                          onRequestGroupNodes={() =>
                            setGroupTarget({
                              sectionId: section.id,
                              claimId: claim.id,
                            })
                          }
                          onExtractChildDeck={(deck) =>
                            void handleExtractDeckToStandalone(deck)
                          }
                          onDeleteChild={(childId) =>
                            deleteChild(section.id, claim.id, childId)
                          }
                        />
                      ))}
                    </div>

                    {/* Add Claim */}
                    <div className="mt-2 pl-5">
                      <button
                        type="button"
                        onClick={() => addClaim(section.id)}
                        className="inline-flex items-center gap-1 py-1.5 text-xs text-[#8F8A80] transition hover:text-[#1B1A18] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        項目を追加
                      </button>
                    </div>
                  </section>

                  {/* Colab-style insertion divider after each section */}
                  <SectionInsertDivider
                    onInsert={() => insertSectionAt(sIdx + 1)}
                    alwaysVisible={sIdx === currentDeck.sections.length - 1}
                  />
                </React.Fragment>
              ))}
            </div>
              </article>
            </main>
          )}

          {/* Draggable Resize Handle (vertical bar on wide, horizontal bar on half-screen) */}
          {activeNodeContext && !nodeExpanded && (
            <div
              role="separator"
              aria-orientation={isWide ? 'vertical' : 'horizontal'}
              title="ドラッグして分割比率を調整"
              onPointerDown={handleStartResize}
              className={`shrink-0 bg-[#E6E2D8] transition hover:bg-[#2B4C7E]/50 ${
                isWide
                  ? 'w-1 cursor-col-resize'
                  : 'h-1.5 cursor-row-resize'
              }`}
            />
          )}

          {/* Selected Child Node Panel */}
          {activeNodeContext && (
            <div className="flex min-h-0 min-w-0 flex-1">
              <EvidencePanel
                key={activeNodeContext.node.id}
                claim={activeNodeContext.claim}
                node={activeNodeContext.node}
                deckNotes={deckNoteLinks}
                onSelectNode={(id) => setSelectedNodeId(id)}
                wikilinkCandidates={wikilinkCandidates}
                citationCandidates={citationCandidates}
                backlinks={activeNodeBacklinks}
                onWikilinkClick={handleWikilinkClick}
                onCitationClick={handleOpenCitation}
                onSelectBacklink={jumpToWikilinkTarget}
                macros={document.macros}
                editorSettings={editorSettings}
                zoomPercent={zoomPercent}
                expanded={nodeExpanded}
                onToggleExpand={() => setNodeExpanded((v) => !v)}
                onUpdateNode={(patch) =>
                  updateChildNode(
                    activeNodeContext.sectionId,
                    activeNodeContext.claim.id,
                    activeNodeContext.node.id,
                    patch
                  )
                }
                onPromoteFormulaToClaim={(formula) => {
                  updateClaim(
                    activeNodeContext.sectionId,
                    activeNodeContext.claim.id,
                    { keyFormula: formula }
                  );
                  notify('ノートの数式を見出し数式へ反映しました');
                }}
                onDeleteNode={() => {
                  deleteChild(
                    activeNodeContext.sectionId,
                    activeNodeContext.claim.id,
                    activeNodeContext.node.id
                  );
                  setNodeExpanded(false);
                }}
                onClose={() => {
                  setSelectedNodeId(null);
                  setNodeExpanded(false);
                }}
              />
            </div>
          )}
        </div>
        )}
      </div>

      {/* Modals */}
      {showMacroModal && (
        <MacroModal
          macros={document.macros}
          onSave={handleSaveMacros}
          onClose={() => setShowMacroModal(false)}
        />
      )}

      {showSettingsModal && (
        <EditorSettingsModal
          settings={editorSettings}
          onChange={handleUpdateEditorSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showAgentChat && (
        <AgentChatPopup
          document={document}
          currentDeck={currentDeck}
          activeNode={activeNodeContext?.node ?? null}
          initialDraft={agentInitialDraft}
          onConsumeInitialDraft={() => setAgentInitialDraft(null)}
          onApplyDocument={(nextDoc, notice) => {
            onChangeDocument(() => nextDoc);
            notify(notice);
          }}
          onOpenFolderSyncModal={() => setShowAgentModal(true)}
          onClose={() => setShowAgentChat(false)}
        />
      )}

      {showAgentModal && (
        <AgentBridgeModal
          document={document}
          linkedDirHandle={linkedDirHandle}
          rememberedDirName={rememberedDirName}
          liveSync={liveSync}
          onLinkDirectory={onLinkDirectory}
          onUnlinkDirectory={onUnlinkDirectory}
          onReconnectRememberedDir={onReconnectRememberedDir}
          onForgetRememberedDir={onForgetRememberedDir}
          onToggleLiveSync={onToggleLiveSync}
          onPushNow={onPushNow}
          onPullNow={onPullNow}
          onClose={() => setShowAgentModal(false)}
        />
      )}

      {showQuickSearch && (
        <QuickSearchModal
          document={document}
          onSelectHit={handleSelectSearchHit}
          onClose={() => setShowQuickSearch(false)}
        />
      )}

      {showCitationsModal && (
        <CitationsModal
          references={document.references ?? []}
          highlightCiteKey={highlightCiteKey}
          onUpdateReferences={handleUpdateReferences}
          onCreateReadingNote={handleCreatePaperReadingNote}
          onOpenPdfSideBySide={handleOpenPdfSideBySide}
          onClose={() => {
            setShowCitationsModal(false);
            setHighlightCiteKey(null);
          }}
        />
      )}

      {showPrintPreview && (
        <PrintPreviewModal
          deck={currentDeck}
          macros={document.macros}
          onClose={() => setShowPrintPreview(false)}
        />
      )}

      {showTreeDrawer && (
        <TreeVisualizerModal
          root={document.root}
          currentDeckId={currentDeck.id}
          selectedNodeId={selectedNodeId}
          onNavigateDeck={(path) => {
            navigateDeckPath(path, null);
          }}
          onNavigateNode={(path, nodeId) => {
            saveCurrentDeckScroll();
            setDeckPath(path);
            setSelectedNodeId(nodeId);
            setNodeExpanded(false);
            if (focusMode === 'scratchpad') setFocusMode('normal');
          }}
          onClose={() => setShowTreeDrawer(false)}
        />
      )}

      {showSlideViewer && (
        <SlideViewerModal
          rootDeck={currentDeck}
          macros={document.macros}
          keyDisplayStyle={editorSettings.keyDisplayStyle}
          onToggleClaimReview={toggleClaimReviewInDeck}
          onClose={() => setShowSlideViewer(false)}
        />
      )}

      {featureConfig.cloudFeaturesEnabled && showShareModal && (
        <ShareModal
          document={document}
          config={featureConfig}
          account={account}
          onOpenPlanModal={onOpenPlanModal}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {attachTarget && (
        <AttachDeckModal
          currentDocumentId={document.id}
          availableDocuments={allDocuments}
          onAttachDeck={(deck, macros) =>
            attachExternalDeck(
              attachTarget.sectionId,
              attachTarget.claimId,
              deck,
              macros
            )
          }
          onClose={() => setAttachTarget(null)}
        />
      )}

      {groupTarget && (() => {
        const sec = currentDeck.sections.find((s) => s.id === groupTarget.sectionId);
        const claim = sec?.claims.find((c) => c.id === groupTarget.claimId);
        const childNodes = (claim?.children ?? []).filter(
          (ch): ch is NodeItem => ch.kind === 'node'
        );
        if (!claim || childNodes.length === 0) return null;
        return (
          <GroupNodesModal
            parentTopicSentence={claim.topicSentence}
            nodes={childNodes}
            onConfirm={({ title, selectedNodeIds }) =>
              groupNodesIntoSubDeck(
                groupTarget.sectionId,
                groupTarget.claimId,
                title,
                selectedNodeIds
              )
            }
            onClose={() => setGroupTarget(null)}
          />
        );
      })()}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 border border-[#1B1A18] bg-[#1B1A18] px-4 py-2 text-xs text-[#FAF9F6]">
          <span>{toast}</span>
          {extractedDoc && (
            <button
              type="button"
              onClick={() => {
                const target = extractedDoc;
                setExtractedDoc(null);
                setToast(null);
                onOpenDocument(target);
              }}
              className="underline underline-offset-2 text-[#9EC1F0] hover:text-white cursor-pointer"
            >
              開く
            </button>
          )}
        </div>
      )}
    </div>
  );
}
