import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShirubeDocument } from '@/types/shirube';
import {
  buildDocumentFromFileMap,
  serializeDocumentToFileMap,
} from '@/lib/documentCodec';
import {
  buildDocumentFromObsidianFileMap,
  buildObsidianFileMap,
  buildObsidianOpenUri,
} from '@/lib/obsidian';
import {
  collectWikilinkTargets,
  extractWikilinkNames,
  findBacklinksForNode,
  resolveWikilinkTarget,
} from '@/lib/wikilinks';
import { formatKey } from '@/lib/editorSettings';
import { renderMarkdownToHtml } from '@/lib/markdown';
import {
  buildPaperReadingNote,
  extractArxivId,
  parseBibtexEntries,
  serializeReferencesToBibtex,
} from '@/lib/citations';
import { convertMarkdownMemoToSections } from '@/lib/scratchpadStructurer';
import {
  formatStructureSpec,
  parseStructureSpec,
  renderStructureSpecToDeckSections,
} from '@/lib/structureLanguage';
import {
  formatParagraphForMemo,
  formatTableToMarkdown,
  inferSectionRoleJa,
  parsePlainTextToStructuredPaper,
  resolveArxivProxyCandidates,
  sanitizeLatexForKatex,
  splitParagraphWriting,
} from '@/lib/paperReader';
import { pickLocale } from '@/lib/i18n';
import { createDemoTransformerReadingEnDocument } from '@/lib/demo';

function makeSampleDoc(): ShirubeDocument {
  return {
    id: 'doc-test-1',
    isDemo: false,
    updatedAt: '2026-12-11T00:00:00.000Z',
    macros: { '\\R': '\\mathbb{R}' },
    root: {
      kind: 'deck',
      id: 'deck-root',
      title: '線形代数の基礎',
      subtitle: '固有値と対角化',
      extraFrontmatter: {
        tags: ['linear-algebra', 'study'],
      },
      sections: [
        {
          id: 'sec-1',
          heading: '実対称行列の性質',
          claims: [
            {
              id: 'claim-1',
              topicSentence: '異なる固有値に属する固有ベクトルは直交する',
              keyFormula: '(\\lambda_1 - \\lambda_2)\\langle v_1, v_2 \\rangle = 0',
              keyCode: { language: 'python', code: 'import numpy as np\nprint(np.linalg.eigh(A))' },
              keyBullets: '- 前提: $A^\\top = A$\n- 結論: $v_1 \\perp v_2$',
              children: [
                {
                  kind: 'node',
                  id: 'node-orth',
                  title: '直交性の証明',
                  status: 'verified',
                  content: '詳細は [[スペクトル定理]] を参照。\n\n```python\n# [[コード内は無視]]\n```',
                  extraFrontmatter: {
                    tags: ['proof'],
                    source: 'Strang',
                  },
                },
                {
                  kind: 'deck',
                  id: 'deck-sub',
                  title: '補題集',
                  subtitle: '補助定理',
                  sections: [
                    {
                      id: 'sec-sub-1',
                      heading: '実固有値性',
                      claims: [
                        {
                          id: 'claim-sub-1',
                          topicSentence: '実対称行列の固有値はすべて実数',
                          keyFormula: '\\lambda = \\overline{\\lambda}',
                          children: [
                            {
                              kind: 'node',
                              id: 'node-spec',
                              title: 'スペクトル定理',
                              status: 'draft',
                              content: '[[直交性の証明]] を使って帰納法で示す。',
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

test('documentCodec round-trip preserves tree, formulas, code, bullets, and Obsidian extraFrontmatter', () => {
  const original = makeSampleDoc();
  const fileMap = serializeDocumentToFileMap(original);

  assert.ok(fileMap.has('_macros.json'));
  assert.ok(fileMap.has('deck.md'));

  const restored = buildDocumentFromFileMap(fileMap);
  assert.equal(restored.root.title, '線形代数の基礎');
  assert.equal(restored.root.subtitle, '固有値と対角化');
  assert.deepEqual(restored.root.extraFrontmatter?.tags, ['linear-algebra', 'study']);
  assert.equal(restored.macros['\\R'], '\\mathbb{R}');

  const claim = restored.root.sections[0].claims[0];
  assert.equal(claim.topicSentence, '異なる固有値に属する固有ベクトルは直交する');
  assert.equal(claim.keyFormula, '(\\lambda_1 - \\lambda_2)\\langle v_1, v_2 \\rangle = 0');
  assert.equal(claim.keyCode?.language, 'python');
  assert.ok(claim.keyCode?.code.includes('np.linalg.eigh'));
  assert.ok(claim.keyBullets?.includes('$A^\\top = A$'));

  const node = claim.children.find((c) => c.kind === 'node');
  assert.ok(node && node.kind === 'node');
  assert.equal(node.title, '直交性の証明');
  assert.equal(node.status, 'verified');
  assert.deepEqual(node.extraFrontmatter?.tags, ['proof']);
  assert.equal(node.extraFrontmatter?.source, 'Strang');

  const subDeck = claim.children.find((c) => c.kind === 'deck');
  assert.ok(subDeck && subDeck.kind === 'deck');
  assert.equal(subDeck.title, '補題集');
  assert.equal(subDeck.sections[0].claims[0].children[0].title, 'スペクトル定理');
});

test('Obsidian export generates 00_INDEX.md MOC and injects aliases for title-based wikilinks', () => {
  const doc = makeSampleDoc();
  const files = buildObsidianFileMap(doc);

  const moc = files.get('00_INDEX.md');
  assert.ok(moc, '00_INDEX.md should be generated');
  assert.ok(moc.includes('[[deck|線形代数の基礎]]'));
  assert.ok(moc.includes('直交性の証明'));
  assert.ok(moc.includes('スペクトル定理'));

  const nodePath = Array.from(files.keys()).find((k) => k.endsWith('.node.md'));
  assert.ok(nodePath);
  const nodeMd = files.get(nodePath)!;
  assert.ok(nodeMd.includes('aliases:'), 'aliases frontmatter should be auto-injected');
  assert.ok(nodeMd.includes('直交性の証明'));

  const uri = buildObsidianOpenUri('StudyVault', 'Shirube/00_INDEX.md');
  assert.equal(uri, 'obsidian://open?vault=StudyVault&file=Shirube%2F00_INDEX.md');
});

test('Obsidian importer converts plain .md notes into structured Shirube sections and preserves frontmatter', () => {
  const rawMap = new Map<string, string>([
    [
      'Study/Math/eigen.md',
      '---\ntags:\n  - math\naliases:\n  - EVD\n---\n# 固有値分解\n\n$A = P \\Lambda P^{-1}$',
    ],
    [
      'Study/CS/rl.md',
      '# 強化学習\n\n[[固有値分解]] も参照。',
    ],
  ]);

  const imported = buildDocumentFromObsidianFileMap(rawMap, 'Fallback');
  assert.equal(imported.root.title, 'Study');
  assert.equal(imported.root.sections.length, 2);

  const mathSec = imported.root.sections.find((s) => s.heading === 'Math');
  assert.ok(mathSec);
  const eigenNode = mathSec.claims[0].children[0];
  assert.equal(eigenNode.kind, 'node');
  if (eigenNode.kind === 'node') {
    assert.equal(eigenNode.title, '固有値分解');
    assert.deepEqual(eigenNode.extraFrontmatter?.tags, ['math']);
    assert.deepEqual(eigenNode.extraFrontmatter?.aliases, ['EVD']);
  }
});

test('wikilinks helper extracts links outside code fences, resolves targets, and finds backlinks', () => {
  const doc = makeSampleDoc();
  const targets = collectWikilinkTargets(doc.root);

  const specTarget = resolveWikilinkTarget('スペクトル定理', targets);
  assert.ok(specTarget);
  assert.equal(specTarget.kind, 'node');
  assert.equal(specTarget.nodeId, 'node-spec');
  assert.deepEqual(specTarget.deckPath, ['deck-root', 'deck-sub']);

  const extracted = extractWikilinkNames(
    '本文 [[A]] と [[B|別名]]\n```\n[[CODE_IGNORED]]\n```'
  );
  assert.deepEqual(extracted, ['A', 'B']);

  const backlinks = findBacklinksForNode(doc.root, 'node-spec', 'スペクトル定理');
  assert.equal(backlinks.length, 1);
  assert.equal(backlinks[0].title, '直交性の証明');
});

test('formatKey outputs Windows-first and Mac shortcut labels accurately', () => {
  assert.equal(formatKey({ mod: true, key: 'K' }, 'windows'), 'Ctrl+K');
  assert.equal(formatKey({ alt: true, key: '←' }, 'windows'), 'Alt+←');
  assert.equal(formatKey({ mod: true, key: 'K' }, 'mac'), '⌘K');
  assert.equal(formatKey({ alt: true, key: '←' }, 'mac'), '⌥←');
});

test('renderMarkdownToHtml renders inline math containing | and \\| inside GFM tables without splitting cells', () => {
  const md = [
    '| 課題 | 手法 |',
    '| :--- | :--- |',
    '| 重要な経験が埋もれる | TD 誤差 $|\\delta|$ に応じて優先サンプリング |',
    '| 行動非依存の学習効率 | $Q(s, a) = V(s) + \\bigl(A(s, a) - \\frac{1}{|\\mathcal{A}|}\\sum_{a\'} A(s, a\')\\bigr)$ |',
    '| ノルム正則化 | $\\|\\theta\\|_2^2$ を追加 |',
  ].join('\n');

  const html = renderMarkdownToHtml(md, {});
  assert.ok(!html.includes('katex-error'), 'should have 0 KaTeX errors');
  assert.ok(!html.includes('TD 誤差 $</td>'), 'must not truncate math at | inside table cell');
  assert.ok(!html.includes('\\frac{1}{</td>'), 'must not truncate fraction with |\\mathcal{A}|');
  assert.ok(html.includes('katex'), 'should render KaTeX spans inside table cells');
  assert.ok(html.includes('優先サンプリング'), 'text after $|\\delta|$ must stay in the same cell');
});

test('citations parser handles arXiv IDs, BibTeX round-trip, Obsidian Literature Note, and [@citeKey] badges', () => {
  assert.equal(extractArxivId('1706.03762'), '1706.03762');
  assert.equal(extractArxivId('https://arxiv.org/abs/1706.03762v7'), '1706.03762');
  assert.equal(extractArxivId('https://arxiv.org/pdf/2305.10601.pdf'), '2305.10601');

  const bib = `@inproceedings{vaswani2017attention,
  title = {Attention Is All You Need},
  author = {Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},
  booktitle = {NeurIPS},
  year = {2017},
  eprint = {1706.03762}
}`;
  const parsed = parseBibtexEntries(bib);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].citeKey, 'vaswani2017attention');
  assert.equal(parsed[0].arxivId, '1706.03762');
  assert.equal(parsed[0].pdfUrl, 'https://arxiv.org/pdf/1706.03762.pdf');

  const note = buildPaperReadingNote(parsed[0]);
  assert.equal(note.extraFrontmatter.citekey, 'vaswani2017attention');
  assert.deepEqual(note.extraFrontmatter.tags, ['paper']);
  assert.ok(note.content.includes('Attention Is All You Need'));

  const outBib = serializeReferencesToBibtex(parsed);
  assert.ok(outBib.includes('@inproceedings{vaswani2017attention'));

  const citedHtml = renderMarkdownToHtml('Transformer は [@vaswani2017attention] で提案された。', {});
  assert.ok(citedHtml.includes('class="shirube-citation"'));
  assert.ok(citedHtml.includes('data-citekey="vaswani2017attention"'));
});

test('convertMarkdownMemoToSections mechanically structures headings, formulas, short code, and detail notes', () => {
  const memo = [
    '# ベルマン方程式',
    '',
    '## 価値関数は再帰関係を満たす',
    '$$',
    'v_\\pi(s) = \\mathbb{E}[R_{t+1} + \\gamma v_\\pi(S_{t+1})]',
    '$$',
    '```python',
    'v = r + gamma * v_next',
    '```',
    '### 導出メモ',
    'マルコフ性より期待値を分解できる。',
  ].join('\n');

  const { sections, stats } = convertMarkdownMemoToSections(memo);
  assert.equal(stats.sections, 1);
  assert.equal(stats.claims, 1);
  assert.equal(stats.notes, 1);
  assert.equal(sections[0].heading, 'ベルマン方程式');
  assert.equal(sections[0].claims[0].topicSentence, '価値関数は再帰関係を満たす');
  assert.ok(sections[0].claims[0].keyFormula.includes('v_\\pi(s)'));
  assert.equal(sections[0].claims[0].keyCode?.language, 'python');
  const child = sections[0].claims[0].children[0];
  assert.equal(child.kind, 'node');
  if (child.kind === 'node') {
    assert.equal(child.title, '導出メモ');
    assert.ok(child.content.includes('マルコフ性'));
  }
});

test('paperReader splits academic paragraphs into topic sentence + supporting text without breaking on abbreviations or math', () => {
  const en =
    'Sparse modeling (e.g., Lasso with $x \\in \\mathbb{R}^n$) achieves strong generalization. In Sec. 2, we prove recovery guarantees under RIP.';
  const splitEn = splitParagraphWriting(en);
  assert.equal(
    splitEn.topicSentence,
    'Sparse modeling (e.g., Lasso with $x \\in \\mathbb{R}^n$) achieves strong generalization.'
  );
  assert.equal(splitEn.supportingText, 'In Sec. 2, we prove recovery guarantees under RIP.');

  const ja = '本手法は収束速度を改善する。具体的には誤差上界が $O(1/T)$ となる。';
  const splitJa = splitParagraphWriting(ja);
  assert.equal(splitJa.topicSentence, '本手法は収束速度を改善する。');
  assert.equal(splitJa.supportingText, '具体的には誤差上界が $O(1/T)$ となる。');

  const paper = parsePlainTextToStructuredPaper(
    '1 Introduction\n\nDeep learning models require structured priors. Experiments on ImageNet confirm 5% gain.\n\n2 Method\n\nWe formulate a multi-layer sparse pursuit algorithm. Each layer solves a convex subproblem.',
    'Sample Paper'
  );
  assert.equal(paper.sections.length, 2);
  assert.equal(paper.sections[0].heading, '1 Introduction');
  assert.equal(
    paper.sections[0].paragraphs[0].topicSentence,
    'Deep learning models require structured priors.'
  );
  assert.ok(paper.rawMarkdown.includes('# 1 Introduction'));
});

test('dogfooding regressions: post-note $$ formula preservation, unique note titles, LaTeXML array sanitization, and PDF heading guard', () => {
  // 1. LaTeXML \begin{array}[]{c} -> KaTeX-safe \begin{array}{c}
  assert.equal(
    sanitizeLatexForKatex('\\begin{array}[]{c} a \\\\ b \\end{array}'),
    '\\begin{array}{c} a \\\\ b \\end{array}'
  );

  // 2. Acronyms like N.V.S. and lowercase continuations must not trigger false splits
  const nvs = splitParagraphWriting(
    'We analyze both sparsity and the N.V.S. property. While restrictive, this guarantees stability.'
  );
  assert.equal(nvs.topicSentence, 'We analyze both sparsity and the N.V.S. property.');
  assert.equal(nvs.supportingText, 'While restrictive, this guarantees stability.');

  // 3. Unique note heading + preserving $$ appended right after `+ メモへ`
  const paraMemo = formatParagraphForMemo({
    id: 'p1',
    topicSentence: 'We compute the dot products of the query with all keys.',
    supportingText: 'Then we apply a softmax function to obtain weights.',
    fullText: 'We compute the dot products of the query with all keys. Then we apply a softmax function to obtain weights.',
  });
  const eqMemo = formatParagraphForMemo({
    id: 'eq1',
    kind: 'equation',
    mathLatex: '\\mathrm{Attention}(Q,K,V) = \\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V',
    topicSentence: '',
    supportingText: '',
    fullText: '',
  });
  const combinedMemo = `<!-- meta comment -->\n\n## 要点・メモ\n- \n\n# 3.2.1 Scaled Dot-Product Attention\n\n${paraMemo}\n\n${eqMemo}`;
  const { sections } = convertMarkdownMemoToSections(combinedMemo);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].heading, '3.2.1 Scaled Dot-Product Attention');
  assert.equal(sections[0].claims.length, 1);
  assert.ok(sections[0].claims[0].keyFormula.includes('\\mathrm{Attention}(Q,K,V)'));
  const child = sections[0].claims[0].children[0];
  assert.equal(child.kind, 'node');
  if (child.kind === 'node') {
    assert.ok(child.title.startsWith('原文メモ: We compute'));
    assert.ok(child.content.includes('\\mathrm{Attention}(Q,K,V)'));
  }

  // 4. PDF decimal figure labels like "0.3 SparsedAutoEncoder" must not become section headings
  const pdfParsed = parsePlainTextToStructuredPaper(
    '0.3 SparsedAutoEncoder ML-CSC\n\nThis paragraph belongs to intro and not a fake 0.3 section.',
    'Test PDF',
    'pdf'
  );
  assert.equal(pdfParsed.sections.length, 1);
  assert.equal(pdfParsed.sections[0].heading, '概要・導入');
});

test('v0.22.0: concludingSentence, GFM table export, section role badge, and generic Structure DSL bilingual round-trip', () => {
  // 1. Concluding sentence extraction for Experiments paragraphs
  const expPara =
    'In Table 3 rows (A), we vary the number of attention heads. We keep computation constant across settings. While single-head attention is 0.9 BLEU worse, too many heads also degrade quality.';
  const split = splitParagraphWriting(expPara);
  assert.equal(
    split.topicSentence,
    'In Table 3 rows (A), we vary the number of attention heads.'
  );
  assert.equal(
    split.concludingSentence,
    'While single-head attention is 0.9 BLEU worse, too many heads also degrade quality.'
  );

  // 2. Table -> GFM Markdown + role badge
  const mdTable = formatTableToMarkdown({
    headers: ['Model', 'BLEU'],
    rows: [['Transformer (base)', '27.3'], ['Transformer (big)', '28.4']],
  });
  assert.ok(mdTable.includes('| Model | BLEU |'));
  assert.ok(mdTable.includes('| Transformer (big) | 28.4 |'));
  assert.equal(inferSectionRoleJa('6 Experiments'), '実験');
  assert.equal(inferSectionRoleJa('3 Model Architecture'), '手法');

  // 3. Generic Structure DSL (`shirube-structure/v1`) compile -> JSON -> edit -> bilingual render
  const bilingualMemo = [
    '# 3.2.1 Scaled Dot-Product Attention',
    '## We compute the dot products of the query with all keys.',
    '$$',
    '\\mathrm{Attention}(Q,K,V)=\\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V',
    '$$',
    '### 和訳・自分の解釈',
    '- 要点（日本語）: クエリとキーの内積をスケーリングして重み付け和をとる。',
  ].join('\n');

  const compiled = convertMarkdownMemoToSections(bilingualMemo, { languageMode: 'ja' });
  assert.equal(compiled.spec.specVersion, 'shirube-structure/v1');
  assert.equal(
    compiled.sections[0].claims[0].topicSentence,
    'クエリとキーの内積をスケーリングして重み付け和をとる。'
  );
  // Original English topic sentence preserved inside note in `ja` mode
  const firstChild = compiled.sections[0].claims[0].children[0];
  assert.equal(firstChild.kind, 'node');
  if (firstChild.kind === 'node') {
    assert.ok(firstChild.content.includes('[Original] We compute the dot products'));
  }

  // Round-trip JSON editing (human or AI intervention)
  const jsonText = formatStructureSpec(compiled.spec);
  const parsed = parseStructureSpec(jsonText);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    parsed.spec.sections[0].headingJa = 'スケール化内積アテンション';
    const renderedBi = renderStructureSpecToDeckSections(parsed.spec, {
      languageMode: 'bilingual',
    });
    assert.equal(
      renderedBi.sections[0].heading,
      'スケール化内積アテンション（3.2.1 Scaled Dot-Product Attention）'
    );
    assert.ok(
      renderedBi.sections[0].claims[0].topicSentence.includes(
        'クエリとキーの内積をスケーリングして重み付け和をとる。'
      )
    );
  }
});

test('v0.24.0: i18n locale picker, English sample document, and arXiv proxy candidate resolution', () => {
  assert.equal(pickLocale('ja', '使い方', 'Guide'), '使い方');
  assert.equal(pickLocale('en', '使い方', 'Guide'), 'Guide');

  const enDemo = createDemoTransformerReadingEnDocument();
  assert.equal(enDemo.root.title, 'Attention Is All You Need — Reading Note');
  assert.equal(enDemo.references?.[0]?.arxivId, '1706.03762');

  const candidates = resolveArxivProxyCandidates('http://localhost:3001/');
  assert.equal(candidates[0], 'http://localhost:3001');
});
