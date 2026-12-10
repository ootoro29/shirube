# Shirube 技術仕様・リリース計画書（ARCHITECTURE.md）

本ドキュメントは、「責任の伴う構造化勉強法」を支援するWebアプリケーション **Shirube（シルベ）** のシステムアーキテクチャ、データスキーマ、機能・UI仕様、および段階的なリリース計画を定義する。

---

## 1. システムアーキテクチャ・インフラ方針

1. **Cloudflare Pages を軸としたサーバーレス静的構成**
   * 初期バージョン（v0.1〜v1.0）は Next.js（Static Export）による完全静的サイトとしてビルドし、**Cloudflare Pages** を第一デプロイ先として配信する。
   * バックエンドサーバーや外部データベースを持たず、データ永続化はブラウザ内ストレージ（IndexedDB）およびローカルファイル入出力（ZIPエクスポート／インポート、File System Access API）で完結させる。
   * 将来的にアカウント認証やマルチデバイス同期を備えたエディタサービスへ拡張する際も、Cloudflare Workers / D1 / R2 等を組み合わせることで、個人開発レベルのまま段階的にバックエンドを追加できる構成とする。
2. **Docker による環境ポータビリティの確保**
   * ローカル開発環境の統一およびセルフホスト運用を見据え、`Dockerfile` と `docker-compose.yml` を整備する。
   * 静的ビルド成果物を軽量なWebサーバー（Nginx 等）で配信するコンテナ構成を用意し、Cloudflare Pages 以外のクラウド環境やローカルサーバーでも柔軟に稼働・検証できる状態を維持する。
3. **純粋なMarkdown互換性と非ロックイン設計**
   * 独自のバイナリや複雑な独自データベース形式ではなく、標準的な相対パスリンクを用いた複数の `.md` ファイル群としてデータを管理する。
   * Shirube本体だけでなく、VS Code、Git、Marp、および外部のコーディングエージェント（Claude Code, Cursor 等）がそのまま読み書きできる構造を維持する。
4. **デザイン機能の排除と構造化・高レベル数式処理への特化**
   * スライドのCSSテーマやレイアウト装飾機能は実装しない。パラグラフライティングによる論理骨格の構築、根拠ノードへの切り出し・リンク管理、高レベルなLaTeX数式表示、および依存関係を含めた一括エクスポートに開発リソースを集中する。

---

## 2. 推奨技術スタック

| レイヤー | 選定技術 | 選定理由 |
| :--- | :--- | :--- |
| **フレームワーク** | Next.js (Static Export) / React | 静的ホスティング（Cloudflare Pages）に最適化されており、ランチャー画面と3ペインエディタのコンポーネント分割が容易。 |
| **言語** | TypeScript | Markdownパーサー、フロントマター解析、リンク依存関係グラフ、ZIP入出力の型安全性を担保する。 |
| **スタイリング** | Tailwind CSS | 装飾を排したミニマルなスタートランチャーおよび3ペインのワークスペースUIを高速に構築する。 |
| **Markdown / 数式処理** | `unified` / `remark-parse` / `remark-math` / `rehype-katex` / `katex` | 複数行の `align` 環境やワークスペース共通のカスタムマクロを含む高度なLaTeX数式を高速にレンダリングする。 |
| **YAML解析** | `gray-matter`（または `js-yaml`） | `.deck.md` と `.node.md` のメタデータ（Frontmatter）の読み書きを行う。 |
| **ストレージ / I/O** | `idb` (IndexedDB) / `jszip` / File System Access API | ブラウザ内での複数ワークスペース自動保存、ZIP一括エクスポート／インポート復元、ローカルフォルダ同期を実現する。 |
| **インフラ / コンテナ** | Cloudflare Pages / Docker (`nginx:alpine`) | 低コスト・高速な本番配信と、ローカルおよび任意環境での再現性の高いビルド・配信を両立する。 |

---

## 3. ワークスペース構成とファイルスキーマ仕様

Shirubeが扱う1つのワークスペースは、以下の標準ディレクトリ構造をとる。

```text
shirube-workspace/
├── _macros.json                  # ワークスペース共通のカスタムLaTeXマクロ定義
├── decks/
│   └── <deck-id>.deck.md         # 道標層（トピックセンテンスによるスライド骨格）
└── nodes/
    └── <node-id>.node.md         # 根拠層（1概念＝1ファイルの詳述・導出ノード）
```

### 3.1 Deckファイル仕様（`decks/*.deck.md`）
論理の骨格（見出し・小見出し）と根拠ノードへの相対リンク、および必要な数式で構成する。数式の記述量や回数にシステム上の制限は設けない。

```markdown
---
shirube_type: deck
id: orthogonal-diagonalization
title: 実対称行列の直交対角化定理
updated: 2026-12-10
---

# 実対称行列は直交行列によって必ず対角化できる

## 異なる固有値に属する実対称行列の固有ベクトルは互いに直交する
$$(\lambda_1 - \lambda_2)\langle \bm{v}_1, \bm{v}_2 \rangle = 0 \implies \bm{v}_1 \perp \bm{v}_2$$
- [根拠ノード](../nodes/symmetric-eigenvector-orthogonality.node.md)

---

# 直交対角化により二次形式は交差項のない標準形へ変換される

## 固有ベクトルを並べた直交行列 $P$ により $P^\top A P = \Lambda$ が成立する
- [根拠ノード](../nodes/spectral-decomposition-proof.node.md)
```

### 3.2 Proof Nodeファイル仕様（`nodes/*.node.md`）
1概念＝1ファイル（原子性）を原則とし、説明責任の完了状態を示す `status` フィールドを持つ。

```markdown
---
shirube_type: node
id: symmetric-eigenvector-orthogonality
title: 異なる固有値に属する実対称行列の固有ベクトルの直交性証明
status: verified   # draft（未検証・下書き） | verified（人間が検証し説明・再現可能）
updated: 2026-12-10
---

# 異なる固有値に属する実対称行列の固有ベクトルの直交性証明

## 結論（トピックセンテンス）
実対称行列 $A = A^\top$ の相異なる固有値 $\lambda_1 \neq \lambda_2$ に対応する固有ベクトル $\bm{v}_1, \bm{v}_2$ の内積は $0$ となり、互いに直交する。

## 記号の定義と前提条件
- $A \in \R^{n \times n}$: $A^\top = A$ を満たす実対称行列
- $\lambda_1, \lambda_2 \in \R$: $\lambda_1 \neq \lambda_2$ を満たす $A$ の固有値
- $\bm{v}_1, \bm{v}_2 \in \R^n \setminus \{\bm{0}\}$: それぞれ $\lambda_1, \lambda_2$ に属する固有ベクトル

## 導出過程
$$\begin{aligned}
\lambda_1 \langle \bm{v}_1, \bm{v}_2 \rangle &= \langle \lambda_1 \bm{v}_1, \bm{v}_2 \rangle = \langle A\bm{v}_1, \bm{v}_2 \rangle \\
&= (A\bm{v}_1)^\top \bm{v}_2 = \bm{v}_1^\top A^\top \bm{v}_2 \\
&= \bm{v}_1^\top (A\bm{v}_2) = \langle \bm{v}_1, \lambda_2 \bm{v}_2 \rangle = \lambda_2 \langle \bm{v}_1, \bm{v}_2 \rangle
\end{aligned}$$
よって $(\lambda_1 - \lambda_2)\langle \bm{v}_1, \bm{v}_2 \rangle = 0$ が成り立つ。仮定より $\lambda_1 - \lambda_2 \neq 0$ であるため、$\langle \bm{v}_1, \bm{v}_2 \rangle = 0$ である。

## 関連ノード
- 発展: [スペクトル分解と直交対角化の帰納的証明](./spectral-decomposition-proof.node.md)
```

### 3.3 カスタムLaTeXマクロ仕様（`_macros.json`）
研究開発で頻出する独自記法を全ファイル共通で展開するための定義ファイル。KaTeXの `macros` オプションへ直接渡す形式を採用する。

```json
{
  "\\R": "\\mathbb{R}",
  "\\N": "\\mathbb{N}",
  "\\argmin": "\\operatorname*{argmin}",
  "\\argmax": "\\operatorname*{argmax}",
  "\\bm": "\\boldsymbol{#1}"
}
```

---

## 4. コアデータモデル（TypeScript型定義）

アプリケーション内部で複数のワークスペースおよびMarkdownファイルを解析・状態管理するための標準インターフェース。

```typescript
export type NodeStatus = 'draft' | 'verified';

export interface ShirubeDeck {
  id: string;
  filePath: string;          // 例: "decks/orthogonal-diagonalization.deck.md"
  title: string;
  updated: string;
  rawContent: string;        // Frontmatterを除いたMarkdown本文
  linkedNodePaths: string[]; // 本文から抽出された相対パスリンク一覧
}

export interface ShirubeNode {
  id: string;
  filePath: string;          // 例: "nodes/symmetric-eigenvector-orthogonality.node.md"
  title: string;
  status: NodeStatus;
  updated: string;
  rawContent: string;
  linkedNodePaths: string[]; // 関連ノードへのリンク一覧
}

export interface WorkspaceData {
  id: string;
  name: string;
  isDemo: boolean;           // プリセットデモデータかどうかのフラグ
  updatedAt: string;
  decks: Record<string, ShirubeDeck>;
  nodes: Record<string, ShirubeNode>;
  macros: Record<string, string>;
}
```

---

## 5. 画面構成とコア機能仕様

### 5.1 スタートランチャー画面（Word 風の入り口 UI）
アカウント登録なしでアクセスした直後に表示され、用途に応じて即座に作業を開始できるエントリポイント。
* **デモを体験する（プリセット起動）:** 同梱されたデモワークスペースを即座に開き、操作・編集を試せるモード（ワンクリックで初期状態へリセット可能）。
* **新規ワークスペース作成:** タイトルを入力し、空のテンプレート（サンプルの1 Deck + 1 Node）から構築を開始する。
* **保存済みワークスペース一覧（IndexedDB）:** ブラウザ内に自動保存されている過去のワークスペースを一覧表示し、ワンクリックで編集を再開する（削除・複製も可能）。
* **ZIP インポート（復元）:** 過去に一括エクスポートした `.zip` ファイルをドラッグ＆ドロップまたはファイル選択で読み込み、新規ワークスペースとして IndexedDB に復元して開く。

### 5.2 プリセットデモデータ仕様（大学数学 学部1〜2年レベル）
初見ユーザーが「Deck の主張・定式化」と「Proof Node の厳密な導出」の分離構造を直感的に理解できるよう、以下の題材を標準収録する。
* **線形代数サンプル:** 実対称行列の直交対角化定理（固有ベクトルの直交性証明・スペクトル分解の導出を分離）
* **微分積分学サンプル:** テイラーの定理とマクローリン展開（ロルの定理を用いた剰余項の導出を分離）

### 5.3 3ペイン・ワークスペース UI

```text
+-----------------------------------------------------------------------+
| Shirube  [← ホーム] [ZIP一括エクスポート] [マクロ設定] [リセット(Demo)] |
+----------------+-------------------------------+----------------------+
| 1. 知識プール  | 2. Deck 構造化エディタ        | 3. Proof Node パネル |
|                |                               |                      |
| ▼ Decks        | # 主張（スライド見出し）      | [Draft / Verified]   |
|  ・直交対角化  |                               |                      |
|    (Verified:  | ## 小主張（トピックセンテンス）| # タイトル           |
|     2/2)       | $$ (\lambda_1 - \lambda_2)... |                      |
|                | - [根拠ノード ↗]              | ## 結論              |
| ▼ Nodes        |   [+ 新規根拠を切り出し]      | ## 記号の定義        |
|  ● 直交性証明  |                               | ## 導出過程          |
|  ● スペクトル  | ---                           | $$ \begin{aligned}   |
|                | # 次のスライド主張...         |    ...               |
|                |                               | \end{aligned} $$     |
+----------------+-------------------------------+----------------------+
```

* **ペイン1（左・知識プール一覧）:** Decks と Nodes の一覧、および `Verified`（緑ドット）／`Draft`（黄ドット）の状態表示。
* **ペイン2（中央・Deck エディタ）:** パラグラフライティングによる骨格入力と数式プレビュー。行内のリンクをクリックするとペイン3の対象ノードが切り替わる。
* **ペイン3（右・Proof Node エディタ）:** 選択された根拠ノードの編集・数式レンダリング表示と、`Draft` / `Verified` のワンクリック切り替え。

### 5.4 ワンクリック根拠ノード切り出し（Extract to Proof Node）
1. Deck エディタ上でテキストや数式ブロックを選択し、切り出しアクションを実行する。
2. 新規 `nodes/<node-id>.node.md` を `status: 'draft'` で生成し、選択内容を導出セクションへ格納する。
3. Deck 側の選択範囲を削除し、その位置に標準の相対パスリンク `- [根拠ノード](../nodes/<node-id>.node.md)` を自動挿入して右ペインで即座に開く。

### 5.5 説明責任ステータスと依存関係解析
* **リンク解析:** Deck 内の `[...](../nodes/*.node.md)` および Node 内の `[...](./*.node.md)` を走査し、依存グラフを構築する。
* **充足率の算出:** ある Deck がリンクしている全 `Proof Node` のうち `status === 'verified'` である割合を算出し、UI 上で表示する。リンク切れがある場合は警告を表示する。

### 5.6 複数Markdownの一括エクスポート＆ZIPインポート復元
* **ZIP 一括エクスポート:**
  1. *ワークスペース全体出力:* `_macros.json`、`decks/*.deck.md`、`nodes/*.node.md` をディレクトリ構造のまま ZIP 化。
  2. *特定 Deck の依存バンドル出力:* 指定した 1 つの Deck と、そこから到達可能な全 Proof Node（再帰的な関連ノードを含む）のみを抽出して ZIP 化。
* **ZIP インポート復元:**
  * アップロードされた ZIP 内の `decks/` と `nodes/` の各 `.md` ファイルおよび `_macros.json` を `jszip` と `gray-matter` でパースし、構造を検証した上で IndexedDB 上のワークスペースとして保存する。

---

## 6. リリース計画・ロードマップ

### Phase 1：v0.1 — コア機能実装＆実戦投入（Internal Alpha）
* **目的:** 最小限の構造化・数式機能を実装し、開発者自身の実際の勉強・研究テーマで実戦投入（ドッグフーディング）して使い勝手を検証する。
* **実装スコープ:**
  * 3ペイン・ワークスペース（知識プール一覧 / Deck 骨格エディタ / Proof Node 詳細エディタ）
  * 高レベル数式環境（KaTeX レンダリング、`_macros.json` カスタムマクロ、数式ライブプレビュー）
  * ワンクリック根拠ノード切り出し（Extract）と相対パスリンク自動生成
  * `Draft` / `Verified` の説明責任ステータス管理
  * IndexedDB への自動保存、および複数 Markdown の ZIP 一括エクスポート
* **検証ゴール:** 実際の数理・技術テーマを 1 つ Shirube で構造化し、出力した Markdown 群をコーディングエージェントに渡してスライド・動画・記事の原案がスムーズに生成できることを確認する。

---

### Phase 2：v1.0 — パブリックMVPリリース＆発信開始（Public MVP）
* **目的:** 外部ユーザーがアカウント登録なしでアクセスし、デモ体験から新規作成・Webストレージ保存・ZIP入出力までの一連の流れを迷わず完結できる状態で無料公開する。
* **追加実装スコープ:**
  * **スタートランチャー画面（Word 風の入り口 UI）:** デモ体験、新規作成、保存済みデータ一覧、ZIP インポート（復元）の実装
  * **プリセットデモデータの収録:** 大学数学（学部1〜2年レベル：線形代数・微分積分学）のサンプル Deck / Proof Node の同梱とリセット機能
  * **本番デプロイ＆コンテナ整備:** Cloudflare Pages への本番デプロイ設定、およびローカル検証・セルフホスト用の `Dockerfile` / `docker-compose.yml` の整備
* **公開・発信アクション:**
  * **GitHub:** リポジトリ公開（`README.md` / `CONCEPT.md` / `ARCHITECTURE.md` および操作デモ GIF を完備）。
  * **ToroVerse:** 学習思想「責任の伴う構造化勉強法」と Shirube の設計思想・活用フローをまとめた解説記事を公開。
  * **YouTube:** Shirube のコンセプト紹介、実際の操作デモ、およびコーディングエージェントと連携した資料作成フローの解説動画を公開。

---

### Phase 3：v1.1〜 — 実運用サイクル＆エコシステム拡張（Continuous Evolution）
* **目的:** Shirube を用いた日々の勉強からコンテンツ制作（動画・記事）までの実運用サイクルを確立し、ワークフローをさらに効率化する機能を追加する。
* **実運用（ドッグフーディング）サイクルの確立:**
  * 日々の勉強を Shirube で構造化（`Deck`＝動画・記事の章立てと主張、`Proof Node`＝数式導出と厳密な解説）し、その出力データを基に YouTube の数学・技術解説動画や ToroVerse の記事を継続的に制作する。
  * Shirube の構造化データから実際に生成された動画・記事を「活用ショーケース」としてドキュメントやランチャー画面から参照できるようにする。
* **機能拡張候補:**
  * **Google Drive 連携（クライアントサイド API）:** 自前の認証サーバーを持たずにユーザーの Google Drive へ Markdown ファイルを直接保存・同期し、共有リンク経由で公開閲覧できる機能。
  * **File System Access API 対応:** 対応ブラウザにおいてローカルフォルダ（Git リポジトリ）を直接開き、ZIP の入出力なしで VS Code やコーディングエージェントとリアルタイム同期するモード。
  * **エージェント指示プロンプト同梱機能:** ZIP エクスポート時に「この Deck と Node から Marp スライド／動画台本／LaTeX 論文を生成するためのプロンプト雛形」を自動添付する機能。
  * **アカウントベース機能への発展（将来構想）:** 必要に応じて Cloudflare Workers / D1 を導入し、マルチデバイス同期や公開 Deck ギャラリー機能を追加する。

---

## 7. v1.0 パブリック公開前チェックリスト

- [ ] スタートランチャーから「デモ体験 → 新規作成 → IndexedDB 自動保存 → ZIP 一括エクスポート → ZIP インポート復元」の一連のフローがアカウントなしで正常に動作する
- [ ] Deck と Proof Node の双方で複数行の LaTeX 数式（`aligned` 等）とカスタムマクロが正しくレンダリングされる
- [ ] 大学数学（学部1〜2年レベル）のデモワークスペースが初期状態で選択可能であり、リセットも機能する
- [ ] `docker compose up` でローカル環境からビルド・起動確認ができる
- [ ] Cloudflare Pages にデプロイされ、公開 URL からアクセスできる
- [ ] リポジトリに `CONCEPT.md` と `ARCHITECTURE.md` が整理されている