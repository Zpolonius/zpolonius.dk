/**
 * tests/bento_error_empty_states_test.mjs — Issue #52:
 * Fejlhåndtering i initGlobalBento() og tom-/fejl-tilstand i forside-sektioner.
 * Kør: node tests/bento_error_empty_states_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);

const mainJs = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
const cardHandJs = fs.readFileSync(path.join(root, 'js', 'card-hand.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

let fails = 0;
const unhandled = [];
process.on('unhandledRejection', err => unhandled.push(err));

async function check(name, fn) {
  try {
    await fn();
    console.log('PASS ' + name);
  } catch (e) {
    console.log('FAIL ' + name + ' — ' + (e && e.message ? e.message.split('\n')[0] : String(e)));
    fails++;
  }
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function stripTags(html) {
  return String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function createFakeEl(id = '', initialAttrs = {}) {
  const attrs = new Map(Object.entries(initialAttrs));
  const classes = new Set();
  const children = [];
  let _innerHTML = '';
  let _textContent = '';

  return {
    id,
    className: '',
    dataset: {},
    style: {
      setProperty() {},
      removeProperty() {},
    },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: c => classes.has(c),
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    hasAttribute(k) { return attrs.has(k); },
    get innerHTML() { return _innerHTML; },
    set innerHTML(v) {
      _innerHTML = String(v ?? '');
      _textContent = stripTags(_innerHTML);
    },
    get textContent() { return _textContent; },
    set textContent(v) {
      _textContent = String(v ?? '');
      _innerHTML = escapeHtml(_textContent);
    },
    get innerText() { return _textContent; },
    prepend(node) { children.unshift(node); },
    appendChild(node) { children.push(node); },
    querySelector(sel) {
      if (sel === '.error-state') return children.find(c => c.className === 'error-state') || null;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    _children: children,
  };
}

function extractIndexScript() {
  const marker = '<script src="js/main.js?v=1.5.7"></script>';
  const idx = indexHtml.indexOf(marker);
  assert.ok(idx >= 0, 'main.js script-tag findes i index.html');
  const startTag = '<script>';
  const s = indexHtml.indexOf(startTag, idx);
  const e = indexHtml.indexOf('</script>', s);
  assert.ok(s >= 0 && e > s, 'inline script i index.html findes');
  return indexHtml.slice(s + startTag.length, e);
}

function createSandbox(fetchImpl) {
  const elements = new Map([
    ['bentoGrid', createFakeEl('bentoGrid', { 'aria-busy': 'true' })],
    ['featuredProjects', createFakeEl('featuredProjects', { 'aria-busy': 'true' })],
    ['blogSection', createFakeEl('blogSection')],
    ['blogGrid', createFakeEl('blogGrid', { 'aria-busy': 'true' })],
    ['featuredExperience', createFakeEl('featuredExperience', { 'aria-busy': 'true' })],
    ['eduSection', createFakeEl('eduSection')],
    ['featuredEducation', createFakeEl('featuredEducation')],
    ['volSection', createFakeEl('volSection')],
    ['featuredVolunteer', createFakeEl('featuredVolunteer')],
    ['recSection', createFakeEl('recSection')],
    ['recGrid', createFakeEl('recGrid')],
    ['recDots', createFakeEl('recDots')],
    ['heroName', createFakeEl('heroName')],
  ]);
  const mainEl = createFakeEl('main');
  const rolePill = createFakeEl('rolePill');
  const pitch = createFakeEl('pitch');
  const heroFigure = createFakeEl('heroFigure', { src: 'assets/figure.webp' });

  const doc = {
    body: createFakeEl('body'),
    createElement: tag => createFakeEl(tag),
    getElementById: id => elements.get(id) || null,
    querySelector: sel => {
      if (sel === 'main') return mainEl;
      if (sel === '.hero-roles') return rolePill;
      if (sel === '.hero-pitch') return pitch;
      if (sel === '.hero-figure') return heroFigure;
      return null;
    },
    querySelectorAll: () => [],
    addEventListener: () => {},
  };

  const win = {
    location: { pathname: '/' },
    matchMedia: () => ({ matches: true, addEventListener: () => {} }),
    contentData: null,
  };

  const ctx = {
    window: win,
    document: doc,
    location: win.location,
    fetch: fetchImpl,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    performance: { now: () => 0 },
    requestAnimationFrame: fn => fn(),
    setTimeout: (fn) => { return 0; },
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    URL,
    Promise,
  };
  win.window = win;
  win.document = doc;
  win.fetch = fetchImpl;

  vm.createContext(ctx);
  vm.runInContext(cardHandJs, ctx);
  vm.runInContext(mainJs, ctx);
  // Kopiér window-egenskaber til top-level scope som i en browser
  for (const k of Object.keys(win)) {
    if (!(k in ctx)) ctx[k] = win[k];
  }
  ctx.renderCardHand = win.renderCardHand;
  ctx.loadContentData = win.loadContentData;
  ctx.initGlobalBento = win.initGlobalBento;
  ctx.initTypewriter = win.initTypewriter;
  ctx.initScrollReveal = win.initScrollReveal;
  ctx.getReadingTime = win.getReadingTime;
  ctx.renderBentoSection = win.renderBentoSection;

  return { ctx, win, doc, elements, mainEl };
}

const NORMAL_DATA = {
  site: { name: 'Zacharias Polonius' },
  hero: {
    name: 'Zacharias Polonius',
    role: 'Checkout Arkitekt | AI Entusiast',
    intro: 'Jeg taler både API og EBITDA.',
    status: 'Klar',
    cover: 'assets/figure.webp',
  },
  bento: [
    { label: 'Profil', value: 'Mellem kode og krone', sub: 'Brobyggeren', desc: 'Beskrivelse 1', accent: 'blue', featured: true },
    { label: 'Tilgang', value: 'Ærlig sparring', sub: 'Direkte', desc: 'Beskrivelse 2', accent: 'green', featured: false },
  ],
  projects: [
    { id: 'case-1', title: 'Checkout Case', category: 'checkout', desc: '<p>Flere konverteringer i checkout.</p>', visible: true },
  ],
  articles: [
    { id: 'art-1', title: 'Hurtig levering', tag: 'Indsigt', excerpt: 'Kort uddrag', body: '<p>Tekst</p>', visible: true },
  ],
  cv: {
    jobs: [
      { id: 'job-1', period: '2024 - Nu', role: 'Technical Account Manager', company: 'Bring', desc: 'Hjælper webshops.', visible: true },
    ],
    education: [],
    recommendations: [],
  },
};

const EMPTY_DATA = {
  site: { name: 'Zacharias Polonius' },
  hero: { name: 'Zacharias Polonius', role: 'Checkout Arkitekt', intro: 'Intro', status: 'Klar' },
  bento: [],
  projects: [],
  articles: [],
  experience: [],
  cv: { jobs: [], education: [], recommendations: [] },
};

const flushPromises = () => new Promise(r => setTimeout(r, 20));

// ---- 1. Statiske krav ----
await check('index.html beholder style.css?v=1.5.5 og main.js?v=1.5.7', () => {
  assert.match(indexHtml, /css\/style\.css\?v=1\.5\.5/);
  assert.match(indexHtml, /js\/main\.js\?v=1\.5\.7/);
});

await check('initGlobalBento() i js/main.js genbruger loadContentData() i stedet for duplikeret fetch', () => {
  const start = mainJs.indexOf('window.initGlobalBento');
  assert.ok(start >= 0, 'initGlobalBento findes ikke');
  const end = mainJs.indexOf('/* ---- TYPEWRITER', start);
  const body = mainJs.slice(start, end > start ? end : start + 800);
  assert.match(body, /loadContentData\s*\(/, 'initGlobalBento skal kalde loadContentData()');
  assert.doesNotMatch(body, /fetch\s*\(\s*['"]api\/content\.php/, 'initGlobalBento må ikke duplikere fetch("api/content.php...")');
});

// ---- 2. initGlobalBento() tests ----
await check('initGlobalBento: normal data renderer bento-kort og fjerner aria-busy="true"', async () => {
  let fetchCalls = 0;
  const { ctx, elements } = createSandbox(async () => {
    fetchCalls++;
    return { ok: true, status: 200, json: async () => NORMAL_DATA };
  });
  await ctx.initGlobalBento();
  const bGrid = elements.get('bentoGrid');
  assert.strictEqual(fetchCalls, 1, 'skal hente data én gang via loadContentData');
  assert.strictEqual(bGrid.getAttribute('aria-busy'), null, 'aria-busy skal fjernes');
  assert.match(bGrid.innerHTML, /Mellem kode og krone/);
  assert.match(bGrid.innerHTML, /hand-card/);
});

await check('initGlobalBento: tomt dataset (bento: []) fjerner aria-busy og viser læsbar fallback', async () => {
  const { ctx, elements } = createSandbox(async () => ({
    ok: true, status: 200, json: async () => EMPTY_DATA,
  }));
  await ctx.initGlobalBento();
  const bGrid = elements.get('bentoGrid');
  assert.strictEqual(bGrid.getAttribute('aria-busy'), null, 'aria-busy må ikke sidde fast ved tom bento');
  const text = stripTags(bGrid.innerHTML);
  assert.ok(text.length >= 10, 'skal vise en læsbar tom-tilstandsbesked, fik: ' + JSON.stringify(text));
  assert.doesNotMatch(text, /undefined|null/i);
});

await check('initGlobalBento: netværksfejl (rejected fetch) fjerner aria-busy og viser læsbar fejlbesked uden uncaught rejection', async () => {
  const { ctx, elements } = createSandbox(async (url) => {
    if (String(url).includes('api/content.php') || String(url).includes('data/content.json')) {
      throw new Error('Network error');
    }
    throw new Error('Unexpected URL: ' + url);
  });
  await ctx.initGlobalBento();
  await flushPromises();
  const bGrid = elements.get('bentoGrid');
  assert.strictEqual(bGrid.getAttribute('aria-busy'), null, 'aria-busy må ikke sidde fast ved netværksfejl');
  const text = stripTags(bGrid.innerHTML);
  assert.ok(text.length >= 10, 'skal vise en læsbar fejlbesked i #bentoGrid, fik: ' + JSON.stringify(text));
});

await check('initGlobalBento: HTTP 500 fejl fjerner aria-busy og viser læsbar fejlbesked', async () => {
  const { ctx, elements } = createSandbox(async () => ({
    ok: false, status: 500, json: async () => ({}),
  }));
  await ctx.initGlobalBento();
  await flushPromises();
  const bGrid = elements.get('bentoGrid');
  assert.strictEqual(bGrid.getAttribute('aria-busy'), null, 'aria-busy må ikke sidde fast ved HTTP-fejl');
  const text = stripTags(bGrid.innerHTML);
  assert.ok(text.length >= 10, 'skal vise en læsbar fejlbesked i #bentoGrid ved HTTP 500');
});

// ---- 3. index.html forside-sektioner ----
const indexScript = extractIndexScript();

await check('index.html: normal data renderer #bentoGrid, #featuredProjects, #blogGrid, #featuredExperience og rydder aria-busy', async () => {
  const { ctx, elements } = createSandbox(async () => ({
    ok: true, status: 200, json: async () => NORMAL_DATA,
  }));
  vm.runInContext(indexScript, ctx);
  await flushPromises();

  for (const id of ['bentoGrid', 'featuredProjects', 'blogGrid', 'featuredExperience']) {
    const el = elements.get(id);
    assert.strictEqual(el.getAttribute('aria-busy'), null, `${id} må ikke have aria-busy="true" efter indlæsning`);
  }
  assert.match(elements.get('bentoGrid').innerHTML, /Mellem kode og krone/);
  assert.match(elements.get('featuredProjects').innerHTML, /Checkout Case/);
  assert.match(elements.get('blogGrid').innerHTML, /Hurtig levering/);
  assert.match(elements.get('featuredExperience').innerHTML, /Technical Account Manager/);
});

await check('index.html: tomt dataset viser læsbare tom-tilstande i alle 4 sektioner og rydder aria-busy', async () => {
  const { ctx, elements } = createSandbox(async () => ({
    ok: true, status: 200, json: async () => EMPTY_DATA,
  }));
  vm.runInContext(indexScript, ctx);
  await flushPromises();

  assert.notStrictEqual(elements.get('blogSection').style.display, 'none', '#blogSection må ikke skjule #blogGrid-fallback');
  for (const id of ['bentoGrid', 'featuredProjects', 'blogGrid', 'featuredExperience']) {
    const el = elements.get(id);
    assert.strictEqual(el.getAttribute('aria-busy'), null, `${id} må ikke have aria-busy="true" ved tomt dataset`);
    const text = stripTags(el.innerHTML);
    assert.ok(text.length >= 10, `${id} skal vise læsbar tom-tilstandsbesked, fik: ${JSON.stringify(text)}`);
    assert.doesNotMatch(text, /undefined|null/i);
  }
});

await check('index.html: fejlet fetch (network rejection + HTTP 500) viser fejl-fallback i alle 4 sektioner og rydder aria-busy', async () => {
  for (const mode of ['reject', 'http500']) {
    const { ctx, elements } = createSandbox(async (url) => {
      if (String(url).includes('api/content.php') || String(url).includes('data/content.json')) {
        if (mode === 'reject') throw new Error('Failed to fetch');
        return { ok: false, status: 500, json: async () => ({}) };
      }
      throw new Error('Unexpected URL: ' + url);
    });
    vm.runInContext(indexScript, ctx);
    await flushPromises();

    for (const id of ['bentoGrid', 'featuredProjects', 'blogGrid', 'featuredExperience']) {
      const el = elements.get(id);
      assert.strictEqual(el.getAttribute('aria-busy'), null, `${id} (${mode}) må ikke have aria-busy="true"`);
      const text = stripTags(el.innerHTML);
      assert.ok(text.length >= 10, `${id} (${mode}) skal vise læsbar fejlbesked, fik: ${JSON.stringify(text)}`);
      assert.doesNotMatch(text, /undefined|null/i);
    }
  }
});

await check('ingen uncaught promise rejections under alle tests', async () => {
  await flushPromises();
  assert.strictEqual(unhandled.length, 0, 'uventede unhandledRejections: ' + unhandled.map(e => e?.message || e).join('; '));
});

console.log(fails ? `\n${fails} test(s) fejlede` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
