# Changelog

## 1.1.0 - 2026-12-23

### 不具合修正

- 1ページに複数のウィジェットを置くと、1つの操作が全インスタンスに反映されていた問題を修正（クリック処理を各ウィジェットの DOM に限定）
- ページ側の `data-dd-action` 属性を持つ要素のクリックにも反応していた問題を修正
- `value` に数値・真偽値を使うと回答が文字列になり、`option.next` / `when.eq` の分岐が効かなかった問題を修正
- modal に `.dd-root` が付かず、フォントや `box-sizing` が適用されていなかった問題を修正
- 背が高い modal が画面からはみ出してスクロールできなかった問題を修正
- `mount` 未指定（ランチャー起動）の modal に「閉じる」ボタンが出ていなかった問題を修正
- modal 表示中もランチャーが前面に残っていた問題を修正
- 2つ目以降のインスタンスで `theme` / `zIndex` が反映されなかった問題を修正（CSS カスタムプロパティ化）
- embed で `open()` を呼ぶと modal が追加で開いていた問題を修正
- `getAnswers()` や hooks に渡す回答の配列が内部状態と共有されていた問題を修正
- multi で未選択を許可した場合、空配列が `truthy` 扱いになっていた問題を修正
- 分岐があると進捗表示が飛んでいた問題を修正（`progressMode: "path"` を既定に）
- 戻るの `onStepChange` で `from` が `null` だった問題を修正
- `<head>` 内などで DOM 構築前に呼ばれると `document.body` が無く例外になる問題を修正（DOMContentLoaded まで初期化を待つ）
- `result()` が例外を投げるとウィジェットが壊れていた問題を修正
- 単一選択でキーボードの矢印キー操作をすると即座に次へ進んでしまう問題を修正（選択肢をボタン化）
- README のコード例が `&lt;` などのエスケープ文字のまま表示されていた問題を修正
- README / デモの初期化例が `defer` と組み合わせると `diagnosticDock is not defined` になる問題を修正
- GitHub Pages のデモで本体 JS が 404 になり動作していなかった問題を修正

### セキュリティ

- `ctaUrl` の URL スキームを検証し、`javascript:` などをブロック（`allowedProtocols` で変更可能）
- `_blank` 以外の別ウィンドウ target にも `rel="noopener noreferrer"` を付与
- テーマの数値を数値として検証（CSS への任意文字列混入を防止）
- 注入する `<style>` に CSP nonce を付与する `styleNonce`、注入を止める `injectStyles: false` を追加
- 固定配置のスタイルを `style` 属性ではなく CSSOM で設定（`style-src` 制限下でも動作）
- デモページの CDN 読み込みに SRI（integrity）を付与
- hooks の例外を握りつぶさず `console.error` に出力

### 追加機能

- `theme` に色設定（`accentColor` / `accentTextColor` / `textColor` / `mutedColor` / `backgroundColor` / `borderColor`）
- `messages` で内部文言を差し替え（多言語化）
- 結果の `ctaParams`（URL エンコードしてクエリ付与）と `ctaTarget`
- payload のコピーボタン（`showCopyButton`）
- 結果画面に「戻る」ボタン
- 戻ったときに前回の選択状態を復元
- ルール条件 `neq` / `includes` / `falsy`、`when` に関数を指定可能
- `option.description`、`step.requiredMessage`
- modal: Esc で閉じる、フォーカストラップ、閉じた後のフォーカス復帰、スクロールロック（`closeOnEsc` / `closeOnOverlayClick` / `lockScroll`）
- ARIA 属性（`role="dialog"`、`aria-modal`、`role="progressbar"`、エラーの `role="alert"` など）
- API: `back()` / `destroy()` / `isOpen()` / `getCurrentStepId()`、`diagnosticDock.version` / `diagnosticDock.getCSS()`
- 設定ミス（存在しないステップ ID への遷移、ID 重複など）を `console.warn` で通知
- jsdom を使ったテストと GitHub Actions による CI

### 互換性に関する注意

- 単一選択の選択肢は `<label><input type="radio">` から `<button>` に変わりました。`.dd-opt` を前提にした独自 CSS は引き続き使えますが、`input[type=radio]` を対象にした CSS は効かなくなります。
- 進捗の `stepNumber` / `stepCount` は既定で「実際に辿った経路」基準になりました。v1.0 と同じ配列位置基準にするには `progressMode: "index"` を指定してください。
- `onStepChange` の `answers` などに渡る回答は、元の型（数値など）のまま渡ります。

## 1.0.0

- 初回リリース
