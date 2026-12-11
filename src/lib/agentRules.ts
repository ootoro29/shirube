import { SHIRUBE_APP_VERSION, SHIRUBE_SCHEMA_VERSION } from './version';

export type AgentRuleTargetId = 'agents_md' | 'claude_md' | 'cursor_mdc';

export interface AgentRuleTarget {
  id: AgentRuleTargetId;
  relPath: string;
  label: string;
  description: string;
}

export const AGENT_RULE_TARGETS: AgentRuleTarget[] = [
  {
    id: 'agents_md',
    relPath: 'AGENTS.md',
    label: 'AGENTS.md',
    description: 'Antigravity / OpenAI Codex / Gemini CLI 等の標準エージェント定義',
  },
  {
    id: 'claude_md',
    relPath: 'CLAUDE.md',
    label: 'CLAUDE.md',
    description: 'Claude Code が自動で読み込むプロジェクト指示ファイル',
  },
  {
    id: 'cursor_mdc',
    relPath: '.cursor/rules/shirube.mdc',
    label: '.cursor/rules/shirube.mdc',
    description: 'Cursor の常時適用ルール（alwaysApply: true）',
  },
];

function buildCoreShirubeRulesBody(): string {
  return `# 導（Shirube）ワークスペース操作ガイド

このディレクトリは **導（Shirube）** の構造化文書ワークスペース（スキーマ v${SHIRUBE_SCHEMA_VERSION} / アプリ v${SHIRUBE_APP_VERSION}）です。
Shirube の **双方向ライブ同期** が有効な間、このフォルダ内のファイルを直接編集すると **Shirube の画面へ自動でリアルタイム反映** されます（プロンプトのコピペや手動インポートは不要です）。

---

## 1. ディレクトリ構造（木構造モデル）

- **根（Root）と節（中間）はすべて「構成（\`deck.md\`）」**、**葉（末端）はすべて「ノート（\`nodes/*.node.md\`）」** です。
- 構成は子として「ノート」と「子構成（\`decks/<slug>/deck.md\`）」を任意の個数・深さで持てます。

\`\`\`text
./
├── _macros.json                  # 文書共通のカスタム LaTeX マクロ（JSON: {"\\\\R": "\\\\mathbb{R}"}）
├── deck.md                       # ルート構成
├── nodes/
│   └── <slug>.node.md            # ルート直下の子ノート（証明・導出・長文コード・図・文献）
└── decks/
    └── <sub-deck-slug>/          # 子構成（再帰ネスト可能）
        ├── deck.md
        ├── nodes/
        │   └── <slug>.node.md
        └── decks/
            └── ...
\`\`\`

---

## 2. \`deck.md\` の記法ルール（厳守）

Shirube のパーサーが壊れないよう、以下の構造を守って編集してください。

\`\`\`markdown
---
type: deck
title: 文書タイトル
subtitle: サブタイトル（任意）
shirube_schema: ${SHIRUBE_SCHEMA_VERSION}
---

# セクション見出し

## トピックセンテンス（1主張につき1つの ## 見出し）

$$
代表数式（任意・1主張につき最大1ブロック）
$$

\`\`\`python
# 短いコードスニペット（任意・1主張につき最大1ブロック）
\`\`\`

- 箇条書きの補足（任意・1主張につき1まとまり）
- 2項目目

![図のキャプション](data:image/png;base64,... または相対/URL)

- [子ノートタイトル](nodes/example.node.md)
- [子構成タイトル](decks/sub-deck/deck.md)
\`\`\`

### 重要な制約
1. **見出しレベル**: \`# \` がセクション、\`## \` がトピックセンテンス（主張）です。\`deck.md\` 内で \`### \` 以降は使わず、詳しい内容は \`nodes/*.node.md\` へ分離してください。
2. **子リンクの書式**: 必ず箇条書きで \`- [タイトル](nodes/<slug>.node.md)\` または \`- [タイトル](decks/<slug>/deck.md)\` と記述します。リンク先ファイルは必ず実在させてください。
3. **複数行の数式**: \`$$\` は必ず前後に改行を入れた独立行に記述してください（\`$$\\begin{aligned} ... \\end{aligned}$$\` のように 1 行に詰め込まない）。

---

## 3. \`nodes/*.node.md\` の記法ルール

\`\`\`markdown
---
type: node
title: ノートタイトル
---

ここに証明・導出・長文コード・参考文献・図などを自由な Markdown + LaTeX で記述します。
\`\`\`

- ノートのファイル名は ASCII のスラッグ（例: \`spectral-theorem-proof.node.md\`）を推奨します。
- 既存のリンクを壊さないよう、ファイル名を変更した場合は親 \`deck.md\` 側のリンクも同時に更新してください。

---

## 4. 編集後の自動検証（Shirube CLI が利用可能な場合）

Shirube リポジトリの CLI（\`shirube.sh\` / \`node scripts/shirube.mjs\`）が使える環境では、編集後に以下で構造チェックや \`.shirube\` パッケージ化を自動実行できます。

\`\`\`bash
# 構成ツリーとリンクの一覧を JSON で確認
./shirube.sh inspect <このディレクトリ> --json

# Frontmatter・リンク切れ・_macros.json の構文を検証（正常終了: exit 0）
./shirube.sh validate <このディレクトリ>

# 単一ファイル (.shirube) へパック / 展開
./shirube.sh pack <このディレクトリ> output.shirube
./shirube.sh unpack input.shirube <展開先ディレクトリ>
\`\`\`

---

## 5. エージェントの行動指針

- ユーザーから「ノートを補完して」「セクションを追加して」「証明を検証して」「整理して」等の依頼を受けたら、**このフォルダのファイルを直接読み書きして完結**させてください。
- 既存の Frontmatter（\`type\`, \`title\`, \`shirube_schema\`）や他セクションの内容を意図せず消さないよう注意してください。
- 新しいカスタム LaTeX マクロを導入した場合は \`_macros.json\` にも追記してください。
`;
}

export function buildAgentRuleFileContent(targetId: AgentRuleTargetId): string {
  const body = buildCoreShirubeRulesBody();
  if (targetId === 'cursor_mdc') {
    return `---
description: 導（Shirube）木構造ドキュメントの編集・自動同期ルール
globs:
  - "**/deck.md"
  - "**/nodes/*.node.md"
  - "**/_macros.json"
alwaysApply: true
---

${body}`;
  }
  return body;
}
