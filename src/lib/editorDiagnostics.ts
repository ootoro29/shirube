import katex from 'katex';

export interface EditorDiagnostic {
  line: number;
  source: 'latex' | 'markdown';
  message: string;
}

/**
 * Validates Markdown structure (unclosed code fences, broken link syntax)
 * and LaTeX math blocks/inline math using KaTeX with throwOnError: true.
 */
export function diagnoseMarkdownAndLatex(
  text: string,
  macros: Record<string, string>,
  mode: 'markdown' | 'formula' = 'markdown'
): EditorDiagnostic[] {
  if (!text.trim()) return [];
  const diagnostics: EditorDiagnostic[] = [];

  if (mode === 'formula') {
    try {
      katex.renderToString(text.trim(), {
        displayMode: true,
        macros: { ...macros },
        throwOnError: true,
        strict: false,
      });
    } catch (err) {
      diagnostics.push({
        line: 1,
        source: 'latex',
        message: cleanKatexMessage(err),
      });
    }
    return diagnostics;
  }

  const lines = text.split(/\r?\n/);
  let inCodeFence = false;
  let codeFenceStartLine = 0;
  let inDisplayMath = false;
  let mathStartLine = 0;
  let mathBuffer: string[] = [];

  const checkMathExpr = (expr: string, displayMode: boolean, line: number) => {
    const trimmed = expr.trim();
    if (!trimmed) return;
    try {
      katex.renderToString(trimmed, {
        displayMode,
        macros: { ...macros },
        throwOnError: true,
        strict: false,
      });
    } catch (err) {
      diagnostics.push({
        line,
        source: 'latex',
        message: cleanKatexMessage(err),
      });
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    // Code fence tracking
    if (trimmed.startsWith('```')) {
      if (!inCodeFence) {
        inCodeFence = true;
        codeFenceStartLine = lineNum;
      } else {
        inCodeFence = false;
      }
      continue;
    }
    if (inCodeFence) continue;

    // Display math block tracking
    if (!inDisplayMath) {
      if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
        checkMathExpr(trimmed.slice(2, -2), true, lineNum);
        continue;
      }
      if (trimmed.startsWith('$$')) {
        inDisplayMath = true;
        mathStartLine = lineNum;
        mathBuffer = trimmed.length > 2 ? [trimmed.slice(2)] : [];
        continue;
      }
    } else {
      if (trimmed.endsWith('$$')) {
        if (trimmed.length > 2) mathBuffer.push(trimmed.slice(0, -2));
        checkMathExpr(mathBuffer.join('\n'), true, mathStartLine);
        inDisplayMath = false;
        mathBuffer = [];
        continue;
      }
      mathBuffer.push(raw);
      continue;
    }

    // Inline math checks on normal lines (ignore inline code spans `...`)
    const withoutCode = raw.replace(/`[^`]*`/g, '');
    // Count unescaped single $ signs
    const dollarMatches = withoutCode.match(/(?<!\\)\$/g) ?? [];
    if (dollarMatches.length % 2 !== 0) {
      diagnostics.push({
        line: lineNum,
        source: 'latex',
        message: 'インライン数式の "$" が閉じられていません。',
      });
    } else if (dollarMatches.length > 0) {
      const inlineRegex = /(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
      let m: RegExpExecArray | null;
      while ((m = inlineRegex.exec(withoutCode)) !== null) {
        checkMathExpr(m[1], false, lineNum);
      }
    }

    // Basic Markdown link syntax check: [text](url without closing )
    if (/\[[^\]]+\]\([^)\s]*$/.test(withoutCode)) {
      diagnostics.push({
        line: lineNum,
        source: 'markdown',
        message: 'Markdown リンクの閉じ括弧 ")" が不足しています。',
      });
    }
  }

  if (inCodeFence) {
    diagnostics.push({
      line: codeFenceStartLine,
      source: 'markdown',
      message: 'コードブロック (```) が閉じられていません。',
    });
  }

  if (inDisplayMath) {
    diagnostics.push({
      line: mathStartLine,
      source: 'latex',
      message: 'ディスプレイ数式 ($$) が閉じられていません。',
    });
  }

  return diagnostics;
}

function cleanKatexMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/^KaTeX parse error:\s*/i, '').trim();
}
