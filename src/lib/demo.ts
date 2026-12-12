import type { ShirubeDocument } from '@/types/shirube';
import { generateWorkspaceId } from './slug';
import { makeId } from './tree';

export const DEMO_LINEAR_ALGEBRA_ID = 'demo-orthogonal-diagonalization';
export const DEMO_CALCULUS_ID = 'demo-taylor-theorem';
export const DEMO_SPECTRAL_EN_ID = 'demo-spectral-theorem-en';
export const DEMO_TRANSFORMER_EN_ID = 'demo-transformer-reading-en';

export const DEFAULT_MACROS: Record<string, string> = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\C': '\\mathbb{C}',
  '\\argmin': '\\operatorname*{argmin}',
  '\\argmax': '\\operatorname*{argmax}',
  '\\bm': '\\boldsymbol{#1}',
};

export function createDemoLinearAlgebraDocument(): ShirubeDocument {
  return {
    id: DEMO_LINEAR_ALGEBRA_ID,
    isDemo: true,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    root: {
      kind: 'deck',
      id: 'root-la',
      title: '実対称行列の直交対角化定理',
      subtitle: '線形代数',
      sections: [
        {
          id: 'sec-la-1',
          heading: '実対称行列は直交行列によって必ず対角化できる',
          claims: [
            {
              id: 'claim-la-1',
              topicSentence:
                '異なる固有値に属する実対称行列の固有ベクトルは互いに直交する',
              keyFormula:
                '(\\lambda_1 - \\lambda_2)\\langle \\bm{v}_1, \\bm{v}_2 \\rangle = 0 \\implies \\bm{v}_1 \\perp \\bm{v}_2',
              children: [
                {
                  kind: 'node',
                  id: 'node-la-orthogonality',
                  title: '固有ベクトルの直交性証明',
                  status: 'verified',
                  content: `### 記号の定義と前提条件
- $A \\in \\R^{n \\times n}$: $A^\\top = A$ を満たす実対称行列
- $\\lambda_1, \\lambda_2 \\in \\R$: $\\lambda_1 \\neq \\lambda_2$ を満たす $A$ の固有値
- $\\bm{v}_1, \\bm{v}_2 \\in \\R^n \\setminus \\{\\bm{0}\\}$: それぞれ $\\lambda_1, \\lambda_2$ に属する固有ベクトル

### 導出過程
$$\\begin{aligned}
\\lambda_1 \\langle \\bm{v}_1, \\bm{v}_2 \\rangle &= \\langle \\lambda_1 \\bm{v}_1, \\bm{v}_2 \\rangle = \\langle A\\bm{v}_1, \\bm{v}_2 \\rangle \\\\
&= (A\\bm{v}_1)^\\top \\bm{v}_2 = \\bm{v}_1^\\top A^\\top \\bm{v}_2 \\\\
&= \\bm{v}_1^\\top (A\\bm{v}_2) = \\langle \\bm{v}_1, \\lambda_2 \\bm{v}_2 \\rangle = \\lambda_2 \\langle \\bm{v}_1, \\bm{v}_2 \\rangle
\\end{aligned}$$

よって $(\\lambda_1 - \\lambda_2)\\langle \\bm{v}_1, \\bm{v}_2 \\rangle = 0$ が成り立つ。仮定より $\\lambda_1 - \\lambda_2 \\neq 0$ であるため、$\\langle \\bm{v}_1, \\bm{v}_2 \\rangle = 0$ である。`,
                },
              ],
            },
            {
              id: 'claim-la-2',
              topicSentence:
                '固有ベクトルを並べた直交行列 $P$ により $P^\\top A P = \\Lambda$ が成立する',
              keyFormula:
                'A = P \\Lambda P^\\top = \\sum_{i=1}^{n} \\lambda_i \\bm{u}_i \\bm{u}_i^\\top',
              children: [
                {
                  kind: 'node',
                  id: 'node-la-spectral',
                  title: '次元 n に関する帰納的証明',
                  status: 'verified',
                  content: `### 記号の定義と前提条件
- $A \\in \\R^{n \\times n}$: 実対称行列（固有値はすべて実数であるとする）
- $O(n)$: $n$ 次直交群（$P^\\top P = I_n$ を満たす行列の集合）

### 導出過程
$n = 1$ のときは $P = [1]$ で自明に成立する。$n-1$ 次までの実対称行列が直交対角化可能と仮定する。

1. $A$ の実固有値 $\\lambda_1$ に対応する単位固有ベクトル $\\bm{u}_1$（$\\|\\bm{u}_1\\| = 1$）を1つとる。
2. $\\bm{u}_1$ を含む $\\R^n$ の正規直交基底 $\\{\\bm{u}_1, \\bm{w}_2, \\dots, \\bm{w}_n\\}$ をグラム・シュミットの直交化法で構成し、$Q_1 = [\\bm{u}_1 \\; W]$ とおく。
3. $Q_1^\\top A Q_1$ を計算すると以下を得る。

$$\\begin{aligned}
Q_1^\\top A Q_1 &= \\begin{pmatrix} \\bm{u}_1^\\top \\\\ W^\\top \\end{pmatrix} \\begin{pmatrix} \\lambda_1 \\bm{u}_1 & A W \\end{pmatrix} \\\\
&= \\begin{pmatrix} \\lambda_1 & \\bm{0}^\\top \\\\ \\bm{0} & B \\end{pmatrix}, \\quad B = W^\\top A W \\in \\R^{(n-1)\\times(n-1)}
\\end{aligned}$$

$B^\\top = B$ より $B$ は $(n-1)$ 次実対称行列である。帰納法の仮定より $Q_2 \\in O(n-1)$ が存在して $Q_2^\\top B Q_2 = \\operatorname{diag}(\\lambda_2, \\dots, \\lambda_n)$ となる。

$$P = Q_1 \\begin{pmatrix} 1 & \\bm{0}^\\top \\\\ \\bm{0} & Q_2 \\end{pmatrix}$$

とおけば $P \\in O(n)$ かつ $P^\\top A P = \\Lambda$ を満たす。`,
                },
                {
                  kind: 'node',
                  id: 'node-la-real-eigenvalues',
                  title: '補題：実対称行列の固有値はすべて実数',
                  status: 'verified',
                  content: `### 証明
複素固有値 $\\lambda \\in \\C$ と対応する固有ベクトル $\\bm{v} \\in \\C^n \\setminus \\{\\bm{0}\\}$ に対し、エルミート内積 $\\bm{v}^* A \\bm{v}$ を計算する。

$$\\begin{aligned}
\\lambda \\|\\bm{v}\\|^2 &= \\bm{v}^* (A \\bm{v}) = (A^\\top \\bm{v})^* \\bm{v} \\\\
&= (A \\bm{v})^* \\bm{v} = (\\lambda \\bm{v})^* \\bm{v} = \\overline{\\lambda} \\|\\bm{v}\\|^2
\\end{aligned}$$

$\\|\\bm{v}\\|^2 > 0$ より $\\lambda = \\overline{\\lambda}$、すなわち $\\lambda \\in \\R$ である。`,
                },
              ],
            },
          ],
        },
        {
          id: 'sec-la-2',
          heading: '直交対角化により二次形式は交差項のない標準形へ変換される',
          claims: [
            {
              id: 'claim-la-3',
              topicSentence:
                '座標変換 $\\bm{x} = P\\bm{y}$ によって二次形式は固有値の重み付き二乗和へ帰着する',
              keyFormula:
                '\\bm{x}^\\top A \\bm{x} = \\bm{y}^\\top \\Lambda \\bm{y} = \\sum_{i=1}^{n} \\lambda_i y_i^2',
              keyCode: {
                language: 'python',
                code: 'eigvals, P = np.linalg.eigh(A)\nassert np.allclose(P.T @ A @ P, np.diag(eigvals))',
              },
              children: [
                {
                  kind: 'node',
                  id: 'node-la-quadratic',
                  title: '二次形式の標準化と正定値性',
                  status: 'verified',
                  content: `### 導出過程
$$\\begin{aligned}
q(\\bm{x}) &= \\bm{x}^\\top A \\bm{x} = (P\\bm{y})^\\top A (P\\bm{y}) \\\\
&= \\bm{y}^\\top (P^\\top A P) \\bm{y} = \\bm{y}^\\top \\Lambda \\bm{y} = \\sum_{i=1}^{n} \\lambda_i y_i^2
\\end{aligned}$$

$P$ は正則であるため $\\bm{x} \\neq \\bm{0} \\iff \\bm{y} \\neq \\bm{0}$ である。したがって、すべての $\\bm{x} \\neq \\bm{0}$ で $q(\\bm{x}) > 0$（正定値）となる必要十分条件は、すべての $i$ について $\\lambda_i > 0$ である。`,
                },
                {
                  kind: 'node',
                  id: 'node-la-numpy-verify',
                  title: 'NumPy による直交対角化と二次形式の数値検証',
                  status: 'verified',
                  content: `### 数値検証スクリプト（Python / NumPy）
実対称行列の直交対角化と二次形式の一致をランダム行列で検証する。

\`\`\`python
import numpy as np


def verify_orthogonal_diagonalization(n: int = 5, seed: int = 42) -> None:
    rng = np.random.default_rng(seed)
    M = rng.standard_normal((n, n))
    A = 0.5 * (M + M.T)  # 実対称行列を構成

    # 1. 直交対角化 (A = P Λ P^T)
    eigvals, P = np.linalg.eigh(A)
    assert np.allclose(P.T @ P, np.eye(n)), "P は直交行列である"
    assert np.allclose(P.T @ A @ P, np.diag(eigvals)), "P^T A P = Λ"

    # 2. 二次形式の標準化 (x^T A x = Σ λ_i y_i^2)
    x = rng.standard_normal(n)
    y = P.T @ x
    lhs = float(x.T @ A @ x)
    rhs = float(np.sum(eigvals * (y ** 2)))
    assert np.isclose(lhs, rhs), f"mismatch: {lhs} vs {rhs}"
    print(f"Verified (n={n}): q(x) = {lhs:.6f}")


if __name__ == "__main__":
    verify_orthogonal_diagonalization()
\`\`\`
`,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function createDemoCalculusDocument(): ShirubeDocument {
  return {
    id: DEMO_CALCULUS_ID,
    isDemo: true,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    root: {
      kind: 'deck',
      id: 'root-calc',
      title: 'テイラーの定理とマクローリン展開',
      subtitle: '微分積分学',
      sections: [
        {
          id: 'sec-calc-1',
          heading: '滑らかな関数は多項式と剰余項の和として局所近似できる',
          claims: [
            {
              id: 'claim-calc-1',
              topicSentence:
                '$n$ 階微分可能な関数 $f$ はロルの定理の反復適用によってラグランジュの剰余項を持つ',
              keyFormula:
                'f(x) = \\sum_{k=0}^{n-1} \\frac{f^{(k)}(a)}{k!}(x-a)^k + \\frac{f^{(n)}(c)}{n!}(x-a)^n',
              children: [
                {
                  kind: 'node',
                  id: 'node-calc-rolle',
                  title: 'ロルの定理による剰余項の導出',
                  status: 'verified',
                  content: `### 記号の定義と前提条件
- $f$: 閉区間 $[a, x]$ で $n-1$ 回連続微分可能、開区間 $(a, x)$ で $n$ 回微分可能
- $M \\in \\R$: $f(x) = \\sum_{k=0}^{n-1} \\frac{f^{(k)}(a)}{k!}(x-a)^k + \\frac{M}{n!}(x-a)^n$ を満たす定数

### 導出過程
変数 $t \\in [a, x]$ に対する補助関数 $g(t)$ を次のように定義する。

$$g(t) = f(x) - \\sum_{k=0}^{n-1} \\frac{f^{(k)}(t)}{k!}(x-t)^k - \\frac{M}{n!}(x-t)^n$$

$g(x) = 0$ かつ $g(a) = 0$ である。$g(t)$ を $t$ で微分すると隣接項が打ち消し合い、次式のみが残る。

$$\\begin{aligned}
g'(t) &= -\\sum_{k=0}^{n-1} \\frac{f^{(k+1)}(t)}{k!}(x-t)^k + \\sum_{k=1}^{n-1} \\frac{f^{(k)}(t)}{(k-1)!}(x-t)^{k-1} + \\frac{M}{(n-1)!}(x-t)^{n-1} \\\\
&= \\frac{M - f^{(n)}(t)}{(n-1)!}(x-t)^{n-1}
\\end{aligned}$$

ロルの定理より、ある $c \\in (a, x)$ が存在して $g'(c) = 0$ となる。$x - c \\neq 0$ なので $M = f^{(n)}(c)$ を得る。`,
                },
              ],
            },
          ],
        },
        {
          id: 'sec-calc-2',
          heading: '剰余項が 0 に収束するとき関数はマクローリン級数で厳密に表現される',
          claims: [
            {
              id: 'claim-calc-2',
              topicSentence:
                '指数関数・三角関数のマクローリン展開は全実数 $\\R$ で収束する',
              keyFormula:
                'e^x = \\sum_{k=0}^{\\infty} \\frac{x^k}{k!}, \\quad \\sin x = \\sum_{k=0}^{\\infty} \\frac{(-1)^k x^{2k+1}}{(2k+1)!}',
              children: [
                {
                  kind: 'node',
                  id: 'node-calc-maclaurin',
                  title: '剰余項の収束評価',
                  status: 'draft',
                  content: `### 剰余項の評価（下書き）
$f(x) = e^x$ のとき $f^{(n)}(c) = e^c \\le e^{|x|}$ であるため、

$$\\left| R_n(x) \\right| = \\left| \\frac{e^c}{n!} x^n \\right| \\le e^{|x|} \\frac{|x|^n}{n!} \\xrightarrow{n \\to \\infty} 0$$

$\\sin x$ についても $|\\sin^{(n)}(c)| \\le 1$ より同様に $|R_n(x)| \\le \\frac{|x|^n}{n!} \\to 0$ が成り立つ。`,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function createDemoSpectralTheoremEnDocument(): ShirubeDocument {
  return {
    id: DEMO_SPECTRAL_EN_ID,
    isDemo: true,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    root: {
      kind: 'deck',
      id: 'root-la-en',
      title: 'Orthogonal Diagonalization of Real Symmetric Matrices',
      subtitle: 'Linear Algebra · Sample',
      sections: [
        {
          id: 'sec-la-en-1',
          heading: 'Every real symmetric matrix is orthogonally diagonalizable',
          claims: [
            {
              id: 'claim-la-en-1',
              topicSentence:
                'Eigenvectors corresponding to distinct eigenvalues of a real symmetric matrix are mutually orthogonal.',
              keyFormula:
                '(\\lambda_1 - \\lambda_2)\\langle \\bm{v}_1, \\bm{v}_2 \\rangle = 0 \\implies \\bm{v}_1 \\perp \\bm{v}_2',
              children: [
                {
                  kind: 'node',
                  id: 'node-la-en-orth',
                  title: 'Proof of Eigenvector Orthogonality',
                  status: 'verified',
                  content: `### Definitions & Assumptions
- $A \\in \\R^{n \\times n}$ with $A^\\top = A$
- $\\lambda_1 \\neq \\lambda_2$ are distinct eigenvalues with eigenvectors $\\bm{v}_1, \\bm{v}_2 \\neq \\bm{0}$

### Derivation
$$\\begin{aligned}
\\lambda_1 \\langle \\bm{v}_1, \\bm{v}_2 \\rangle &= \\langle A\\bm{v}_1, \\bm{v}_2 \\rangle = (A\\bm{v}_1)^\\top \\bm{v}_2 \\\\
&= \\bm{v}_1^\\top A^\\top \\bm{v}_2 = \\bm{v}_1^\\top (A\\bm{v}_2) = \\lambda_2 \\langle \\bm{v}_1, \\bm{v}_2 \\rangle
\\end{aligned}$$

Since $\\lambda_1 - \\lambda_2 \\neq 0$, we conclude $\\langle \\bm{v}_1, \\bm{v}_2 \\rangle = 0$.`,
                },
              ],
            },
            {
              id: 'claim-la-en-2',
              topicSentence:
                'Stacking orthonormal eigenvectors into $P$ yields $P^\\top A P = \\Lambda$.',
              keyFormula: 'P^\\top A P = \\operatorname{diag}(\\lambda_1, \\dots, \\lambda_n)',
              children: [],
            },
          ],
        },
      ],
    },
  };
}

export function createDemoTransformerReadingEnDocument(): ShirubeDocument {
  return {
    id: DEMO_TRANSFORMER_EN_ID,
    isDemo: true,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    references: [
      {
        id: 'ref-vaswani2017',
        citeKey: 'vaswani2017attention',
        title: 'Attention Is All You Need',
        authors: ['Ashish Vaswani', 'Noam Shazeer', 'Niki Parmar'],
        year: '2017',
        venue: 'NeurIPS',
        arxivId: '1706.03762',
        pdfUrl: 'https://arxiv.org/pdf/1706.03762.pdf',
        bibtex:
          '@inproceedings{vaswani2017attention,\n  title={Attention Is All You Need},\n  author={Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},\n  booktitle={NeurIPS},\n  year={2017},\n  eprint={1706.03762}\n}',
        addedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    root: {
      kind: 'deck',
      id: 'root-tf-en',
      title: 'Attention Is All You Need — Reading Note',
      subtitle: 'Paper Study · arXiv:1706.03762',
      sections: [
        {
          id: 'sec-tf-en-1',
          heading: '1. Motivation & Core Architecture',
          claims: [
            {
              id: 'claim-tf-en-1',
              topicSentence:
                'The Transformer eschews recurrence entirely and relies solely on self-attention to model global dependencies in parallel.',
              keyFormula:
                '\\mathrm{Attention}(Q, K, V) = \\mathrm{softmax}\\!\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right) V',
              children: [
                {
                  kind: 'node',
                  id: 'node-tf-en-scale',
                  title: 'Why divide by sqrt(d_k)?',
                  status: 'verified',
                  content: `### Intuition
When $d_k$ is large, the dot product $q \\cdot k$ grows in variance proportional to $d_k$, pushing $\\mathrm{softmax}$ into regions with vanishing gradients.

Scaling by $1/\\sqrt{d_k}$ keeps unit variance assuming zero-mean unit-variance components.`,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function createEmptyDocument(title: string): ShirubeDocument {
  return {
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
    macros: { ...DEFAULT_MACROS },
    root: {
      kind: 'deck',
      id: makeId('deck'),
      title: title.trim() || '無題の文書',
      subtitle: '',
      sections: [
        {
          id: makeId('sec'),
          heading: '',
          claims: [
            {
              id: makeId('claim'),
              topicSentence: '',
              keyFormula: '',
              children: [],
            },
          ],
        },
      ],
    },
  };
}
