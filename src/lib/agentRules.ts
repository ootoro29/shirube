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

## 4. プログラマブル図形の作成と挿入（Mermaid / SVG）

導（Shirube）は **Mermaid** と **インライン SVG** をネイティブ描画できます。画像ファイルを別途生成しなくても、コードとして直接図形を記述・編集できます。

### ノート（\`nodes/*.node.md\`）内での記述
1. **フローチャート・証明依存図・シーケンス図・状態遷移図** → \`\`\`mermaid コードブロックを使用：
   \`\`\`mermaid
   flowchart TD
     A["前提"] --> B["補題"] --> C["主定理"]
   \`\`\`
2. **数学の座標・ベクトル・可換図式・幾何・精密ブロック図** → \`\`\`svg コードブロックを使用：
   - 必ず \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H">\` を明記してください。
   - 配色は Shirube の紙とインク基調（背景 \`#FAF9F6\`、主線 \`#1B1A18\`、強調 \`#2B4C7E\` / \`#2C5E47\`、補助枠 \`#E6E2D8\`）を推奨します。
   - **矢印や線の上に文字を置く場合**は、線が文字に被らないよう文字の背後に白い角丸バッジ（\`<rect fill="#FFFFFF" stroke="#CFC9BC" rx="4" />\`）を敷くか、\`paint-order="stroke" stroke="#FAF9F6" stroke-width="3.5"\` で白フチを付けて視認性を確保してください。
   - セキュリティのため \`<script>\` や \`on*\` イベント属性は使用しないでください（自動サニタイズされます）。

### 構成（\`deck.md\`）上での添付
- トピックセンテンスへ図版を添える場合は、\`![図のキャプション](data:image/svg+xml;charset=utf-8,<URLエンコード済みSVG>)\` 形式で記述すると、構成画面およびスライド表示の両方に高精細に表示されます。

---

## 5. Obsidian 連携（\`[[Wikilink]]\`・YAML Frontmatter・MOC）

導（Shirube）のフォルダは Obsidian の Vault 内へそのまま配置して併用できます。以下のルールを守ることで、Shirube の木構造と Obsidian のグラフ構造を両立できます。

- **\`[[Wikilink]]\` による横断リンク**: ノート（\`nodes/*.node.md\`）内では \`[[ノートタイトル]]\` や \`[[ノートタイトル|表示名]]\` を使って、同じ文書内の別ノートや Obsidian Vault 内の外部ノートへ自由にリンクを張れます。Shirube のプレビューではクリックで直接ジャンプでき、リンク先ノートには自動で「参照元（バックリンク）」が表示されます。
- **YAML Frontmatter の保持**: 既存の \`deck.md\` や \`nodes/*.node.md\` に \`tags\`・\`aliases\`・\`cssclasses\` などの Obsidian 用プロパティがある場合は、編集時に消さずにそのまま保持してください。必要に応じて \`tags\` や \`aliases\` を追記しても構いません。
- **\`00_INDEX.md\`（MOC）**: Obsidian 書き出し時に生成される \`00_INDEX.md\` は Obsidian グラフビュー用の目次ファイルです。Shirube 本体の構造は \`deck.md\` が正（Single Source of Truth）なので、構成変更は必ず \`deck.md\` と \`nodes/*.node.md\` に対して行ってください。

---

## 6. エージェントによる自動セットアップ＆ブリッジ連携の判断材料

ユーザーから「Shirube の連携設定をして」「Web 版と繋ぎたい」等の依頼を受けた場合、エージェントは以下の情報をもとに環境を自動診断・セットアップできます。

- **ローカル CLI 検出**: \`which agy claude codex gemini\`（Windows は \`where\`）で利用可能なエージェント CLI を判定します。
- **ローカルブリッジサーバー**:
  - 起動コマンド: \`./shirube.sh bridge --port 3001\`（Windows: \`shirube.bat bridge\` / OS共通: \`node scripts/agent-bridge.mjs --port 3001\`）
  - Web 版（HTTPS）から安全に接続する場合は \`--token <任意の秘密文字列>\` を付与し、Shirube の「AIチャット → ⚙ → ローカル CLI ブリッジ」へ URL（\`http://localhost:3001\`）とトークンを設定するよう案内します。
  - ヘルスチェック: \`GET http://localhost:3001/api/health\`（IPv4/IPv6 両対応・CORS / Private Network Access ヘッダー付与済み）
  - チャット実行 API: \`POST http://localhost:3001/api/chat\`
- **ローカル版アプリ起動**: \`./shirube.sh start\`（既定で高速静的サーバー \`:3000\` とブリッジ \`:3001\` を同時起動）

---

## 7. 編集後の自動検証（Shirube CLI が利用可能な場合）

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

## 8. 汎用構造仕様（\`shirube-structure/v1\`）と和英メモ連携

- メモ帳（\`scratchpad.md\`）の機械的変換は、まず汎用 JSON 構造仕様（\`shirube-structure/v1\`）へコンパイルされます。
- ユーザーから「構造仕様を洗練して」「英語論文を日本語化して構成に反映して」等の依頼が来た場合は、各セクション（\`heading\` / \`headingJa\`）と主張（\`topic\` / \`topicJa\` / \`formula\` / \`code\` / \`notes\`）を整理した上で \`deck.md\` と \`nodes/*.node.md\` へ直接反映してください。
- 英語論文の和訳・要約を \`scratchpad.md\` へ追記する場合は、\`## 主張\` の直下に \`### 和訳・解説\` を配置すると、Shirube の機械的変換および構造仕様コンパイラと完全に互換になります。

---

## 9. エージェントの行動指針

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
