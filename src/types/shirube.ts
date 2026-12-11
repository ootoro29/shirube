export type ProofStatus = 'draft' | 'verified';

export interface CodeSnippet {
  language: string;
  code: string;
}

export interface ImageAttachment {
  id: string;
  name: string;
  caption: string;
  /** Data URL (base64) or external/relative image URL */
  src: string;
}

export interface NodeItem {
  kind: 'node';
  id: string;
  title: string;
  status: ProofStatus;
  content: string; // Markdown + LaTeX + 長文コードブロック
  /** このノートに添付された画像・図（個数無制限） */
  images?: ImageAttachment[];
  /** Obsidian 等の外部ツールが付与した YAML Frontmatter (tags, aliases 等) を保持 */
  extraFrontmatter?: Record<string, unknown>;
}

export interface DeckItem {
  kind: 'deck';
  id: string;
  title: string;
  subtitle: string;
  sections: DeckSection[];
  /** Obsidian 等の外部ツールが付与した YAML Frontmatter (tags, aliases 等) を保持 */
  extraFrontmatter?: Record<string, unknown>;
}

export type TreeChild = DeckItem | NodeItem;

export interface ClaimItem {
  id: string;
  /** 1文の主張（トピックセンテンス） */
  topicSentence: string;
  /** 骨格に添える任意の代表数式（LaTeX、$$不要） */
  keyFormula: string;
  /** 骨格に添える任意の短いコードブロック（1つ） */
  keyCode?: CodeSnippet;
  /** 骨格に添える任意の箇条書きのまとまり（1つ） */
  keyBullets?: string;
  /** 骨格に添える任意の画像・図（個数無制限） */
  images?: ImageAttachment[];
  /** 復習時に重点確認するための「要復習」フラグ */
  needsReview?: boolean;
  /** このトピックセンテンスに紐づく子（0個以上の Deck または Node） */
  children: TreeChild[];
}

export interface DeckSection {
  id: string;
  /** セクション／スライドの大主張（1文） */
  heading: string;
  /** このセクションに属するトピックセンテンス群 */
  claims: ClaimItem[];
}

export interface ShirubeDocument {
  id: string;
  /** スキーマバージョン（将来のデータ移行用） */
  schemaVersion?: number;
  isDemo: boolean;
  /** ランチャーで上部に固定表示するピン留めフラグ */
  pinned?: boolean;
  /** 勉強中に雑に書き留めて後で主張・ノートへ昇格できる仮メモ（スクラッチパッド） */
  scratchpad?: string;
  updatedAt: string;
  macros: Record<string, string>;
  /** ルートは必ず Deck */
  root: DeckItem;
}

export interface TreeStats {
  deckCount: number;
  nodeCount: number;
  maxDepth: number;
}
