'use client';

import React from 'react';
import { FileText, Folder, X } from 'lucide-react';
import type { DeckItem } from '@/types/shirube';

interface TreeOutlineDrawerProps {
  root: DeckItem;
  currentDeckId: string;
  selectedNodeId: string | null;
  onNavigateDeck: (path: string[]) => void;
  onNavigateNode: (deckPath: string[], nodeId: string) => void;
  onClose: () => void;
}

interface BranchProps {
  deck: DeckItem;
  path: string[];
  depth: number;
  currentDeckId: string;
  selectedNodeId: string | null;
  onNavigateDeck: (path: string[]) => void;
  onNavigateNode: (deckPath: string[], nodeId: string) => void;
}

function DeckBranch({
  deck,
  path,
  depth,
  currentDeckId,
  selectedNodeId,
  onNavigateDeck,
  onNavigateNode,
}: BranchProps) {
  const isCurrentDeck = deck.id === currentDeckId;

  const directChildren = deck.sections.flatMap((s) =>
    s.claims.flatMap((c) => c.children)
  );

  return (
    <div>
      <button
        type="button"
        onClick={() => onNavigateDeck(path)}
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        className={`flex w-full items-center gap-1.5 py-1.5 pr-3 text-left text-xs transition cursor-pointer ${
          isCurrentDeck && !selectedNodeId
            ? 'bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
            : isCurrentDeck
            ? 'font-medium text-[#1B1A18]'
            : 'text-[#5C5850] hover:bg-[#EFECE4] hover:text-[#1B1A18]'
        }`}
      >
        <Folder className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" />
        <span className="truncate">{deck.title || '無題の Deck'}</span>
      </button>

      {directChildren.length > 0 && (
        <div>
          {directChildren.map((child) =>
            child.kind === 'deck' ? (
              <DeckBranch
                key={child.id}
                deck={child}
                path={[...path, child.id]}
                depth={depth + 1}
                currentDeckId={currentDeckId}
                selectedNodeId={selectedNodeId}
                onNavigateDeck={onNavigateDeck}
                onNavigateNode={onNavigateNode}
              />
            ) : (
              <button
                key={child.id}
                type="button"
                onClick={() => onNavigateNode(path, child.id)}
                style={{ paddingLeft: `${(depth + 1) * 14 + 10}px` }}
                className={`flex w-full items-center gap-1.5 py-1 pr-3 text-left text-[11px] transition cursor-pointer ${
                  selectedNodeId === child.id
                    ? 'bg-[#2B4C7E]/10 font-medium text-[#2B4C7E]'
                    : 'text-[#6E6A63] hover:bg-[#EFECE4] hover:text-[#1B1A18]'
                }`}
              >
                <FileText className="h-3 w-3 shrink-0 text-[#8F8A80]" />
                <span className="truncate">{child.title || '無題の Node'}</span>
                <span
                  className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${
                    child.status === 'verified' ? 'bg-[#2C5E47]' : 'bg-[#B07D36]'
                  }`}
                />
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function TreeOutlineDrawer({
  root,
  currentDeckId,
  selectedNodeId,
  onNavigateDeck,
  onNavigateNode,
  onClose,
}: TreeOutlineDrawerProps) {
  return (
    <>
      {/* On narrow/half-screen (< xl), render as non-crushing overlay drawer with backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-[#1B1A18]/25 xl:hidden"
        aria-hidden="true"
      />
      <aside className="fixed inset-y-0 left-0 z-40 flex h-full w-64 shrink-0 flex-col border-r border-[#E6E2D8] bg-[#FAF9F6] shadow-lg xl:static xl:z-auto xl:w-60 xl:shadow-none">
        <div className="flex h-11 items-center justify-between border-b border-[#E6E2D8] px-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
            木構造
          </span>
          <button
            type="button"
            onClick={onClose}
            title="木構造を閉じる"
            className="p-0.5 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          <DeckBranch
            deck={root}
            path={[root.id]}
            depth={0}
            currentDeckId={currentDeckId}
            selectedNodeId={selectedNodeId}
            onNavigateDeck={(path) => {
              onNavigateDeck(path);
              if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                onClose();
              }
            }}
            onNavigateNode={(path, nodeId) => {
              onNavigateNode(path, nodeId);
              if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                onClose();
              }
            }}
          />
        </div>
      </aside>
    </>
  );
}
