# Shu Daily Note

Instagram `@shu_dailyvlog` のプロフィールリンク＆ストーリーズ直リンク用の静的 Web サイトです。
Farrow & Ball の3色（Blackened / Hopper Head / Selvedge）を基調としたミニマル・高余白デザインで、HTML / CSS / Vanilla JS と JSON データだけで構成されているため、GitHub Pages にそのままホスティングできます。

- **サイト名**: Shu Daily Note
- **Instagram**: [@shu_dailyvlog](https://www.instagram.com/shu_dailyvlog/)
- **GitHub ID**: `shudevelopment`
- **公開予定 URL**: https://shudevelopment.github.io/

---

## デザイン仕様（Farrow & Ball 3色）

- **ベース背景（Blackened No.2011）**: `#DBDBDA`
- **控えめなサーフェス（カード・ドロワー背景）**: `#E7E7E5`（ホバー `#EFEFED`）
- **文字色（Hopper Head No.305）**: `#505456`（補足文字 `rgba(80, 84, 86, 0.65)`）
- **アクセント（Selvedge No.306）**: `#7C8E96`（ホバー `#63747C`）
- **区切り線**: `rgba(80, 84, 86, 0.15)`
- **タイポグラフィ**:
  - ページタイトル・サイト名: `Cormorant Garamond` / `Shippori Mincho`
  - 記事タイトル: `Shippori Mincho` / `Noto Sans JP`
  - 本文・UI: `Noto Sans JP` / `Inter`

---

## フォルダ構成

```text
web site/
├── index.html          # サイト本体（すべて相対パス ./ で参照）
├── styles.css          # Farrow & Ball ミニマルスタイル
├── app.js              # 動的カテゴリー読み込み、ルーティング、検索、道具逆引き、リンクコピー
├── .nojekyll           # GitHub Pages 用の空ファイル
├── assets/
│   └── avatar.svg      # Shu Daily Note ミニマルモノグラム
├── data/
│   ├── site.json       # プロフィール・カテゴリー定義・PR表記・SNS URL
│   ├── recipes.json    # レシピ一覧データ
│   ├── gear.json       # 使用している道具（アフィリエイトリンク含む）
│   └── apps.json       # アプリ開発データ
└── README.md
```

---

## 1. カテゴリーの増やし方（拡張方法）

カテゴリーは `data/site.json` の `categories` 配列で一元管理されています。

```json
"categories": [
  { "id": "recipes", "label": "Recipe", "ja": "レシピ", "dataFile": "./data/recipes.json", "type": "recipe" },
  { "id": "gear", "label": "Gear", "ja": "使用している道具", "dataFile": "./data/gear.json", "type": "gear" },
  { "id": "apps", "label": "Apps", "ja": "アプリ開発", "dataFile": "./data/apps.json", "type": "app" }
]
```

### 新しいカテゴリーを追加する手順

1. `data/` フォルダに新しい JSON ファイル（例：`data/notes.json`）を作成し、記事の配列を記述します。

```json
[
  {
    "id": "morning-routine",
    "title": "朝の暮らしのメモ",
    "subtitle": "5分で整えるキッチンのルーティン。",
    "date": "2026-04-20",
    "categoryTags": ["暮らし", "習慣"],
    "summary": "朝一番に湯を沸かし、作業台をリセットする流れの記録。",
    "body": [
      "段落1の文章。",
      "段落2の文章。"
    ],
    "points": [
      "ポイント1",
      "ポイント2"
    ],
    "links": [
      { "label": "関連リンク", "url": "https://example.com" }
    ]
  }
]
```

2. `data/site.json` の `categories` 配列に 1 行追加します。

```json
{ "id": "notes", "label": "Notes", "ja": "暮らしのメモ", "dataFile": "./data/notes.json", "type": "note" }
```

これだけで以下がすべて自動生成されます：
- ホーム画面（`#/`）の **Categories** 箇条書きリスト & **Latest** ピックアップ
- 左上 `=` ドロワーメニュー内のカテゴリーリンク
- 一覧・検索ページ（`#/category/notes`）
- 各アイテムの詳細ページ（`#/item/notes/<id>`）
- ストーリー用直リンク一覧（`#/links`）

---

## 2. コンテンツの追加・編集方法

### レシピを追加する（`data/recipes.json`）

```json
{
  "id": "unique-recipe-slug",
  "title": "レシピ名",
  "subtitle": "ひとこと説明",
  "categoryTags": ["夜ごはん", "時短"],
  "timeText": "15分",
  "servings": "1人分",
  "date": "2026-04-15",
  "instagramUrl": "https://www.instagram.com/reel/XXXXXXXX/",
  "image": "",
  "summary": "簡潔な概要文。",
  "ingredients": [
    { "name": "材料名", "amount": "分量" }
  ],
  "steps": [
    "手順1",
    "手順2"
  ],
  "usedGearIds": ["riverlight-frying-pan", "sony-zv-e10"]
}
```

- `id` は英数字とハイフンで一意にします（直リンク `#/recipe/<id>` になります）。
- `image` を空文字 `""` にするとテキスト中心のミニマルカードとして表示されます。写真を載せる場合は `assets/` 配下に画像を置き、`./assets/...` の相対パスを指定します。
- `usedGearIds` に `data/gear.json` の `id` を入れると、レシピ詳細ページに **「このレシピで使った道具」**、道具詳細ページ側に **「この道具を使っているレシピ」** が自動表示されます。

### 道具を追加する（`data/gear.json`）

```json
{
  "id": "unique-gear-slug",
  "name": "商品名",
  "brand": "ブランド名",
  "category": "調理器具",
  "review": "簡潔なレビュー。",
  "image": "",
  "featured": true,
  "links": [
    { "label": "Amazon", "url": "https://amzn.to/XXXX", "type": "amazon" },
    { "label": "楽天", "url": "https://hb.afl.rakuten.co.jp/XXXX", "type": "rakuten" }
  ]
}
```

### アプリ開発項目を追加する（`data/apps.json`）

`id`, `title`, `subtitle`, `categoryTags`, `status`, `platform`, `summary`, `features`, `links` を配列に追加すると一覧と `#/app/<id>` に反映されます。

---

## 3. アフィリエイト URL の設定方法

`data/gear.json` 内の各アイテムの `links` 配列に、ご自身の **Amazon アソシエイト（amzn.to など）** や **楽天アフィリエイト（hb.afl.rakuten.co.jp など）** のリンクを設定してください。
景品表示法（ステマ規制）対策の表記は `data/site.json` の `prNotice` で管理しています。

---

## 4. ローカルでの動作確認方法

`fetch` で JSON を読み込むため、簡易ローカルサーバー経由で確認してください。

```bash
cd "web site"
python3 -m http.server 8080
```

ブラウザで `http://localhost:8080/` を開いて動作を確認できます。

---

## 5. ストーリーズ用直リンクのコピー方法

画面左上の `=` メニュー内 **「Story Links」** またはフッターの **「Story Links」**（`#/links`）を開くと、全ページの直リンクを 1 タップでコピーできます。

---

## 6. GitHub Pages 公開手順（`https://shudevelopment.github.io/`）

1. GitHub 上で `shudevelopment` アカウントに Public リポジトリ **`shudevelopment.github.io`** を作成します。
2. この `web site` フォルダの中身をリポジトリのルート直下へ push します。
3. **Settings → Pages** で Source が **Deploy from a branch**、Branch が **`main` / `/ (root)`** になっていることを確認します。
4. すべてのアセットと JSON を相対パス（`./`）で参照しているため、サブパス公開でもそのまま動作します。
