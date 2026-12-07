/**
 * tests/contact_modal_a11y_test.mjs — Tilgængelighed i kontaktmodal og -formular (#47)
 * Kør: node tests/contact_modal_a11y_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainJs = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

let fails = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS ' + name);
  } catch (e) {
    console.log('FAIL ' + name + ' — ' + e.message.split('\n')[0]);
    fails++;
  }
}

/* ---- Minimal HTML-parser + DOM-mock til at køre main.js' rigtige contactHtml & funktioner ---- */
function createMiniDom(html) {
  const docListeners = new Map();
  let activeElement = null;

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
      value: attrs.value || '',
      textContent: '',
      _innerHTML: '',
      style: {},
      children: [],
      parentElement: null,
      hidden: Object.prototype.hasOwnProperty.call(attrs, 'hidden'),
      disabled: Object.prototype.hasOwnProperty.call(attrs, 'disabled'),
      inert: Object.prototype.hasOwnProperty.call(attrs, 'inert'),
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === rootNode) return true;
          cur = cur.parentElement;
        }
        return false;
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
        if (k === 'hidden') this.hidden = true;
        if (k === 'disabled') this.disabled = true;
        if (k === 'inert') this.inert = true;
      },
      hasAttribute(k) {
        if (k === 'id') return Boolean(this.id);
        if (k === 'class') return Boolean(this.className);
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k) {
        delete this.attrs[k];
        if (k === 'hidden') this.hidden = false;
        if (k === 'disabled') this.disabled = false;
        if (k === 'inert') this.inert = false;
      },
      appendChild(child) {
        child.parentElement = this;
        this.children.push(child);
        return child;
      },
      remove() {
        if (this.parentElement) {
          this.parentElement.children = this.parentElement.children.filter(c => c !== this);
          this.parentElement = null;
        }
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      focus() {
        activeElement = this;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatchEvent(evt) {
        evt.target = evt.target || this;
        evt.currentTarget = this;
        evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
        const fns = listeners.get(evt.type) || [];
        for (const fn of fns) fn(evt);
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        return queryAll(this, sel);
      },
    };
    el.classList = makeClassList(el);
    Object.defineProperty(el, 'innerHTML', {
      get() { return el._innerHTML; },
      set(v) { el._innerHTML = String(v); el.textContent = String(v).replace(/<[^>]*>/g, ''); },
    });
    return el;
  }

  function matchSimple(el, part) {
    let rest = part.trim();
    if (!rest) return false;
    // :not(...)
    const notMatches = [];
    rest = rest.replace(/:not\(([^)]+)\)/g, (_, inner) => {
      notMatches.push(inner.trim());
      return '';
    });
    for (const neg of notMatches) {
      if (matchSimple(el, neg)) return false;
    }
    // [attr="val"] or [attr]
    const attrMatches = [];
    rest = rest.replace(/\[([^\]=]+)(?:="([^"]*)")?\]/g, (_, k, v) => {
      attrMatches.push([k.trim(), v]);
      return '';
    });
    for (const [k, v] of attrMatches) {
      if (v === undefined) {
        if (!el.hasAttribute(k)) return false;
      } else if (el.getAttribute(k) !== v) {
        return false;
      }
    }
    // #id
    const idMatch = rest.match(/#([A-Za-z0-9_-]+)/);
    if (idMatch) {
      if (el.id !== idMatch[1]) return false;
      rest = rest.replace(idMatch[0], '');
    }
    // .class
    const classMatches = [...rest.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
    rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');
    for (const cls of classMatches) {
      if (!el.classList.contains(cls)) return false;
    }
    // tag
    if (rest && el.tagName !== rest.toUpperCase()) return false;
    return true;
  }

  function descendants(rootEl) {
    const out = [];
    for (const c of rootEl.children) {
      out.push(c);
      out.push(...descendants(c));
    }
    return out;
  }

  function matchChain(el, boundary, chain) {
    const parts = chain.trim().split(/\s+/);
    if (!matchSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && cur !== boundary && !matchSimple(cur, parts[i])) {
        cur = cur.parentElement;
      }
      if (!cur || cur === boundary) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function queryAll(boundary, selector) {
    const chains = selector.split(',').map(s => s.trim()).filter(Boolean);
    const all = descendants(boundary);
    return all.filter(el => chains.some(ch => matchChain(el, boundary, ch)));
  }

  const rootNode = createEl('html');
  const body = createEl('body');
  rootNode.appendChild(body);
  const triggerBtn = createEl('button', { 'data-contact': '', type: 'button' });
  triggerBtn.textContent = 'Kontakt';
  body.appendChild(triggerBtn);

  // Parse contactHtml into DOM elements
  const stack = [body];
  const tokenRe = /<\/([a-zA-Z0-9]+)>|<([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  const selfClosing = new Set(['input', 'br', 'hr', 'img']);
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[1]) {
      const closing = m[1].toUpperCase();
      while (stack.length > 1 && stack[stack.length - 1].tagName !== closing) stack.pop();
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrStr = m[3] || '';
      const attrs = {};
      const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        attrs[am[1]] = am[2] !== undefined ? am[2] : '';
      }
      const el = createEl(tag, attrs);
      stack[stack.length - 1].appendChild(el);
      if (!selfClosing.has(tag) && !attrStr.trim().endsWith('/')) stack.push(el);
    } else if (m[4]) {
      const parent = stack[stack.length - 1];
      if (parent && m[4].trim()) {
        parent.textContent = (parent.textContent ? parent.textContent + ' ' : '') + m[4].trim();
      }
    }
  }

  const document = {
    body,
    documentElement: rootNode,
    createElement: (tag, attrs = {}) => createEl(tag, attrs),
    get activeElement() { return activeElement || body; },
    set activeElement(v) { activeElement = v; },
    getElementById: id => descendants(rootNode).find(el => el.id === id) || null,
    querySelector: sel => queryAll(rootNode, sel)[0] || null,
    querySelectorAll: sel => queryAll(rootNode, sel),
    contains: el => rootNode.contains(el),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent: evt => {
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      for (const fn of (docListeners.get(evt.type) || [])) fn(evt);
    },
  };

  return { document, body, triggerBtn };
}

function getContactHtml() {
  const m = mainJs.match(/const contactHtml = `([\s\S]*?)`;/);
  assert.ok(m, 'contactHtml findes ikke i js/main.js');
  return m[1].replace(/\$\{offer\.title\}/g, 'En god kop kaffe<br>og en snak');
}

function extractContactSection() {
  const start = mainJs.indexOf('/* ---- CONTACT OVERLAY ---- */');
  const end = mainJs.indexOf('/* ---- HTML TYPEWRITER ---- */');
  assert.ok(start >= 0 && end > start, 'CONTACT OVERLAY-sektion findes ikke i js/main.js');
  return mainJs.slice(start, end);
}

function setupContactRuntime() {
  const html = getContactHtml();
  const { document, body, triggerBtn } = createMiniDom(html);
  const timers = [];
  const fetchCalls = [];
  let fetchResponse = { ok: true };

  const offersMatch = mainJs.match(/const OFFERS = \{[\s\S]*?\n\};/);
  assert.ok(offersMatch, 'OFFERS findes ikke');

  const ctx = {
    document,
    window: {},
    currentCSRFToken: 'test-csrf',
    defaultContactTitle: 'En god kop kaffe<br>og en snak',
    alert: () => {},
    setTimeout: (fn, ms) => {
      const handle = { fn, ms, cleared: false };
      timers.push(handle);
      return handle;
    },
    clearTimeout: h => { if (h) h.cleared = true; },
    fetch: (url, opts) => {
      fetchCalls.push({ url, opts });
      if (url === 'api/csrf.php') {
        return Promise.resolve({ json: () => Promise.resolve({ ok: true, token: 'test-csrf' }) });
      }
      return Promise.resolve({ json: () => Promise.resolve(fetchResponse) });
    },
  };

  const code = `${offersMatch[0]}\n${extractContactSection()}\ninitContactOverlay();`;
  vm.runInNewContext(code, ctx);

  return {
    ctx,
    document,
    body,
    triggerBtn,
    timers,
    fetchCalls,
    setFetchResponse: r => { fetchResponse = r; },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.cleared) t.fn();
      }
    },
  };
}

function pressKey(document, key, shiftKey = false) {
  const evt = {
    type: 'keydown',
    key,
    shiftKey,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
  };
  document.dispatchEvent(evt);
  return evt;
}

/* ---- 1. Statiske tjek på HTML & CSS ---- */

await check('contactHtml: alle 5 form-labels har matchende for-attribut', () => {
  const html = getContactHtml();
  for (const id of ['f-name', 'f-company', 'f-url', 'f-email', 'f-msg']) {
    assert.match(html, new RegExp(`<label[^>]*class="field-label"[^>]*for="${id}"[^>]*>`), `mangler for="${id}"`);
  }
});

await check('contactHtml: .modal har role="dialog", aria-modal="true" og aria-labelledby="contactModalTitle"', () => {
  const html = getContactHtml();
  assert.match(html, /<div[^>]*class="modal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="contactModalTitle"/);
  assert.match(html, /<div[^>]*class="modal-title"[^>]*id="contactModalTitle"/);
});

await check('contactHtml: .modal-close har aria-label på dansk', () => {
  const html = getContactHtml();
  assert.match(html, /<button[^>]*class="modal-close"[^>]*aria-label="[^"]+"/);
});

await check('contactHtml: konkrete fejltekst-containere findes for navn, email og besked', () => {
  const html = getContactHtml();
  for (const errId of ['err-name', 'err-email', 'err-msg']) {
    assert.match(html, new RegExp(`id="${errId}"[^>]*class="field-error"|class="field-error"[^>]*id="${errId}"`), `mangler .field-error#${errId}`);
    assert.match(html, new RegExp(`id="${errId}"[^>]*aria-live="polite"|aria-live="polite"[^>]*id="${errId}"`), `mangler aria-live="polite" på #${errId}`);
  }
});

await check('style.css: definerer .field-error og --error i både light og dark mode', () => {
  assert.match(styleCss, /\.field-error\s*\{/);
  assert.match(styleCss, /--error\s*:/);
  assert.match(styleCss, /\[data-theme="light"\][\s\S]*?--error\s*:/);
});

await check('submitContact: fjerner ikke fejltilstand automatisk med setTimeout(1500)', () => {
  const section = extractContactSection();
  const submitFn = section.slice(section.indexOf('function submitContact'));
  assert.doesNotMatch(submitFn, /setTimeout\s*\([^;]*classList\.remove\(['"]error['"]\)/);
});

/* ---- 2. Adfærdstests: Dialog, fokus, tastatur & validering ---- */

await check('Escape gør intet når kontaktmodalet ikke er aktivt', () => {
  const { document, triggerBtn } = setupContactRuntime();
  triggerBtn.focus();
  document.body.style.overflow = 'auto';
  pressKey(document, 'Escape');
  assert.strictEqual(document.body.style.overflow, 'auto');
  assert.strictEqual(document.activeElement, triggerBtn);
  assert.strictEqual(document.getElementById('contactOverlay').classList.contains('active'), false);
});

await check('openContact + Escape lukker aktivt modal og gendanner fokus til trigger', () => {
  const { document, triggerBtn, flushTimers } = setupContactRuntime();
  triggerBtn.focus();
  triggerBtn.dispatchEvent({ type: 'click' });
  flushTimers();
  const overlay = document.getElementById('contactOverlay');
  assert.strictEqual(overlay.classList.contains('active'), true);
  // Fokus er nu flyttet ind i modalet (#f-name)
  assert.strictEqual(document.activeElement, document.getElementById('f-name'));

  pressKey(document, 'Escape');
  assert.strictEqual(overlay.classList.contains('active'), false);
  assert.strictEqual(document.activeElement, triggerBtn);
});

await check('closeContact kaster ikke fejl hvis trigger er fjernet fra DOM', () => {
  const { ctx, document, triggerBtn, flushTimers } = setupContactRuntime();
  triggerBtn.focus();
  ctx.openContact({ currentTarget: triggerBtn });
  flushTimers();
  assert.strictEqual(document.activeElement, document.getElementById('f-name'));

  let focusedAfterRemove = 0;
  const origFocus = triggerBtn.focus.bind(triggerBtn);
  triggerBtn.focus = () => { focusedAfterRemove++; origFocus(); };
  triggerBtn.remove();
  ctx.closeContact();
  assert.strictEqual(focusedAfterRemove, 0);
  assert.notStrictEqual(document.activeElement, triggerBtn);
});

await check('Tab og Shift+Tab wrapper mellem første og sidste synlige element i .modal (ignorerer skjult success-view)', () => {
  const { ctx, document, triggerBtn } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });

  const closeBtn = document.querySelector('.modal-close');
  const socialLinks = document.querySelectorAll('.modal-social a[href]');
  const lastLink = socialLinks[socialLinks.length - 1];
  const successBtn = document.querySelector('#contactSuccessView button');
  assert.ok(closeBtn && lastLink && successBtn);

  // Fra sidste link -> Tab skal wrappe til første synlige (.modal-close), IKKE skjult successBtn
  lastLink.focus();
  const tabEvt = pressKey(document, 'Tab', false);
  assert.strictEqual(tabEvt.defaultPrevented, true);
  assert.strictEqual(document.activeElement, closeBtn);
  assert.notStrictEqual(document.activeElement, successBtn);

  // Fra første knap -> Shift+Tab skal wrappe til sidste synlige (lastLink)
  closeBtn.focus();
  const shiftTabEvt = pressKey(document, 'Tab', true);
  assert.strictEqual(shiftTabEvt.defaultPrevented, true);
  assert.strictEqual(document.activeElement, lastLink);
});

await check('Tab i success-view holder fokus på den synlige "Luk vindue"-knap (ikke skjulte formularfelter)', () => {
  const { ctx, document, triggerBtn } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });
  ctx.showContactSuccess();

  const successBtn = document.querySelector('#contactSuccessView button');
  successBtn.focus();
  const tabEvt = pressKey(document, 'Tab', false);
  assert.strictEqual(tabEvt.defaultPrevented, true);
  assert.strictEqual(document.activeElement, successBtn);
});

await check('Tom indsendelse sætter fejl, aria-invalid, aria-describedby, vedvarende fejltekst og fokuserer #f-name', () => {
  const { ctx, document, triggerBtn, fetchCalls, flushTimers } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });
  flushTimers();

  ctx.submitContact();

  const contactPosts = fetchCalls.filter(c => c.url === 'api/contact.php');
  assert.strictEqual(contactPosts.length, 0, 'må ikke sende tom formular');

  for (const [id, errId] of [['f-name', 'err-name'], ['f-email', 'err-email'], ['f-msg', 'err-msg']]) {
    const field = document.getElementById(id);
    const errEl = document.getElementById(errId);
    assert.strictEqual(field.classList.contains('error'), true, `${id} skal have .error`);
    assert.strictEqual(field.getAttribute('aria-invalid'), 'true', `${id} skal have aria-invalid="true"`);
    assert.strictEqual(field.getAttribute('aria-describedby'), errId, `${id} skal have aria-describedby="${errId}"`);
    assert.ok(errEl && errEl.textContent.trim().length > 0, `${errId} skal vise fejltekst`);
  }
  assert.strictEqual(document.activeElement, document.getElementById('f-name'));

  // Fejl bliver stående selv efter eventuelle timers
  flushTimers();
  assert.strictEqual(document.getElementById('f-name').classList.contains('error'), true);
});

await check('Ugyldigt e-mailformat afvises med konkret fejltekst og fokus på #f-email', () => {
  const { ctx, document, triggerBtn, fetchCalls } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });

  document.getElementById('f-name').value = 'Anders And';
  document.getElementById('f-email').value = 'ikke-gyldig';
  document.getElementById('f-msg').value = 'Hej med dig';

  ctx.submitContact();

  assert.strictEqual(fetchCalls.filter(c => c.url === 'api/contact.php').length, 0);
  const emailEl = document.getElementById('f-email');
  const errEmail = document.getElementById('err-email');
  assert.strictEqual(emailEl.classList.contains('error'), true);
  assert.strictEqual(emailEl.getAttribute('aria-invalid'), 'true');
  assert.strictEqual(emailEl.getAttribute('aria-describedby'), 'err-email');
  assert.ok(errEmail.textContent.trim().length > 0);
  assert.strictEqual(document.activeElement, emailEl);
});

await check('Rettelse af felt via input rydder fejlen for netop dét felt', () => {
  const { ctx, document, triggerBtn } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });
  ctx.submitContact();

  const nameEl = document.getElementById('f-name');
  const errName = document.getElementById('err-name');
  const emailEl = document.getElementById('f-email');

  nameEl.value = 'Anders And';
  nameEl.dispatchEvent({ type: 'input' });

  assert.strictEqual(nameEl.classList.contains('error'), false);
  assert.strictEqual(nameEl.hasAttribute('aria-invalid'), false);
  assert.strictEqual(nameEl.hasAttribute('aria-describedby'), false);
  assert.strictEqual(errName.textContent, '');
  // #f-email er stadig i fejltilstand
  assert.strictEqual(emailEl.classList.contains('error'), true);

  // Ugyldig e-mail fjerner ikke fejlen, før den bliver gyldig
  emailEl.value = 'anders@';
  emailEl.dispatchEvent({ type: 'input' });
  assert.strictEqual(emailEl.classList.contains('error'), true);

  emailEl.value = 'anders@example.dk';
  emailEl.dispatchEvent({ type: 'input' });
  assert.strictEqual(emailEl.classList.contains('error'), false);
  assert.strictEqual(document.getElementById('err-email').textContent, '');
});

await check('Gyldig indsendelse kalder api/contact.php med korrekt payload', async () => {
  const { ctx, document, triggerBtn, fetchCalls } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });

  document.getElementById('f-name').value = 'Anders And';
  document.getElementById('f-email').value = 'anders@example.dk';
  document.getElementById('f-msg').value = 'Vi vil gerne optimere vores checkout.';

  ctx.submitContact();
  await new Promise(r => setTimeout(r, 0));

  const posts = fetchCalls.filter(c => c.url === 'api/contact.php');
  assert.strictEqual(posts.length, 1);
  const body = JSON.parse(posts[0].opts.body);
  assert.strictEqual(body.name, 'Anders And');
  assert.strictEqual(body.email, 'anders@example.dk');
  assert.strictEqual(body.message, 'Vi vil gerne optimere vores checkout.');
  assert.strictEqual(document.getElementById('contactSuccessView').classList.contains('show'), true);
});

await check('Lukket overlay har aria-hidden="true" og visibility: hidden i CSS; open/close opdaterer aria-hidden', () => {
  const { ctx, document, triggerBtn } = setupContactRuntime();
  const overlay = document.getElementById('contactOverlay');
  assert.strictEqual(overlay.getAttribute('aria-hidden'), 'true');
  assert.match(styleCss, /\.overlay\s*\{[^}]*visibility:\s*hidden;/);
  assert.match(styleCss, /\.overlay\.active\s*\{[^}]*visibility:\s*visible;/);

  ctx.openContact({ currentTarget: triggerBtn });
  assert.strictEqual(overlay.getAttribute('aria-hidden'), 'false');

  ctx.closeContact();
  assert.strictEqual(overlay.getAttribute('aria-hidden'), 'true');
});

await check('openContact() uden event kaster ikke fejl og gendanner tidligere fokus', () => {
  const { ctx, document, triggerBtn, flushTimers } = setupContactRuntime();
  triggerBtn.focus();
  ctx.openContact();
  flushTimers();
  assert.strictEqual(document.activeElement, document.getElementById('f-name'));

  ctx.closeContact();
  assert.strictEqual(document.activeElement, triggerBtn);
});

await check('Tab og Shift+Tab når activeElement er body (uden for .modal) flytter fokus ind i .modal', () => {
  const { ctx, document, body, triggerBtn } = setupContactRuntime();
  ctx.openContact({ currentTarget: triggerBtn });

  const closeBtn = document.querySelector('.modal-close');
  const socialLinks = document.querySelectorAll('.modal-social a[href]');
  const lastLink = socialLinks[socialLinks.length - 1];

  document.activeElement = body;
  const tabEvt = pressKey(document, 'Tab', false);
  assert.strictEqual(tabEvt.defaultPrevented, true);
  assert.strictEqual(document.activeElement, closeBtn);

  document.activeElement = body;
  const shiftTabEvt = pressKey(document, 'Tab', true);
  assert.strictEqual(shiftTabEvt.defaultPrevented, true);
  assert.strictEqual(document.activeElement, lastLink);
});

await check('setFieldError/clearFieldError bevarer eksisterende aria-describedby og undgår unødig aria-live-overskrivning', () => {
  const { ctx, document } = setupContactRuntime();
  const nameEl = document.getElementById('f-name');
  const errEl = document.getElementById('err-name');
  nameEl.setAttribute('aria-describedby', 'existing-hint');

  let writes = 0;
  let stored = errEl.textContent;
  Object.defineProperty(errEl, 'textContent', {
    get() { return stored; },
    set(v) { writes++; stored = String(v); },
  });

  ctx.setFieldError('f-name', 'Skriv dit navn.');
  assert.strictEqual(nameEl.getAttribute('aria-describedby'), 'existing-hint err-name');
  assert.strictEqual(writes, 1);

  // Gentaget kald med samme fejltekst må ikke skrive til textContent igen
  ctx.setFieldError('f-name', 'Skriv dit navn.');
  assert.strictEqual(nameEl.getAttribute('aria-describedby'), 'existing-hint err-name');
  assert.strictEqual(writes, 1);

  ctx.clearFieldError('f-name');
  assert.strictEqual(nameEl.getAttribute('aria-describedby'), 'existing-hint');
  assert.strictEqual(errEl.textContent, '');
});

await check('contactFocusTimer stjæler ikke fokus hvis brugeren allerede har fokuseret et andet element i .modal', () => {
  const { ctx, document, triggerBtn, flushTimers } = setupContactRuntime();
  triggerBtn.focus();
  ctx.openContact({ currentTarget: triggerBtn });

  const emailEl = document.getElementById('f-email');
  emailEl.focus();
  flushTimers();
  assert.strictEqual(document.activeElement, emailEl);
});

await check('getFocusableModalElements filtrerer tabindex="-1", hidden, aria-hidden="true", display:none, disabled og inert', () => {
  const { ctx, document } = setupContactRuntime();
  const modal = document.querySelector('.modal');
  const formView = document.getElementById('contactFormView');

  const negTab = document.createElement('button', { tabindex: '-1' });
  const hiddenAttr = document.createElement('button', { hidden: '' });
  const ariaHidden = document.createElement('button', { 'aria-hidden': 'true' });
  const dispNone = document.createElement('button');
  dispNone.style.display = 'none';
  const disabledBtn = document.createElement('button', { disabled: '' });
  const inertWrap = document.createElement('div', { inert: '' });
  const inertChild = document.createElement('button');
  inertWrap.appendChild(inertChild);

  formView.appendChild(negTab);
  formView.appendChild(hiddenAttr);
  formView.appendChild(ariaHidden);
  formView.appendChild(dispNone);
  formView.appendChild(disabledBtn);
  formView.appendChild(inertWrap);

  const focusables = ctx.getFocusableModalElements(modal);
  for (const excluded of [negTab, hiddenAttr, ariaHidden, dispNone, disabledBtn, inertChild]) {
    assert.strictEqual(focusables.includes(excluded), false, 'skjult/inaktivt element må ikke være fokuserbart');
  }
});

await check('Klik på .overlay-bg lukker modalet og data-topic forhåndsvælger matchende pill', () => {
  const { ctx, document, triggerBtn } = setupContactRuntime();
  triggerBtn.setAttribute('data-topic', 'AI & automation');
  triggerBtn.focus();
  ctx.openContact({ currentTarget: triggerBtn });

  const overlay = document.getElementById('contactOverlay');
  assert.strictEqual(overlay.classList.contains('active'), true);
  const aiPill = [...document.querySelectorAll('#contactOverlay .pill')]
    .find(p => p.textContent.trim() === 'AI & automation');
  assert.ok(aiPill && aiPill.classList.contains('selected'), 'AI & automation-pill skal være valgt');

  overlay.querySelector('.overlay-bg').dispatchEvent({ type: 'click' });
  assert.strictEqual(overlay.classList.contains('active'), false);
  assert.strictEqual(document.activeElement, triggerBtn);
});

if (fails) {
  console.log(`\n${fails} test(s) fejlede`);
  process.exit(1);
}
console.log('\nAlle tests bestået');
