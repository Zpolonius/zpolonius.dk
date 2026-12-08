/**
 * tests/contact_topic_offer_test.mjs — Bevar data-topic ved [data-contact]-klik og brug sidens offer i CTA-baren (#48)
 * Kør: node tests/contact_topic_offer_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainJs = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');

let fails = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    console.log('FAIL ' + name + ' — ' + e.message.split('\n')[0]);
    fails++;
  }
}

function decodeEntities(str) {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function encodeEntities(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createMiniDom(dataset = {}) {
  const docListeners = new Map();

  function makeClassList(el) {
    const tokens = () => (el.className || '').trim().split(/\s+/).filter(Boolean);
    const setTokens = list => { el.className = list.join(' '); };
    return {
      contains: cls => tokens().includes(cls),
      add: (...clss) => {
        const list = tokens();
        for (const c of clss) if (c && !list.includes(c)) list.push(c);
        setTokens(list);
      },
      remove: (...clss) => {
        setTokens(tokens().filter(c => !clss.includes(c)));
      },
      toggle: (cls, force) => {
        const has = tokens().includes(cls);
        const want = force === undefined ? !has : Boolean(force);
        if (want && !has) makeClassList(el).add(cls);
        if (!want && has) makeClassList(el).remove(cls);
        return want;
      },
    };
  }

  function createEl(tagName, attrs = {}) {
    const listeners = new Map();
    const el = {
      tagName: tagName.toUpperCase(),
      attrs: { ...attrs },
      id: attrs.id || '',
      className: attrs.class || '',
      dataset: {},
      value: attrs.value || '',
      _textContent: '',
      _innerHTML: '',
      style: {},
      children: [],
      parentElement: null,
      get textContent() {
        return this._textContent;
      },
      set textContent(v) {
        this._textContent = String(v);
        this._innerHTML = encodeEntities(v);
      },
      get innerHTML() {
        return this._innerHTML;
      },
      set innerHTML(html) {
        this._innerHTML = String(html);
        this.children = [];
        parseInto(this, this._innerHTML);
      },
      getAttribute(k) {
        if (k === 'id') return this.id || null;
        if (k === 'class') return this.className || null;
        return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === 'id') this.id = String(v);
        if (k === 'class') this.className = String(v);
      },
      hasAttribute(k) {
        if (k === 'id') return Boolean(this.id);
        if (k === 'class') return Boolean(this.className);
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      appendChild(child) {
        child.parentElement = this;
        this.children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      click() {
        const evt = {
          type: 'click',
          target: this,
          currentTarget: this,
          defaultPrevented: false,
          preventDefault() { this.defaultPrevented = true; },
        };
        for (const fn of (listeners.get('click') || [])) fn(evt);
        return evt;
      },
      focus() {},
      querySelector(sel) {
        return queryAll(this, sel)[0] || null;
      },
      querySelectorAll(sel) {
        return queryAll(this, sel);
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  function parseAttrs(str) {
    const attrs = {};
    const re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let m;
    while ((m = re.exec(str))) {
      const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
      attrs[m[1]] = decodeEntities(val);
    }
    return attrs;
  }

  function parseInto(rootEl, html) {
    const selfClosing = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
    const stack = [rootEl];
    const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
    let m;
    while ((m = tokenRe.exec(html))) {
      if (m[1]) {
        const tag = m[1].toUpperCase();
        while (stack.length > 1 && stack[stack.length - 1].tagName !== tag) stack.pop();
        if (stack.length > 1) stack.pop();
      } else if (m[2]) {
        const tag = m[2].toLowerCase();
        const attrStr = m[3] || '';
        const el = createEl(tag, parseAttrs(attrStr));
        stack[stack.length - 1].appendChild(el);
        if (!selfClosing.has(tag) && !attrStr.trim().endsWith('/')) stack.push(el);
      } else if (m[4]) {
        const parent = stack[stack.length - 1];
        if (parent && m[4].trim()) {
          parent._textContent = (parent._textContent ? parent._textContent + ' ' : '') + decodeEntities(m[4].trim());
        }
      }
    }
  }

  function descendants(rootEl) {
    const out = [];
    for (const c of rootEl.children) {
      out.push(c);
      out.push(...descendants(c));
    }
    return out;
  }

  function matchSingle(el, sel) {
    let rest = sel;
    if (rest.startsWith('#')) return el.id === rest.slice(1);
    if (rest.startsWith('.')) return el.classList.contains(rest.slice(1));
    const attrMatches = [...rest.matchAll(/\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)];
    if (attrMatches.length) {
      const tagPart = rest.slice(0, attrMatches[0].index);
      if (tagPart && el.tagName.toLowerCase() !== tagPart.toLowerCase()) return false;
      return attrMatches.every(m => {
        const k = m[1];
        if (m[2] === undefined && m[3] === undefined && m[4] === undefined) return el.hasAttribute(k);
        const v = m[2] ?? m[3] ?? m[4] ?? '';
        return el.getAttribute(k) === v;
      });
    }
    return el.tagName.toLowerCase() === rest.toLowerCase();
  }

  function queryAll(rootEl, selectorGroup) {
    const all = descendants(rootEl);
    const parts = selectorGroup.split(',').map(s => s.trim()).filter(Boolean);
    const seen = new Set();
    const out = [];
    for (const part of parts) {
      const chain = part.split(/\s+/);
      for (const el of all) {
        if (seen.has(el)) continue;
        if (chain.length === 1) {
          if (matchSingle(el, chain[0])) { seen.add(el); out.push(el); }
        } else {
          // Simpel descendant-matching (fx "#contactOverlay .pill" / "#contactOverlay .modal-title")
          const ancestorSel = chain.slice(0, -1).join(' ');
          const leafSel = chain[chain.length - 1];
          if (!matchSingle(el, leafSel)) continue;
          let cur = el.parentElement;
          let matched = false;
          while (cur) {
            if (matchSingle(cur, ancestorSel)) { matched = true; break; }
            cur = cur.parentElement;
          }
          if (matched) { seen.add(el); out.push(el); }
        }
      }
    }
    return out;
  }

  const rootNode = createEl('html');
  const body = createEl('body');
  body.dataset = { ...dataset };
  rootNode.appendChild(body);

  const contactContainer = createEl('div', { id: 'global-contact' });
  const ctaBarContainer = createEl('div', { id: 'global-cta-bar' });
  body.appendChild(contactContainer);
  body.appendChild(ctaBarContainer);

  const document = {
    body,
    documentElement: rootNode,
    activeElement: body,
    createElement: (tag, attrs = {}) => createEl(tag, attrs),
    getElementById: id => descendants(rootNode).find(el => el.id === id) || null,
    querySelector: sel => queryAll(rootNode, sel)[0] || null,
    querySelectorAll: sel => queryAll(rootNode, sel),
    contains: el => {
      let cur = el;
      while (cur) { if (cur === rootNode) return true; cur = cur.parentElement; }
      return false;
    },
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
  };

  return { document, body, ctaBarContainer };
}

function extractTopLevelFn(name) {
  const start = mainJs.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' findes ikke i js/main.js');
  const next = mainJs.indexOf('\nfunction ', start + 1);
  return mainJs.slice(start, next < 0 ? undefined : next);
}

function setupOfferRuntime(offerKey, extraButtonsHtml = '') {
  const dataset = offerKey !== undefined ? { offer: offerKey } : {};
  const { document, body, ctaBarContainer } = createMiniDom(dataset);

  if (extraButtonsHtml) {
    const extra = document.createElement('div');
    extra.id = 'extra-triggers';
    extra.innerHTML = extraButtonsHtml;
    body.appendChild(extra);
  }

  const offersMatch = mainJs.match(/const OFFERS = \{[\s\S]*?\n\};/);
  assert.ok(offersMatch, 'OFFERS findes ikke i js/main.js');

  const contactStart = mainJs.indexOf('/* ---- CONTACT OVERLAY ---- */');
  const contactEnd = mainJs.indexOf('/* ---- HTML TYPEWRITER ---- */');
  assert.ok(contactStart >= 0 && contactEnd > contactStart, 'CONTACT OVERLAY-sektion findes ikke i js/main.js');

  const ctx = {
    document,
    window: { location: { pathname: '/' } },
    currentCSRFToken: 'test-csrf',
    initSkipLink: () => {},
    initCtaVisibility: () => {},
    initHamburger: () => {},
    initBottomNav: () => {},
    initActiveNav: () => {},
    initGlobalBento: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    fetch: () => Promise.resolve({ json: () => Promise.resolve({ ok: true, token: 'test-csrf' }) }),
  };

  const code = [
    extractTopLevelFn('esc'),
    offersMatch[0],
    extractTopLevelFn('getOffer'),
    extractTopLevelFn('initSharedLayout'),
    mainJs.slice(contactStart, contactEnd),
    'initSharedLayout();',
  ].join('\n\n');

  vm.runInNewContext(code, ctx);
  return { ctx, document, ctaBarContainer };
}

check('[data-contact]-knap med data-topic forhåndsvælger emne og matchende modaltitel', () => {
  const { document } = setupOfferRuntime(
    'checkout',
    '<button class="vibe-cta" data-contact data-topic="AI &amp; automation">Kom i gang med AI →</button>'
  );
  const btn = document.querySelector('.vibe-cta');
  assert.ok(btn, 'ekstra trigger-knap mangler');
  const evt = btn.click();
  assert.strictEqual(evt.defaultPrevented, true, 'preventDefault skal kaldes');

  const selected = document.querySelectorAll('#contactOverlay .pill').filter(p => p.classList.contains('selected'));
  assert.strictEqual(selected.length, 1, 'præcis én pill skal være valgt');
  assert.strictEqual(selected[0].textContent.trim(), 'AI & automation');

  const titleEl = document.querySelector('#contactOverlay .modal-title');
  assert.strictEqual(titleEl.innerHTML, 'En god kop kaffe<br>og en snak om AI');
});

check('[data-contact]-knap med ikke-offer data-topic forhåndsvælger emne og beholder sidens modaltitel', () => {
  const { document } = setupOfferRuntime(
    'checkout',
    '<button id="talkBtn" data-contact data-topic="Foredrag">Book foredrag</button>'
  );
  document.getElementById('talkBtn').click();

  const selected = document.querySelectorAll('#contactOverlay .pill').filter(p => p.classList.contains('selected'));
  assert.strictEqual(selected.length, 1);
  assert.strictEqual(selected[0].textContent.trim(), 'Foredrag');

  const titleEl = document.querySelector('#contactOverlay .modal-title');
  assert.strictEqual(titleEl.innerHTML, 'En god kop kaffe<br>og et ærligt blik på din checkout');
});

check('ctaBarHtml på side med data-offer="ai" gengiver OFFERS.ai.navBtn og data-topic og åbner modal med AI-emne/titel', () => {
  const { document, ctaBarContainer } = setupOfferRuntime('ai');
  const ctaBtn = ctaBarContainer.querySelector('button[data-contact]');
  assert.ok(ctaBtn, 'CTA-bar-knap mangler');
  assert.strictEqual(ctaBtn.textContent.trim(), 'Kom i gang med AI →');
  assert.strictEqual(ctaBtn.getAttribute('data-topic'), 'AI & automation');

  ctaBtn.click();
  const selected = document.querySelectorAll('#contactOverlay .pill').filter(p => p.classList.contains('selected'));
  assert.strictEqual(selected.length, 1, 'AI-pill skal være forhåndsvælgt ved klik på CTA-bar');
  assert.strictEqual(selected[0].textContent.trim(), 'AI & automation');

  const titleEl = document.querySelector('#contactOverlay .modal-title');
  assert.strictEqual(titleEl.innerHTML, 'En god kop kaffe<br>og en snak om AI');
});

check('ctaBarHtml på forsiden (default / data-offer="checkout") gengiver checkout navBtn og åbner checkout-modal', () => {
  for (const offerKey of [undefined, 'checkout']) {
    const { document, ctaBarContainer } = setupOfferRuntime(offerKey);
    const ctaBtn = ctaBarContainer.querySelector('button[data-contact]');
    assert.ok(ctaBtn, 'CTA-bar-knap mangler');
    assert.strictEqual(ctaBtn.textContent.trim(), 'Tjek min checkout →');
    assert.strictEqual(ctaBtn.getAttribute('data-topic'), null, 'checkout har ingen data-topic');

    ctaBtn.click();
    const selected = document.querySelectorAll('#contactOverlay .pill').filter(p => p.classList.contains('selected'));
    assert.strictEqual(selected.length, 0, 'ingen pill skal være forhåndsvælgt for checkout');

    const titleEl = document.querySelector('#contactOverlay .modal-title');
    assert.strictEqual(titleEl.innerHTML, 'En god kop kaffe<br>og et ærligt blik på din checkout');
  }
});

if (fails) { console.log(`\n${fails} test(s) fejlede`); process.exit(1); }
console.log('\nAlle tests bestået');
