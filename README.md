# Shu Daily Note

Instagram `@shu_dailyvlog` のプロフィールリンク＆ストーリーズ直リンク用の静的 Web サイトです。
Farrow & Ball の3色（Soft Blackened / Blackened / Hopper Head / Selvedge）を基調としたミニマル・高余白デザインで、HTML / CSS / Vanilla JS と JSON データだけで構成されているため、GitHub Pages にそのままホスティングできます。

- **サイト名**: Shu Daily Note
- **Instagram**: [@shu_dailyvlog](https://www.instagram.com/shu_dailyvlog/)
- **GitHub ID**: `shudevelopment`
- **公開予定 URL**: https://shudevelopment.github.io/

---

## デザイン仕様（Farrow & Ball 基調）

- **ベース背景（Soft Blackened）**: `#E7E7E5`
- **サーフェス（Blackened No.2011）**: `#DBDBDA`（ホバー `#D3D3D1`）
- **文字色（Hopper Head No.305）**: `#505456`（補足文字 `rgba(80, 84, 86, 0.72)`）
- **アクセント意匠（Selvedge No.306）**: `#7C8E96`（トップバー背景・見出し左端帯・ボタン枠・選択中チップ背景など）
- **タイポグラフィ**:
  - ページタイトル・サイト名: `Cormorant Garamond` / `Shippori Mincho`
  - 記事タイトル: `Shippori Mincho` / `Noto Sans JP`
  - 本文・UI: `Noto Sans JP` / `Inter`

---

## フォルダ構成

```text
web site/
├── index.html             # サイト本体（すべて相対パス ./ で参照）
├── styles.css             # Farrow & Ball ミニマルスタイル
├── app.js                 # ルーティング、2段AND絞り込み、買い物メモコピー、非表示カテゴリー対応
├── sync_from_sheets.py    # Google スプレッドシート → JSON 同期＆GitHub Pages Push スクリプト
├── .nojekyll              # GitHub Pages 用の空ファイル
├── assets/
│   ├── avatar.svg         # Shu Daily Note ミニマルモノグラム
│   └── recipes/           # レシピ写真配置先（例: recipe-01.jpg）
├── data/
│   ├── site.json          # プロフィール・カテゴリー定義（visible: true/false）
│   ├── filters.json       # レシピ2段絞り込み用タグ定義（tier1 / tier2Groups）
│   ├── recipes.json       # レシピ一覧データ（43品）
│   ├── gear.json          # 使用している道具データ（6品）
│   └── apps.json          # アプリ開発データ（現在 visible: false で非表示中）
└── README.md
```

---

## 1. Google スプレッドシートでのコンテンツ管理＆反映（推奨）

普段のレシピ・材料・道具・カテゴリー表示設定は、Google スプレッドシート **「Shu Daily Note コンテンツ管理台帳」** から管理できます。

### シート構成
- **`サイト設定`**: サイト基本情報およびカテゴリー一覧（`visible` 列を `TRUE` / `FALSE` にして公開・準備中を切り替え）
- **`レシピ一覧`**: レシピ ID（`recipe-01` 等）・公開フラグ・料理名・画像ファイル名・人数・時間・概要・1段目タグ・2段目タグ・使用道具 ID・手順・ポイント（`tips`）
- **`レシピ材料`**: レシピ ID ごとの材料グループ（`材料` / `調味料` / `タレ` 等）・材料名・分量・商品名補足（`product`）・購入リンク（`link` / `linkLabel`）
- **`使用している道具`**: 道具 ID・公開フラグ・商品名・カテゴリー・レビュー・Amazon / 楽天リンク・画像
- **`フィルター定義`**: 1段目（`tier1`）と2段目グループ別（`tier2Groups`）の絞り込み項目定義

### 本番サイトへの反映コマンド

スプレッドシートを編集したあと、端末で以下を実行します：

```bash
cd "web site"

# JSON ファイルをローカル更新するだけの場合
python3 sync_from_sheets.py

# JSON・写真変更をまとめて GitHub Pages へ commit & push する場合
python3 sync_from_sheets.py --push
```

> `sync_from_sheets.py --push` を実行すると、`data/` と `assets/` がコミット＆プッシュされ、数十秒で本番サイトへ反映されます。

---

## 2. 写真の配置方法

- レシピ写真は **`assets/recipes/`** フォルダに配置します（例：`assets/recipes/recipe-01.jpg`）。
- スプレッドシートの `image` 列（または `recipes.json` の `"image"`）には **ファイル名のみ**（例：`recipe-01.jpg`）を書けば、自動的に `./assets/recipes/recipe-01.jpg` として読み込まれます。
- 外部 URL（`https://...`）や相対パス（`./assets/...`）をそのまま指定することも可能です。
- 写真が未設定（`""`）のレシピは、一覧では Farrow & Ball 調のミニマルなプレースホルダー枠が表示され、詳細ページでは不要な大枠を出さずすっきり表示されます。
- 道具写真を置く場合は `assets/gear/` に配置し、同様にファイル名を指定してください。

---

## 3. 手動で JSON を直接編集する場合

スクリプトを使わず手動で編集する場合は、`data/` 配下の JSON ファイルを直接更新できます。

### カテゴリー表示・非表示の切り替え（`data/site.json`）

`categories` 配列内の `"visible"` を `false` にすると、ホーム・左上 `=` ドロワー・`LATEST`・`Story Links` のすべてから非表示になります（URL 直接アクセス時は「準備中」案内を表示）。

```json
{
  "id": "apps",
  "label": "Apps",
  "ja": "アプリ開発",
  "visible": false,
  "dataFile": "./data/apps.json",
  "type": "app"
}
```

### レシピの追加・編集（`data/recipes.json`）

```json
{
  "id": "recipe-44",
  "title": "レシピ名",
  "image": "recipe-44.jpg",
  "servings": "1〜2人分",
  "time": "15分",
  "summary": "副菜 / 時短",
  "tier1": ["夕食", "副菜"],
  "tier2": ["豚肉", "もやし"],
  "usedGearIds": ["riverlight-frying-pan"],
  "ingredients": [
    {
      "group": "材料",
      "name": "豚こま切れ肉",
      "amount": "150g",
      "product": "",
      "link": "",
      "linkLabel": ""
    },
    {
      "group": "調味料",
      "name": "醤油",
      "amount": "大さじ1",
      "product": "有機丸大豆醤油",
      "link": "https://amzn.to/XXXX",
      "linkLabel": "Amazon"
    }
  ],
  "steps": [
    "手順1",
    "手順2"
  ],
  "tips": "火を通しすぎないのがポイントです。"
}
```

- `tier1` / `tier2` に設定したタグで、レシピ一覧ページの **2段・複数項目 AND 絞り込み** に対応します。新しいフィルター項目を増やす場合は `data/filters.json` にも追記してください。
- `ingredients` の `link` を設定すると、材料名の横に小さな外部リンク（`↗`）が表示されます。
- レシピ詳細ページの **「買い物メモ用にコピー」** を押すと、チェックが ON の材料だけを買い物リスト形式でコピーできます。

### 道具の追加・編集（`data/gear.json`）

```json
{
  "id": "unique-gear-slug",
  "name": "商品名",
  "category": "調理器具",
  "summary": "ひとこと概要。",
  "review": "簡潔なレビュー。",
  "affiliateLinks": [
    { "label": "Amazonで見る", "url": "https://amzn.to/XXXX" },
    { "label": "楽天で見る", "url": "https://hb.afl.rakuten.co.jp/XXXX" }
  ],
  "image": ""
}
```

---

## 4. ローカルでの動作確認方法

`fetch` で JSON を読み込むため、簡易ローカルサーバー経由で確認してください。

```bash
cd "web site"
python3 -m http.server 8080
```

ブラウザで `http://localhost:8080/` を開いて動作を確認できます。

---

## 5. GitHub Pages 公開手順（`https://shudevelopment.github.io/`）

1. GitHub 上で `shudevelopment` アカウントに Public リポジトリ **`shudevelopment.github.io`** を作成します。
2. この `web site` フォルダの中身をリポジトリのルート直下へ push します（通常更新は `python3 sync_from_sheets.py --push`）。
3. **Settings → Pages** で Source が **Deploy from a branch**、Branch が **`main` / `/ (root)`** になっていることを確認します。
4. すべてのアセットと JSON を相対パス（`./`）で参照しているため、そのまま動作します。
