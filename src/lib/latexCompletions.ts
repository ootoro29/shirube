export interface LatexCompletionItem {
  command: string;
  insertText: string;
  description: string;
  cursorOffset?: number; // offset from end of insertText (negative moves left)
}

const BUILTIN_LATEX_COMMANDS: LatexCompletionItem[] = [
  // Structures & Environments
  { command: '\\frac', insertText: '\\frac{}{}', description: '分数', cursorOffset: -3 },
  { command: '\\sqrt', insertText: '\\sqrt{}', description: '平方根', cursorOffset: -1 },
  { command: '\\sum', insertText: '\\sum_{i=1}^{n}', description: '総和' },
  { command: '\\prod', insertText: '\\prod_{i=1}^{n}', description: '総乗' },
  { command: '\\int', insertText: '\\int_{a}^{b}', description: '定積分' },
  { command: '\\lim', insertText: '\\lim_{n \\to \\infty}', description: '極限' },
  {
    command: '\\begin{aligned}',
    insertText: '\\begin{aligned}\n &= \\\\\n &= \n\\end{aligned}',
    description: '複数行数式 (aligned)',
    cursorOffset: -20,
  },
  {
    command: '\\begin{pmatrix}',
    insertText: '\\begin{pmatrix}  &  \\\\  &  \\end{pmatrix}',
    description: '丸括弧行列 (pmatrix)',
    cursorOffset: -24,
  },
  {
    command: '\\begin{bmatrix}',
    insertText: '\\begin{bmatrix}  &  \\\\  &  \\end{bmatrix}',
    description: '角括弧行列 (bmatrix)',
    cursorOffset: -24,
  },
  {
    command: '\\begin{cases}',
    insertText: '\\begin{cases}\n  & () \\\\\n  & ()\n\\end{cases}',
    description: '場合分け (cases)',
    cursorOffset: -27,
  },
  // Fonts & Accents
  { command: '\\mathbb', insertText: '\\mathbb{}', description: '黒板太字', cursorOffset: -1 },
  { command: '\\mathcal', insertText: '\\mathcal{}', description: 'カリグラフィ体', cursorOffset: -1 },
  { command: '\\boldsymbol', insertText: '\\boldsymbol{}', description: '太字ベクトル', cursorOffset: -1 },
  { command: '\\mathrm', insertText: '\\mathrm{}', description: '立体文字', cursorOffset: -1 },
  { command: '\\text', insertText: '\\text{}', description: '数式内テキスト', cursorOffset: -1 },
  { command: '\\operatorname', insertText: '\\operatorname{}', description: '演算子名', cursorOffset: -1 },
  { command: '\\hat', insertText: '\\hat{}', description: 'ハット記号', cursorOffset: -1 },
  { command: '\\tilde', insertText: '\\tilde{}', description: 'チルダ記号', cursorOffset: -1 },
  { command: '\\bar', insertText: '\\bar{}', description: 'バー記号', cursorOffset: -1 },
  { command: '\\overline', insertText: '\\overline{}', description: '上線（共役等）', cursorOffset: -1 },
  { command: '\\vec', insertText: '\\vec{}', description: 'ベクトル矢印', cursorOffset: -1 },
  // Delimiters
  { command: '\\langle', insertText: '\\langle , \\rangle', description: '内積括弧 ⟨ , ⟩', cursorOffset: -10 },
  { command: '\\left', insertText: '\\left(  \\right)', description: '自動サイズ括弧', cursorOffset: -8 },
  { command: '\\|', insertText: '\\|\\|', description: 'ノルム || ||', cursorOffset: -2 },
  // Relations & Logic
  { command: '\\implies', insertText: '\\implies', description: 'ならば (⇒)' },
  { command: '\\iff', insertText: '\\iff', description: '同値 (⇔)' },
  { command: '\\to', insertText: '\\to', description: '矢印 (→)' },
  { command: '\\mapsto', insertText: '\\mapsto', description: '写像 (↦)' },
  { command: '\\forall', insertText: '\\forall', description: '任意の (∀)' },
  { command: '\\exists', insertText: '\\exists', description: '存在する (∃)' },
  { command: '\\in', insertText: '\\in', description: '属する (∈)' },
  { command: '\\notin', insertText: '\\notin', description: '属さない (∉)' },
  { command: '\\subset', insertText: '\\subset', description: '部分集合 (⊂)' },
  { command: '\\subseteq', insertText: '\\subseteq', description: '部分集合 (⊆)' },
  { command: '\\cup', insertText: '\\cup', description: '和集合 (∪)' },
  { command: '\\cap', insertText: '\\cap', description: '積集合 (∩)' },
  { command: '\\emptyset', insertText: '\\emptyset', description: '空集合 (∅)' },
  { command: '\\neq', insertText: '\\neq', description: '等しくない (≠)' },
  { command: '\\le', insertText: '\\le', description: '以下 (≤)' },
  { command: '\\ge', insertText: '\\ge', description: '以上 (≥)' },
  { command: '\\approx', insertText: '\\approx', description: '近似 (≈)' },
  { command: '\\equiv', insertText: '\\equiv', description: '合同・恒等 (≡)' },
  { command: '\\perp', insertText: '\\perp', description: '直交 (⊥)' },
  { command: '\\top', insertText: '\\top', description: '転置 (⊤)' },
  { command: '\\times', insertText: '\\times', description: '掛ける (×)' },
  { command: '\\cdot', insertText: '\\cdot', description: '中点 (·)' },
  { command: '\\otimes', insertText: '\\otimes', description: 'テンソル積 (⊗)' },
  { command: '\\oplus', insertText: '\\oplus', description: '直和 (⊕)' },
  { command: '\\pm', insertText: '\\pm', description: 'プラスマイナス (±)' },
  { command: '\\infty', insertText: '\\infty', description: '無限大 (∞)' },
  { command: '\\partial', insertText: '\\partial', description: '偏微分 (∂)' },
  { command: '\\nabla', insertText: '\\nabla', description: 'ナブラ (∇)' },
  { command: '\\dots', insertText: '\\dots', description: '三点リーダー (…)' },
  { command: '\\quad', insertText: '\\quad', description: 'スペース' },
  // Greek Letters
  { command: '\\alpha', insertText: '\\alpha', description: 'α' },
  { command: '\\beta', insertText: '\\beta', description: 'β' },
  { command: '\\gamma', insertText: '\\gamma', description: 'γ' },
  { command: '\\delta', insertText: '\\delta', description: 'δ' },
  { command: '\\epsilon', insertText: '\\epsilon', description: 'ε' },
  { command: '\\varepsilon', insertText: '\\varepsilon', description: 'ε (var)' },
  { command: '\\theta', insertText: '\\theta', description: 'θ' },
  { command: '\\lambda', insertText: '\\lambda', description: 'λ' },
  { command: '\\Lambda', insertText: '\\Lambda', description: 'Λ' },
  { command: '\\mu', insertText: '\\mu', description: 'μ' },
  { command: '\\pi', insertText: '\\pi', description: 'π' },
  { command: '\\sigma', insertText: '\\sigma', description: 'σ' },
  { command: '\\Sigma', insertText: '\\Sigma', description: 'Σ' },
  { command: '\\tau', insertText: '\\tau', description: 'τ' },
  { command: '\\phi', insertText: '\\phi', description: 'φ' },
  { command: '\\varphi', insertText: '\\varphi', description: 'φ (var)' },
  { command: '\\omega', insertText: '\\omega', description: 'ω' },
  { command: '\\Omega', insertText: '\\Omega', description: 'Ω' },
];

export function getLatexCompletions(
  prefix: string,
  macros: Record<string, string>
): LatexCompletionItem[] {
  const q = prefix.toLowerCase();
  const customItems: LatexCompletionItem[] = Object.entries(macros).map(
    ([cmd, expansion]) => {
      const hasArg = expansion.includes('#1');
      return {
        command: cmd,
        insertText: hasArg ? `${cmd}{}` : cmd,
        description: `カスタム: ${expansion}`,
        cursorOffset: hasArg ? -1 : 0,
      };
    }
  );

  const combined = [...customItems, ...BUILTIN_LATEX_COMMANDS];
  const seen = new Set<string>();
  const filtered: LatexCompletionItem[] = [];

  for (const item of combined) {
    if (seen.has(item.command)) continue;
    if (item.command.toLowerCase().startsWith(q)) {
      seen.add(item.command);
      filtered.push(item);
      if (filtered.length >= 10) break;
    }
  }
  return filtered;
}
