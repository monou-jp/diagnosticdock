/*!
 * diagnosticdock.js v1.1.0
 * BSD-3-Clause
 * Vanilla JS / single file / ES5-friendly
 */
/*!
 * DiagnosticDock
 * Copyright (c) 2026 門王 (https://monou.jp)
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 * 3. Neither the name of the copyright holder nor the names of its
 *    contributors may be used to endorse or promote products derived from
 *    this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */


(function (w, d) {
  'use strict';

  var VERSION = '1.1.0';
  var END = 'end';
  var STYLE_ID = 'dd-style';
  var uidSeq = 0;

  var DEFAULTS = {
    mount: null,                 // selector | element | null
    mode: 'embed',               // 'embed' | 'modal'
    position: 'relative',        // 'relative' | 'fixed' (embed時のみ)
    title: '診断',
    noteText: '回答はこのページ内でのみ扱われます（サーバー送信はしません）',
    primaryLabel: '次へ',
    backLabel: '戻る',
    resetLabel: 'リセット',
    closeLabel: '閉じる',
    ctaTarget: '_self',

    // CTA の URL として許可するスキーム（相対URLは常に許可）
    allowedProtocols: ['http:', 'https:', 'mailto:', 'tel:'],

    // floatdock的 起点ボタン（mount未指定時）
    floatingLauncher: true,
    launcherLabel: '診断',
    zIndex: 999999,

    // modal の挙動
    closeOnEsc: true,
    closeOnOverlayClick: true,
    lockScroll: true,

    // 進捗表示
    showProgress: true,          // true: "2/5" とバーを表示
    progressStyle: 'bar',        // 'bar' | 'text' | 'both'
    progressMode: 'path',        // 'path'(分岐を考慮した推定) | 'index'(steps配列の位置)

    // 結果画面
    showCopyButton: true,        // payload のコピーボタン

    // CSP 対応
    injectStyles: true,          // false にすると <style> を注入しない（diagnosticDock.getCSS() を自前で配置）
    styleNonce: null,            // CSP nonce を <style> に付与

    // 文言（多言語化用）
    messages: {
      progress: '進捗',
      requiredMulti: '1つ以上選択してください',
      resultTitle: '診断結果',
      ctaLabel: '問い合わせへ',
      payloadLabel: '問い合わせ内容（コピーして使えます）',
      copy: 'コピー',
      copied: 'コピーしました',
      copyFailed: 'コピーできませんでした。手動で選択してください',
      resultError: '結果の生成に失敗しました'
    },

    // theme（密度・角丸・色など）
    theme: {
      density: 'normal',         // 'compact' | 'normal' | 'comfortable'
      radius: 12,                // px
      fontSize: 13,              // px
      maxWidth: 520,             // px (modal/固定embedの最大幅)
      offset: 16,                // px (fixed時の余白)
      accentColor: '#111111',
      accentTextColor: '#ffffff',
      textColor: '#111111',
      mutedColor: '#444444',
      backgroundColor: '#ffffff',
      borderColor: '#e5e7eb'
    },

    // hooks（計測・連携用）
    onOpen: null,
    onClose: null,
    onStepChange: null,          // (payload) => {}
    onReset: null,               // (payload) => {}
    onResult: null,              // (payload) => {}  result表示タイミング
    onCtaClick: null             // (payload) => {}  CTAクリック時（遷移前）
  };

  /* ------------------------------------------------------------------ *
   * utils
   * ------------------------------------------------------------------ */

  function hasOwn(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  function isFn(v) { return typeof v === 'function'; }
  function isArray(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function isPlainObject(v) {
    return !!v && Object.prototype.toString.call(v) === '[object Object]' && !v.nodeType;
  }
  function safeText(s) { return (s === null || s === undefined) ? '' : String(s); }
  function byId(id) { return d.getElementById(id); }

  function indexOf(arr, v) {
    var i;
    for (i = 0; i < arr.length; i++) if (arr[i] === v) return i;
    return -1;
  }

  function extend(base, extra) {
    var k;
    base = base || {};
    extra = extra || {};
    for (k in extra) {
      if (hasOwn(extra, k)) base[k] = extra[k];
    }
    return base;
  }

  // plain object のみ 1 階層だけ深くマージ（theme / messages 用）
  function deepMerge(obj, patch) {
    var out = extend({}, obj);
    var k;
    if (!patch) return out;
    for (k in patch) {
      if (!hasOwn(patch, k)) continue;
      if (isPlainObject(patch[k]) && isPlainObject(out[k])) {
        out[k] = extend(extend({}, out[k]), patch[k]);
      } else {
        out[k] = patch[k];
      }
    }
    return out;
  }

  function cloneAnswers(src) {
    var out = {};
    var k;
    for (k in src) {
      if (hasOwn(src, k)) out[k] = isArray(src[k]) ? src[k].slice() : src[k];
    }
    return out;
  }

  function num(v, def) {
    var n = (typeof v === 'number') ? v : parseFloat(v);
    return (isFinite(n)) ? n : def;
  }

  function warn(msg) {
    if (w.console && w.console.warn) w.console.warn('DiagnosticDock: ' + msg);
  }

  function logError(msg, e) {
    if (w.console && w.console.error) w.console.error('DiagnosticDock: ' + msg, e);
  }

  function createEl(tag, attrs, children) {
    var el = d.createElement(tag);
    var k;
    attrs = attrs || {};
    for (k in attrs) {
      if (!hasOwn(attrs, k)) continue;
      if (attrs[k] === null || attrs[k] === undefined || attrs[k] === false) continue;
      if (k === 'className') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    if (children && children.length) {
      for (k = 0; k < children.length; k++) {
        if (children[k]) el.appendChild(children[k]);
      }
    }
    return el;
  }

  function removeEl(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function on(el, type, fn, capture) {
    if (el && el.addEventListener) el.addEventListener(type, fn, !!capture);
  }

  function off(el, type, fn, capture) {
    if (el && el.removeEventListener) el.removeEventListener(type, fn, !!capture);
  }

  function resolveMount(mount) {
    if (!mount) return null;
    if (typeof mount === 'string') {
      try { return d.querySelector(mount); } catch (e) { warn('invalid mount selector: ' + mount); return null; }
    }
    if (mount.nodeType === 1) return mount;
    return null;
  }

  // ブラウザは URL 中の制御文字・空白を無視して解釈するため、それらを除いた上でスキームを判定する
  function isSafeUrl(url, allowed) {
    var s = safeText(url).replace(/[\u0000- \u007f-\u009f]/g, '');
    var m = /^([a-z][a-z0-9+.\-]*):/i.exec(s);
    if (!m) return true; // 相対URL / プロトコル相対URL
    return indexOf(allowed || [], m[1].toLowerCase() + ':') >= 0;
  }

  function appendParams(url, params) {
    var k, v, parts = [];
    if (!isPlainObject(params)) return url;
    for (k in params) {
      if (!hasOwn(params, k)) continue;
      v = params[k];
      if (v === null || v === undefined) continue;
      if (isArray(v)) v = v.join(',');
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    }
    if (!parts.length) return url;

    var hash = '';
    var hi = url.indexOf('#');
    if (hi >= 0) { hash = url.slice(hi); url = url.slice(0, hi); }
    var sep = (url.indexOf('?') >= 0) ? ((/[?&]$/.test(url)) ? '' : '&') : '?';
    return url + sep + parts.join('&') + hash;
  }

  function sanitizeTheme(theme) {
    var def = DEFAULTS.theme;
    var out = extend(extend({}, def), theme || {});
    var k;

    out.radius = Math.max(0, num(out.radius, def.radius));
    out.fontSize = Math.max(10, num(out.fontSize, def.fontSize));
    out.maxWidth = Math.max(280, num(out.maxWidth, def.maxWidth));
    out.offset = Math.max(0, num(out.offset, def.offset));
    if (out.density !== 'compact' && out.density !== 'comfortable') out.density = 'normal';

    // 色は文字列のみ許可（CSSOM 経由で設定するので注入は起きないが、型だけ揃える）
    var colors = ['accentColor', 'accentTextColor', 'textColor', 'mutedColor', 'backgroundColor', 'borderColor'];
    for (k = 0; k < colors.length; k++) {
      if (typeof out[colors[k]] !== 'string' || !out[colors[k]]) out[colors[k]] = def[colors[k]];
    }
    return out;
  }

  function densityVars(density) {
    if (density === 'compact') return { pad: 12, optPad: 9, gap: 6 };
    if (density === 'comfortable') return { pad: 18, optPad: 12, gap: 10 };
    return { pad: 14, optPad: 10, gap: 8 };
  }

  /* ------------------------------------------------------------------ *
   * styles
   *   - 共通 CSS は 1 回だけ注入し、インスタンスごとの差分は CSS カスタムプロパティで与える
   *   - var() 非対応ブラウザ向けに固定値のフォールバックを先に書く
   * ------------------------------------------------------------------ */

  var CSS = [
    '.dd-root{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.5;text-align:left;',
    'color:#111;color:var(--dd-text,#111);font-size:13px;font-size:var(--dd-font-size,13px)}',
    '.dd-root *,.dd-root *:before,.dd-root *:after{box-sizing:border-box}',
    '.dd-card{border:1px solid #e5e7eb;border-color:var(--dd-border,#e5e7eb);border-radius:12px;border-radius:var(--dd-radius,12px);',
    'padding:14px;padding:var(--dd-pad,14px);background:#fff;background:var(--dd-bg,#fff);box-shadow:0 10px 30px rgba(0,0,0,0.08)}',
    '.dd-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}',
    '.dd-title{font-size:14px;font-weight:700;margin:0 8px 0 0}',
    '.dd-body{display:block}',
    '.dd-q{font-size:14px;font-weight:600;margin:10px 0 8px;outline:none}',
    '.dd-desc{font-size:12px;color:#444;color:var(--dd-muted,#444);margin:0 0 10px}',
    '.dd-progress{margin:6px 0 10px}',
    '.dd-progress-top{display:flex;justify-content:space-between;font-size:12px;color:#444;color:var(--dd-muted,#444);margin-bottom:6px}',
    '.dd-bar{height:8px;border-radius:999px;background:#f3f4f6;overflow:hidden;border:1px solid #e5e7eb;border-color:var(--dd-border,#e5e7eb)}',
    '.dd-bar>i{display:block;height:100%;width:0;background:#111;background:var(--dd-accent,#111)}',
    '.dd-options{margin:8px 0 12px;padding:0;border:0}',
    '.dd-opt{display:flex;align-items:flex-start;width:100%;margin:0 0 8px;margin:0 0 var(--dd-gap,8px);text-align:left;font:inherit;color:inherit;',
    'border:1px solid #e5e7eb;border-color:var(--dd-border,#e5e7eb);border-radius:10px;border-radius:var(--dd-radius-sm,10px);',
    'padding:10px;padding:var(--dd-opt-pad,10px);cursor:pointer;background:#fff;background:var(--dd-bg,#fff)}',
    '.dd-opt:last-child{margin-bottom:0}',
    '.dd-opt:hover{border-color:#9ca3af}',
    '.dd-opt.dd-selected{border-color:#111;border-color:var(--dd-accent,#111);box-shadow:inset 0 0 0 1px #111;box-shadow:inset 0 0 0 1px var(--dd-accent,#111)}',
    '.dd-opt input{margin:3px 8px 0 0;flex:none}',
    '.dd-opt-text{display:block}',
    '.dd-opt-desc{display:block;font-size:12px;color:#444;color:var(--dd-muted,#444)}',
    '.dd-actions{display:flex;flex-wrap:wrap;margin-top:12px}',
    '.dd-actions>*{margin:0 8px 8px 0}',
    '.dd-btn{-webkit-appearance:none;appearance:none;border:1px solid #e5e7eb;border-color:var(--dd-border,#e5e7eb);background:#fff;background:var(--dd-bg,#fff);',
    'color:inherit;font-family:inherit;line-height:1.2;border-radius:10px;border-radius:var(--dd-radius-sm,10px);padding:10px 12px;font-size:13px;cursor:pointer}',
    '.dd-btn:hover{border-color:#9ca3af}',
    '.dd-btn[disabled]{opacity:.45;cursor:default}',
    '.dd-btn-primary,.dd-btn-primary:hover{border-color:#111;border-color:var(--dd-accent,#111);background:#111;background:var(--dd-accent,#111);color:#fff;color:var(--dd-accent-text,#fff)}',
    '.dd-btn-primary:hover{filter:brightness(0.92)}',
    '.dd-root .dd-opt:focus,.dd-root .dd-btn:focus,.dd-root .dd-textarea:focus,.dd-launcher:focus{outline:2px solid #2563eb;outline-offset:2px}',
    '.dd-root .dd-opt:focus:not(:focus-visible),.dd-root .dd-btn:focus:not(:focus-visible),.dd-launcher:focus:not(:focus-visible){outline:none}',
    '.dd-meta{font-size:12px;color:#444;color:var(--dd-muted,#444);margin-top:8px}',
    '.dd-kv{margin:10px 0 12px}',
    '.dd-kv-row{display:flex;justify-content:space-between;border-bottom:1px dashed #e5e7eb;border-color:var(--dd-border,#e5e7eb);padding:6px 0}',
    '.dd-k{color:#444;color:var(--dd-muted,#444);margin-right:10px}',
    '.dd-v{font-weight:600;text-align:right}',
    '.dd-cta{display:inline-flex;align-items:center;justify-content:center;text-decoration:none}',
    '.dd-textarea{display:block;width:100%;resize:vertical;min-height:120px;font:inherit;color:inherit;padding:8px;',
    'border:1px solid #e5e7eb;border-color:var(--dd-border,#e5e7eb);border-radius:10px;border-radius:var(--dd-radius-sm,10px);background:#fff;background:var(--dd-bg,#fff)}',
    '.dd-copy-status{font-size:12px;color:#444;color:var(--dd-muted,#444);align-self:center}',
    '.dd-error{font-size:12px;color:#b91c1c;margin-top:8px}',
    '.dd-overlay{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,0.35);z-index:999999;z-index:var(--dd-z,999999);',
    'display:flex;justify-content:center;padding:16px;overflow-y:auto;-webkit-overflow-scrolling:touch}',
    '.dd-modal{width:100%;max-width:520px;max-width:var(--dd-max-width,520px);margin:auto 0 0}',
    '.dd-fixed{position:fixed;z-index:999999;z-index:var(--dd-z,999999);width:100%}',
    '.dd-launcher{position:fixed;right:16px;bottom:16px;z-index:999999;z-index:var(--dd-z,999999);',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
    'border:1px solid #111;border-color:var(--dd-accent,#111);background:#111;background:var(--dd-accent,#111);color:#fff;color:var(--dd-accent-text,#fff);',
    'border-radius:999px;padding:10px 14px;font-size:13px;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,0.18)}',
    '.dd-launcher:hover{filter:brightness(0.92)}',
    '@media(min-width:640px){.dd-modal{margin:auto}}'
  ].join('');

  function injectStylesOnce(config) {
    if (!config.injectStyles) return;
    if (byId(STYLE_ID)) return;
    var head = d.head || d.getElementsByTagName('head')[0] || d.documentElement;
    var style = createEl('style', { id: STYLE_ID });
    if (config.styleNonce) {
      style.setAttribute('nonce', String(config.styleNonce));
      try { style.nonce = String(config.styleNonce); } catch (e) { /* noop */ }
    }
    style.appendChild(d.createTextNode(CSS));
    head.appendChild(style);
  }

  // CSSOM（el.style.setProperty）経由で設定するため style-src の 'unsafe-inline' が無くても有効
  function applyThemeVars(el, config) {
    if (!el || !el.style || !el.style.setProperty) return;
    var t = config.theme;
    var den = densityVars(t.density);
    var vars = {
      '--dd-accent': t.accentColor,
      '--dd-accent-text': t.accentTextColor,
      '--dd-text': t.textColor,
      '--dd-muted': t.mutedColor,
      '--dd-bg': t.backgroundColor,
      '--dd-border': t.borderColor,
      '--dd-radius': t.radius + 'px',
      '--dd-radius-sm': Math.max(8, Math.floor(t.radius * 0.8)) + 'px',
      '--dd-font-size': t.fontSize + 'px',
      '--dd-max-width': t.maxWidth + 'px',
      '--dd-pad': den.pad + 'px',
      '--dd-opt-pad': den.optPad + 'px',
      '--dd-gap': den.gap + 'px',
      '--dd-z': String(config.zIndex)
    };
    var k;
    for (k in vars) {
      if (hasOwn(vars, k)) el.style.setProperty(k, vars[k]);
    }
  }

  /* ------------------------------------------------------------------ *
   * branching
   * ------------------------------------------------------------------ */

  function valueIn(list, v) {
    var i;
    if (!isArray(list)) return false;
    if (isArray(v)) {
      for (i = 0; i < v.length; i++) if (indexOf(list, v[i]) >= 0) return true;
      return false;
    }
    return indexOf(list, v) >= 0;
  }

  // when の各条件はいずれかを満たせばマッチ（v1.0.0 と同じ OR 評価）
  function matchWhen(when, answers) {
    if (isFn(when)) return !!when(cloneAnswers(answers));
    if (!when) return true;

    var a = answers[when.id];
    var answered = hasOwn(answers, when.id);

    if (hasOwn(when, 'eq') && answered && a === when.eq) return true;
    if (hasOwn(when, 'neq') && answered && a !== when.neq) return true;
    if (when.truthy && (isArray(a) ? a.length > 0 : !!a)) return true;
    if (when.falsy && (isArray(a) ? a.length === 0 : !a)) return true;
    if (when['in'] && when['in'].length && answered && valueIn(when['in'], a)) return true;
    if (hasOwn(when, 'includes') && isArray(a) && indexOf(a, when.includes) >= 0) return true;
    return false;
  }

  /* ------------------------------------------------------------------ *
   * DiagnosticDock
   * ------------------------------------------------------------------ */

  function DiagnosticDock(userConfig) {
    // window.DIAGNOSTICDOCK_CONFIG で上書き可能（1ファイル運用向け）
    var globalOverride = isPlainObject(w.DIAGNOSTICDOCK_CONFIG) ? w.DIAGNOSTICDOCK_CONFIG : {};

    var merged = deepMerge(extend({}, userConfig || {}), globalOverride);
    var config = extend(extend({}, DEFAULTS), merged);
    config.theme = sanitizeTheme(merged.theme);
    config.messages = extend(extend({}, DEFAULTS.messages), isPlainObject(merged.messages) ? merged.messages : {});
    config.zIndex = Math.floor(num(config.zIndex, DEFAULTS.zIndex));
    if (!isArray(config.allowedProtocols)) config.allowedProtocols = DEFAULTS.allowedProtocols;

    if (!config.steps || !isArray(config.steps) || !config.steps.length) throw new Error('DiagnosticDock: steps is required.');
    if (!config.result || !isFn(config.result)) throw new Error('DiagnosticDock: result(answers) function is required.');

    var steps = config.steps;
    var stepIndex = {};
    var uid = 'dd' + (++uidSeq);
    var msg = config.messages;

    validateSteps();

    var state = {
      currentId: steps[0].id,
      answers: {},
      drafts: {},          // 「戻る」で取り消した回答（再表示時のプリセット用）
      history: [],         // stack: { stepId, prevAnswer, prevCurrentId }
      resultCache: null
    };

    var root = null;       // embed のルート
    var overlay = null;    // modal のルート
    var container = null;  // 現在描画中の card
    var launcher = null;
    var isModalOpen = false;
    var ready = false;
    var destroyed = false;
    var pendingOpen = false;
    var lastFocus = null;
    var prevHtmlOverflow = null;
    var focusOnRender = false;

    function validateSteps() {
      var i, j, s, ids = {};
      for (i = 0; i < steps.length; i++) {
        s = steps[i];
        if (!s || !isArray(s.options) || !s.options.length) {
          throw new Error('DiagnosticDock: steps[' + i + '] requires options.');
        }
        if (s.id === undefined || s.id === null || s.id === '') warn('steps[' + i + '].id is empty.');
        if (s.id === END) warn('step id "end" is reserved and cannot be navigated to.');
        if (hasOwn(ids, s.id)) warn('duplicate step id "' + s.id + '" (the later one wins).');
        ids[s.id] = true;
        stepIndex[s.id] = i;
      }

      function checkTarget(target, where) {
        if (typeof target !== 'string') return;
        if (target !== END && !hasOwn(ids, target)) warn('unknown step id "' + target + '" referenced by ' + where + ' (treated as "end").');
      }

      for (i = 0; i < steps.length; i++) {
        s = steps[i];
        for (j = 0; j < s.options.length; j++) {
          if (s.options[j] && s.options[j].next) checkTarget(s.options[j].next, 'steps.' + s.id + '.options[' + j + '].next');
        }
        if (typeof s.next === 'string') checkTarget(s.next, 'steps.' + s.id + '.next');
        if (isArray(s.next)) {
          for (j = 0; j < s.next.length; j++) {
            if (s.next[j]) checkTarget(s.next[j]['goto'], 'steps.' + s.id + '.next[' + j + '].goto');
          }
        }
      }
    }

    function callHook(name, payload) {
      var fn = config[name];
      if (!isFn(fn)) return;
      try { fn(payload); } catch (e) { logError(name + ' hook threw an error.', e); }
    }

    function getCurrentStep() {
      return steps[stepIndex[state.currentId]];
    }

    function defaultNextId(step) {
      var idx = stepIndex[step.id];
      return (idx < steps.length - 1) ? steps[idx + 1].id : END;
    }

    // 未回答のステップ数を推定（option.next / ルールは未確定なので配列順 / 文字列 next を辿る）
    function estimateRemaining(fromId) {
      var count = 0;
      var seen = {};
      var id = fromId;
      while (id !== END && hasOwn(stepIndex, id) && !seen[id]) {
        seen[id] = true;
        count++;
        var st = steps[stepIndex[id]];
        id = (typeof st.next === 'string') ? st.next : defaultNextId(st);
      }
      return count;
    }

    function progressInfo() {
      if (config.progressMode === 'index') {
        if (state.currentId === END) return { n: steps.length, total: steps.length };
        return { n: stepIndex[state.currentId] + 1, total: steps.length };
      }
      var done = state.history.length;
      if (state.currentId === END) return { n: done, total: done };
      return { n: done + 1, total: done + estimateRemaining(state.currentId) };
    }

    function stepChangePayload(reason, from) {
      var p = progressInfo();
      return {
        reason: reason,
        from: from,
        to: state.currentId,
        stepNumber: p.n,
        stepCount: p.total,
        answers: cloneAnswers(state.answers)
      };
    }

    function getNextStepIdByOption(step, selectedIndexes) {
      var i, opt;
      for (i = 0; i < selectedIndexes.length; i++) {
        opt = step.options[selectedIndexes[i]];
        if (opt && opt.next) return opt.next; // 選択された中で最初にマッチした next を採用
      }
      return null;
    }

    function getNextStepId(step, selectedIndexes) {
      // 1) option.next
      var optNext = getNextStepIdByOption(step, selectedIndexes);
      if (optNext) return optNext;

      // 2) step.next
      if (step.next) {
        if (typeof step.next === 'string') return step.next;
        if (isFn(step.next)) {
          try {
            var r = step.next(cloneAnswers(state.answers));
            if (r) return r;
          } catch (e) {
            logError('steps.' + step.id + '.next() threw an error.', e);
          }
        } else if (isArray(step.next)) {
          var i, rule;
          for (i = 0; i < step.next.length; i++) {
            rule = step.next[i];
            if (!rule) continue;
            try {
              if (matchWhen(rule.when, state.answers)) return rule['goto'];
            } catch (e2) {
              logError('steps.' + step.id + '.next[' + i + '].when threw an error.', e2);
            }
          }
        }
      }

      // 3) 配列順で次へ
      return defaultNextId(step);
    }

    function setAnswer(stepId, value) {
      var prev = hasOwn(state.answers, stepId) ? state.answers[stepId] : undefined;
      state.history.push({ stepId: stepId, prevAnswer: prev, prevCurrentId: state.currentId });
      state.answers[stepId] = value;
      delete state.drafts[stepId];
    }

    function goTo(stepId, reason) {
      var prev = state.currentId;
      state.currentId = (stepId === END || !hasOwn(stepIndex, stepId)) ? END : stepId;
      state.resultCache = null;
      callHook('onStepChange', stepChangePayload(reason || 'navigate', prev));
      focusOnRender = true;
      render();
    }

    function selectSingle(index) {
      var step = getCurrentStep();
      if (!step) return;
      var opt = step.options[index];
      if (!opt) return;
      setAnswer(step.id, opt.value);
      goTo(getNextStepId(step, [index]), 'next');
    }

    function nextMulti() {
      var step = getCurrentStep();
      if (!step || !container) return;

      var inputs = container.querySelectorAll('input[type="checkbox"][data-dd-index]');
      var vals = [];
      var idxs = [];
      var i, idx;
      for (i = 0; i < inputs.length; i++) {
        if (!inputs[i].checked) continue;
        idx = parseInt(inputs[i].getAttribute('data-dd-index'), 10);
        if (step.options[idx]) {
          idxs.push(idx);
          vals.push(step.options[idx].value);
        }
      }

      if ((step.required !== false) && vals.length === 0) {
        showError(step.requiredMessage || msg.requiredMulti);
        return;
      }

      clearError();
      setAnswer(step.id, vals);
      goTo(getNextStepId(step, idxs), 'next');
    }

    function goBack() {
      if (!state.history.length) return;
      var from = state.currentId;
      var last = state.history.pop();

      if (hasOwn(state.answers, last.stepId)) state.drafts[last.stepId] = state.answers[last.stepId];
      if (last.prevAnswer === undefined) delete state.answers[last.stepId];
      else state.answers[last.stepId] = last.prevAnswer;

      state.currentId = last.prevCurrentId || last.stepId;
      state.resultCache = null;
      callHook('onStepChange', stepChangePayload('back', from));
      focusOnRender = true;
      render();
    }

    function reset() {
      var from = state.currentId;
      state.currentId = steps[0].id;
      state.answers = {};
      state.drafts = {};
      state.history = [];
      state.resultCache = null;

      callHook('onReset', { answers: {} });
      callHook('onStepChange', stepChangePayload('reset', from));
      focusOnRender = true;
      render();
    }

    /* -------------------------- render -------------------------- */

    function clearError() {
      if (!container) return;
      removeEl(container.querySelector('[data-dd="error"]'));
    }

    function showError(text) {
      if (!container) return;
      var el = container.querySelector('[data-dd="error"]');
      if (!el) {
        el = createEl('div', { className: 'dd-error', 'data-dd': 'error', role: 'alert' });
        var actions = container.querySelector('.dd-actions');
        if (actions && actions.parentNode) actions.parentNode.insertBefore(el, actions);
        else container.appendChild(el);
      }
      el.textContent = safeText(text);
    }

    function renderProgress() {
      if (!config.showProgress) return null;
      if (state.currentId === END) return null;

      var p = progressInfo();
      var pct = Math.max(0, Math.min(100, Math.round((p.n - 1) / p.total * 100)));
      var wrap = createEl('div', { className: 'dd-progress' });
      var style = config.progressStyle || 'bar';

      if (style === 'text' || style === 'both') {
        wrap.appendChild(createEl('div', { className: 'dd-progress-top' }, [
          createEl('div', { text: safeText(msg.progress) }),
          createEl('div', { text: p.n + '/' + p.total })
        ]));
      }

      if (style === 'bar' || style === 'both') {
        var fill = createEl('i', {});
        fill.style.width = pct + '%';
        wrap.appendChild(createEl('div', {
          className: 'dd-bar',
          role: 'progressbar',
          'aria-label': safeText(msg.progress),
          'aria-valuemin': '0',
          'aria-valuemax': String(p.total),
          'aria-valuenow': String(p.n),
          'aria-valuetext': p.n + '/' + p.total
        }, [fill]));
      }

      return wrap;
    }

    function renderHeader() {
      var head = createEl('div', { className: 'dd-head' });
      head.appendChild(createEl('p', { className: 'dd-title', id: uid + '-title', text: safeText(config.title) }));

      if (isModalOpen) {
        head.appendChild(createEl('button', {
          className: 'dd-btn',
          type: 'button',
          'data-dd-action': 'close',
          text: safeText(config.closeLabel)
        }));
      }
      return head;
    }

    function renderStep(step) {
      var body = createEl('div', { className: 'dd-body' });
      var qid = uid + '-q';

      var prog = renderProgress();
      if (prog) body.appendChild(prog);

      body.appendChild(createEl('p', { className: 'dd-q', id: qid, tabindex: '-1', text: safeText(step.question) }));
      if (step.description) body.appendChild(createEl('p', { className: 'dd-desc', text: safeText(step.description) }));

      var isMulti = (step.type === 'multi');
      var optWrap = createEl('div', { className: 'dd-options', role: 'group', 'aria-labelledby': qid });
      var draft = hasOwn(state.drafts, step.id) ? state.drafts[step.id] : undefined;

      var i, opt, selected, text;
      for (i = 0; i < step.options.length; i++) {
        opt = step.options[i] || {};
        selected = isMulti ? (isArray(draft) && indexOf(draft, opt.value) >= 0) : (draft !== undefined && draft === opt.value);
        text = createEl('span', { className: 'dd-opt-text' }, [
          createEl('span', { text: safeText(opt.label) }),
          opt.description ? createEl('span', { className: 'dd-opt-desc', text: safeText(opt.description) }) : null
        ]);

        if (isMulti) {
          var input = createEl('input', {
            type: 'checkbox',
            name: uid + '-' + i,
            id: uid + '-opt-' + i,
            'data-dd-index': String(i)
          });
          input.checked = selected;
          optWrap.appendChild(createEl('label', {
            className: 'dd-opt' + (selected ? ' dd-selected' : ''),
            'for': uid + '-opt-' + i
          }, [input, text]));
        } else {
          optWrap.appendChild(createEl('button', {
            className: 'dd-opt' + (selected ? ' dd-selected' : ''),
            type: 'button',
            'data-dd-action': 'select',
            'data-dd-index': String(i),
            'aria-pressed': selected ? 'true' : null
          }, [text]));
        }
      }

      body.appendChild(optWrap);

      var actions = createEl('div', { className: 'dd-actions' });

      actions.appendChild(createEl('button', {
        className: 'dd-btn',
        type: 'button',
        'data-dd-action': 'back',
        disabled: state.history.length ? null : 'disabled',
        text: safeText(config.backLabel)
      }));

      if (isMulti) {
        actions.appendChild(createEl('button', {
          className: 'dd-btn dd-btn-primary',
          type: 'button',
          'data-dd-action': 'next_multi',
          text: safeText(config.primaryLabel)
        }));
      }

      actions.appendChild(createEl('button', {
        className: 'dd-btn',
        type: 'button',
        'data-dd-action': 'reset',
        text: safeText(config.resetLabel)
      }));

      body.appendChild(actions);
      if (config.noteText) body.appendChild(createEl('div', { className: 'dd-meta', text: safeText(config.noteText) }));

      return body;
    }

    function buildResult() {
      var out;
      try {
        out = config.result(cloneAnswers(state.answers), {
          config: config,
          stepCount: steps.length,
          answeredCount: state.history.length
        });
      } catch (e) {
        logError('result() threw an error.', e);
        out = { title: msg.resultError, _error: true };
      }
      if (!out || typeof out !== 'object') out = {};
      state.resultCache = out;
      if (!out._error) callHook('onResult', { answers: cloneAnswers(state.answers), result: out });
      return out;
    }

    function resolveCtaUrl(out) {
      if (!out.ctaUrl) return null;
      var url = safeText(out.ctaUrl);
      if (!isSafeUrl(url, config.allowedProtocols)) {
        warn('ctaUrl was blocked because its protocol is not allowed: ' + url);
        return null;
      }
      return appendParams(url, out.ctaParams);
    }

    function renderResult() {
      var body = createEl('div', { className: 'dd-body' });
      var out = state.resultCache || buildResult();

      body.appendChild(createEl('p', { className: 'dd-q', tabindex: '-1', text: safeText(out.title || msg.resultTitle) }));
      if (out.description) body.appendChild(createEl('p', { className: 'dd-desc', text: safeText(out.description) }));

      if (isArray(out.items) && out.items.length) {
        var kv = createEl('div', { className: 'dd-kv' });
        var i, item;
        for (i = 0; i < out.items.length; i++) {
          item = out.items[i] || {};
          kv.appendChild(createEl('div', { className: 'dd-kv-row' }, [
            createEl('div', { className: 'dd-k', text: safeText(item.label) }),
            createEl('div', { className: 'dd-v', text: safeText(item.value) })
          ]));
        }
        body.appendChild(kv);
      }

      var taId = uid + '-payload';
      if (out.payload) {
        body.appendChild(createEl('label', { className: 'dd-desc', 'for': taId, text: safeText(msg.payloadLabel) }));
        var ta = createEl('textarea', { className: 'dd-textarea', id: taId, rows: '6', readonly: 'readonly' });
        ta.value = safeText(out.payload);
        body.appendChild(ta);
      }

      var actions = createEl('div', { className: 'dd-actions' });

      var href = resolveCtaUrl(out);
      if (href) {
        var target = safeText(out.ctaTarget || config.ctaTarget || '_self');
        actions.appendChild(createEl('a', {
          className: 'dd-btn dd-btn-primary dd-cta',
          href: href,
          target: target,
          rel: (target !== '_self' && target !== '_top' && target !== '_parent') ? 'noopener noreferrer' : null,
          'data-dd-action': 'cta',
          text: safeText(out.ctaLabel || msg.ctaLabel)
        }));
      }

      if (out.payload && config.showCopyButton) {
        actions.appendChild(createEl('button', {
          className: 'dd-btn',
          type: 'button',
          'data-dd-action': 'copy',
          text: safeText(msg.copy)
        }));
      }

      actions.appendChild(createEl('button', {
        className: 'dd-btn',
        type: 'button',
        'data-dd-action': 'back',
        disabled: state.history.length ? null : 'disabled',
        text: safeText(config.backLabel)
      }));

      actions.appendChild(createEl('button', {
        className: 'dd-btn',
        type: 'button',
        'data-dd-action': 'reset',
        text: safeText(config.resetLabel)
      }));

      body.appendChild(actions);
      body.appendChild(createEl('div', { className: 'dd-copy-status dd-meta', 'data-dd': 'copy-status', 'aria-live': 'polite' }));

      return body;
    }

    function render() {
      if (!container) return;

      while (container.firstChild) container.removeChild(container.firstChild);
      container.appendChild(renderHeader());

      var step = (state.currentId === END) ? null : getCurrentStep();
      container.appendChild(step ? renderStep(step) : renderResult());

      if (focusOnRender) {
        focusOnRender = false;
        var qEl = container.querySelector('.dd-q');
        if (qEl && qEl.focus) {
          try { qEl.focus(); } catch (e) { /* noop */ }
        }
      }
    }

    /* -------------------------- copy -------------------------- */

    function setCopyStatus(text) {
      if (!container) return;
      var el = container.querySelector('[data-dd="copy-status"]');
      if (el) el.textContent = safeText(text);
    }

    function copyPayload() {
      if (!container) return;
      var ta = container.querySelector('.dd-textarea');
      if (!ta) return;
      var text = ta.value;

      function fallback() {
        var ok = false;
        try {
          ta.focus();
          ta.select();
          ok = d.execCommand && d.execCommand('copy');
        } catch (e) { ok = false; }
        setCopyStatus(ok ? msg.copied : msg.copyFailed);
      }

      var nav = w.navigator;
      if (nav && nav.clipboard && isFn(nav.clipboard.writeText)) {
        try {
          nav.clipboard.writeText(text).then(function () { setCopyStatus(msg.copied); }, fallback);
          return;
        } catch (e) { /* fallthrough */ }
      }
      fallback();
    }

    /* -------------------------- open / close -------------------------- */

    function focusableIn(el) {
      var list = el.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])');
      var out = [];
      var i;
      for (i = 0; i < list.length; i++) out.push(list[i]);
      return out;
    }

    function onKeydown(e) {
      if (!isModalOpen || !container) return;
      var key = e.key || e.keyCode;

      if ((key === 'Escape' || key === 'Esc' || key === 27) && config.closeOnEsc) {
        e.preventDefault();
        close();
        return;
      }

      // フォーカストラップ
      if (key === 'Tab' || key === 9) {
        var items = focusableIn(container);
        if (!items.length) return;
        var first = items[0];
        var last = items[items.length - 1];
        var active = d.activeElement;
        var inside = container.contains(active);
        if (e.shiftKey && (active === first || !inside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !inside)) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    function openModal() {
      if (destroyed || isModalOpen || !ready) return;

      lastFocus = d.activeElement;

      overlay = createEl('div', { className: 'dd-root dd-overlay', 'data-dd': 'overlay' });
      applyThemeVars(overlay, config);
      var card = createEl('div', {
        className: 'dd-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': uid + '-title'
      });
      overlay.appendChild(createEl('div', { className: 'dd-modal' }, [card]));
      on(overlay, 'click', onClick);
      d.body.appendChild(overlay);

      if (config.lockScroll) {
        prevHtmlOverflow = d.documentElement.style.overflow;
        d.documentElement.style.overflow = 'hidden';
      }
      if (launcher) launcher.style.display = 'none';
      on(d, 'keydown', onKeydown);

      isModalOpen = true;
      container = card;
      state.resultCache = null;
      focusOnRender = true;
      render();

      callHook('onOpen', { mode: 'modal' });
    }

    function closeModal() {
      if (!isModalOpen) return false;
      off(d, 'keydown', onKeydown);
      off(overlay, 'click', onClick);
      removeEl(overlay);
      overlay = null;
      container = null;
      isModalOpen = false;
      state.resultCache = null;

      if (config.lockScroll && prevHtmlOverflow !== null) {
        d.documentElement.style.overflow = prevHtmlOverflow;
        prevHtmlOverflow = null;
      }
      if (launcher) launcher.style.display = '';
      if (lastFocus && lastFocus.focus && d.body.contains(lastFocus)) {
        try { lastFocus.focus(); } catch (e) { /* noop */ }
      }
      lastFocus = null;
      return true;
    }

    function openEmbed(mountEl) {
      root = createEl('div', { className: 'dd-root' });
      applyThemeVars(root, config);

      var card = createEl('div', { className: 'dd-card', role: 'region', 'aria-labelledby': uid + '-title' });

      if (config.position === 'fixed') {
        var offPx = config.theme.offset;
        var wrap = createEl('div', { className: 'dd-fixed' }, [card]);
        wrap.style.right = offPx + 'px';
        wrap.style.bottom = offPx + 'px';
        wrap.style.maxWidth = 'calc(100vw - ' + (offPx * 2) + 'px)';
        wrap.style.width = config.theme.maxWidth + 'px';
        root.appendChild(wrap);
      } else {
        root.appendChild(card);
      }

      on(root, 'click', onClick);
      mountEl.appendChild(root);

      container = card;
      state.resultCache = null;
      render();

      callHook('onOpen', { mode: 'embed' });
    }

    function open() {
      if (destroyed) return;
      if (!ready) { pendingOpen = true; return; }
      if (config.mode === 'modal' || !root) {
        openModal();
        return;
      }
      if (root.style.display === 'none') {
        root.style.display = '';
        callHook('onOpen', { mode: 'embed' });
      }
    }

    function close() {
      if (destroyed) return;
      pendingOpen = false;
      if (closeModal()) {
        callHook('onClose', { mode: 'modal' });
        return;
      }
      if (root && root.style.display !== 'none') {
        root.style.display = 'none';
        callHook('onClose', { mode: 'embed' });
      }
    }

    function ensureLauncher() {
      if (!config.floatingLauncher || launcher) return;

      launcher = createEl('button', {
        className: 'dd-launcher',
        type: 'button',
        'data-dd-action': 'open',
        'aria-haspopup': 'dialog',
        text: safeText(config.launcherLabel)
      });
      applyThemeVars(launcher, config);
      launcher.style.right = config.theme.offset + 'px';
      launcher.style.bottom = config.theme.offset + 'px';
      on(launcher, 'click', onClick);
      d.body.appendChild(launcher);
    }

    /* -------------------------- events -------------------------- */

    function onClick(e) {
      var boundary = e.currentTarget;
      var t = e.target;

      // overlay の背景クリックで閉じる
      if (overlay && t === overlay) {
        if (config.closeOnOverlayClick) close();
        return;
      }

      // このインスタンスの DOM 内だけを遡る
      while (t && t !== boundary && !(t.getAttribute && t.getAttribute('data-dd-action'))) {
        t = t.parentNode;
      }
      if (!t || !t.getAttribute) return;

      var action = t.getAttribute('data-dd-action');
      if (!action) return;
      if (t.disabled) return;

      if (action === 'open') {
        openModal();
      } else if (action === 'close') {
        close();
      } else if (action === 'select') {
        selectSingle(parseInt(t.getAttribute('data-dd-index'), 10));
      } else if (action === 'next_multi') {
        nextMulti();
      } else if (action === 'back') {
        goBack();
      } else if (action === 'reset') {
        reset();
      } else if (action === 'copy') {
        copyPayload();
      } else if (action === 'cta') {
        // 遷移は a タグの既定動作に任せる
        callHook('onCtaClick', {
          answers: cloneAnswers(state.answers),
          result: state.resultCache || null,
          url: t.getAttribute('href')
        });
      }
    }

    /* -------------------------- lifecycle -------------------------- */

    function init() {
      if (destroyed || ready) return;
      ready = true;
      injectStylesOnce(config);

      var mountEl = resolveMount(config.mount);
      if (config.mount && !mountEl) warn('mount "' + config.mount + '" was not found. Falling back to the floating launcher.');

      if (mountEl) {
        if (config.mode === 'modal') {
          // mount + modal: そのまま modal を開く（v1.0.0 互換）
          openModal();
        } else {
          openEmbed(mountEl);
        }
      } else {
        // mount無し: launcher 運用（modal で開く）
        ensureLauncher();
      }

      if (pendingOpen) {
        pendingOpen = false;
        if (!root) openModal();
      }
    }

    function onReady() {
      off(d, 'DOMContentLoaded', onReady);
      init();
    }

    function destroy() {
      if (destroyed) return;
      off(d, 'DOMContentLoaded', onReady);
      closeModal();
      if (root) { off(root, 'click', onClick); removeEl(root); root = null; }
      if (launcher) { off(launcher, 'click', onClick); removeEl(launcher); launcher = null; }
      container = null;
      destroyed = true;
    }

    // <head> 内で defer なしに読み込まれた場合などに備え、DOM 構築後に初期化する
    if (d.readyState === 'loading') on(d, 'DOMContentLoaded', onReady);
    else init();

    return {
      open: open,
      close: close,
      reset: reset,
      back: goBack,
      destroy: destroy,
      isOpen: function () {
        if (config.mode === 'modal' || !root) return isModalOpen;
        return root.style.display !== 'none';
      },
      getAnswers: function () { return cloneAnswers(state.answers); },
      getCurrentStepId: function () { return state.currentId; }
    };
  }

  function diagnosticDock(config) {
    return new DiagnosticDock(config);
  }
  diagnosticDock.version = VERSION;
  diagnosticDock.getCSS = function () { return CSS; };

  w.diagnosticDock = diagnosticDock;

})(window, document);
