'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Folder,
  GitBranch,
  Layers,
  ListTree,
  Maximize2,
  Minus,
  Network,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { DeckItem, NodeItem } from '@/types/shirube';
import { extractWikilinkNames } from '@/lib/wikilinks';

interface TreeVisualizerModalProps {
  root: DeckItem;
  currentDeckId: string;
  selectedNodeId: string | null;
  onNavigateDeck: (deckPath: string[]) => void;
  onNavigateNode: (deckPath: string[], nodeId: string) => void;
  onClose: () => void;
}

type VisualNodeKind = 'deck' | 'section' | 'node';

interface VisualTreeNode {
  uid: string;
  kind: VisualNodeKind;
  id: string;
  title: string;
  subtitle?: string;
  deckPath: string[];
  nodeId?: string;
  status?: NodeItem['status'];
  childCount?: number;
  children: VisualTreeNode[];
}

interface PositionedNode {
  node: VisualTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  parentUid?: string;
}

const NODE_W = 216;
const NODE_H_DECK = 52;
const NODE_H_SECTION = 42;
const NODE_H_NODE = 46;
const H_GAP = 64;
const V_GAP = 14;
const PAD_X = 36;
const PAD_Y = 36;

function buildVisualTree(
  deck: DeckItem,
  path: string[],
  includeSections: boolean
): VisualTreeNode {
  const children: VisualTreeNode[] = [];

  if (includeSections) {
    for (const sec of deck.sections) {
      const secChildren: VisualTreeNode[] = [];
      for (const claim of sec.claims) {
        for (const ch of claim.children) {
          if (ch.kind === 'node') {
            secChildren.push({
              uid: `node:${ch.id}`,
              kind: 'node',
              id: ch.id,
              title: ch.title.trim() || '無題のノート',
              subtitle: claim.topicSentence.trim() || undefined,
              deckPath: path,
              nodeId: ch.id,
              status: ch.status,
              children: [],
            });
          } else {
            secChildren.push(buildVisualTree(ch, [...path, ch.id], includeSections));
          }
        }
      }
      children.push({
        uid: `sec:${deck.id}:${sec.id}`,
        kind: 'section',
        id: sec.id,
        title: sec.heading.trim() || '無題のセクション',
        subtitle: `項目 ${sec.claims.length}`,
        deckPath: path,
        childCount: secChildren.length,
        children: secChildren,
      });
    }
  } else {
    for (const sec of deck.sections) {
      for (const claim of sec.claims) {
        for (const ch of claim.children) {
          if (ch.kind === 'node') {
            children.push({
              uid: `node:${ch.id}`,
              kind: 'node',
              id: ch.id,
              title: ch.title.trim() || '無題のノート',
              subtitle: sec.heading.trim() || undefined,
              deckPath: path,
              nodeId: ch.id,
              status: ch.status,
              children: [],
            });
          } else {
            children.push(buildVisualTree(ch, [...path, ch.id], includeSections));
          }
        }
      }
    }
  }

  return {
    uid: `deck:${deck.id}`,
    kind: 'deck',
    id: deck.id,
    title: deck.title.trim() || '無題の構成',
    subtitle: deck.subtitle.trim() || `セクション ${deck.sections.length}`,
    deckPath: path,
    children,
  };
}

function getNodeHeight(kind: VisualNodeKind): number {
  if (kind === 'deck') return NODE_H_DECK;
  if (kind === 'section') return NODE_H_SECTION;
  return NODE_H_NODE;
}

/**
 * Computes a clean left-to-right tidy tree layout with zero overlaps.
 */
function layoutVisualTree(root: VisualTreeNode): {
  nodes: PositionedNode[];
  edges: Array<{ from: PositionedNode; to: PositionedNode }>;
  canvasWidth: number;
  canvasHeight: number;
} {
  const subtreeHeight = new Map<string, number>();

  const measure = (n: VisualTreeNode): number => {
    const ownH = getNodeHeight(n.kind);
    if (n.children.length === 0) {
      subtreeHeight.set(n.uid, ownH);
      return ownH;
    }
    const childrenTotal =
      n.children.reduce((sum, ch) => sum + measure(ch), 0) +
      V_GAP * (n.children.length - 1);
    const total = Math.max(ownH, childrenTotal);
    subtreeHeight.set(n.uid, total);
    return total;
  };

  const totalH = measure(root);
  const positioned: PositionedNode[] = [];
  const byUid = new Map<string, PositionedNode>();

  let maxRight = 0;
  let maxBottom = 0;

  const place = (
    n: VisualTreeNode,
    depth: number,
    topY: number,
    parentUid?: string
  ) => {
    const boxH = subtreeHeight.get(n.uid) ?? getNodeHeight(n.kind);
    const ownH = getNodeHeight(n.kind);
    const x = PAD_X + depth * (NODE_W + H_GAP);
    const y = topY + (boxH - ownH) / 2;

    const pos: PositionedNode = {
      node: n,
      x,
      y,
      width: NODE_W,
      height: ownH,
      parentUid,
    };
    positioned.push(pos);
    byUid.set(n.uid, pos);

    maxRight = Math.max(maxRight, x + NODE_W);
    maxBottom = Math.max(maxBottom, y + ownH);

    if (n.children.length > 0) {
      const childrenTotal =
        n.children.reduce(
          (sum, ch) => sum + (subtreeHeight.get(ch.uid) ?? getNodeHeight(ch.kind)),
          0
        ) +
        V_GAP * (n.children.length - 1);
      let cursorY = topY + (boxH - childrenTotal) / 2;
      for (const ch of n.children) {
        const chH = subtreeHeight.get(ch.uid) ?? getNodeHeight(ch.kind);
        place(ch, depth + 1, cursorY, n.uid);
        cursorY += chH + V_GAP;
      }
    }
  };

  place(root, 0, PAD_Y);

  const edges: Array<{ from: PositionedNode; to: PositionedNode }> = [];
  for (const pos of positioned) {
    if (pos.parentUid) {
      const parent = byUid.get(pos.parentUid);
      if (parent) edges.push({ from: parent, to: pos });
    }
  }

  return {
    nodes: positioned,
    edges,
    canvasWidth: Math.max(640, maxRight + PAD_X),
    canvasHeight: Math.max(380, Math.max(totalH + PAD_Y * 2, maxBottom + PAD_Y)),
  };
}

function collectCrossWikilinkEdges(
  rootDeck: DeckItem,
  nodes: PositionedNode[]
): Array<{ from: PositionedNode; to: PositionedNode }> {
  const posByNodeId = new Map<string, PositionedNode>();
  const posByTitle = new Map<string, PositionedNode>();

  for (const p of nodes) {
    if (p.node.kind === 'node' && p.node.nodeId) {
      posByNodeId.set(p.node.nodeId, p);
      posByTitle.set(p.node.title.trim().toLowerCase(), p);
    } else if (p.node.kind === 'deck') {
      posByTitle.set(p.node.title.trim().toLowerCase(), p);
    }
  }

  const edges: Array<{ from: PositionedNode; to: PositionedNode }> = [];
  const seen = new Set<string>();

  const walk = (deck: DeckItem) => {
    for (const sec of deck.sections) {
      for (const claim of sec.claims) {
        for (const ch of claim.children) {
          if (ch.kind === 'node') {
            const fromPos = posByNodeId.get(ch.id);
            if (!fromPos) continue;
            const links = extractWikilinkNames(ch.content);
            for (const lnk of links) {
              const target = posByTitle.get(lnk.trim().toLowerCase());
              if (!target || target.node.uid === fromPos.node.uid) continue;
              const edgeKey = `${fromPos.node.uid}->${target.node.uid}`;
              if (!seen.has(edgeKey)) {
                seen.add(edgeKey);
                edges.push({ from: fromPos, to: target });
              }
            }
          } else {
            walk(ch);
          }
        }
      }
    }
  };

  walk(rootDeck);
  return edges;
}

export default function TreeVisualizerModal({
  root,
  currentDeckId,
  selectedNodeId,
  onNavigateDeck,
  onNavigateNode,
  onClose,
}: TreeVisualizerModalProps) {
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [includeSections, setIncludeSections] = useState(true);
  const [showWikilinkEdges, setShowWikilinkEdges] = useState(true);
  const [query, setQuery] = useState('');
  const [scale, setScale] = useState(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const visualRoot = useMemo(
    () => buildVisualTree(root, [root.id], includeSections),
    [root, includeSections]
  );

  const layout = useMemo(() => layoutVisualTree(visualRoot), [visualRoot]);

  const wikilinkEdges = useMemo(
    () =>
      showWikilinkEdges ? collectCrossWikilinkEdges(root, layout.nodes) : [],
    [root, layout.nodes, showWikilinkEdges]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const stats = useMemo(() => {
    let decks = 0;
    let notes = 0;
    for (const p of layout.nodes) {
      if (p.node.kind === 'deck') decks++;
      if (p.node.kind === 'node') notes++;
    }
    return { decks, notes, links: wikilinkEdges.length };
  }, [layout.nodes, wikilinkEdges.length]);

  const handleFitView = () => {
    const el = scrollRef.current;
    if (!el) {
      setScale(1);
      return;
    }
    const fitW = (el.clientWidth - 24) / layout.canvasWidth;
    const fitH = (el.clientHeight - 24) / layout.canvasHeight;
    const next = Math.max(0.45, Math.min(1.05, Math.min(fitW, fitH)));
    setScale(Number(next.toFixed(2)));
  };

  const handleSelectVisualNode = (n: VisualTreeNode) => {
    if (n.kind === 'node' && n.nodeId) {
      onNavigateNode(n.deckPath, n.nodeId);
    } else {
      onNavigateDeck(n.deckPath);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/50 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="木構造ビジュアライザー"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-6xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-2xl"
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] bg-white px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-[#2B4C7E]" />
            <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
              木構造マップ
            </h2>
            <span className="hidden text-[11px] text-[#8F8A80] sm:inline">
              構成 {stats.decks} · ノート {stats.notes}
              {stats.links > 0 ? ` · リンク ${stats.links}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#9E9990]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ノードを絞り込み..."
                className="w-36 border border-[#E6E2D8] bg-[#FAF9F6] py-1 pl-6 pr-2 text-[11px] text-[#1B1A18] placeholder:text-[#9E9990] focus:border-[#1B1A18] focus:bg-white focus:outline-none sm:w-44"
              />
            </div>

            {/* Map / List switcher */}
            <div className="inline-flex border border-[#E6E2D8] bg-[#FAF9F6] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 transition cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                    : 'text-[#6E6A63] hover:text-[#1B1A18]'
                }`}
              >
                <Network className="h-3 w-3" />
                マップ
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white font-medium text-[#1B1A18] shadow-2xs'
                    : 'text-[#6E6A63] hover:text-[#1B1A18]'
                }`}
              >
                <ListTree className="h-3 w-3" />
                リスト
              </button>
            </div>

            {viewMode === 'map' && (
              <>
                <button
                  type="button"
                  onClick={() => setIncludeSections((v) => !v)}
                  title="セクション階層を表示 / 省略"
                  className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] transition cursor-pointer ${
                    includeSections
                      ? 'border-[#2B4C7E]/40 bg-[#2B4C7E]/8 text-[#2B4C7E]'
                      : 'border-[#E6E2D8] bg-white text-[#6E6A63] hover:text-[#1B1A18]'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  セクション表示
                </button>

                <button
                  type="button"
                  onClick={() => setShowWikilinkEdges((v) => !v)}
                  title="[[Wikilink]] によるノート間の横断リンク線を表示"
                  className={`hidden items-center gap-1 border px-2 py-1 text-[11px] transition sm:inline-flex cursor-pointer ${
                    showWikilinkEdges
                      ? 'border-[#2B4C7E]/40 bg-[#2B4C7E]/8 text-[#2B4C7E]'
                      : 'border-[#E6E2D8] bg-white text-[#6E6A63] hover:text-[#1B1A18]'
                  }`}
                >
                  横断リンク線
                </button>

                {/* Zoom controls */}
                <div className="inline-flex items-center border border-[#E6E2D8] bg-[#FAF9F6] text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.max(0.45, Number((s - 0.1).toFixed(2))))}
                    title="縮小"
                    className="px-1.5 py-1 text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setScale(1)}
                    title="100% に戻す"
                    className="min-w-[42px] border-x border-[#E6E2D8] px-1.5 py-1 text-center font-mono text-[#1B1A18] cursor-pointer"
                  >
                    {Math.round(scale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.min(1.5, Number((s + 0.1).toFixed(2))))}
                    title="拡大"
                    className="px-1.5 py-1 text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleFitView}
                    title="全体が収まる倍率に調整"
                    className="border-l border-[#E6E2D8] px-1.5 py-1 text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              title="閉じる (Esc)"
              className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {viewMode === 'map' ? (
          <div
            ref={scrollRef}
            onMouseDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              const el = scrollRef.current;
              if (!el) return;
              dragStateRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                scrollLeft: el.scrollLeft,
                scrollTop: el.scrollTop,
              };
            }}
            onMouseMove={(e) => {
              const st = dragStateRef.current;
              const el = scrollRef.current;
              if (!st || !el) return;
              el.scrollLeft = st.scrollLeft - (e.clientX - st.startX);
              el.scrollTop = st.scrollTop - (e.clientY - st.startY);
            }}
            onMouseUp={() => {
              dragStateRef.current = null;
            }}
            onMouseLeave={() => {
              dragStateRef.current = null;
            }}
            className="relative flex-1 cursor-grab overflow-auto bg-[#F7F5F0] active:cursor-grabbing"
          >
            <div
              style={{
                width: `${layout.canvasWidth * scale}px`,
                height: `${layout.canvasHeight * scale}px`,
              }}
              className="relative"
            >
              <div
                style={{
                  width: `${layout.canvasWidth}px`,
                  height: `${layout.canvasHeight}px`,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
                className="relative"
              >
                {/* SVG Edges Layer */}
                <svg
                  width={layout.canvasWidth}
                  height={layout.canvasHeight}
                  className="pointer-events-none absolute inset-0"
                >
                  {/* Structural tree edges */}
                  {layout.edges.map(({ from, to }) => {
                    const x1 = from.x + from.width;
                    const y1 = from.y + from.height / 2;
                    const x2 = to.x;
                    const y2 = to.y + to.height / 2;
                    const cx = (x1 + x2) / 2;
                    return (
                      <path
                        key={`${from.node.uid}->${to.node.uid}`}
                        d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke="#CFC9BC"
                        strokeWidth={1.5}
                      />
                    );
                  })}

                  {/* Cross-branch [[Wikilink]] dashed curves */}
                  {wikilinkEdges.map(({ from, to }) => {
                    const x1 = from.x + from.width / 2;
                    const y1 = from.y + from.height / 2;
                    const x2 = to.x + to.width / 2;
                    const y2 = to.y + to.height / 2;
                    const dx = x2 - x1;
                    const dy = y2 - y1;
                    const bend = Math.min(90, Math.max(36, Math.hypot(dx, dy) * 0.25));
                    const mx = (x1 + x2) / 2 + (Math.abs(dx) < 20 ? bend : 0);
                    const my = (y1 + y2) / 2 - (Math.abs(dx) >= 20 ? bend * 0.6 : 0);
                    return (
                      <path
                        key={`wiki:${from.node.uid}->${to.node.uid}`}
                        d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                        fill="none"
                        stroke="#2B4C7E"
                        strokeOpacity={0.38}
                        strokeWidth={1.35}
                        strokeDasharray="4 3"
                      />
                    );
                  })}
                </svg>

                {/* Interactive HTML Nodes Layer */}
                {layout.nodes.map((pos) => {
                  const n = pos.node;
                  const isCurrentDeck =
                    n.kind === 'deck' && n.id === currentDeckId && !selectedNodeId;
                  const isCurrentNode =
                    n.kind === 'node' && n.nodeId === selectedNodeId;
                  const isActive = isCurrentDeck || isCurrentNode;
                  const matchesQuery =
                    !normalizedQuery ||
                    n.title.toLowerCase().includes(normalizedQuery) ||
                    (n.subtitle?.toLowerCase().includes(normalizedQuery) ?? false);

                  return (
                    <button
                      key={n.uid}
                      type="button"
                      onClick={() => handleSelectVisualNode(n)}
                      style={{
                        left: `${pos.x}px`,
                        top: `${pos.y}px`,
                        width: `${pos.width}px`,
                        height: `${pos.height}px`,
                      }}
                      title={`${n.title}${n.subtitle ? ` — ${n.subtitle}` : ''}（クリックして移動）`}
                      className={`absolute flex flex-col justify-center border px-3 text-left transition cursor-pointer ${
                        !matchesQuery ? 'opacity-30' : 'opacity-100'
                      } ${
                        isActive
                          ? 'border-[#2B4C7E] bg-[#2B4C7E]/8 ring-2 ring-[#2B4C7E]/25 shadow-sm'
                          : n.kind === 'deck'
                            ? 'border-[#1B1A18] bg-white hover:border-[#2B4C7E] hover:shadow-md'
                            : n.kind === 'section'
                              ? 'border-[#CFC9BC] bg-[#FAF9F6] hover:border-[#2B4C7E] hover:bg-white'
                              : 'border-[#CFC9BC] bg-white hover:border-[#2B4C7E] hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {n.kind === 'deck' ? (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" />
                        ) : n.kind === 'section' ? (
                          <Layers className="h-3 w-3 shrink-0 text-[#8F8A80]" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#5C5850]" />
                        )}
                        <span
                          className={`truncate text-xs ${
                            n.kind === 'deck'
                              ? 'font-editorial font-semibold text-[#1B1A18]'
                              : n.kind === 'section'
                                ? 'font-medium text-[#5C5850]'
                                : 'text-[#1B1A18]'
                          }`}
                        >
                          {n.title}
                        </span>
                        {n.kind === 'node' && (
                          <span
                            title={n.status === 'verified' ? '完了' : '下書き'}
                            className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${
                              n.status === 'verified'
                                ? 'bg-[#2C5E47]'
                                : 'bg-[#B07D36]'
                            }`}
                          />
                        )}
                      </div>
                      {n.subtitle && (
                        <p className="mt-0.5 truncate pl-5 text-[10px] text-[#8F8A80]">
                          {n.subtitle}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Compact Hierarchical List View */
          <div className="flex-1 overflow-y-auto bg-white p-5">
            <div className="mx-auto max-w-2xl space-y-1">
              {layout.nodes
                .filter(
                  (p) =>
                    !normalizedQuery ||
                    p.node.title.toLowerCase().includes(normalizedQuery) ||
                    (p.node.subtitle?.toLowerCase().includes(normalizedQuery) ?? false)
                )
                .map((p) => {
                  const n = p.node;
                  const depth = Math.round((p.x - PAD_X) / (NODE_W + H_GAP));
                  const isActive =
                    (n.kind === 'deck' && n.id === currentDeckId && !selectedNodeId) ||
                    (n.kind === 'node' && n.nodeId === selectedNodeId);
                  return (
                    <button
                      key={n.uid}
                      type="button"
                      onClick={() => handleSelectVisualNode(n)}
                      style={{ paddingLeft: `${depth * 20 + 12}px` }}
                      className={`flex w-full items-center gap-2 py-2 pr-3 text-left text-xs transition cursor-pointer ${
                        isActive
                          ? 'bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                          : 'text-[#1B1A18] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      {n.kind === 'deck' ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" />
                      ) : n.kind === 'section' ? (
                        <Layers className="h-3 w-3 shrink-0 text-[#8F8A80]" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#6E6A63]" />
                      )}
                      <span className="truncate">{n.title}</span>
                      {n.kind === 'node' && (
                        <span
                          className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${
                            n.status === 'verified' ? 'bg-[#2C5E47]' : 'bg-[#B07D36]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Quiet Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2D8] bg-white px-4 py-2 text-[11px] text-[#6E6A63]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-[#1B1A18] bg-white" />
              構成（クリックで移動）
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-[#CFC9BC] bg-white" />
              ノート（クリックで開く）
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0 w-4 border-t border-dashed border-[#2B4C7E]" />
              <code>[[Wikilink]]</code> 横断リンク
            </span>
          </div>
          <span className="text-[10.5px] text-[#9E9990]">
            ドラッグで移動 · Esc で閉じる
          </span>
        </div>
      </div>
    </div>
  );
}
