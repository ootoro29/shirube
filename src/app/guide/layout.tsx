import React from 'react';
import type { Metadata } from 'next';
import GuideShell from '@/components/GuideShell';

export const metadata: Metadata = {
  title: '使い方ガイド',
  description:
    '導（Shirube）の編集方法・木構造マップ・Obsidian連携・AIエージェント連携・PDF出力・ショートカット一覧の公式ガイド。',
};

export default function GuideLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <GuideShell>{children}</GuideShell>;
}
