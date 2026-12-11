import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI エージェント連携',
};

export default function GuideAgentPage() {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-[#5C5850]">
      <header className="border-b border-[#E6E2D8] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2B4C7E]">
          AI AGENT &amp; BRIDGE
        </p>
        <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[#1B1A18]">
          AI エージェント連携
        </h1>
        <p className="mt-2 text-xs text-[#6E6A63]">
          手元のコーディングエージェント（Antigravity / Claude Code / Codex / Gemini CLI）や外部 LLM API とチャットしながら、文書を直接編集できます。
        </p>
      </header>

      <section id="agent-tips" className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          1. ローカル CLI ブリッジ（おすすめ・無料 / 既存契約を活用）
        </h2>
        <p className="text-xs">
          手元の端末にインストール済みの CLI エージェントを、Shirube の「AIチャット」から直接呼び出せます。
        </p>
        <div className="space-y-2 border border-[#E6E2D8] bg-[#FAF9F6] p-4 font-mono text-[11px] text-[#1B1A18]">
          <div># ローカル版アプリとブリッジを同時起動</div>
          <div>./shirube.sh start</div>
          <div className="pt-2 text-[#6E6A63]"># Web 版から手元のエージェントへ繋ぐ場合（ブリッジ単体起動）</div>
          <div>./shirube.sh bridge --port 3001 --token my-secret</div>
        </div>
        <p className="text-xs">
          Web 版（HTTPS）から接続する場合は、AI チャットの ⚙（接続設定）で URL に <code>http://localhost:3001</code>、トークンに起動時の <code>--token</code> を入力します（Chrome / Edge 推奨）。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          2. 参照 Obsidian Vault パス（読み取り用）
        </h2>
        <p className="text-xs">
          ローカル CLI ブリッジ設定内の<strong>「参照 Obsidian Vault パス（任意・読み取り用）」</strong>に Vault のローカルパス（例：<code>~/Obsidian/StudyVault</code>）を設定すると、エージェントが Vault 内の既存メモを読み取りながら Shirube の論理木を構成化・<code>[[Wikilink]]</code> 付けできます（明示指示がない限り Vault 側は書き換えません）。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          3. Web 版での「直接 API（BYOK / Ollama）」
        </h2>
        <p className="text-xs">
          CLI ブリッジを起動できない環境でも、AI チャットの ⚙ → <strong>「直接 API」</strong>タブから Gemini / OpenAI / OpenRouter / Ollama などの API キーを設定すれば、ブラウザ単体でチャット編集が使えます（API キーはブラウザの <code>localStorage</code> のみに保存され、運営サーバーへは一切送信されません）。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-semibold text-[#1B1A18]">
          4. 編集履歴と 1 クリック Undo・AGENTS.md 自動配置
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs">
          <li>
            AI が編集したファイル一覧と行数差分はチャット内および「編集履歴」タブに記録され、気に入らない変更は 1 クリックで直前の状態へ戻せます。
          </li>
          <li>
            フォルダ同期モーダルから <code>AGENTS.md</code> / <code>CLAUDE.md</code> / <code>.cursor/rules/shirube.mdc</code> を自動配置すると、外部のターミナルからエージェントを直接動かしても Shirube の仕様と Obsidian 連携ルールを守って編集してくれます。
          </li>
        </ul>
      </section>
    </div>
  );
}
