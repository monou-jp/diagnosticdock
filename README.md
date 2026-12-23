# DiagnosticDock

既存サイトに `<script>` 1行で埋め込める、超軽量な診断・分岐ウィジェット（Vanilla JavaScript / 依存なし / 1ファイル完結）。

- LP / コーポレート / WordPress / 静的サイトに後付けで導入
- 診断 → 結果 → CTA（問い合わせ・予約）までを最短でつなぐ
- サーバー不要（状態管理と結果生成はブラウザ内で完結）
- ES5 構文で実装し、古めの環境にも配慮

---

## デモ

実際の動作は次のデモページで確認できます。

[https://monou-jp.github.io/diagnosticdock/](https://monou-jp.github.io/diagnosticdock/)

ローカルで確認する場合は、`docs/index.html` をブラウザで開いてください。

---

## 特徴

- Vanilla JavaScript / 依存ライブラリなし
- 1ファイル完結（HTML/CSS/JS を JS 内で生成）
- embed / modal 両対応（mount 未指定時は右下ランチャー → modal）
- 単一選択 / 複数選択（multi）
- 条件分岐（option.next / step.next）
- 進捗表示（バー / テキスト、分岐を考慮した推定）
- 結果表示（items / payload / CTA）、payload のコピーボタン
- 戻る（前回の選択を復元）/ リセット
- hooks（計測・連携用）
- theme（密度・角丸・サイズ・色）
- アクセシビリティ（キーボード操作、Esc で閉じる、フォーカストラップ、ARIA 属性）
- 1ページに複数設置しても互いに干渉しません

---

## なぜ「サーバー不要」なのか

DiagnosticDock は、診断の進行状態と結果生成をすべてブラウザ内で行います。

- 既存の問い合わせフォーム・予約ページをそのまま利用可能
- 管理画面や DB 不要
- 後付け導入・撤去が容易

---

## インストール

### CDN（jsDelivr）

```html
<script src="https://cdn.jsdelivr.net/gh/monou-jp/diagnosticdock@v1.1.0/diagnosticdock.js" defer></script>
```

- バージョン（`@v1.1.0`）を固定して読み込むことを推奨します。`@latest` や `@main` を指定すると、更新時に予期せず挙動が変わる可能性があります。
- CSP を設定している場合は、`script-src` に `https://cdn.jsdelivr.net` を追加してください。
- 利用可能なバージョンは [Releases](https://github.com/monou-jp/diagnosticdock/releases) を参照してください。

### ファイルを配置する

[Releases](https://github.com/monou-jp/diagnosticdock/releases) から `diagnosticdock.js` をダウンロードし、サイト内に配置して読み込みます。

```html
<script src="/diagnosticdock.js" defer></script>
```

---

## 最小例

`defer` で読み込んだ場合、インラインスクリプトは本体より先に実行されます。初期化は `DOMContentLoaded` の中で行ってください。

```html
<div id="diagnosis"></div>

<script src="/diagnosticdock.js" defer></script>
<script>
  document.addEventListener("DOMContentLoaded", function () {
    diagnosticDock({
      mount: "#diagnosis",
      title: "簡易診断",
      steps: [
        {
          id: "site_type",
          question: "どのようなサイトですか？",
          options: [
            { label: "コーポレート", value: "corp" },
            { label: "LP", value: "lp" }
          ]
        }
      ],
      result: function (answers) {
        return {
          title: "診断結果",
          description: "おすすめプランはこちらです。",
          ctaLabel: "問い合わせる",
          ctaUrl: "/contact",
          ctaParams: { type: answers.site_type } // → /contact?type=corp（自動でエンコード）
        };
      }
    });
  });
</script>
```

`mount` を省略すると、右下にランチャーボタンを表示し、押すと modal で開きます。

---

## 条件分岐

次のステップは「option.next → step.next → steps 配列の次」の順で決まります。`"end"` を指定すると結果画面へ進みます。

### option.next

```js
{
  id: "need_lp",
  question: "LPは必要ですか？",
  options: [
    { label: "はい", value: "yes", next: "detail" },
    { label: "いいえ", value: "no", next: "end" }
  ]
}
```

multi の場合は、選ばれた選択肢のうち最初に `next` を持つものが採用されます。

### step.next

```js
// 文字列
next: "end"

// 関数
next: function (answers) { return answers.budget === "low" ? "light_plan" : "end"; }

// ルール（上から順に評価し、最初にマッチした goto へ）
next: [
  { when: { id: "budget", eq: "low" }, goto: "light_plan" },
  { when: { id: "features", includes: "payment" }, goto: "payment_detail" },
  { goto: "end" } // when 無し = 常にマッチ
]
```

`when` に指定できる条件（複数書いた場合は、いずれかを満たせばマッチ）:

| 条件 | 意味 |
| --- | --- |
| `eq` | 回答が値と一致 |
| `neq` | 回答済み、かつ値と不一致 |
| `in` | 回答が配列のいずれかと一致（multi の場合はいずれかが含まれる） |
| `includes` | multi の回答に値が含まれる |
| `truthy` / `falsy` | 回答が真 / 偽（multi の空配列は偽） |

`when` には関数 `function (answers) { return true; }` も指定できます。

---

## 設定一覧

| キー | 既定値 | 説明 |
| --- | --- | --- |
| `mount` | `null` | 埋め込み先（セレクタ / 要素）。未指定時はランチャー → modal |
| `mode` | `"embed"` | `"embed"` / `"modal"` |
| `position` | `"relative"` | embed 時の配置。`"fixed"` で画面右下に固定 |
| `title` | `"診断"` | ヘッダーのタイトル |
| `steps` | **必須** | ステップ配列（下記） |
| `result` | **必須** | `function (answers, ctx) { return { ... } }` |
| `noteText` | （説明文） | 質問画面下部の注記。空文字で非表示 |
| `primaryLabel` / `backLabel` / `resetLabel` / `closeLabel` | | ボタン文言 |
| `launcherLabel` | `"診断"` | ランチャーの文言 |
| `floatingLauncher` | `true` | mount 未指定時にランチャーを出すか |
| `ctaTarget` | `"_self"` | CTA リンクの target（結果側の `ctaTarget` が優先） |
| `allowedProtocols` | `["http:","https:","mailto:","tel:"]` | CTA に許可する URL スキーム |
| `zIndex` | `999999` | modal / 固定表示の z-index |
| `closeOnEsc` | `true` | Esc キーで modal を閉じる |
| `closeOnOverlayClick` | `true` | 背景クリックで modal を閉じる |
| `lockScroll` | `true` | modal 表示中にページのスクロールを止める |
| `showProgress` | `true` | 進捗表示 |
| `progressStyle` | `"bar"` | `"bar"` / `"text"` / `"both"` |
| `progressMode` | `"path"` | `"path"`（分岐を考慮した推定）/ `"index"`（配列上の位置。v1.0 の挙動） |
| `showCopyButton` | `true` | payload のコピーボタン |
| `injectStyles` | `true` | `false` で `<style>` を注入しない |
| `styleNonce` | `null` | 注入する `<style>` に付ける CSP nonce |
| `messages` | | 内部文言の差し替え（下記） |
| `theme` | | 見た目（下記） |
| `onOpen` / `onClose` / `onStepChange` / `onReset` / `onResult` / `onCtaClick` | `null` | hooks |

### steps

```js
{
  id: "q1",                  // 一意な ID（"end" は予約語）
  question: "質問文",
  description: "補足（任意）",
  type: "single",            // "single" | "multi"
  required: true,            // multi で未選択を許可する場合は false
  requiredMessage: "…",      // multi の未選択時メッセージ（任意）
  options: [
    { label: "表示名", value: "値（数値・真偽値も可）", description: "補足（任意）", next: "次のID（任意）" }
  ],
  next: "…"                  // 文字列 / 関数 / ルール配列（任意）
}
```

### result の戻り値

| キー | 説明 |
| --- | --- |
| `title` / `description` | 見出しと説明 |
| `items` | `[{ label, value }]` の一覧 |
| `payload` | コピー用テキスト（テキストエリア + コピーボタン） |
| `ctaLabel` / `ctaUrl` | CTA ボタン。`javascript:` 等の許可されていないスキームは表示しません |
| `ctaParams` | CTA の URL に付与するクエリ（自動で URL エンコード、配列はカンマ区切り） |
| `ctaTarget` | この結果の CTA だけ target を変える |

`result` の第2引数 `ctx` には `{ config, stepCount, answeredCount }` が入ります。

### theme

```js
theme: {
  density: "normal",          // "compact" | "normal" | "comfortable"
  radius: 12,                 // px
  fontSize: 13,               // px
  maxWidth: 520,              // px
  offset: 16,                 // px（固定表示・ランチャーの余白）
  accentColor: "#111111",     // 主ボタン・進捗バーの色
  accentTextColor: "#ffffff",
  textColor: "#111111",
  mutedColor: "#444444",
  backgroundColor: "#ffffff",
  borderColor: "#e5e7eb"
}
```

テーマは CSS カスタムプロパティ（`--dd-accent`, `--dd-bg`, `--dd-text`, `--dd-border`, `--dd-radius` など）として各ウィジェットに設定されるため、1ページに異なるテーマのウィジェットを複数置けます。CSS カスタムプロパティ非対応のブラウザでは既定の配色で表示されます。

### messages

```js
messages: {
  progress: "進捗",
  requiredMulti: "1つ以上選択してください",
  resultTitle: "診断結果",
  ctaLabel: "問い合わせへ",
  payloadLabel: "問い合わせ内容（コピーして使えます）",
  copy: "コピー",
  copied: "コピーしました",
  copyFailed: "コピーできませんでした。手動で選択してください",
  resultError: "結果の生成に失敗しました"
}
```

### グローバル上書き

`window.DIAGNOSTICDOCK_CONFIG` に設定を書くと、`diagnosticDock()` に渡した設定より優先されます（`theme` / `messages` はマージ）。

```html
<script>
  window.DIAGNOSTICDOCK_CONFIG = { ctaTarget: "_blank", theme: { density: "compact" } };
</script>
```

---

## hooks

| hook | 呼ばれるタイミング | payload |
| --- | --- | --- |
| `onOpen` | 表示時 | `{ mode }` |
| `onClose` | 閉じたとき | `{ mode }` |
| `onStepChange` | 次へ / 戻る / リセット | `{ reason, from, to, stepNumber, stepCount, answers }` |
| `onReset` | リセット時 | `{ answers }` |
| `onResult` | 結果表示時 | `{ answers, result }` |
| `onCtaClick` | CTA クリック時（遷移前） | `{ answers, result, url }` |

hooks 内で発生した例外は `console.error` に出力され、ウィジェットの動作は止まりません。

---

## API

`diagnosticDock(config)` はインスタンスを返します。

```js
var dock = diagnosticDock({ ... });

dock.open();              // 表示（modal を開く / 非表示の embed を再表示）
dock.close();             // 閉じる
dock.reset();             // 最初から
dock.back();              // 1つ戻る
dock.isOpen();            // 表示中か
dock.getAnswers();        // 回答のコピー
dock.getCurrentStepId();  // 現在のステップ ID（結果画面では "end"）
dock.destroy();           // DOM とイベントを破棄（SPA でのページ遷移時など）

diagnosticDock.version;   // "1.1.0"
diagnosticDock.getCSS();  // 注入している CSS 文字列
```

---

## CSP / セキュリティ

- `eval` / `new Function` / `innerHTML` は使用しません。質問文・結果などはすべてテキストとして描画されます。
- `ctaUrl` は `allowedProtocols` に含まれるスキーム（既定: http / https / mailto / tel）と相対 URL のみ表示します。
- `target="_blank"` などの CTA には `rel="noopener noreferrer"` を付与します。
- スタイルは `<style>` を注入します。`style-src` に `'unsafe-inline'` を許可していない場合は、次のどちらかで対応できます。
  - `styleNonce: "（ページの nonce）"` を指定する
  - `injectStyles: false` にして、`diagnosticDock.getCSS()` の内容を CSS ファイルとして配置する
- テーマの値は CSSOM（`element.style.setProperty`）で設定するため、`style-src` の制限を受けません。

```txt
Content-Security-Policy:
  script-src 'self';                            # CDN 利用時は https://cdn.jsdelivr.net を追加
  style-src 'self' 'nonce-RANDOM';
```

---

## 注意点

- 表示される金額は正式見積ではありません
- 回答内容はブラウザ内でのみ保持されます（`ctaParams` を使うと CTA の URL に含まれます）
- 個人情報はフォーム側で入力する運用を推奨

---

## 開発

```sh
npm install
npm test            # jsdom を使ったテスト
npm run sync-docs   # diagnosticdock.js を docs/（GitHub Pages）へコピー
```

変更履歴は [CHANGELOG.md](CHANGELOG.md) を参照してください。

---

## 制作・開発

DiagnosticDock は 門王（https://monou.jp）が制作しています。

- 診断・分岐ウィジェットの開発
- 既存サイトへの後付け実装
- 制作会社向けのカスタマイズ対応

開発相談:
https://monou.jp/contact

---

## License

BSD-3-Clause
