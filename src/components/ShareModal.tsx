'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Terminal, X } from 'lucide-react';
import type { ShirubeDocument } from '@/types/shirube';
import type { ShirubeFeatureConfig } from '@/lib/features';
import type { CloudAccountState } from '@/lib/cloudAccount';

interface ShareModalProps {
  document: ShirubeDocument;
  config: ShirubeFeatureConfig;
  account: CloudAccountState;
  onOpenPlanModal: () => void;
  onClose: () => void;
}

export default function ShareModal({
  document,
  config,
  account,
  onOpenPlanModal,
  onClose,
}: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerateLink = () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://shirube.example';
    setShareUrl(`${origin}/s/${document.id}`);
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="w-full max-w-lg border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
            文書の共有
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs text-[#1B1A18]">
          {/* Always remind that local version has unlimited free sharing via folder/Git */}
          <div className="border border-[#2C5E47]/35 bg-[#F2F7F4] p-3.5">
            <div className="flex items-start gap-2">
              <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2C5E47]" />
              <div className="space-y-1">
                <p className="font-medium text-[#1D4231]">
                  ローカル版ならフォルダ・Git で無制限に無料共有できます
                </p>
                <a
                  href={config.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#2C5E47] underline underline-offset-2"
                >
                  ローカル版の詳細を見る
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="border border-[#E6E2D8] bg-white p-4 space-y-3">
            <p className="font-editorial text-sm font-medium text-[#1B1A18]">
              {document.root.title}
            </p>
            <p className="text-[#5C5850]">
              Web 版で URL 共有リンクを発行すると、閲覧者はスライドと紐づく根拠（Node）をそのまま確認できます。
            </p>

            {!account.user ? (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPlanModal();
                  }}
                  className="border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
                >
                  ログインして共有リンクを発行
                </button>
              </div>
            ) : shareUrl ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs text-[#1B1A18]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex shrink-0 items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'コピー済' : 'コピー'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGenerateLink}
                className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3.5 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                共有リンクを生成（プレビュー）
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
