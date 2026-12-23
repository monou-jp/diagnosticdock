'use strict';

var test = require('node:test');
var assert = require('node:assert');
var fs = require('node:fs');
var path = require('node:path');
var JSDOM = require('jsdom').JSDOM;

var SRC = fs.readFileSync(path.join(__dirname, '..', 'diagnosticdock.js'), 'utf8');
var HTML = '<!doctype html><html><head></head><body>' +
  '<div id="a"></div><div id="b"></div><a id="host" data-dd-action="reset">host</a>' +
  '</body></html>';

function env(opts) {
  opts = opts || {};
  var dom = new JSDOM(HTML, { runScripts: 'outside-only', url: 'https://example.com/' });
  var w = dom.window;
  w.console.warn = function () {};
  w.console.error = function () {};
  // jsdom は生成直後 readyState が 'loading' のことがあるため明示する
  Object.defineProperty(w.document, 'readyState', { value: opts.loading ? 'loading' : 'complete', configurable: true });
  w.eval(SRC);
  return w;
}

function click(w, el) {
  assert.ok(el, 'element to click exists');
  el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function $(w, sel) { return w.document.querySelector(sel); }
function $$(w, sel) { return w.document.querySelectorAll(sel); }

function steps() {
  return [
    { id: 'q1', question: 'Q1', options: [{ label: '1', value: 1, next: 'q3' }, { label: '2', value: 2 }] },
    {
      id: 'q2', question: 'Q2', type: 'multi',
      options: [{ label: 'x', value: 'x' }, { label: 'y', value: 'y', next: 'q3' }],
      next: [{ when: { id: 'q2', includes: 'x' }, goto: 'end' }]
    },
    { id: 'q3', question: 'Q3', options: [{ label: 'z', value: true }] }
  ];
}

function noop() { return {}; }

// jsdom 側のオブジェクトは別 realm なので JSON で比較する
function same(actual, expected) { assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected)); }

test('複数インスタンスの状態が干渉しない / 数値 value で option.next が効く', function () {
  var w = env();
  var A = w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  var B = w.diagnosticDock({ mount: '#b', steps: steps(), result: noop });
  click(w, $(w, '#a .dd-opt'));
  same(A.getAnswers(), { q1: 1 });
  same(B.getAnswers(), {});
  assert.strictEqual($(w, '#a .dd-q').textContent, 'Q3');
});

test('ホストページ側の data-dd-action 要素には反応しない', function () {
  var w = env();
  var A = w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  click(w, $(w, '#a .dd-opt'));
  click(w, $(w, '#host'));
  same(A.getAnswers(), { q1: 1 });
});

test('multi: 必須チェック / includes ルール / 戻るで選択状態を復元', function () {
  var w = env();
  var A = w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  click(w, $$(w, '#a .dd-opt')[1]);
  assert.strictEqual($(w, '#a .dd-q').textContent, 'Q2');

  click(w, $(w, '#a [data-dd-action="next_multi"]'));
  assert.ok($(w, '#a .dd-error'));

  $$(w, '#a input[type=checkbox]')[0].checked = true;
  click(w, $(w, '#a [data-dd-action="next_multi"]'));
  assert.strictEqual(A.getCurrentStepId(), 'end');
  same(A.getAnswers().q2, ['x']);

  click(w, $(w, '#a [data-dd-action="back"]'));
  assert.strictEqual(A.getCurrentStepId(), 'q2');
  assert.strictEqual($$(w, '#a input[type=checkbox]')[0].checked, true);
  assert.ok(!('q2' in A.getAnswers()));
});

test('multi でも option.next が使え、getAnswers はコピーを返す', function () {
  var w = env();
  var A = w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  click(w, $$(w, '#a .dd-opt')[1]);
  $$(w, '#a input[type=checkbox]')[1].checked = true;
  click(w, $(w, '#a [data-dd-action="next_multi"]'));
  assert.strictEqual(A.getCurrentStepId(), 'q3');
  A.getAnswers().q2.push('evil');
  same(A.getAnswers().q2, ['y']);
});

test('最初のステップでは戻るボタンが無効', function () {
  var w = env();
  w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  assert.ok($(w, '#a [data-dd-action="back"]').disabled);
});

test('javascript: の ctaUrl はブロックされる', function () {
  var w = env();
  w.diagnosticDock({ mount: '#a', steps: [steps()[2]], result: function () { return { ctaUrl: ' java\tscript:alert(1)' }; } });
  click(w, $(w, '#a .dd-opt'));
  assert.strictEqual($(w, '#a .dd-cta'), null);
});

test('ctaParams は URL エンコードして付与され、onCtaClick に url が渡る', function () {
  var w = env();
  var hooked = null;
  w.diagnosticDock({
    mount: '#a', steps: [steps()[2]], ctaTarget: '_blank',
    onCtaClick: function (p) { hooked = p; },
    result: function () { return { ctaUrl: '/contact?x=1#f', ctaParams: { type: 'a&b=c', list: ['p', 'q'], none: null } }; }
  });
  click(w, $(w, '#a .dd-opt'));
  var a = $(w, '#a .dd-cta');
  var expected = '/contact?x=1&type=a%26b%3Dc&list=p%2Cq#f';
  assert.strictEqual(a.getAttribute('href'), expected);
  assert.strictEqual(a.getAttribute('rel'), 'noopener noreferrer');
  a.addEventListener('click', function (e) { e.preventDefault(); });
  click(w, a);
  assert.strictEqual(hooked.url, expected);
});

test('ランチャー → modal: 閉じるボタン / Esc / スクロールロック / ランチャー非表示', function () {
  var w = env();
  var events = [];
  var A = w.diagnosticDock({
    steps: steps(), result: noop,
    onOpen: function () { events.push('open'); }, onClose: function () { events.push('close'); }
  });
  var l = $(w, '.dd-launcher');
  click(w, l);
  assert.ok($(w, '.dd-overlay.dd-root'));
  assert.ok($(w, '.dd-overlay [role="dialog"][aria-modal="true"]'));
  assert.ok($(w, '.dd-overlay [data-dd-action="close"]'));
  assert.strictEqual(l.style.display, 'none');
  assert.strictEqual(w.document.documentElement.style.overflow, 'hidden');

  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.strictEqual($(w, '.dd-overlay'), null);
  assert.strictEqual(l.style.display, '');
  assert.strictEqual(w.document.documentElement.style.overflow, '');
  same(events, ['open', 'close']);
  assert.strictEqual(A.isOpen(), false);
});

test('オーバーレイクリックで閉じる / destroy で DOM が片付く', function () {
  var w = env();
  var A = w.diagnosticDock({ steps: steps(), result: noop });
  A.open();
  click(w, $(w, '.dd-overlay'));
  assert.strictEqual($(w, '.dd-overlay'), null);
  A.open();
  A.destroy();
  assert.strictEqual($(w, '.dd-overlay'), null);
  assert.strictEqual($(w, '.dd-launcher'), null);
});

test('テーマはインスタンスごとに CSS 変数で適用され、<style> は1つだけ', function () {
  var w = env();
  w.diagnosticDock({ mount: '#a', steps: steps(), result: noop, theme: { accentColor: 'red', radius: '20' } });
  w.diagnosticDock({ mount: '#b', steps: steps(), result: noop, theme: { accentColor: 'blue' } });
  assert.strictEqual($(w, '#a .dd-root').style.getPropertyValue('--dd-accent'), 'red');
  assert.strictEqual($(w, '#a .dd-root').style.getPropertyValue('--dd-radius'), '20px');
  assert.strictEqual($(w, '#b .dd-root').style.getPropertyValue('--dd-accent'), 'blue');
  assert.strictEqual($$(w, '#dd-style').length, 1);
});

test('styleNonce / injectStyles: false', function () {
  var w = env();
  w.diagnosticDock({ mount: '#a', steps: steps(), result: noop, styleNonce: 'abc' });
  assert.strictEqual($(w, '#dd-style').getAttribute('nonce'), 'abc');

  var w2 = env();
  w2.diagnosticDock({ mount: '#a', steps: steps(), result: noop, injectStyles: false });
  assert.strictEqual($(w2, '#dd-style'), null);
  assert.ok(w2.diagnosticDock.getCSS().indexOf('.dd-root') >= 0);
});

test('進捗（path モード）は分岐を考慮する', function () {
  var w = env();
  var last = null;
  w.diagnosticDock({
    mount: '#a', steps: steps(), progressStyle: 'text', result: noop,
    onStepChange: function (p) { last = p; }
  });
  assert.strictEqual($(w, '#a .dd-progress-top div:last-child').textContent, '1/3');
  click(w, $(w, '#a .dd-opt'));
  assert.strictEqual(last.stepNumber, 2);
  assert.strictEqual(last.stepCount, 2);
  assert.strictEqual(last.from, 'q1');
});

test('result() の例外で落ちず、hooks の例外も隔離される', function () {
  var w = env();
  w.diagnosticDock({
    mount: '#a', steps: [steps()[2]],
    onStepChange: function () { throw new Error('x'); },
    result: function () { throw new Error('boom'); }
  });
  click(w, $(w, '#a .dd-opt'));
  assert.ok(/失敗/.test($(w, '#a .dd-q').textContent));
});

test('DOM 構築前に呼ばれても DOMContentLoaded 後に初期化される', function () {
  var w = env({ loading: true });
  var A = w.diagnosticDock({ mount: '#a', steps: steps(), result: noop });
  A.open();
  assert.strictEqual($(w, '#a .dd-root'), null);
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.ok($(w, '#a .dd-root'));
  assert.strictEqual($(w, '.dd-overlay'), null, 'embed の open() で modal は作らない');
});

test('window.DIAGNOSTICDOCK_CONFIG はユーザー設定を上書きし theme はマージされる', function () {
  var w = env();
  w.DIAGNOSTICDOCK_CONFIG = { theme: { radius: 3 }, title: 'G' };
  w.diagnosticDock({ mount: '#a', steps: steps(), title: 'U', theme: { accentColor: 'red' }, result: noop });
  assert.strictEqual($(w, '#a .dd-title').textContent, 'G');
  assert.strictEqual($(w, '#a .dd-root').style.getPropertyValue('--dd-radius'), '3px');
  assert.strictEqual($(w, '#a .dd-root').style.getPropertyValue('--dd-accent'), 'red');
});

test('結果画面: items / payload / コピーボタン / messages', function () {
  var w = env();
  w.diagnosticDock({
    mount: '#a', steps: [steps()[2]], messages: { copy: 'Copy' },
    result: function () { return { payload: 'P', items: [{ label: 'k', value: 'v' }] }; }
  });
  click(w, $(w, '#a .dd-opt'));
  assert.strictEqual($(w, '#a .dd-textarea').value, 'P');
  assert.strictEqual($(w, '#a [data-dd-action="copy"]').textContent, 'Copy');
  assert.strictEqual($(w, '#a .dd-v').textContent, 'v');
});

test('ラベルや結果のテキストは HTML として解釈されない', function () {
  var w = env();
  w.diagnosticDock({
    mount: '#a', title: '<img src=x onerror=alert(1)>',
    steps: [{ id: 's', question: '<b>q</b>', options: [{ label: '<i>l</i>', value: 'v' }] }],
    result: function () { return { title: '<script>x</script>' }; }
  });
  assert.strictEqual($(w, '#a img'), null);
  assert.strictEqual($(w, '#a b'), null);
  click(w, $(w, '#a .dd-opt'));
  assert.strictEqual($(w, '#a .dd-body script'), null);
});

test('ルール条件: in / neq / 関数', function () {
  var w = env();
  function mk(when) {
    return w.diagnosticDock({
      mount: '#a', result: noop,
      steps: [
        { id: 'a', question: 'A', options: [{ label: 'x', value: 'x' }], next: [{ when: when, goto: 'c' }] },
        { id: 'b', question: 'B', options: [{ label: 'y', value: 'y' }] },
        { id: 'c', question: 'C', options: [{ label: 'z', value: 'z' }] }
      ]
    });
  }
  var cases = [
    [{ id: 'a', 'in': ['q', 'x'] }, 'c'],
    [{ id: 'a', neq: 'x' }, 'b'],
    [{ id: 'a', neq: 'k' }, 'c'],
    [function (ans) { return ans.a === 'x'; }, 'c']
  ];
  cases.forEach(function (c) {
    var I = mk(c[0]);
    click(w, $(w, '#a .dd-opt'));
    assert.strictEqual(I.getCurrentStepId(), c[1]);
    I.destroy();
  });
});

test('steps / result が無い場合は例外', function () {
  var w = env();
  assert.throws(function () { w.diagnosticDock({ result: noop }); });
  assert.throws(function () { w.diagnosticDock({ steps: steps() }); });
  assert.throws(function () { w.diagnosticDock({ steps: [{ id: 'x' }], result: noop }); });
});

test('docs/diagnosticdock.js（GitHub Pages 用コピー）が本体と一致している', function () {
  var copy = fs.readFileSync(path.join(__dirname, '..', 'docs', 'diagnosticdock.js'), 'utf8');
  assert.ok(copy.replace(/\r\n/g, '\n') === SRC.replace(/\r\n/g, '\n'), 'run: npm run sync-docs');
});
