import type { ClaimItem, DeckSection, NodeItem } from '@/types/shirube';
import { makeId } from './tree';

export type StructureLanguageMode = 'auto' | 'ja' | 'en' | 'bilingual';

export interface StructureSpecNote {
  title: string;
  content: string;
}

export interface StructureSpecClaim {
  /** Primary topic sentence (or English original in bilingual mode) */
  topic: string;
  /** Optional Japanese topic sentence / summary for bilingual workflows */
  topicJa?: string;
  /** Optional key display LaTeX formula (without surrounding $$) */
  formula?: string;
  /** Optional short code snippet */
  code?: {
    language: string;
    code: string;
  };
  /** Optional supporting bullet list */
  bullets?: string[];
  /** Attached detail notes */
  notes?: StructureSpecNote[];
}

export interface StructureSpecSection {
  heading: string;
  /** Optional Japanese section heading for bilingual workflows */
  headingJa?: string;
  claims: StructureSpecClaim[];
}

/**
 * Generic, human- and AI-editable Intermediate Representation (IR) for Shirube structural conversion.
 * Mechanical memo-to-deck conversion compiles Markdown into this spec first, and either a human
 * or a coding agent can inspect, refine, translate, or directly author this JSON spec before
 * applying it into Shirube's tree (`DeckSection[]`).
 */
export interface ShirubeStructureSpec {
  specVersion: 'shirube-structure/v1';
  language?: StructureLanguageMode;
  sections: StructureSpecSection[];
}

export interface StructureRenderResult {
  sections: DeckSection[];
  stats: {
    sections: number;
    claims: number;
    notes: number;
  };
}

/**
 * Formats a ShirubeStructureSpec as clean, readable JSON.
 */
export function formatStructureSpec(spec: ShirubeStructureSpec): string {
  return JSON.stringify(spec, null, 2);
}

/**
 * Parses and validates a JSON string (optionally fenced in ```json ... ```) into a ShirubeStructureSpec.
 */
export function parseStructureSpec(rawText: string): {
  ok: true;
  spec: ShirubeStructureSpec;
} | {
  ok: false;
  error: string;
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) {
    return { ok: false, error: '構造仕様 JSON が空です。' };
  }
  try {
    const parsed = JSON.parse(cleaned) as Partial<ShirubeStructureSpec>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sections)) {
      return {
        ok: false,
        error: '`sections` 配列を含む JSON オブジェクトを指定してください。',
      };
    }
    const sections: StructureSpecSection[] = [];
    for (const rawSec of parsed.sections) {
      if (!rawSec || typeof rawSec !== 'object') continue;
      const heading = String(rawSec.heading || '').trim();
      const headingJa = rawSec.headingJa ? String(rawSec.headingJa).trim() : undefined;
      if (!heading && !headingJa) continue;
      const claims: StructureSpecClaim[] = [];
      for (const rawClaim of Array.isArray(rawSec.claims) ? rawSec.claims : []) {
        if (!rawClaim || typeof rawClaim !== 'object') continue;
        const topic = String(rawClaim.topic || '').trim();
        const topicJa = rawClaim.topicJa ? String(rawClaim.topicJa).trim() : undefined;
        if (!topic && !topicJa) continue;
        const formula = rawClaim.formula ? String(rawClaim.formula).trim() : undefined;
        const code =
          rawClaim.code &&
          typeof rawClaim.code === 'object' &&
          typeof rawClaim.code.code === 'string' &&
          rawClaim.code.code.trim()
            ? {
                language: String(rawClaim.code.language || 'text').trim() || 'text',
                code: rawClaim.code.code,
              }
            : undefined;
        const bullets = Array.isArray(rawClaim.bullets)
          ? rawClaim.bullets.map((b) => String(b).trim()).filter(Boolean)
          : undefined;
        const notes = Array.isArray(rawClaim.notes)
          ? rawClaim.notes
              .filter((n) => n && typeof n === 'object' && String(n.content || '').trim())
              .map((n) => ({
                title: String(n.title || '詳細メモ').trim() || '詳細メモ',
                content: String(n.content || '').trim(),
              }))
          : undefined;

        claims.push({
          topic: topic || topicJa || '',
          ...(topicJa ? { topicJa } : {}),
          ...(formula ? { formula } : {}),
          ...(code ? { code } : {}),
          ...(bullets && bullets.length > 0 ? { bullets } : {}),
          ...(notes && notes.length > 0 ? { notes } : {}),
        });
      }
      if (claims.length > 0) {
        sections.push({
          heading: heading || headingJa || '無題セクション',
          ...(headingJa ? { headingJa } : {}),
          claims,
        });
      }
    }
    return {
      ok: true,
      spec: {
        specVersion: 'shirube-structure/v1',
        language: parsed.language || 'auto',
        sections,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: `JSON の構文エラー: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Renders a ShirubeStructureSpec into concrete Shirube `DeckSection[]`,
 * honoring the requested language display mode (`auto` / `ja` / `en` / `bilingual`).
 */
export function renderStructureSpecToDeckSections(
  spec: ShirubeStructureSpec,
  options?: { languageMode?: StructureLanguageMode }
): StructureRenderResult {
  const mode = options?.languageMode || spec.language || 'auto';
  let totalClaims = 0;
  let totalNotes = 0;

  const sections: DeckSection[] = [];

  for (const sec of spec.sections) {
    const resolvedHeading =
      mode === 'en'
        ? sec.heading
        : mode === 'bilingual' && sec.headingJa && sec.headingJa !== sec.heading
          ? `${sec.headingJa}（${sec.heading}）`
          : sec.headingJa || sec.heading;

    const claims: ClaimItem[] = [];
    for (const c of sec.claims) {
      // In `auto` and `ja` modes, prioritize the user's own Japanese summary (`topicJa`) when written
      const useJapanesePrimary = mode !== 'en' && mode !== 'bilingual' && Boolean(c.topicJa);
      const resolvedTopic = useJapanesePrimary
        ? c.topicJa!
        : mode === 'bilingual' && c.topicJa && c.topicJa !== c.topic
          ? `${c.topicJa}（${c.topic}）`
          : c.topic;

      const children: NodeItem[] = [];
      const specNotes = c.notes ? [...c.notes] : [];

      // When Japanese summary is promoted to topicSentence, preserve the English original inside the first note
      if (useJapanesePrimary && c.topic && c.topic !== c.topicJa) {
        if (specNotes.length > 0) {
          if (!specNotes[0].content.includes(c.topic)) {
            specNotes[0] = {
              ...specNotes[0],
              content: `> [Original] ${c.topic}\n\n${specNotes[0].content}`,
            };
          }
        } else {
          specNotes.push({
            title: '原文（Original）',
            content: `> ${c.topic}`,
          });
        }
      }

      for (const n of specNotes) {
        children.push({
          kind: 'node',
          id: makeId('node'),
          title: n.title,
          status: 'draft',
          content: n.content,
        });
        totalNotes++;
      }

      claims.push({
        id: makeId('claim'),
        topicSentence: resolvedTopic,
        keyFormula: c.formula || '',
        ...(c.code ? { keyCode: c.code } : {}),
        ...(c.bullets && c.bullets.length > 0
          ? { keyBullets: c.bullets.map((b) => (b.startsWith('- ') ? b : `- ${b}`)).join('\n') }
          : {}),
        children,
      });
      totalClaims++;
    }

    if (claims.length > 0) {
      sections.push({
        id: makeId('sec'),
        heading: resolvedHeading,
        claims,
      });
    }
  }

  return {
    sections,
    stats: {
      sections: sections.length,
      claims: totalClaims,
      notes: totalNotes,
    },
  };
}

/**
 * Builds a prompt for a coding agent to intervene directly on a ShirubeStructureSpec
 * (refining logical grouping, translating English claims to Japanese, extracting formulas, etc.)
 * and apply the result cleanly into the Shirube workspace (`deck.md` / `nodes/`).
 */
export function buildStructureSpecInterventionPrompt(params: {
  spec: ShirubeStructureSpec;
  goal: 'refine-ja' | 'bilingual' | 'reorganize';
  paperTitle?: string;
}): string {
  const specJson = formatStructureSpec(params.spec);
  const titleHint = params.paperTitle ? `対象文書「${params.paperTitle}」の` : '';
  const goalInstruction =
    params.goal === 'refine-ja'
      ? '英語のセクション見出し・トピックセンテンスを自然な日本語の主張（headingJa / topicJa）へ咀嚼・要約し、重要数式は `formula` へ整理した上で、Shirube の `deck.md` と `nodes/*.node.md` へ直接反映してください（英語原文は詳細ノートに引用として残してください）。'
      : params.goal === 'bilingual'
        ? '各セクションと主張について、英語原文（`heading` / `topic`）を保ちつつ日本語要約（`headingJa` / `topicJa`）を補完した和英対訳構成として `deck.md` と `nodes/*.node.md` へ直接反映してください。'
        : '論理の重複を統合し、パラグラフライティングの観点で「主張 → 数式 → 根拠ノート」が最も明快になるようセクション構造を再編して `deck.md` と `nodes/*.node.md` へ直接反映してください。';

  return [
    `${titleHint}汎用構造仕様（\`shirube-structure/v1\`）に対して直接介入・洗練を行ってください。`,
    '',
    `### 指示`,
    goalInstruction,
    '',
    `### 現在の構造仕様（自動生成 IR）`,
    '```json',
    specJson.slice(0, 12000),
    '```',
  ].join('\n');
}

/**
 * Builds a friendly, human-readable collaborative reading prompt for a paper paragraph,
 * equation, or section (keeping technical workspace rules out of the user's sight since
 * they already live in AGENTS.md / CLAUDE.md).
 */
export function buildBilingualReadingPrompt(params: {
  scope: 'paragraph' | 'section' | 'equation';
  heading?: string;
  text: string;
  mode: 'ja-summary' | 'bilingual-note' | 'intuition';
}): string {
  const scopeLabel =
    params.scope === 'section'
      ? `「${params.heading || 'この節'}」`
      : params.scope === 'equation'
        ? 'この数式'
        : 'この段落';

  const question =
    params.mode === 'intuition'
      ? `${scopeLabel}について、各記号の意味と「なぜこういう形・手法になるのか」を直感的にかみ砕いて教えてください（必要ならメモ帳にも追記してください）。`
      : params.mode === 'bilingual-note'
        ? `${scopeLabel}を専門用語を残しつつ日本語でかみ砕き、英語の重要表現と対応付けた和英メモとしてメモ帳へ追記してください。`
        : `${scopeLabel}の主張を 1 文の日本語に要約し、根拠のポイントを箇条書きでかみ砕いて説明してください（メモ帳にも追記してください）。`;

  return [
    question,
    '',
    '（補足したい疑問があればここに書き足して送信してください）',
    '',
    `> ${params.text.slice(0, 2000).replace(/\n+/g, '\n> ')}`,
  ].join('\n');
}
