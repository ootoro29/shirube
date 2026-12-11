# 導（Shirube）

**未来の自分と他者を導く、木構造の構造化エディタ**

導（Shirube）は、日々の学習や研究開発における論理の骨格（**Deck**）と根拠・導出・実装コード（**Node**）を**再帰的な木構造**として整理・蓄積するためのローカルファーストな Web エディタです。

設計思想および技術仕様の詳細は [CONCEPT.md](./CONCEPT.md) と [ARCHITECTURE.md](./ARCHITECTURE.md) を参照してください。

---

## 木構造モデル（「構成」と「ノート」）

導（Shirube）は文書全体を **1つの木（Tree）** として扱います。UI 上では専門用語を避け、骨格を **「構成」**（内部形式 `deck`）、詳しい導出や長文コードを **「ノート」**（内部形式 `node`）と呼びます。

```text
ルート（構成） ─── 必ず「構成」（セクションとトピックセンテンスの骨格）
 ├── トピックセンテンス（主張）
 │    ├── ノート（葉: 証明・導出・長文コード・参考文献）
 │    └── ノート（葉: 同じ主張に複数紐づけ可能 → あとから選んで「構成」にまとめられる）
 └── トピックセンテンス（主張）
      └── 子「構成」（節: さらに深い構成へ展開可能）
           └── トピックセンテンス
                └── ノート（葉）
```

- **根（Root）と節（中間）はすべて「構成」**: セクション見出しとトピックセンテンス（＋任意の代表数式・短いコードスニペット）で構成されます。
- **葉（末端）は「ノート」**: 根拠・導出・長文コード・参考文献を自由な粒度で記述する Markdown + LaTeX 文書です。
- **あとから構造化できるボトムアップ設計**: 最初は「構成」の下に複数の「ノート」を並べて気軽に書き始め、増えてきたら **「ノートを構成にまとめる」** ポップアップで対象のノートを選んで 1 つの子「構成」へまとめられます。
- **既定の深さ 2 から自在にスケール**: 普段は「ルート Deck → 子 Node」の 2 階層でシンプルに使い、必要に応じて子 Deck を追加して深い階層へ拡張できます。
- **ホバーで静かに展開**: 骨格ビュー・スライド表示のどちらでも、既定では子の本文は表示されず、トピックセンテンスにマウスを合わせたときに紐づく子（Node / Deck）一覧が現れて個別に開けます。子の設定は必須ではありません。

---

## 主な機能

- **構造化ファーストの編集 UI**
  - アプリ側が最初から「セクション → トピックセンテンス → 子（Node / Deck）」の構造を提供するため、Markdown の記法ルールを気にせず論理骨格を組み立てられます。
  - **Colab 風のセクション間インサート**: セクションとセクションの間にマウスを合わせて、任意の位置へ新しいセクションを直接挿入できます。
  - **折りたたみ式「木構造」アウトライン**: ヘッダーの「木構造」から全体の階層を一望し、任意の Deck / Node へ即座に移動できます。
- **高レベル LaTeX 数式＆エディタ補助機能（すべて ON/OFF 設定可能）**
  - `aligned` 環境を含む複数行ディスプレイ数式と、文書共通のカスタム LaTeX マクロ（`\R`, `\bm`, `\argmin` 等）をリアルタイムにレンダリングします。
  - ヘッダーの「補助」から、**Markdown ショートカット**（`Ctrl/Cmd+B/I/E/K` 等）、**改行・箇条書き自動補完**（`Enter` / `Shift+Enter` / `Tab`）、**改行の可視化（`↵`）**、**LaTeX `\` コマンド補完ポップアップ**、**Markdown & LaTeX 構文エラー表示**を個別に ON/OFF できます。
- **数式・コード・箇条書き・画像／プログラマブル図形（図形スタジオ）**
  - **構成（トピックセンテンス）上**: 代表数式（1つ）・短いコードスニペット（1つ）・箇条書きのまとまり（1つ）に加え、**画像・図（個数無制限）**および**図形スタジオ（Mermaid / SVG）**からの高精細 SVG 図版添付に対応しています。
  - **ノート上**: 長文コード執筆サポート（言語選択付き挿入、`Tab` インデント、ワンクリックコピー）、**画像・図（個数無制限・クリップボード貼り付け対応）**に加え、**```` ```mermaid ```` / ```` ```svg ```` コードブロックの自動図形描画**および**図形スタジオ**を搭載しています（コーディングエージェントからも直接テキストで作図・修正できます）。
- **アプリ内「使い方ガイド」ページ（`/guide/`）**
  - ランチャーおよびエディタヘッダーの「使い方」から、木構造・エディタ補助・プログラマブル図形・コーディングエージェント連携＆Web版 Tips・`.shirube`・ショートカット一覧を網羅したガイドページをいつでも参照できます。
- **構造可視化スライド＆ドリルダウン**
  - 構成のセクション単位でスライド通読でき（`←` / `→` / `Esc` キー対応）、大きな図や箇条書き・数式が収まりきらない場合はスライド内でスクロールして閲覧できます（分割するかどうかの判断は利用者に委ねます）。
- **コーディングエージェント統合チャット＆自動同期（VS Code 風・ローカル版 / Web 版両対応）**
  - ヘッダーの「AIチャット」から画面右下のフローティングチャットを開き、開いている構成・ノートを見ながらチャット形式で直接編集できます（変更ファイル一覧＋1クリック「元に戻す」チェックポイント対応）。
  - **2 つの接続方式（モデル選択・一覧取得対応）**:
    1. **ローカル CLI ブリッジ（Antigravity / Claude Code / Codex CLI / Gemini CLI / カスタム CLI）**: `./shirube.sh start` でブリッジ（`:3001`、IPv4/IPv6 両対応）が自動起動し、手元でログイン済みのサブスク契約（Antigravity・Claude Pro/Max 等）の CLI とモデルをそのまま選択して実行できます（API キー・従量課金不要）。Web 版からでも手元で `./shirube.sh bridge`（任意で `--token` 指定可）を起動すればローカルのコーディングエージェントへ接続できます。
    2. **直接 API 接続（Web 版単体・ブリッジ不要 / BYOK・Ollama）**: 利用者自身の OpenAI / Google Gemini / OpenRouter / Ollama 等の OpenAI 互換 API をブラウザから直接設定でき、プロバイダから利用可能なモデル一覧を取得して切り替えられます（API キーはブラウザの `localStorage` のみに保存）。
  - **文書ごとの自動保存フォルダ紐付け・記憶・1クリック再接続**: 一度ディレクトリを紐付けた文書は、**通常の自動保存先がそのフォルダ**になり、ブラウザ再起動や一時切断後もフォルダ紐付け（IndexedDB）を記憶しているため、フォルダを選び直さずに 1 クリックで再接続できます。
  - さらに、チャット内の同期ボタンから**エージェント定義ファイル（`AGENTS.md` / `CLAUDE.md` / `.cursor/rules/shirube.mdc`）の 1 クリック配置**、およびターミナル向け CLI（`./shirube.sh inspect` / `validate` / `pack` / `unpack`）を利用できます。
- **文書の合成と分解（Deck の融合・切り出し）**
  - すべての文書の根が必ず `Deck` である構造を活かし、任意のトピックセンテンスの子 `Deck` として**保存済みの別文書**や**ローカルのディレクトリ／ZIP**をそのまま融合できます（カスタム LaTeX マクロも自動マージ）。
  - 逆に、育った子 `Deck` をパンくずバーやホバーメニューから**独立した別文書として切り出す（分解）**ことも可能です。
- **ローカルファースト永続化＆ディレクトリ／ZIP 入出力**
  - アカウント登録不要。ブラウザ内の IndexedDB に自動保存されます（`Cmd/Ctrl + S` で保存確認）。
  - フォルダ構造のまま ZIP エクスポートでき、インポートは**ローカルのディレクトリ選択・フォルダのドラッグ＆ドロップ**、ZIP、単一 Markdown に対応しています。
  - 大学数学のサンプル文書（線形代数・微分積分学）を同梱しており、クリックするだけで新しいコピーからすぐに試せます。

---

## エクスポート形式（`.shirube` 単一ファイル / フォルダ構造 ZIP）

導（Shirube）は用途に応じて 2 つの形式で書き出し・読み込みできます。

1. **`.shirube` パッケージ形式（1ファイルでのやり取り用）**
   - `.docx` や `.epub` と同じく、**中身は標準の ZIP コンテナ（`manifest.json` + `_macros.json` + `deck.md` + `nodes/` + `decks/`）** です。
   - メール・チャット・Google Drive 等で 1 ファイルのまま安全に受け渡しでき、導（Shirube）へドラッグ＆ドロップするだけで即座に開けます。拡張子を `.zip` に変えればそのまま解凍できるため、ロックインの心配もありません。
   - **OS からのダブルクリック起動（PWA File Handling API 対応）**: Chrome / Edge のアドレスバー右端から **導（Shirube）をアプリとしてインストール（PWA）** すると、OS 上で `.shirube` ファイルが自動関連付けされ、エクスプローラー／Finder から `.shirube` をダブルクリックするだけで直接開けるようになります。
2. **フォルダ構造 ZIP 形式（Git / コーディングエージェント連携用）**
   - 解凍するだけで VS Code、Git、Marp、Claude Code / Cursor などがそのまま読み書きできる標準ディレクトリ構造として出力されます。

```text
<root-deck-title>/
├── _macros.json                        # カスタム LaTeX マクロ定義
├── deck.md                             # ルート構成（Frontmatter + # セクション + ## 主張 + 子リンク）
├── nodes/
│   ├── symmetric-eigenvector.node.md   # ルート直下の子ノート（Markdown + LaTeX + コード + 図）
│   └── numpy-verify.node.md
└── decks/
    └── <sub-deck>/                     # 子構成（再帰ネスト）
        ├── deck.md
        └── nodes/
            └── detail-proof.node.md
```

インポートは **`.shirube` パッケージ**、**ローカルディレクトリ（選択／ドラッグ＆ドロップ）**、フォルダ構造の **`.zip`**、単一の **`.md`** ファイルのすべてに対応しています。

---

## 配布・利用方法（2つの方式）

導（Shirube）は **Web 版（Cloudflare Pages 等の静的ホスティング）** と **Git によるローカル配布版** の両方に対応しています。

### 1. Web 版で使う
- デプロイされた URL にアクセスするだけでアカウント不要で利用できます。
- データはブラウザの IndexedDB に自動保存され、ローカルディレクトリや ZIP との入出力で Git・コーディングエージェントと連携できます。

### 2. Git 配布でローカル実行する（macOS / Linux / Windows 対応）

```bash
git clone https://github.com/ootoro29/shirube.git
cd shirube
```

OS に依存しない共通ランチャー [`scripts/shirube.mjs`](./scripts/shirube.mjs) と、各 OS 向けの起動ラッパーを用意しています。

| OS | 起動コマンド | バージョンアップ | バージョン確認 |
| :--- | :--- | :--- | :--- |
| **macOS / Linux / Git Bash** | `./shirube.sh` | `./shirube.sh update` | `./shirube.sh version` |
| **Windows** | `shirube.bat`（ダブルクリック可） | `shirube.bat update` | `shirube.bat version` |
| **全 OS 共通（Node.js）** | `node scripts/shirube.mjs` | `node scripts/shirube.mjs update` | `node scripts/shirube.mjs version` |

- 初回起動時に `node_modules` が存在しない場合は自動で `npm install` を実行し、起動完了後にブラウザを自動で開きます（`--port 3001` / `--no-open` オプション対応）。

### バージョン記法とバージョンアップ

- **アプリ本体**: Semantic Versioning（`MAJOR.MINOR.PATCH`、現在は試用版 `v0.x.y` 系列）を `package.json` で管理し、ランチャー下部および `./shirube.sh version` で確認できます。
- **データスキーマ**: `shirube_schema: 1` と `shirube_version` をルート `deck.md` の Frontmatter および IndexedDB に記録し、将来のバージョンアップ時も自動マイグレーション（`src/lib/migrations.ts`）により過去の文書資産を安全に引き継ぎます。
- **アップデート**: `./shirube.sh update`（Windows は `shirube.bat update`）を実行すると、未コミットの変更がないか検証したうえで `git pull --ff-only` と依存パッケージの同期を自動で行います。

### 開発用コマンド・Docker 配信

```bash
cd tools/shirube
npm install
npm run dev          # 開発サーバー (http://localhost:3000)
npm run typecheck    # TypeScript 型チェック
npm run build        # 静的エクスポート (out/)
docker compose up --build  # Nginx コンテナ配信 (http://localhost:8080)
```

---

## 外部サービス連携（自前サーバー＆DB ゼロでの保存・同期・共有）

データ保存の責任とコストを利用者自身のサービスへ分離できるよう、以下の外部連携を標準搭載しています（ヘッダーの「外部連携 / 連携」から利用可能）。

| やりたいこと | 連携方式 | 仕組み |
| :--- | :--- | :--- |
| **クラウド保存＆複数端末同期** | **ローカルフォルダ直接保存**（File System Access API） | Chrome / Edge から Google Drive / Dropbox / iCloud Drive / OneDrive / Git の同期フォルダを直接開いて上書き保存（`Cmd/Ctrl + S` で即時同期）。 |
| **URL 1 本での閲覧共有** | **GitHub 公開リポジトリ直接読込** | GitHub 上の Shirube フォルダを `https://<domain>/?repo=owner/repo&path=...` の URL で直接読み込み、スライド＆ホバー根拠ビューアとしてそのまま共有。 |
| **クラウド直接保存（任意）** | **Google Drive クライアント API** | 環境変数 `NEXT_PUBLIC_GOOGLE_CLIENT_ID` を設定するだけで、サーバーを経由せず最小権限（`drive.file`）で Google Drive へ直接保存・読込。 |

---

## 環境変数による機能切替（支援・広告・自前クラウドモック）

支援導線・広告・自前ログイン/容量モックは、**local / web に関係なくそれぞれ独立した環境変数**で ON / OFF できます（設定例は [`.env.example`](./.env.example) を参照）。

```bash
# ootoro29 活動支援リンク（独立・既定: true / false で非表示）
NEXT_PUBLIC_SHIRUBE_SUPPORT_ENABLED=true
NEXT_PUBLIC_SHIRUBE_SUPPORT_URL=https://ofuse.me/ootoro29

# 広告・広告削除課金（独立・既定: false / ?ads=1 で確認可）
NEXT_PUBLIC_SHIRUBE_ADS_ENABLED=false

# 自前ログイン・保存容量課金モック（独立・既定: false / ?cloud=1 で確認可）
NEXT_PUBLIC_SHIRUBE_CLOUD_FEATURES=false
```

---

## Cloudflare Pages デプロイ設定

本アプリは `next.config.ts` で `output: 'export'` を有効にした完全静的サイトです。Cloudflare Pages へデプロイする際は以下を指定します。

| 項目 | 設定値 |
| :--- | :--- |
| **Root directory** | `/`（未指定で可） |
| **Build command** | `npm run build` |
| **Build output directory** | `out` |
| **Node.js version** | `22`（または `20` 以上） |

---

## 技術スタック

- **Framework**: Next.js (Static Export) / React / TypeScript
- **Styling**: Tailwind CSS
- **Markdown / Math**: `unified`, `remark-parse`, `remark-gfm`, `remark-math`, `remark-rehype`, `rehype-katex`, `katex`
- **YAML / Storage / Archive**: `js-yaml`, `idb` (IndexedDB), `jszip`
- **Container / Hosting**: Docker (`nginx:alpine`) / Cloudflare Pages

---

## Support

導（Shirube）のすべての機能は Web 版・ローカル版ともに無料で公開しています。  
日々の学習や研究開発の役に立ちましたら、[OFUSE（ootoro29）](https://ofuse.me/ootoro29) から活動を応援いただけると励みになります。
