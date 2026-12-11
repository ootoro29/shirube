import type { DeckItem, ShirubeDocument } from '@/types/shirube';

export type AgentPresetId = 'slides' | 'article' | 'review' | 'workspace';

export interface AgentPreset {
  id: AgentPresetId;
  label: string;
  description: string;
  instruction: string;
}

export const AGENT_PRESETS: AgentPreset[] = [
  {
    id: 'slides',
    label: '発表スライド清書（Marp / Reveal.js）',
    description: 'トピックセンテンスを見出しに、数式・箇条書き・図を整理した発表用スライドを生成',
    instruction: `以下の「導（Shirube）」の構造化データ（構成とノート）をもとに、対外発表用の Marp Markdown スライドを作成してください。
- 各セクション見出し（#）およびトピックセンテンス（##）の論理順序を維持すること。
- 1スライドの情報量を過密にせず、詳細な証明や長文コード（ノート）は補足・スピーカーノートへ回すこと。
- カスタム LaTeX マクロは標準 KaTeX / MathJax で描画できるように展開または定義を含めること。`,
  },
  {
    id: 'article',
    label: '論文・技術記事ドラフト生成',
    description: 'パラグラフライティングの骨格とノートを展開し、一貫性のある記事・論文草稿を執筆',
    instruction: `以下の「導（Shirube）」の構造化データをもとに、論理の一貫性を保った技術解説記事（または論文の Method / Background セクション）のドラフトを執筆してください。
- 各トピックセンテンスをパラグラフの冒頭文（結論）として活かすこと。
- 紐づくノート内の前提条件・記号の定義・数式導出・コード例を本文へ滑らかに統合すること。
- 未検証（draft）のノートがある箇所は、補足が必要な旨をコメントで明示すること。`,
  },
  {
    id: 'review',
    label: '論理・証明の厳密性レビュー',
    description: '前提条件の抜け、論理の飛躍、記号の未定義、反例の可能性をチェック',
    instruction: `以下の「導（Shirube）」の構造化データについて、数学的・技術的な厳密性の観点からレビューしてください。
1. 各トピックセンテンスが紐づくノートによって十分に根拠づけられているか。
2. 前提条件の欠落、記号の未定義、論理の飛躍がないか。
3. 改善すべき具体的な修正案を、対象のトピックセンテンス・ノート名とともに箇条書きで提示すること。`,
  },
  {
    id: 'workspace',
    label: 'フォルダ構造リポジトリ連携（AGENT_PROMPT.md）',
    description: 'Claude Code / Cursor 等にフォルダごと渡して編集・追記させるための指示書',
    instruction: `このフォルダは「導（Shirube）」の構造化ドキュメントです。
- \`_macros.json\`: 共通のカスタム LaTeX マクロ定義
- \`deck.md\`: 構成（# セクション / ## トピックセンテンス / 代表数式・コード・箇条書き / 子への相対リンク）
- \`nodes/*.node.md\`: 各主張に紐づく根拠・導出・長文コード（status: draft | verified）
- \`decks/<subdeck>/deck.md\`: ネストした子「構成」

コーディングエージェントへの指示:
- 既存の \`deck.md\` および \`nodes/*.node.md\` の Frontmatter 形式と相対パスリンクを壊さずに編集・追記してください。
- 新しく導出や実装を追加した場合は \`status: draft\` としてノートを作成し、人間が検証した後に \`verified\` へ昇格させます。`,
  },
];

function serializeDeckTreeForContext(deck: DeckItem, depth: number): string {
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  lines.push(`${indent}### [構成 Depth ${depth + 1}] ${deck.title}`);
  if (deck.subtitle) lines.push(`${indent}副題: ${deck.subtitle}`);

  for (const sec of deck.sections) {
    lines.push('');
    lines.push(`${indent}#### セクション: ${sec.heading || '（無題）'}`);
    for (const claim of sec.claims) {
      lines.push(`${indent}- **主張**: ${claim.topicSentence || '（未入力）'}`);
      if (claim.keyFormula.trim()) {
        lines.push(`${indent}  - 代表式: \`$${claim.keyFormula.trim()}$\``);
      }
      if (claim.keyCode?.code.trim()) {
        lines.push(
          `${indent}  - コード (${claim.keyCode.language}):\n\`\`\`${claim.keyCode.language}\n${claim.keyCode.code.trimEnd()}\n\`\`\``
        );
      }
      if (claim.keyBullets?.trim()) {
        lines.push(`${indent}  - 箇条書き補足:\n${claim.keyBullets.trimEnd()}`);
      }
      if (claim.images && claim.images.length > 0) {
        lines.push(
          `${indent}  - 添付図: ${claim.images
            .map((img) => img.caption || img.name)
            .join(', ')}`
        );
      }
      for (const child of claim.children) {
        if (child.kind === 'node') {
          lines.push(
            `${indent}  - **[ノート: ${child.title} (${child.status})]**\n${child.content.trim() || '（内容なし）'}`
          );
          if (child.images && child.images.length > 0) {
            lines.push(
              `${indent}    - ノート添付図: ${child.images
                .map((img) => img.caption || img.name)
                .join(', ')}`
            );
          }
        } else {
          lines.push(serializeDeckTreeForContext(child, depth + 1));
        }
      }
    }
  }

  return lines.join('\n');
}

export function buildAgentPromptText(
  doc: ShirubeDocument,
  presetId: AgentPresetId
): string {
  const preset =
    AGENT_PRESETS.find((p) => p.id === presetId) ?? AGENT_PRESETS[0];

  const macrosJson = JSON.stringify(doc.macros, null, 2);
  const treeContext = serializeDeckTreeForContext(doc.root, 0);

  return `# 導（Shirube）コーディングエージェント連携プロンプト

## 指示（${preset.label}）
${preset.instruction}

## カスタム LaTeX マクロ (_macros.json)
\`\`\`json
${macrosJson}
\`\`\`

## 構造化ドキュメント本体
${treeContext}
`;
}
