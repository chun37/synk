# Scrapbox-like Wiki with FUSE + Yjs 設計書

## 概要

人間はブラウザで、LLMはファイルシステム経由で、同一ドキュメントをリアルタイムに読み書きできるWikiシステム。

## アーキテクチャ

```
ブラウザ(TipTap) ←WebSocket→ サーバー(Yjs) ←FUSE→ /mnt/wiki/*.sb
                                  ↓
                              y-leveldb (永続化)
```

- **Yjsが正**。ファイルシステムはYjsへのインターフェースの一つ
- ブラウザはWebSocket経由でYjsドキュメントと同期
- LLMはFUSEマウントされたディレクトリを通常のファイルとして読み書き

## 技術スタック

| レイヤー | 技術 |
|---|---|
| サーバー | Node.js (TypeScript) |
| リアルタイム同期 | Yjs |
| ブラウザ↔サーバー | WebSocket (y-websocket or hocuspocus) |
| エディタ | TipTap (ProseMirror) + y-prosemirror |
| ファイルシステム公開 | FUSE (fuse-native) |
| 永続化 | y-leveldb |

## ページ管理

- **構造**: フラット（ディレクトリ階層なし）
- **ファイル形式**: Scrapbox記法、拡張子 `.sb`
- **ファイル名 = ページ名**（タイトルはファイル内に持たない）
- ファイル名に使えない文字はページ名にも使えない

### FUSEマウントの見え方

```
/mnt/wiki/
  ページA.sb
  ページB.sb
  ページC.sb
```

## FUSEレイヤー設計

### 実装するシステムコール

| syscall | 動作 |
|---|---|
| readdir | Yjsドキュメントのキー一覧を返す |
| getattr | インメモリバッファからサイズ算出、更新時刻はYjsメタデータ |
| read | インメモリバッファからScrapbox記法テキストを返す |
| write | インメモリバッファ更新 → diff-match-patch → Yjs Text操作に変換 |
| create | 新規Yjsドキュメント作成 + y-leveldbに永続化 |
| unlink | Yjsドキュメント削除 + y-leveldbから削除 |

### writeフロー

1. FUSEの `write(path, buf, offset)` を受け取る
2. ページごとのインメモリバッファ（文字列）の offset 位置に buf を書き込む
3. バッファとYjsドキュメントの現在の内容をdiff-match-patchで比較
4. 差分をYjs Text操作（insert/delete）に変換して適用
5. Yjsが全接続ブラウザに変更をpush

- 途中状態がブラウザに見えることを許容する（debounceしない）
- 複数LLMが同時に**別ページ**を編集: 問題なし
- 複数LLMが同時に**同ページ**を編集: Yjsが衝突解決

### readフロー

1. FUSEの `read(path, buf, offset)` を受け取る
2. Yjsドキュメント（Y.XmlFragment）→ ProseMirrorノード → Scrapbox記法にシリアライズ
3. シリアライズ結果をバッファとしてキャッシュ、offsetから返す

## Scrapbox記法パーサー

### 対応範囲（v1）

**ブロック系**
- インデント（スペースでネスト）
- コードブロック（`code:filename`）

**インライン系**
- `[リンク]` — ページ間リンク
- `` `コード` `` — インラインコード
- `#ハッシュタグ`

### パーサー構造

自前実装（PEGは使わない）。2フェーズ:

1. **ブロックパーサー**: 行単位で処理。インデントレベル算出、コードブロック開始/終了の判定
2. **インラインパーサー**: 各行の中身をパース。コードブロック内はスキップ

出力形式はProseMirror互換JSONノード。

### 変換方向

- **パース**: Scrapbox記法テキスト → ProseMirrorノード（FUSE write時）
- **シリアライズ**: ProseMirrorノード → Scrapbox記法テキスト（FUSE read時）

## TipTapスキーマ（ProseMirrorノード定義）

### ノード

```
doc
  └── (scrapboxLine | codeBlock)*

scrapboxLine
  attrs: { indent: number }
  content: inline*

codeBlock
  attrs: { filename: string }
  content: text
```

### インラインMarks

| Mark | 属性 | 対応記法 |
|---|---|---|
| link | `{ page: string }` | `[ページ名]` |
| code | なし | `` `テキスト` `` |
| hashtag | `{ tag: string }` | `#タグ名` |

### 設計判断

- 1行目のタイトル行は持たない（ファイル名がページ名を担う）
- インデントはノードの属性として保持（空白文字としてではなく）

## 永続化

- y-leveldbでYjsドキュメントの増分更新を保存
- 完全セルフホスト（外部サービス依存なし）
- LevelDBファイルはローカルディスクに保存
