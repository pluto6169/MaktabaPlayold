/* ============================================================
   MaktabaPlay — فحص سلوك ودجة التقييم بعد إعادة تحميل الصفحة
   التشغيل: node tools/test-feedback-widget.js

   يشغّل assets/js/mp-feedback.js فعليًا داخل DOM مصغّر مكتفٍ بذاته
   (بلا اعتماديات خارجية، كما بقية البوابات)، ويتحقق من أن سرّ الحذف
   المحفوظ على الجهاز يبقى له زر حذف بعد فتح الصفحة من جديد.
   ============================================================ */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', 'assets', 'js', 'mp-feedback.js');
const WIDGET = fs.readFileSync(SOURCE, 'utf8');

/* ── DOM مصغّر: يغطّي ما تستخدمه الودجة فقط ── */
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function textNode(text) {
  return { nodeType: 3, text: String(text) };
}

function textOf(node) {
  if (node.nodeType === 3) return node.text;
  return node.childNodes.map(textOf).join('');
}

function parseAttrs(raw) {
  const out = {};
  const re = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(raw || ''))) {
    const value = m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] != null ? m[4] : '';
    out[m[1]] = value;
  }
  return out;
}

function parseHTML(html) {
  const root = makeElement('#root');
  const stack = [root];
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let last = 0;
  let m;
  const pushText = text => {
    if (text) stack[stack.length - 1].appendChild(textNode(text));
  };
  while ((m = tag.exec(html))) {
    pushText(html.slice(last, m.index));
    last = tag.lastIndex;
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tagName === m[2].toUpperCase()) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const el = makeElement(m[2]);
    Object.assign(el.attrs, parseAttrs(m[3]));
    stack[stack.length - 1].appendChild(el);
    if (!m[4] && !VOID_TAGS.has(el.tagName.toLowerCase())) stack.push(el);
  }
  pushText(html.slice(last));
  return root.childNodes.slice();
}

function matches(node, selector) {
  if (node.nodeType !== 1) return false;
  if (selector[0] === '#') return node.id === selector.slice(1);
  if (selector[0] === '.') return node.className.split(/\s+/).indexOf(selector.slice(1)) > -1;
  if (selector[0] === '[') {
    const body = selector.slice(1, -1);
    const eq = body.indexOf('=');
    if (eq < 0) return Object.prototype.hasOwnProperty.call(node.attrs, body);
    const want = body.slice(eq + 1).replace(/^["']|["']$/g, '');
    return node.getAttribute(body.slice(0, eq)) === want;
  }
  return node.tagName === selector.toUpperCase();
}

function descendants(node) {
  const out = [];
  node.childNodes.forEach(child => {
    if (child.nodeType === 1) {
      out.push(child);
      descendants(child).forEach(el => out.push(el));
    }
  });
  return out;
}

function queryAll(root, selector) {
  let current = [root];
  String(selector).trim().split(/\s+/).filter(Boolean).forEach(part => {
    const next = [];
    current.forEach(scope => {
      descendants(scope).forEach(node => {
        if (matches(node, part)) next.push(node);
      });
    });
    current = next;
  });
  return current;
}

function makeElement(tag) {
  const el = {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    attrs: {},
    childNodes: [],
    listeners: {},
    parentNode: null,
    disabled: false,
    value: '',
    focus() {},
    appendChild(child) {
      child.parentNode = el;
      el.childNodes.push(child);
      return child;
    },
    removeChild(child) {
      const index = el.childNodes.indexOf(child);
      if (index > -1) el.childNodes.splice(index, 1);
      child.parentNode = null;
      return child;
    },
    setAttribute(name, value) { el.attrs[name] = String(value); },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
    },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    click() { (el.listeners.click || []).forEach(fn => fn({ preventDefault() {} })); },
    querySelector(selector) { return queryAll(el, selector)[0] || null; },
    querySelectorAll(selector) { return queryAll(el, selector); }
  };
  Object.defineProperty(el, 'className', {
    get() { return el.attrs.class || ''; },
    set(value) { el.attrs.class = String(value); }
  });
  Object.defineProperty(el, 'id', {
    get() { return el.attrs.id || ''; },
    set(value) { el.attrs.id = String(value); }
  });
  Object.defineProperty(el, 'classList', {
    get() {
      const has = name => el.className.split(/\s+/).indexOf(name) > -1;
      return {
        contains: has,
        add(name) { if (!has(name)) el.className = (el.className + ' ' + name).trim(); },
        remove(name) { el.className = el.className.split(/\s+/).filter(c => c && c !== name).join(' '); },
        toggle(name, on) {
          const want = on === undefined ? !has(name) : !!on;
          if (want) this.add(name); else this.remove(name);
          return want;
        }
      };
    }
  });
  Object.defineProperty(el, 'textContent', {
    get() { return textOf(el); },
    set(value) { el.childNodes = [textNode(value)]; }
  });
  Object.defineProperty(el, 'innerHTML', {
    get() { return ''; },
    set(html) {
      el.childNodes = parseHTML(String(html));
      el.childNodes.forEach(child => { child.parentNode = el; });
    }
  });
  return el;
}

/* ── تخزين جهاز واحد يُعاد استخدامه بين «تحميلات الصفحة» ── */
function createStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    get length() { return store.size; },
    key(index) { return Array.from(store.keys())[index] || null; },
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(String(key), String(value)); },
    removeItem(key) { store.delete(key); }
  };
}

/* ── تحميل صفحة: سياق VM جديد يشترك في التخزين، كما في إعادة التحميل ── */
function loadPage(storage, calls, respond) {
  const document = {
    readyState: 'complete',
    currentScript: null,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: tag => makeElement(tag),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const sandbox = {
    document,
    location: { pathname: '/games/hangman/index.html' },
    localStorage: storage,
    console,
    setTimeout,
    URL,
    MPBackendConfig: { apiUrl: 'https://api.test/' },
    fetch(url, options) {
      calls.push({ url, options });
      return Promise.resolve(respond(url, options));
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(WIDGET, sandbox);
  return sandbox;
}

function response(status, data) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(data || {}) };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 10));

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ ok: true });
    console.log('  ✓ ' + name);
  } catch (error) {
    results.push({ ok: false, error });
    console.log('  ✗ ' + name + ' — ' + error.message);
  }
}

async function main() {
  console.log('\n1) سرّ محفوظ من زيارة سابقة');

  let calls = [];
  let storage = createStorage({ 'maktabaplay.feedback.token.hangman.fb_old111': 'tok_old_000000000000000001' });
  let page = loadPage(storage, calls, () => response(200));
  let host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });

  let previousBtn = host.querySelector('[data-delete-previous]');
  check('زر «احذف تقييمي السابق» يظهر بعد إعادة تحميل الصفحة', () => {
    assert.ok(previousBtn, 'زر الحذف السابق غير موجود');
    assert.match(previousBtn.textContent, /احذف تقييمي السابق/);
  });
  check('نموذج الإرسال يبقى متاحًا (تقييم جديد ممكن)', () => {
    assert.ok(host.querySelector('[data-send]'), 'زر الإرسال مفقود');
  });

  previousBtn.click();
  await flush();
  check('الحذف يستهدف معرّف التقييم المحفوظ بسرّه', () => {
    const call = calls.find(c => c.url.indexOf('/api/feedback/fb_old111') > -1);
    assert.ok(call, 'لم يُرسَل طلب حذف للمعرّف المحفوظ');
    assert.equal(call.options.method, 'DELETE');
    assert.equal(call.options.headers['x-feedback-token'], 'tok_old_000000000000000001');
  });
  check('بعد نجاح الحذف يُمسح السرّ من الجهاز وتظهر رسالة تأكيد', () => {
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_old111'), null);
    assert.match(host.textContent, /حُذف تقييمك السابق من الخادم/);
  });

  console.log('\n2) العزل والأجهزة النظيفة');

  calls = [];
  storage = createStorage({ 'maktabaplay.feedback.token.ladder.fb_other1': 'tok_other_0000000000000001' });
  page = loadPage(storage, calls, () => response(200));
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  check('سرّ لعبة أخرى لا يُعرض في هذه اللعبة', () => {
    assert.equal(host.querySelector('[data-delete-previous]'), null);
    assert.equal(host.querySelectorAll('[data-previous]').length, 0);
  });

  calls = [];
  storage = createStorage();
  page = loadPage(storage, calls, () => response(200));
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  check('جهاز بلا سرّ محفوظ: لا بطاقة حذف سابقة', () => {
    assert.equal(host.querySelectorAll('[data-previous]').length, 0);
    assert.ok(host.querySelector('[data-send]'));
  });

  console.log('\n3) الدورة الكاملة: إرسال ثم إعادة تحميل');

  const shared = createStorage();
  calls = [];
  page = loadPage(shared, calls, url => {
    if (url.indexOf('/api/feedback') > -1) return response(200, { id: 'fb_new111', deleteToken: 'tok_new_000000000000000001' });
    return response(404);
  });
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  host.querySelector('[data-star="4"]').click();
  host.querySelector('[data-send]').click();
  await flush();
  check('الإرسال يحفظ السرّ بمفتاح يحمل معرّف اللعبة', () => {
    assert.equal(shared.getItem('maktabaplay.feedback.token.hangman.fb_new111'), 'tok_new_000000000000000001');
  });
  check('بعد الإرسال مباشرة يظهر زر حذف فوري', () => {
    assert.ok(host.querySelector('[data-delete]'));
  });

  calls = [];
  const reloaded = loadPage(shared, calls, () => response(200));
  const reloadedHost = makeElement('div');
  reloaded.MPFeedback.mount(reloadedHost, { gameId: 'hangman' });
  check('بعد إعادة التحميل: التقييم السابق قابل للحذف', () => {
    assert.ok(reloadedHost.querySelector('[data-delete-previous]'), 'السرّ بقي بلا واجهة بعد إعادة التحميل');
  });
  reloadedHost.querySelector('[data-delete-previous]').click();
  await flush();
  check('الحذف بعد إعادة التحميل يصل الخادم ويمسح السرّ', () => {
    const call = calls.find(c => c.options && c.options.method === 'DELETE');
    assert.ok(call, 'لم يُرسَل طلب حذف بعد إعادة التحميل');
    assert.match(call.url, /\/api\/feedback\/fb_new111$/);
    assert.equal(call.options.headers['x-feedback-token'], 'tok_new_000000000000000001');
    assert.equal(shared.getItem('maktabaplay.feedback.token.hangman.fb_new111'), null);
  });

  console.log('\n4) تعدّد الأسرار والفشل');

  calls = [];
  storage = createStorage({
    'maktabaplay.feedback.token.hangman.fb_one111': 'tok_one_000000000000000001',
    'maktabaplay.feedback.token.hangman.fb_two222': 'tok_two_000000000000000002'
  });
  page = loadPage(storage, calls, () => response(200));
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  check('تقييمان محفوظان: عدّاد في الزر', () => {
    assert.match(host.querySelector('[data-delete-previous]').textContent, /\(2\)/);
  });
  host.querySelector('[data-delete-previous]').click();
  await flush();
  check('زر واحد يحذف التقييمين ويمسح سرّيهما', () => {
    assert.equal(calls.filter(c => c.options.method === 'DELETE').length, 2);
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_one111'), null);
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_two222'), null);
  });

  calls = [];
  storage = createStorage({ 'maktabaplay.feedback.token.hangman.fb_gone111': 'tok_gone_00000000000000001' });
  page = loadPage(storage, calls, () => response(404));
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  host.querySelector('[data-delete-previous]').click();
  await flush();
  check('404 يعني أن التقييم غير موجود فيُمسح السرّ أيضًا', () => {
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_gone111'), null);
  });

  calls = [];
  storage = createStorage({ 'maktabaplay.feedback.token.hangman.fb_fail111': 'tok_fail_0000000000000001' });
  page = loadPage(storage, calls, () => response(500));
  host = makeElement('div');
  page.MPFeedback.mount(host, { gameId: 'hangman' });
  const failBtn = host.querySelector('[data-delete-previous]');
  failBtn.click();
  await flush();
  check('فشل الحذف يُبقي السرّ ويعيد تفعيل الزر برسالة', () => {
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_fail111'), 'tok_fail_0000000000000001');
    assert.equal(failBtn.disabled, false);
    assert.match(host.textContent, /تعذّر الحذف/);
  });

  const failed = results.filter(r => !r.ok).length;
  console.log('\nالنتيجة: ' + (results.length - failed) + '/' + results.length + ' ناجح');
  if (failed) {
    failed && console.log('\nفشل ' + failed + ' فحصًا.');
    process.exit(1);
  }
  console.log('كل فحوص ودجة التقييم نجحت.');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
