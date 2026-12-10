import type { Metadata } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata: Metadata = {
  title: '導 — Shirube',
  description: '導（Shirube）— 木構造の構造化エディタ',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased bg-[#F7F5F0] text-[#1B1A18] selection:bg-[#2B4C7E]/15 selection:text-[#1B1A18]">
        {children}
      </body>
    </html>
  );
}
