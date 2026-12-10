'use client';

import React, { useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  LogIn,
  LogOut,
  Terminal,
  X,
} from 'lucide-react';
import type { ShirubeFeatureConfig } from '@/lib/features';
import {
  FREE_CLOUD_QUOTA_BYTES,
  PRO_CLOUD_QUOTA_BYTES,
  formatBytes,
  type CloudAccountState,
} from '@/lib/cloudAccount';

interface SupportPlanModalProps {
  config: ShirubeFeatureConfig;
  account: CloudAccountState;
  usedBytes: number;
  onUpdateAccount: (next: CloudAccountState) => void;
  onClose: () => void;
}

export default function SupportPlanModal({
  config,
  account,
  usedBytes,
  onUpdateAccount,
  onClose,
}: SupportPlanModalProps) {
  const [emailInput, setEmailInput] = useState(account.user?.email ?? '');
  const [licenseInput, setLicenseInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const usageRatio = Math.min(
    100,
    Math.round((usedBytes / Math.max(1, account.storageQuotaBytes)) * 100)
  );

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim() || 'user@example.com';
    const name = email.split('@')[0] || 'User';
    onUpdateAccount({
      ...account,
      user: { name, email },
    });
    setMessage('ログイン状態を切り替えました（本番では OAuth / Cloudflare Workers に接続）');
  };

  const handleLogout = () => {
    onUpdateAccount({
      ...account,
      user: null,
    });
    setMessage('ログアウトしました');
  };

  const handleToggleAdFree = () => {
    const nextAdFree = !account.adFree;
    onUpdateAccount({
      ...account,
      adFree: nextAdFree,
      storageQuotaBytes: nextAdFree
        ? PRO_CLOUD_QUOTA_BYTES
        : FREE_CLOUD_QUOTA_BYTES,
    });
    setMessage(
      nextAdFree
        ? '広告非表示・容量拡張（500 MB）を有効化しました'
        : '無料プラン（広告あり・20 MB）に戻しました'
    );
  };

  const handleApplyLicense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseInput.trim()) return;
    onUpdateAccount({
      ...account,
      adFree: true,
      storageQuotaBytes: PRO_CLOUD_QUOTA_BYTES,
    });
    setLicenseInput('');
    setMessage('解除キーを適用しました（広告非表示・容量拡張が有効です）');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1A18]/45 p-4">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col border border-[#CFC9BC] bg-[#FAF9F6] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5">
          <h2 className="font-editorial text-sm font-semibold text-[#1B1A18]">
            アカウント・プラン・活動の支援
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8F8A80] hover:text-[#1B1A18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-[#1B1A18]">
          {/* Mandatory Honest Local-Free Notice */}
          <div className="border border-[#2C5E47]/35 bg-[#F2F7F4] p-4">
            <div className="flex items-start gap-2.5">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#2C5E47]" />
              <div className="space-y-1.5">
                <p className="font-semibold text-[#1D4231]">
                  ローカル版（Git 配布）なら、共有・保存・広告なしがすべて完全無料・無制限です
                </p>
                <p className="leading-relaxed text-[#385446]">
                  導（Shirube）の機能自体はすべて無料で公開しています。Git から手元の PC に導入すれば、保存容量の制限や広告なしで、ローカルディレクトリを使った共有・Git 管理を無制限に利用できます。
                </p>
                <a
                  href={config.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#2C5E47] underline underline-offset-2"
                >
                  GitHub でローカル版を入手する
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          {message && (
            <div className="border border-[#2B4C7E]/30 bg-white px-3.5 py-2 text-[#2B4C7E]">
              {message}
            </div>
          )}

          {/* Account / Login & Cloud Storage Quota */}
          <section className="border border-[#E6E2D8] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
                ログイン・クラウド保存容量
              </h3>
              {account.user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 text-[11px] text-[#6E6A63] hover:text-[#1B1A18] cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  ログアウト
                </button>
              )}
            </div>

            {account.user ? (
              <div className="space-y-2">
                <p className="text-xs text-[#1B1A18]">
                  ログイン中: <span className="font-medium">{account.user.email}</span>
                </p>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="flex gap-2">
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="メールアドレス（ローカル動作確認用）"
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D] cursor-pointer"
                >
                  <LogIn className="h-3 w-3" />
                  ログイン
                </button>
              </form>
            )}

            {/* Storage Quota Bar */}
            <div className="pt-1">
              <div className="mb-1 flex items-center justify-between text-[11px] text-[#5C5850]">
                <span>クラウド保存使用量</span>
                <span className="font-mono">
                  {formatBytes(usedBytes)} / {formatBytes(account.storageQuotaBytes)}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#EFECE4]">
                <div
                  className="h-full bg-[#2B4C7E] transition-all"
                  style={{ width: `${Math.max(2, usageRatio)}%` }}
                />
              </div>
            </div>
          </section>

          {/* Web Ad Removal & Capacity Plan (shown only when adsEnabled is ON) */}
          {config.adsEnabled && (
            <section className="border border-[#E6E2D8] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
                  Web 版の広告非表示・保存容量拡張
                </h3>
                <span
                  className={`px-2 py-0.5 text-[10px] font-medium ${
                    account.adFree
                      ? 'bg-[#2C5E47] text-white'
                      : 'bg-[#F0EDE6] text-[#5C5850]'
                  }`}
                >
                  {account.adFree ? '広告非表示 有効' : '無料枠（広告あり）'}
                </span>
              </div>

              <p className="leading-relaxed text-[#5C5850]">
                Web 版のサーバー・ストレージ維持費を賄うため、広告の非表示およびクラウド保存・共有容量の拡張（20 MB → 500 MB）をオプションとして用意しています。
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {config.adFreeCheckoutUrl && (
                  <a
                    href={config.adFreeCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border border-[#1B1A18] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#FAF9F6] hover:bg-[#33312D]"
                  >
                    Web 版オプションを見る
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleToggleAdFree}
                  className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
                >
                  {account.adFree && <Check className="h-3 w-3 text-[#2C5E47]" />}
                  {account.adFree
                    ? '無料枠（広告あり）に戻す（検証用）'
                    : '広告非表示・容量拡張をプレビュー有効化'}
                </button>
              </div>

              <form onSubmit={handleApplyLicense} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={licenseInput}
                  onChange={(e) => setLicenseInput(e.target.value)}
                  placeholder="解除キーをお持ちの場合は入力..."
                  className="min-w-0 flex-1 border border-[#CFC9BC] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs focus:border-[#1B1A18] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="border border-[#CFC9BC] bg-white px-3 py-1.5 text-xs text-[#1B1A18] hover:border-[#1B1A18] cursor-pointer"
                >
                  適用
                </button>
              </form>
            </section>
          )}

          {/* Support ootoro29 */}
          <section className="border border-[#E6E2D8] bg-white p-4 space-y-2.5">
            <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8A80]">
              <Heart className="h-3 w-3 text-[#9B2C2C]" />
              ootoro29 の活動を支援する
            </h3>
            <p className="leading-relaxed text-[#5C5850]">
              導（Shirube）をはじめとするツール開発や、数学・技術解説の発信活動を継続するためのお気持ち程度の支援を受け付けています。支援の有無による機能制限はありません。
            </p>
            {config.supportUrl ? (
              <a
                href={config.supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-[#CFC9BC] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#1B1A18] transition hover:border-[#1B1A18]"
              >
                支援ページを開く
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <p className="font-mono text-[11px] text-[#9E9990]">
                支援リンクは環境変数 NEXT_PUBLIC_SHIRUBE_SUPPORT_URL で設定できます
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
