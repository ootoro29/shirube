export type DiagramLanguage = 'mermaid' | 'svg';

export interface DiagramTemplate {
  id: string;
  language: DiagramLanguage;
  label: string;
  description: string;
  code: string;
}

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'mermaid-flow',
    language: 'mermaid',
    label: 'フローチャート',
    description: '手順・分岐・処理フローの整理',
    code: `flowchart LR
  A["前提・入力"] --> B{"条件を満たすか？"}
  B -- Yes --> C["主定理を適用"]
  B -- No --> D["補題で変換"]
  D --> C
  C --> E["結論"]`,
  },
  {
    id: 'mermaid-proof',
    language: 'mermaid',
    label: '論理・証明の依存図',
    description: '定義・補題・定理の依存関係を可視化',
    code: `flowchart TD
  D1["定義: 実対称行列 A^T = A"] --> L1["補題1: 固有値はすべて実数"]
  D1 --> L2["補題2: 異なる固有値の固有ベクトルは直交"]
  L1 --> T1["主定理: 直交対角化可能 A = QΛQ^T"]
  L2 --> T1`,
  },
  {
    id: 'mermaid-seq',
    language: 'mermaid',
    label: 'シーケンス図',
    description: 'エージェント・API・コンポーネント間の通信',
    code: `sequenceDiagram
  participant U as ユーザー
  participant S as 導（Shirube）
  participant A as エージェント
  U->>S: チャットで編集指示
  S->>A: deck.md & nodes を送信
  A-->>S: 編集済みファイルを返却
  S-->>U: 画面へ自動反映（Undo可）`,
  },
  {
    id: 'mermaid-state',
    language: 'mermaid',
    label: '状態遷移図',
    description: '状態とイベントの遷移',
    code: `stateDiagram-v2
  [*] --> 下書き
  下書き --> 検証中: 根拠を追加
  検証中 --> 確定: 証明完了
  検証中 --> 下書き: 反例を発見
  確定 --> [*]`,
  },
  {
    id: 'svg-vectors',
    language: 'svg',
    label: '座標・直交ベクトル図 (SVG)',
    description: '数学の幾何・固有ベクトル・座標軸を精密に描画',
    code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" width="360" height="220">
  <rect width="360" height="220" fill="#FAF9F6" stroke="#E6E2D8" />
  <defs>
    <marker id="arrow-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1B1A18" />
    </marker>
    <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2B4C7E" />
    </marker>
    <marker id="arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2C5E47" />
    </marker>
  </defs>
  <!-- Axes -->
  <line x1="40" y1="180" x2="320" y2="180" stroke="#A6A198" stroke-width="1.2" marker-end="url(#arrow-ink)" />
  <line x1="70" y1="195" x2="70" y2="25" stroke="#A6A198" stroke-width="1.2" marker-end="url(#arrow-ink)" />
  <text x="326" y="184" font-size="12" fill="#5C5850" font-family="serif" font-style="italic">x</text>
  <text x="66" y="18" font-size="12" fill="#5C5850" font-family="serif" font-style="italic">y</text>
  <!-- Orthogonal eigenvectors -->
  <line x1="70" y1="180" x2="210" y2="110" stroke="#2B4C7E" stroke-width="2.4" marker-end="url(#arrow-blue)" />
  <line x1="70" y1="180" x2="120" y2="80" stroke="#2C5E47" stroke-width="2.4" marker-end="url(#arrow-green)" />
  <!-- Right angle mark -->
  <path d="M 92 169 L 85 155 L 77 166" fill="none" stroke="#1B1A18" stroke-width="1.1" />
  <text x="218" y="108" font-size="13" fill="#2B4C7E" font-family="serif">v₁ (λ₁)</text>
  <text x="125" y="74" font-size="13" fill="#2C5E47" font-family="serif">v₂ (λ₂)</text>
  <text x="165" y="198" font-size="11" fill="#6E6A63" font-family="sans-serif">v₁ · v₂ = 0（直交）</text>
</svg>`,
  },
  {
    id: 'svg-commutative',
    language: 'svg',
    label: '可換図式 (SVG)',
    description: '圏論・線形写像・同型対応の可換図式',
    code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 190" width="340" height="190">
  <rect width="340" height="190" fill="#FAF9F6" stroke="#E6E2D8" />
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1B1A18" />
    </marker>
  </defs>
  <text x="70" y="50" text-anchor="middle" font-size="16" font-family="serif" fill="#1B1A18">V</text>
  <text x="270" y="50" text-anchor="middle" font-size="16" font-family="serif" fill="#1B1A18">W</text>
  <text x="70" y="152" text-anchor="middle" font-size="16" font-family="serif" fill="#1B1A18">V / ker(f)</text>
  <text x="270" y="152" text-anchor="middle" font-size="16" font-family="serif" fill="#2B4C7E">im(f)</text>
  <!-- Horizontal arrows -->
  <line x1="92" y1="45" x2="245" y2="45" stroke="#1B1A18" stroke-width="1.4" marker-end="url(#arr)" />
  <text x="170" y="36" text-anchor="middle" font-size="12" font-family="serif" font-style="italic" fill="#1B1A18">f</text>
  <line x1="118" y1="147" x2="240" y2="147" stroke="#2B4C7E" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#arr)" />
  <text x="178" y="138" text-anchor="middle" font-size="12" font-family="serif" fill="#2B4C7E">≅（同型）</text>
  <!-- Vertical arrows -->
  <line x1="70" y1="62" x2="70" y2="128" stroke="#1B1A18" stroke-width="1.4" marker-end="url(#arr)" />
  <text x="56" y="100" text-anchor="middle" font-size="12" font-family="serif" font-style="italic" fill="#1B1A18">π</text>
  <line x1="270" y1="128" x2="270" y2="62" stroke="#1B1A18" stroke-width="1.4" marker-end="url(#arr)" />
  <text x="284" y="100" text-anchor="middle" font-size="12" font-family="serif" font-style="italic" fill="#1B1A18">ι</text>
</svg>`,
  },
  {
    id: 'svg-blocks',
    language: 'svg',
    label: 'システム構成図 (SVG)',
    description: 'ボックスと矢印による汎用ブロック構成図',
    code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 150" width="420" height="150">
  <rect width="420" height="150" fill="#FAF9F6" stroke="#E6E2D8" />
  <defs>
    <marker id="blk-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2B4C7E" />
    </marker>
  </defs>
  <rect x="24" y="45" width="104" height="58" rx="2" fill="#FFFFFF" stroke="#1B1A18" stroke-width="1.4" />
  <text x="76" y="72" text-anchor="middle" font-size="12" font-weight="600" fill="#1B1A18">構成 (deck)</text>
  <text x="76" y="89" text-anchor="middle" font-size="10" fill="#6E6A63">論理の骨格</text>

  <line x1="128" y1="74" x2="156" y2="74" stroke="#2B4C7E" stroke-width="1.6" marker-end="url(#blk-arr)" />

  <rect x="160" y="45" width="104" height="58" rx="2" fill="#FFFFFF" stroke="#2B4C7E" stroke-width="1.4" />
  <text x="212" y="72" text-anchor="middle" font-size="12" font-weight="600" fill="#2B4C7E">ノート (node)</text>
  <text x="212" y="89" text-anchor="middle" font-size="10" fill="#6E6A63">根拠・図・コード</text>

  <line x1="264" y1="74" x2="292" y2="74" stroke="#2B4C7E" stroke-width="1.6" marker-end="url(#blk-arr)" />

  <rect x="296" y="45" width="100" height="58" rx="2" fill="#FFFFFF" stroke="#2C5E47" stroke-width="1.4" />
  <text x="346" y="72" text-anchor="middle" font-size="12" font-weight="600" fill="#2C5E47">.shirube</text>
  <text x="346" y="89" text-anchor="middle" font-size="10" fill="#6E6A63">単一ファイル共有</text>
</svg>`,
  },
];

let mermaidInitialized = false;
let mermaidCounter = 0;

/**
 * Sanitizes raw SVG markup by removing script/embed tags, inline event handlers,
 * and javascript: URLs so inline rendering is safe.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().includes('<svg')) {
    throw new Error('有効な <svg> タグが見つかりません。');
  }

  let cleaned = trimmed
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(iframe|object|embed)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');

  if (!/xmlns\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return cleaned;
}

/**
 * Post-processes rendered Mermaid SVG markup so edge labels placed on arrows:
 * 1. Render inside a crisp, opaque editorial pill badge (white fill, subtle border, generous padding)
 *    so arrow lines never cut through or obscure label text.
 * 2. Run a lightweight bounding-box collision-avoidance pass to nudge overlapping edge labels
 *    away from each other and from node boxes.
 */
export function polishMermaidEdgeLabels(svgMarkup: string): string {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return svgMarkup;
  }

  let host: HTMLDivElement | null = null;
  try {
    host = window.document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-99999px';
    host.style.top = '-99999px';
    host.style.visibility = 'hidden';
    host.style.pointerEvents = 'none';
    host.innerHTML = svgMarkup;
    window.document.body.appendChild(host);

    const svgEl = host.querySelector('svg');
    if (!svgEl) return svgMarkup;

    const SVG_NS = 'http://www.w3.org/2000/svg';

    // 1. Collect node boxes (in SVG user coordinates) to avoid colliding labels with nodes
    const getTransformedRect = (el: SVGGraphicsElement) => {
      const box = el.getBBox();
      const ctm = el.getCTM();
      const rootCtm = svgEl.getCTM();
      if (!ctm || !rootCtm) {
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }
      const rel = rootCtm.inverse().multiply(ctm);
      const pt1 = new DOMPoint(box.x, box.y).matrixTransform(rel);
      const pt2 = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(rel);
      return {
        x: Math.min(pt1.x, pt2.x),
        y: Math.min(pt1.y, pt2.y),
        width: Math.abs(pt2.x - pt1.x),
        height: Math.abs(pt2.y - pt1.y),
      };
    };

    const occupiedRects: Array<{ x: number; y: number; width: number; height: number }> = [];
    const nodeGroups = Array.from(svgEl.querySelectorAll<SVGGraphicsElement>('g.node'));
    for (const ng of nodeGroups) {
      try {
        occupiedRects.push(getTransformedRect(ng));
      } catch {
        // ignore unmeasurable nodes
      }
    }

    const overlaps = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
      pad = 3
    ) =>
      a.x - pad < b.x + b.width &&
      a.x + a.width + pad > b.x &&
      a.y - pad < b.y + b.height &&
      a.y + a.height + pad > b.y;

    // 2. Style every edgeLabel with a crisp opaque pill badge + resolve label overlaps
    const edgeLabels = Array.from(
      svgEl.querySelectorAll<SVGGElement>('g.edgeLabel')
    );

    for (const labelGroup of edgeLabels) {
      const textEl = labelGroup.querySelector<SVGTextElement>('text');
      if (!textEl || !(textEl.textContent || '').trim()) continue;

      // Ensure crisp ink text with subtle white halo as backup
      textEl.setAttribute('fill', '#1B1A18');
      textEl.style.fill = '#1B1A18';
      textEl.style.fontWeight = '500';
      textEl.style.fontSize = '12px';

      let textBox: DOMRect;
      try {
        textBox = textEl.getBBox();
      } catch {
        continue;
      }
      if (textBox.width <= 0 || textBox.height <= 0) continue;

      const padX = 8;
      const padY = 4;
      const parentOfText = textEl.parentElement ?? labelGroup;

      // Reuse existing background rect or create a new crisp pill rect right behind text
      let bgRect = parentOfText.querySelector<SVGRectElement>('rect.background, rect.label-bkg');
      if (!bgRect) {
        bgRect = window.document.createElementNS(SVG_NS, 'rect');
        bgRect.setAttribute('class', 'background shirube-edge-pill');
        parentOfText.insertBefore(bgRect, textEl);
      }

      bgRect.setAttribute('x', String(textBox.x - padX));
      bgRect.setAttribute('y', String(textBox.y - padY));
      bgRect.setAttribute('width', String(textBox.width + padX * 2));
      bgRect.setAttribute('height', String(textBox.height + padY * 2));
      bgRect.setAttribute('rx', '4');
      bgRect.setAttribute('ry', '4');
      bgRect.setAttribute('fill', '#FFFFFF');
      bgRect.setAttribute('fill-opacity', '0.97');
      bgRect.setAttribute('stroke', '#CFC9BC');
      bgRect.setAttribute('stroke-width', '1');
      bgRect.style.fill = '#FFFFFF';
      bgRect.style.opacity = '1';
      bgRect.style.stroke = '#CFC9BC';

      // Lightweight collision-avoidance nudge if this label overlaps any already-placed rect
      try {
        const baseRect = getTransformedRect(labelGroup);
        const candidates = [
          { dx: 0, dy: 0 },
          { dx: 0, dy: -(baseRect.height + 6) },
          { dx: 0, dy: baseRect.height + 6 },
          { dx: baseRect.width * 0.55 + 8, dy: 0 },
          { dx: -(baseRect.width * 0.55 + 8), dy: 0 },
          { dx: 0, dy: -(baseRect.height * 2 + 12) },
          { dx: 0, dy: baseRect.height * 2 + 12 },
        ];

        let chosen = candidates[0];
        for (const cand of candidates) {
          const testRect = {
            x: baseRect.x + cand.dx,
            y: baseRect.y + cand.dy,
            width: baseRect.width,
            height: baseRect.height,
          };
          const hasCollision = occupiedRects.some((occ) => overlaps(testRect, occ));
          if (!hasCollision) {
            chosen = cand;
            break;
          }
        }

        if (chosen.dx !== 0 || chosen.dy !== 0) {
          const existingTransform = labelGroup.getAttribute('transform') || '';
          labelGroup.setAttribute(
            'transform',
            `${existingTransform} translate(${chosen.dx.toFixed(1)}, ${chosen.dy.toFixed(1)})`.trim()
          );
        }

        occupiedRects.push({
          x: baseRect.x + chosen.dx,
          y: baseRect.y + chosen.dy,
          width: baseRect.width,
          height: baseRect.height,
        });
      } catch {
        // Keep original placement if transform measurement fails
      }
    }

    // 3. Also ensure sequenceDiagram / stateDiagram message text has a clean white halo
    const messageTexts = Array.from(
      svgEl.querySelectorAll<SVGTextElement>('text.messageText, g.transition text')
    );
    for (const mt of messageTexts) {
      mt.setAttribute('paint-order', 'stroke');
      mt.setAttribute('stroke', '#FAF9F6');
      mt.setAttribute('stroke-width', '3.5');
      mt.setAttribute('stroke-linejoin', 'round');
    }

    return svgEl.outerHTML;
  } catch {
    return svgMarkup;
  } finally {
    if (host && host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

/**
 * Renders Mermaid diagram source into an SVG string using Shirube's editorial theme
 * with readable pill-badged edge labels and collision avoidance.
 */
export async function renderMermaidToSvg(source: string): Promise<string> {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error('Mermaid コードが空です。');
  }

  const mermaidModule = await import('mermaid');
  const mermaid = mermaidModule.default;

  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      htmlLabels: false,
      flowchart: {
        htmlLabels: false,
        nodeSpacing: 52,
        rankSpacing: 64,
        curve: 'basis',
        padding: 14,
      },
      theme: 'base',
      themeVariables: {
        background: '#FAF9F6',
        primaryColor: '#FFFFFF',
        primaryTextColor: '#1B1A18',
        primaryBorderColor: '#1B1A18',
        lineColor: '#2B4C7E',
        edgeLabelBackground: '#FFFFFF',
        secondaryColor: '#F7F5F0',
        tertiaryColor: '#FAF9F6',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      },
    });
    mermaidInitialized = true;
  }

  mermaidCounter += 1;
  const id = `shirube-mmd-${Date.now()}-${mermaidCounter}`;
  const { svg } = await mermaid.render(id, trimmed);
  const sanitized = sanitizeSvgMarkup(svg);
  return polishMermaidEdgeLabels(sanitized);
}

/**
 * Converts sanitized SVG markup into a self-contained data URL for image attachments.
 */
export function svgMarkupToDataUrl(svgMarkup: string): string {
  const safe = sanitizeSvgMarkup(svgMarkup);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
}
