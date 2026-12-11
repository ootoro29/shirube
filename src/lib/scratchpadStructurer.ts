import type { ClaimItem, DeckSection, NodeItem } from '@/types/shirube';
import { makeId } from './tree';

export interface MechanicalConversionResult {
  sections: DeckSection[];
  stats: {
    sections: number;
    claims: number;
    notes: number;
  };
}

/**
 * Deterministically converts a structured (or semi-structured) Markdown memo
 * into Shirube `DeckSection[]` (with Claims, key formulas, short code snippets,
 * and attached detail Notes) without overwriting any existing content.
 *
 * Rules:
 * - `# Heading` -> new `DeckSection`
 * - `## Heading` -> new `ClaimItem`
 * - First `$$ ... $$` block under a claim -> `claim.keyFormula`
 * - First short fenced code block (<= 10 lines, non-diagram) -> `claim.keyCode`
 * - Remaining prose / `###` subheadings / long code / diagrams under a claim -> attached `NodeItem`
 * - If no `#` / `##` headings exist, top-level bullets or paragraphs become `ClaimItem`s
 */
export function convertMarkdownMemoToSections(
  rawMarkdown: string,
  options?: { defaultSectionHeading?: string }
): MechanicalConversionResult {
  const source = rawMarkdown.trim();
  if (!source) {
    return { sections: [], stats: { sections: 0, claims: 0, notes: 0 } };
  }

  const lines = source.split(/\r?\n/);

  interface RawClaimBucket {
    topicSentence: string;
    bodyLines: string[];
  }
  interface RawSectionBucket {
    heading: string;
    claims: RawClaimBucket[];
    looseLines: string[];
  }

  const rawSections: RawSectionBucket[] = [];
  let currentSec: RawSectionBucket | null = null;
  let currentClaim: RawClaimBucket | null = null;
  let inCode = false;
  let inMath = false;

  const ensureSection = (fallbackHeading?: string): RawSectionBucket => {
    if (!currentSec) {
      currentSec = {
        heading: fallbackHeading || options?.defaultSectionHeading || 'メモからの構成',
        claims: [],
        looseLines: [],
      };
      rawSections.push(currentSec);
    }
    return currentSec;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inCode && !inMath && /^<!--.*-->$/.test(trimmed)) {
      continue;
    }
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      if (currentClaim) currentClaim.bodyLines.push(line);
      else ensureSection().looseLines.push(line);
      continue;
    }
    if (!inCode && trimmed === '$$') {
      inMath = !inMath;
      if (currentClaim) currentClaim.bodyLines.push(line);
      else ensureSection().looseLines.push(line);
      continue;
    }

    if (!inCode && !inMath && /^#\s+(.+)$/.test(trimmed)) {
      currentClaim = null;
      currentSec = {
        heading: trimmed.replace(/^#\s+/, '').trim(),
        claims: [],
        looseLines: [],
      };
      rawSections.push(currentSec);
      continue;
    }

    if (!inCode && !inMath && /^##\s+(.+)$/.test(trimmed)) {
      const sec = ensureSection();
      currentClaim = {
        topicSentence: trimmed.replace(/^##\s+/, '').trim(),
        bodyLines: [],
      };
      sec.claims.push(currentClaim);
      continue;
    }

    if (currentClaim) {
      currentClaim.bodyLines.push(line);
    } else if (trimmed.length > 0 || currentSec) {
      ensureSection().looseLines.push(line);
    }
  }

  let totalClaims = 0;
  let totalNotes = 0;

  const finalizeClaimBucket = (bucket: RawClaimBucket): ClaimItem | null => {
    let keyFormula = '';
    let keyCode: { language: string; code: string } | undefined;
    const noteLines: string[] = [];
    let seenNoteSubheading = false;

    let idx = 0;
    const body = bucket.bodyLines;
    while (idx < body.length) {
      const line = body[idx];
      const trimmed = line.trim();

      if (/^###+\s+/.test(trimmed)) {
        seenNoteSubheading = true;
      }

      // 1. Extract first display math block as keyFormula.
      // If it appears AFTER a `###` note subheading (e.g. appended via `+ $$ メモへ`
      // right after `+ メモへ`), keep it in the note body as well so it is never lost.
      if (!keyFormula && trimmed.startsWith('$$')) {
        const startIdx = idx;
        if (trimmed.endsWith('$$') && trimmed.length > 4) {
          keyFormula = trimmed.slice(2, -2).trim();
          if (seenNoteSubheading) noteLines.push(line);
          idx++;
          continue;
        }
        const mathLines: string[] = [];
        if (trimmed.length > 2) mathLines.push(trimmed.slice(2));
        idx++;
        while (idx < body.length) {
          const ml = body[idx];
          const mt = ml.trim();
          if (mt === '$$') {
            idx++;
            break;
          }
          if (mt.endsWith('$$') && mt.length > 2) {
            mathLines.push(mt.slice(0, -2));
            idx++;
            break;
          }
          mathLines.push(ml);
          idx++;
        }
        keyFormula = mathLines.join('\n').trim();
        if (seenNoteSubheading) {
          for (let k = startIdx; k < idx; k++) {
            noteLines.push(body[k]);
          }
        }
        continue;
      }

      // 2. Extract first short non-diagram code block as keyCode
      if (!keyCode && trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim().toLowerCase();
        const codeLines: string[] = [];
        const startIdx = idx;
        idx++;
        while (idx < body.length && !body[idx].trim().startsWith('```')) {
          codeLines.push(body[idx]);
          idx++;
        }
        if (idx < body.length) idx++; // skip closing ```
        const isDiagram = lang === 'mermaid' || lang === 'svg';
        if (!isDiagram && codeLines.length > 0 && codeLines.length <= 10) {
          keyCode = { language: lang || 'text', code: codeLines.join('\n').trimEnd() };
        } else {
          // Keep long code or diagrams in the detail note
          for (let k = startIdx; k < idx; k++) {
            noteLines.push(body[k]);
          }
        }
        continue;
      }

      noteLines.push(line);
      idx++;
    }

    // Drop placeholder-only lines like bare "-" or "•"
    const cleanedNoteLines = noteLines.filter((l) => !/^\s*[-*•]\s*$/.test(l));
    const noteContent = cleanedNoteLines.join('\n').trim();

    // Skip empty template placeholder claims like `## 要点・メモ\n- `
    if (
      !keyFormula &&
      !keyCode &&
      !noteContent &&
      /^(?:要点・メモ|メモ|TODO)$/i.test(bucket.topicSentence.trim())
    ) {
      return null;
    }

    const children: NodeItem[] = [];
    if (noteContent) {
      const firstSubHeading = noteContent.match(/^###+\s+(.+)$/m)?.[1]?.trim();
      const noteTitle =
        firstSubHeading ||
        `${bucket.topicSentence.replace(/\$[^$]+\$/g, '').trim().slice(0, 26) || 'メモ'}（詳細）`;
      children.push({
        kind: 'node',
        id: makeId('node'),
        title: noteTitle,
        status: 'draft',
        content: noteContent,
      });
      totalNotes++;
    }

    totalClaims++;
    return {
      id: makeId('claim'),
      topicSentence: bucket.topicSentence,
      keyFormula,
      ...(keyCode ? { keyCode } : {}),
      children,
    };
  };

  const sections: DeckSection[] = rawSections
    .map((sec) => {
      const claims: ClaimItem[] = [];

      // Convert any loose lines before the first `##` into claims
      const looseTrimmed = sec.looseLines.join('\n').trim();
      if (looseTrimmed) {
        const blocks = looseTrimmed.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
        for (const block of blocks) {
          const blockLines = block.split('\n');
          const allBullets = blockLines.every((l) => /^[-*•]\s+/.test(l.trim()));
          if (allBullets) {
            for (const bl of blockLines) {
              const text = bl.trim().replace(/^[-*•]\s+/, '').trim();
              if (!text) continue;
              totalClaims++;
              claims.push({
                id: makeId('claim'),
                topicSentence: text,
                keyFormula: '',
                children: [],
              });
            }
          } else if (blockLines.length === 1 && !block.startsWith('```') && !block.startsWith('$$')) {
            totalClaims++;
            claims.push({
              id: makeId('claim'),
              topicSentence: block.replace(/^[-*•]\s+/, '').trim(),
              keyFormula: '',
              children: [],
            });
          } else {
            // Multi-line paragraph/code/math block -> claim + detail note
            const firstLine =
              blockLines.find((l) => l.trim() && !l.trim().startsWith('```') && !l.trim().startsWith('$$'))
                ?.replace(/^[-*•#]+\s*/, '')
                .trim() || sec.heading;
            const finalized = finalizeClaimBucket({
              topicSentence: firstLine.slice(0, 80),
              bodyLines: blockLines,
            });
            if (finalized) claims.push(finalized);
          }
        }
      }

      for (const bucket of sec.claims) {
        const finalized = finalizeClaimBucket(bucket);
        if (finalized) claims.push(finalized);
      }

      if (claims.length === 0) return null;
      return {
        id: makeId('sec'),
        heading: sec.heading,
        claims,
      };
    })
    .filter((s): s is DeckSection => s !== null);

  return {
    sections,
    stats: {
      sections: sections.length,
      claims: totalClaims,
      notes: totalNotes,
    },
  };
}

export type StudyAssistAction = 'proof' | 'code' | 'diagram' | 'logic-check';

/**
 * Builds a focused, low-friction prompt for delegating tedious study tasks
 * (rigorous LaTeX proofs, verification code, diagrams, or logic-error auditing with diffs)
 * to the integrated coding agent.
 */
export function buildStudyAssistPrompt(params: {
  action: StudyAssistAction;
  targetLabel: string;
  targetFileHint: string;
  excerpt?: string;
}): string {
  const { action, targetLabel, targetFileHint, excerpt } = params;
  const excerptBlock = excerpt?.trim()
    ? `\n\n[対象範囲の抜粋]\n\`\`\`markdown\n${excerpt.trim()}\n\`\`\``
    : '';

  if (action === 'proof') {
    return (
      `${targetLabel}（${targetFileHint}）について、記号の定義・前提条件を明記したうえで厳密な数式・証明（LaTeX / aligned 環境）を補完し、該当ファイルへ直接追記してください。` +
      excerptBlock
    );
  }
  if (action === 'code') {
    return (
      `${targetLabel}（${targetFileHint}）の内容を数値実験・動作確認できる簡潔な検証コード（Python / NumPy 等）を作成し、該当ファイルへコードブロックとして追記してください。` +
      excerptBlock
    );
  }
  if (action === 'diagram') {
    return (
      `${targetLabel}（${targetFileHint}）の概念・手順・依存関係を直感的に理解できる Mermaid またはインライン SVG 図解を作成し、該当ファイルへ挿入してください（矢印ラベルの視認性にも配慮してください）。` +
      excerptBlock
    );
  }
  return (
    `${targetLabel}（${targetFileHint}）の数学的・論理的な正しさを厳密に検証してください。\n` +
    `1. 誤り・飛躍・前提条件の抜け・符号ミス等があれば、箇所と理由を箇条書きで明確に指摘してください。\n` +
    `2. 指摘した箇所を該当ファイル上で直接修正してください（変更差分として確認・採用または 1 クリックで元に戻せるようにします）。` +
    excerptBlock
  );
}
