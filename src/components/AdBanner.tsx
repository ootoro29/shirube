'use client';

import React, { useEffect } from 'react';
import type { ShirubeFeatureConfig } from '@/lib/features';

interface AdBannerProps {
  config: ShirubeFeatureConfig;
  onOpenPlanModal: () => void;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Quiet editorial ad slot rendered only when cloudFeaturesEnabled && !account.adFree.
 * Placed solely on the launcher footer so writing/reading in the editor is never interrupted.
 */
export default function AdBanner({ config, onOpenPlanModal }: AdBannerProps) {
  const hasRealAdSense = Boolean(config.adsenseClient && config.adsenseSlot);

  useEffect(() => {
    if (!hasRealAdSense) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ignore adsbygoogle push errors in local/preview
    }
  }, [hasRealAdSense]);

  return (
    <aside
      aria-label="広告"
      className="my-6 border border-[#E6E2D8] bg-[#FAF9F6] px-4 py-3"
    >
      <div className="mb-2 flex items-center justify-between text-[10px] text-[#8F8A80]">
        <span className="uppercase tracking-[0.14em]">Sponsored</span>
        <button
          type="button"
          onClick={onOpenPlanModal}
          className="underline underline-offset-2 transition hover:text-[#1B1A18] cursor-pointer"
        >
          広告を非表示にする / ローカル版で無料利用
        </button>
      </div>

      {hasRealAdSense ? (
        <ins
          className="adsbygoogle block min-h-[72px]"
          data-ad-client={config.adsenseClient}
          data-ad-slot={config.adsenseSlot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        <div className="flex min-h-[64px] items-center justify-center border border-dashed border-[#CFC9BC] bg-white/70 px-4 py-3 text-center text-xs text-[#8F8A80]">
          広告枠プレビュー（本番では NEXT_PUBLIC_SHIRUBE_ADSENSE_CLIENT / SLOT を設定）
        </div>
      )}
    </aside>
  );
}
