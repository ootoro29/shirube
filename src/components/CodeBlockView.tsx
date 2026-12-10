'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CodeSnippet } from '@/types/shirube';

interface CodeBlockViewProps {
  snippet: CodeSnippet;
  onClick?: () => void;
  className?: string;
}

export default function CodeBlockView({
  snippet,
  onClick,
  className = '',
}: CodeBlockViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      onClick={onClick}
      className={`group/code relative overflow-hidden border border-[#E6E2D8] bg-[#24221F] text-[#EDEAE4] ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[#34322E] bg-[#1E1C1A] px-3 py-1 text-[10px] font-mono text-[#A6A198]">
        <span>{snippet.language || 'text'}</span>
        <button
          type="button"
          onClick={(e) => void handleCopy(e)}
          className="inline-flex items-center gap-1 text-[#A6A198] transition hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#7AC7A2]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-3.5 py-2.5 font-mono text-[12px] leading-relaxed">
        <code>{snippet.code}</code>
      </pre>
    </div>
  );
}
