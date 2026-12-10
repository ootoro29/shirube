'use client';

import React from 'react';
import { ExternalLink, Heart, X } from 'lucide-react';
import type { ShirubeFeatureConfig } from '@/lib/features';

interface SupportModalProps {
  config: ShirubeFeatureConfig;
  onClose: () => void;
}

/**
 * Standalone creator support modal completely decoupled from self-hosted billing/login mocks.
 */
export default function SupportModal({ config, onClose }: SupportModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="w-full max-w-md border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial inline-flex items-center gap-2 text-sm font-semibold text-[#1B1A18]">
            <Heart className="h-3.5 w-3.5 text-[#9B2C2C]" />
            ootoro29 の活動を支援する
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed text-[#5C5850]">
          <p>
            導（Shirube）のすべての機能は、Web 版・ローカル版ともに無料で公開しています。
          </p>
          <p>
            日々の学習や研究開発の役に立ちましたら、ootoro29 のツール開発や記事・動画の発信活動を継続するための応援をいただけると励みになります。
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {config.supportUrl ? (
              <a
                href={config.supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-4 py-2 text-xs text-[#FAF9F6] transition hover:bg-[#33312D]"
              >
                支援ページを開く
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <p className="font-mono text-[11px] text-[#9E9990]">
                支援先 URL は環境変数 NEXT_PUBLIC_SHIRUBE_SUPPORT_URL で設定できます
              </p>
            )}

            <a
              href={config.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3.5 py-2 text-xs text-[#1B1A18] transition hover:border-[#1B1A18]"
            >
              GitHub
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
