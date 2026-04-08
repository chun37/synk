# Synk

Scrapbox風Wikiシステム。人間はブラウザで、LLMはファイルシステム(FUSE)経由で、同一ドキュメントをリアルタイムに読み書きできる。

## アーキテクチャ

```
web-client (ブラウザ/TipTap) ←WebSocket→ server (Yjs/Hocuspocus) ←→ y-leveldb
fuse-client (リモートFUSE)   ←REST API→        ↑
server/fuse (ローカルFUSE)   ←直接→─────────────┘
```

- **Yjsが正（Single Source of Truth）**
- `server/fuse/` はサーバーローカルのFUSEマウント（DocManager直接操作）
- `fuse-client/` はリモートマシン用のFUSEマウント（REST API経由）

## ディレクトリ構成

```
server/           サーバー本体（HTTP + WebSocket + FUSE）
  fuse/           ローカルFUSE（DocManagerを直接操作）
  persistence.ts  y-leveldb永続化
  doc-manager.ts  Yjsドキュメント管理（中心的なモジュール）
  hocuspocus.ts   WebSocket同期
web-client/       ブラウザクライアント（React + TipTap）
fuse-client/      リモートFUSEクライアント（REST API経由）
lib/              共有ライブラリ
  scrapbox/       Scrapbox記法パーサー/シリアライザー
  schema.ts       ProseMirrorスキーマ定義
  extensions/     TipTap拡張
  constants.ts    共有定数
components/       UIコンポーネント
test/             テスト
types/            型定義
```

## コマンド

```bash
npm run dev:server       # サーバー起動（HTTP + WS + ローカルFUSE）
npm run dev:web-client   # Vite devサーバー（ブラウザ用）
npm run dev:fuse-client  # リモートFUSEクライアント起動
npm run build            # プロダクションビルド
npm run test             # テスト実行
```

## 環境変数

| 変数 | デフォルト | 用途 |
|------|-----------|------|
| `PORT` | `3000` | サーバーポート |
| `DATA_DIR` | `./data` | LevelDBデータディレクトリ |
| `MOUNT_PATH` | `./mnt` | FUSEマウントポイント |
| `SYNK_SERVER` | `http://localhost:3000` | fuse-client用サーバーURL |

## REST API

| メソッド | パス | 説明 |
|----------|------|------|
| `GET` | `/api/pages` | ページ一覧（`?snippets`でスニペット付き） |
| `POST` | `/api/pages` | ページ作成（`{ "name": "..." }`） |
| `DELETE` | `/api/pages/:name` | ページ削除 |
| `GET` | `/api/pages/:name/content` | ページ内容取得（text/plain） |
| `PUT` | `/api/pages/:name/content` | ページ内容更新（bodyがそのまま内容） |

## データフロー

- **書き込み（FUSE → Yjs）**: テキスト → Scrapbox記法パース → ProseMirrorノード → Y.XmlFragmentに変換・適用
- **読み取り（Yjs → FUSE）**: Y.XmlFragment → ProseMirrorノード → Scrapbox記法にシリアライズ
- パーサー: `lib/scrapbox/parser.ts`、シリアライザー: `lib/scrapbox/serializer.ts`

## テスト

```bash
npm run test             # 全テスト
npm run test:watch       # ウォッチモード
```

テストは `test/` 以下。パスエイリアス `@/` はプロジェクトルートを指す（`tsconfig.json` + `vitest.config.ts`で設定）。
