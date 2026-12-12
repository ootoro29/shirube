import type { Metadata, Viewport } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';
import { LocaleProvider } from '@/components/LocaleProvider';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://shirube.pages.dev';
const SITE_TITLE = '導 — Shirube | Structural Study & Paper Reading Studio';
const SITE_DESCRIPTION =
  'Local-first structural study & paper reading studio for Obsidian & local AI agents. 木構造で論理の骨格と詳細ノートを繋ぐ研究・学習エディタ。';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s | 導 — Shirube',
  },
  description: SITE_DESCRIPTION,
  applicationName: '導 — Shirube',
  keywords: [
    'Shirube',
    '導',
    'Markdown',
    'LaTeX',
    'KaTeX',
    'Obsidian',
    '構造化エディタ',
    '研究ノート',
    '学習ノート',
    '木構造',
    'AIエージェント',
  ],
  authors: [{ name: 'ootoro29', url: 'https://github.com/ootoro29' }],
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icon-192.png',
  },
  openGraph: {
    type: 'website',
    locale: 'ja_JP',
    siteName: SITE_TITLE,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/og-image.svg',
        width: 1200,
        height: 630,
        alt: '導 — Shirube（木構造の研究・学習エディタ）',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og-image.svg'],
  },
};

export const viewport: Viewport = {
  themeColor: '#F7F5F0',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased bg-[#F7F5F0] text-[#1B1A18] selection:bg-[#2B4C7E]/15 selection:text-[#1B1A18]">
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
