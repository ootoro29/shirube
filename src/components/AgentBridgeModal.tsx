'use client';

import React, { useMemo, useState } from 'react';
import { Bot, Check, Copy, Download, X } from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import {
  AGENT_PRESETS,
  buildAgentPromptText,
  type AgentPresetId,
} from '@/lib/agentPrompt';
import { exportDocumentToFolderZip } from '@/lib/documentCodec';

interface AgentBridgeModalProps {
  document: ShirubeDocument;
  onClose: () => void;
}

export default function AgentBridgeModal({
  document,
  onClose,
}: AgentBridgeModalProps) {
  const [presetId, setPresetId] = useState<AgentPresetId>('slides');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const promptText = useMemo(
    () => buildAgentPromptText(document, presetId),
    [document, presetId]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportWithPrompt = async () => {
    setExporting(true);
    try {
      await exportDocumentToFolderZip(document, {
        agentPromptContent: promptText,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <Bot className="h-4 w-4 text-[#2B4C7E]" />
            コーディングエージェント連携
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 text-xs">
          <p className="leading-relaxed text-[#5C5850]">
            現在の構成と配下の全ノートを、Claude Code・Cursor・Antigravity 等へそのまま渡せる構造化プロンプトとして出力します。
          </p>

          {/* Preset selector */}
          <div className="grid gap-2 sm:grid-cols-2">
            {AGENT_PRESETS.map((preset) => {
              const active = preset.id === presetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPresetId(preset.id)}
                  className={`border p-3 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#1B1A18] bg-white'
                      : 'border-[#E6E2D8] bg-[#FAF9F6] hover:border-[#CFC9BC] hover:bg-white'
                  }`}
                >
                  <div className="font-semibold text-[#1B1A18]">{preset.label}</div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#6E6A63]">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Generated Prompt Preview */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#6E6A63]">
              <span>生成されたコンテキスト＆プロンプト</span>
              <span className="font-mono">{promptText.length.toLocaleString()} 文字</span>
            </div>
            <textarea
              readOnly
              value={promptText}
              rows={11}
              className="w-full resize-none border border-[#CFC9BC] bg-white p-3 font-mono text-[11.5px] leading-relaxed text-[#1B1A18] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2D8] bg-white px-5 py-3">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportWithPrompt()}
            className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            AGENT_PROMPT.md 同梱 ZIP を出力
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#5C5850] hover:text-[#1B1A18] cursor-pointer"
            >
              閉じる
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-4 py-1.5 text-xs text-[#FAF9F6] transition hover:bg-[#33312D] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'コピーしました' : 'プロンプトをコピー'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
