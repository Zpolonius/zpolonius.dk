/**
 * tests/a11y_spotify_carousel_icons_test.mjs — Tilgængelighed for Spotify-facade, anbefalingskarrusel og ikon-knapper (#51)
 * Kør: node tests/a11y_spotify_carousel_icons_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainJs = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');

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

/* ---- CSS-hjælpere ---- */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseRules(cssSource) {
  const clean = stripComments(cssSource);
  const rules = [];
  let i = 0;
  while (i < clean.length) {
    while (i < clean.length && /\s/.test(clean[i])) i++;
    if (i >= clean.length) break;
    const braceOpen = clean.indexOf('{', i);
    if (braceOpen === -1) break;
    const header = clean.slice(i, braceOpen).trim();
    let depth = 1;
    let j = braceOpen + 1;
    while (j < clean.length && depth > 0) {
      if (clean[j] === '{') depth++;
      else if (clean[j] === '}') depth--;
      j++;
    }
    const body = clean.slice(braceOpen + 1, j - 1);
    if (!header.startsWith('@')) {
      rules.push({
        selectors: header.split(',').map(s => s.trim().replace(/\s+/g, ' ')),
        body,
      });
    }
    i = j;
  }
  return rules;
}

function getPropValues(body, prop) {
  const vals = [];
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'gi');
  let m;
  while ((m = re.exec(body)) !== null) vals.push(m[1].trim());
  return vals;
}

function parsePx(val) {
  const m = String(val).match(/^([\d.]+)px\b/i);
  return m ? Number(m[1]) : null;
}

/* ---- 1. Spotify-facade ---- */
check('main.js: loadDeferredContent bruger <button type="button" class="spotify-facade" aria-label="Indlæs og afspil Spotify-podcast">', () => {
  const start = mainJs.indexOf('function loadDeferredContent()');
  const end = mainJs.indexOf('function showDeferredPlaceholders()');
  assert.ok(start >= 0 && end > start, 'loadDeferredContent ikke fundet');
  const fnSrc = mainJs.slice(start, end);
  assert.match(fnSrc, /<button\b[^>]*type="button"[^>]*class="spotify-facade"[^>]*aria-label="Indlæs og afspil Spotify-podcast"/);
  assert.doesNotMatch(fnSrc, /<div\b[^>]*class="spotify-facade"/);
  assert.match(fnSrc, /<svg\b[^>]*aria-hidden="true"/);
});

check('style.css: .spotify-facade nulstiller knap-defaults (width: 100%, padding: 0, text-align, font, color, border-radius: 12px)', () => {
  const rules = parseRules(styleCss).filter(r => r.selectors.includes('.spotify-facade'));
  assert.ok(rules.length > 0, '.spotify-facade-regel ikke fundet i css/style.css');
  const body = rules.map(r => r.body).join(';');
  assert.ok(getPropValues(body, 'width').includes('100%'), 'mangler width: 100%');
  assert.ok(getPropValues(body, 'padding').some(v => /^0(?:px)?$/i.test(v)), 'mangler padding: 0');
  assert.ok(getPropValues(body, 'text-align').includes('left'), 'mangler text-align: left');
  assert.ok(getPropValues(body, 'font').includes('inherit'), 'mangler font: inherit');
  assert.ok(getPropValues(body, 'color').includes('inherit'), 'mangler color: inherit');
  assert.ok(getPropValues(body, 'border-radius').some(v => /^12px\s*!important$/i.test(v)), 'mangler border-radius: 12px !important (overstyrer button { border-radius: pill !important })');
});

check('main.js: loadDeferredContent + activateSpotify indlæser Spotify-iframe ved klik', () => {
  const fnStart = mainJs.indexOf('window.activateSpotify = function');
  const fnEnd = mainJs.indexOf('function showDeferredPlaceholders()');
  assert.ok(fnStart >= 0 && fnEnd > fnStart);
  const snippet = mainJs.slice(fnStart, fnEnd);

  const container = {
    attrs: {
      'data-type': 'spotify',
      'data-src': 'https://open.spotify.com/embed/episode/123',
      'data-title': 'Test Podcast',
    },
    innerHTML: '',
    getAttribute(k) { return this.attrs[k] ?? null; },
  };
  const ctx = {
    window: {},
    esc: s => String(s ?? ''),
    document: {
      querySelectorAll: sel => (sel === '.deferred-content' ? [container] : []),
    },
  };
  vm.runInNewContext(snippet + '\nloadDeferredContent();', ctx);

  assert.match(container.innerHTML, /<button\b[^>]*class="spotify-facade"/);
  assert.match(container.innerHTML, /aria-label="Indlæs og afspil Spotify-podcast"/);

  const btn = { closest: sel => (sel === '.deferred-content' ? container : null) };
  ctx.window.activateSpotify(btn);
  assert.match(container.innerHTML, /<iframe\b[^>]*src="https:\/\/open\.spotify\.com\/embed\/episode\/123\?autoplay=1"/);
});

/* ---- 2. Anbefalingskarrusel (.rec-dot & prefers-reduced-motion) ---- */
check('index.html: .rec-dot har mindst 44×44 px trykflade i inline CSS', () => {
  const styleMatch = indexHtml.match(/<style>([\s\S]*?)<\/style>/i);
  assert.ok(styleMatch, '<style> ikke fundet i index.html');
  const rules = parseRules(styleMatch[1]).filter(r => r.selectors.includes('.rec-dot'));
  assert.ok(rules.length > 0, '.rec-dot CSS-regel ikke fundet');
  const body = rules.map(r => r.body).join(';');
  const widths = getPropValues(body, 'width').map(parsePx).filter(n => n !== null);
  const heights = getPropValues(body, 'height').map(parsePx).filter(n => n !== null);
  assert.ok(widths.some(w => w >= 44), `.rec-dot width skal være >= 44px (fandt ${widths})`);
  assert.ok(heights.some(h => h >= 44), `.rec-dot height skal være >= 44px (fandt ${heights})`);
});

function runCarouselRuntime(initialReducedMotion) {
  const startMarker = '// Anbefalinger grid med auto-rotation';
  const endMarker = '\n    })\n    .finally(';
  const s = indexHtml.indexOf(startMarker);
  const e = indexHtml.indexOf(endMarker, s);
  assert.ok(s >= 0 && e > s, 'Anbefalingskarrusel-blok ikke fundet i index.html');
  const block = indexHtml.slice(s, e);

  const intervals = [];
  let nextId = 1;
  let reduced = initialReducedMotion;
  const mqListeners = [];

  function makeEl(id) {
    const listeners = {};
    const children = [];
    return {
      id,
      _html: '',
      style: {},
      dataset: {},
      classList: {
        _set: new Set(),
        toggle(c, force) {
          const on = force === undefined ? !this._set.has(c) : Boolean(force);
          if (on) this._set.add(c); else this._set.delete(c);
          return on;
        },
        contains(c) { return this._set.has(c); },
      },
      set innerHTML(v) {
        this._html = String(v);
        children.length = 0;
        const re = /<button\b([^>]*)>/gi;
        let m;
        while ((m = re.exec(this._html)) !== null) {
          const attrs = {};
          const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
          let am;
          while ((am = attrRe.exec(m[1])) !== null) attrs[am[1]] = am[2];
          const dot = makeEl('');
          dot.attrs = attrs;
          dot.dataset.i = attrs['data-i'];
          if ((attrs.class || '').split(/\s+/).includes('active')) dot.classList._set.add('active');
          dot.getAttribute = k => dot.attrs[k] ?? null;
          dot.setAttribute = (k, val) => { dot.attrs[k] = String(val); };
          dot.closest = sel => (sel === '.rec-dot' ? dot : null);
          children.push(dot);
        }
      },
      get innerHTML() { return this._html; },
      querySelectorAll: sel => (sel === '.rec-dot' ? children : []),
      addEventListener(type, fn) {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of (listeners[type] || [])) fn(evt);
      },
    };
  }

  const recGrid = makeEl('recGrid');
  const recDots = makeEl('recDots');
  const recPrev = makeEl('recPrev');
  const recNext = makeEl('recNext');
  const recSection = makeEl('recSection');
  const els = { recGrid, recDots, recPrev, recNext, recSection };

  const mqObj = {
    get matches() { return reduced; },
    addEventListener(type, fn) { if (type === 'change') mqListeners.push(fn); },
    addListener(fn) { mqListeners.push(fn); },
  };

  const ctx = {
    data: {
      cv: {
        recommendations: [
          { id: '1', name: 'Alice', role: 'CTO', intro: 'Godt arbejde' },
          { id: '2', name: 'Bob', role: 'CEO', intro: 'Stærk profil' },
          { id: '3', name: 'Clara', role: 'PM', intro: 'Hurtig levering' },
        ],
      },
    },
    esc: v => String(v ?? ''),
    document: { getElementById: id => els[id] || null },
    window: {
      matchMedia: q => (q === '(prefers-reduced-motion: reduce)' ? mqObj : { matches: false }),
    },
    setTimeout: fn => { fn(); return 0; },
    setInterval: (fn, ms) => {
      const handle = { id: nextId++, fn, ms, cleared: false };
      intervals.push(handle);
      return handle.id;
    },
    clearInterval: id => {
      const h = intervals.find(x => x.id === id);
      if (h) h.cleared = true;
    },
  };

  vm.runInNewContext(`(function(){ ${block} })();`, ctx);

  return {
    recGrid,
    recDots,
    recPrev,
    recNext,
    intervals,
    activeIntervals: () => intervals.filter(h => !h.cleared),
    setReducedMotion(val) {
      reduced = val;
      for (const fn of mqListeners) fn({ matches: val });
    },
  };
}

check('index.html: .rec-dot renderes som <button type="button"> med aria-label="Vis anbefaling X" og opdaterer aria-current', () => {
  const rt = runCarouselRuntime(false);
  const dots = rt.recDots.querySelectorAll('.rec-dot');
  assert.strictEqual(dots.length, 3, 'skal rendere 3 dot-knapper');
  assert.strictEqual(dots[0].getAttribute('type'), 'button');
  assert.strictEqual(dots[0].getAttribute('aria-label'), 'Vis anbefaling 1');
  assert.strictEqual(dots[1].getAttribute('aria-label'), 'Vis anbefaling 2');
  assert.strictEqual(dots[2].getAttribute('aria-label'), 'Vis anbefaling 3');
  assert.strictEqual(dots[0].getAttribute('aria-current'), 'true');
  assert.strictEqual(dots[1].getAttribute('aria-current'), 'false');

  // Klik på dot 2 opdaterer active og aria-current
  rt.recDots.dispatch('click', { target: dots[1] });
  assert.strictEqual(dots[0].getAttribute('aria-current'), 'false');
  assert.strictEqual(dots[1].getAttribute('aria-current'), 'true');
  assert.strictEqual(dots[1].classList.contains('active'), true);
});

check('index.html: karrusel-autorotation starter ikke når prefers-reduced-motion: reduce er aktiv (heller ikke efter mouseleave/klik)', () => {
  const rt = runCarouselRuntime(true);
  assert.strictEqual(rt.intervals.length, 0, 'setInterval må ikke kaldes ved reduced motion');

  rt.recGrid.dispatch('mouseleave');
  assert.strictEqual(rt.activeIntervals().length, 0, 'mouseleave må ikke starte setInterval ved reduced motion');

  rt.recNext.dispatch('click');
  assert.strictEqual(rt.activeIntervals().length, 0, 'klik på næste må ikke starte setInterval ved reduced motion');
});

check('index.html: live ændring af prefers-reduced-motion stopper og genstarter autorotation', () => {
  const rt = runCarouselRuntime(false);
  assert.strictEqual(rt.activeIntervals().length, 1, 'autorotation skal køre som standard');

  rt.setReducedMotion(true);
  assert.strictEqual(rt.activeIntervals().length, 0, 'autorotation skal stoppe når reduced motion aktiveres');

  rt.setReducedMotion(false);
  assert.strictEqual(rt.activeIntervals().length, 1, 'autorotation skal starte igen når reduced motion slås fra');
});

/* ---- 3. Ikon-knapper & sociale links ---- */
check('main.js: updateThemeIcon() sætter dynamisk aria-label ("Skift til lyst tema" / "Skift til mørkt tema")', () => {
  const start = mainJs.indexOf('function updateThemeIcon()');
  const end = mainJs.indexOf('/* ---- ACTIVE NAV ---- */');
  assert.ok(start >= 0 && end > start, 'updateThemeIcon ikke fundet');
  const fnSrc = mainJs.slice(start, end);

  let theme = 'dark';
  const btn = {
    attrs: {},
    textContent: '',
    title: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
  };
  const ctx = {
    document: {
      documentElement: { getAttribute: k => (k === 'data-theme' ? theme : null) },
      querySelectorAll: sel => (sel === '.theme-switch' ? [btn] : []),
    },
  };
  vm.runInNewContext(fnSrc + '\nupdateThemeIcon();', ctx);
  assert.strictEqual(btn.getAttribute('aria-label'), 'Skift til lyst tema');

  theme = 'light';
  ctx.updateThemeIcon();
  assert.strictEqual(btn.getAttribute('aria-label'), 'Skift til mørkt tema');
});

check('main.js: .modal-close har aria-label="Luk kontaktvindue" og dekorativt × har aria-hidden="true"', () => {
  const m = mainJs.match(/<button[^>]*class="modal-close"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(m, '.modal-close-knap ikke fundet i js/main.js');
  assert.match(m[0], /aria-label="Luk kontaktvindue"/);
  assert.match(m[1], /aria-hidden="true"/);
});

check('main.js: alle .social-icon-links har beskrivende aria-label og svg har aria-hidden="true"', () => {
  const footerStart = mainJs.indexOf('const footerHtml = `');
  const footerEnd = mainJs.indexOf('const contactHtml = `');
  assert.ok(footerStart >= 0 && footerEnd > footerStart);
  const footerSrc = mainJs.slice(footerStart, footerEnd);

  const links = [...footerSrc.matchAll(/<a\b([^>]*class="social-icon"[^>]*)>([\s\S]*?)<\/a>/g)];
  assert.strictEqual(links.length, 3, 'forventede 3 .social-icon-links i footerHtml');

  for (const [, attrs, inner] of links) {
    const labelMatch = attrs.match(/aria-label="([^"]+)"/);
    assert.ok(labelMatch && labelMatch[1].trim().length >= 5, `mangler beskrivende aria-label på: ${attrs}`);
    assert.match(inner, /<svg\b[^>]*aria-hidden="true"/, `svg i ${labelMatch?.[1]} mangler aria-hidden="true"`);
  }
});

if (fails) {
  console.log(`\n${fails} test(s) fejlede`);
  process.exit(1);
}
console.log('\nAlle tests bestået');
