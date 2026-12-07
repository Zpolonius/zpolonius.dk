/**
 * tests/vibe_agent_startup_test.mjs — Kør js/vibe.js i et kontrolleret DOM/clock-miljø
 * Tester:
 *  - Agent-opstart flow (prompt, respons, 3 tool calls, ✓ Færdig, hjørne-badge, <= 4000ms)
 *  - Kun én gang pr. session via sessionStorage (samt fejlfri fallback hvis sessionStorage kaster)
 *  - Replay via hjørne-badget ("bygget af AI · se igen")
 *  - Alle 4 skip-metoder: Spring over-knap, Escape, klik uden for vinduet, scroll/wheel/touchmove + fokus på #vibeTitle
 *  - Præferencer + live-ændringer: prefers-reduced-motion, prefers-reduced-data, data-save-data, navigator.connection.saveData
 *  - Viewport-aktiverede scene-animationer (Part B)
 *
 * Kør: node tests/vibe_agent_startup_test.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const vibeJsSrc = fs.readFileSync(path.join(root, 'js/vibe.js'), 'utf8');

let fails = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) fails++;
}

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach(c => set.add(c)),
    remove: (...cls) => cls.forEach(c => set.delete(c)),
    toggle: (c, force) => {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return !!force;
    },
    contains: c => set.has(c),
    toString: () => [...set].join(' '),
  };
}

function createEventTarget() {
  const map = new Map();
  return {
    addEventListener(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const s = map.get(type);
      if (s) s.delete(fn);
    },
    dispatchEvent(evt) {
      if (!evt.target) evt.target = this;
      if (!evt.preventDefault) evt.preventDefault = () => {};
      if (!evt.stopPropagation) evt.stopPropagation = () => {};
      const s = map.get(evt.type);
      if (s) [...s].forEach(fn => fn.call(this, evt));
      if (this.parentNode && typeof this.parentNode.dispatchEvent === 'function') {
        this.parentNode.dispatchEvent(evt);
      }
      return true;
    },
  };
}

function createEnv(opts = {}) {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const rafQueue = new Map();
  const eventsFired = [];
  const scrollCalls = [];
  let activeElement = null;
  const observers = [];

  function makeEl(tag, id = '', cls = [], dataset = {}, extra = {}) {
    const target = createEventTarget();
    const classList = createClassList(cls);
    const attrs = new Map();
    let _text = extra.textContent || '';
    let _html = '';
    const el = {
      ...target,
      tagName: tag.toUpperCase(),
      id,
      classList,
      get className() { return classList.toString(); },
      set className(v) {
        classList.toString().split(' ').filter(Boolean).forEach(c => classList.remove(c));
        String(v).split(/\s+/).filter(Boolean).forEach(c => classList.add(c));
      },
      dataset: { ...dataset },
      style: { setProperty: () => {} },
      children: [],
      hidden: Boolean(extra.hidden),
      tabIndex: extra.tabIndex ?? 0,
      offsetWidth: extra.offsetWidth ?? 200,
      offsetHeight: extra.offsetHeight ?? 280,
      clientWidth: extra.clientWidth ?? 1000,
      clientHeight: extra.clientHeight ?? 700,
      scrollWidth: extra.scrollWidth ?? 1800,
      offsetLeft: extra.offsetLeft ?? 0,
      offsetTop: extra.offsetTop ?? 0,
      _rect: extra.rect || { top: 0, bottom: 700, left: 0, right: 1000, width: 1000, height: 700 },
      getBoundingClientRect() { return { ...this._rect }; },
      ...(tag.toLowerCase() === 'path' ? { getTotalLength: () => extra.totalLength ?? 200 } : {}),
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'hidden') this.hidden = true;
        if (k === 'tabindex') this.tabIndex = Number(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') this.hidden = false;
        if (k === 'tabindex') this.tabIndex = 0;
      },
      hasAttribute(k) { return attrs.has(k); },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      focus() { activeElement = this; },
      closest(sel) {
        if (sel === '#' + this.id) return this;
        if (sel.startsWith('.') && this.classList.contains(sel.slice(1))) return this;
        return this.parentNode && this.parentNode.closest ? this.parentNode.closest(sel) : null;
      },
      get textContent() {
        return this.children.length ? this.children.map(c => c.textContent).join('\n') : _text;
      },
      set textContent(v) {
        this.children = [];
        _text = String(v);
      },
      get innerHTML() { return _html; },
      set innerHTML(v) {
        _html = String(v);
        if (_html === '') this.children = [];
        _text = _html.replace(/<[^>]+>/g, '');
      },
      querySelector(sel) { return queryOne(this, sel); },
      querySelectorAll(sel) { return queryAll(this, sel); },
    };
    return el;
  }

  // Build minimal vibe DOM matching vibe.php
  const htmlEl = makeEl('html', '', opts.htmlClasses ?? ['vibe-motion'], { saveData: opts.htmlSaveData ?? '0' });
  const mainEl = makeEl('main', 'vibe', [], {
    ghStale: '0',
    ghEmpty: '0',
    saveData: opts.mainSaveData ?? '0',
  });
  const vibeTitle = makeEl('h1', 'vibeTitle', [], {}, { tabIndex: -1, textContent: 'Jeg bygger med AI.' });
  const vibeLead = makeEl('p', '', ['v-lead']);
  const sBuild = makeEl('section', 's-build', ['v-tall'], {}, { rect: { top: 0, bottom: 750, width: 1200, height: 750 } });
  const buildStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const vTerm = makeEl('div', 'vTerm', ['v-term-body']);
  const span1 = makeEl('span', '', ['p'], {}, { textContent: '❯ byg min forside' });
  const span2 = makeEl('span', '', ['ok'], {}, { textContent: '✓ 0 fejl' });
  vTerm.appendChild(span1);
  vTerm.appendChild(span2);
  const vBrowser = makeEl('div', 'vBrowser', ['v-browser']);
  const blk1 = makeEl('div', '', ['v-blk'], { at: '1' });
  buildStick.appendChild(vibeTitle);
  buildStick.appendChild(vibeLead);
  buildStick.appendChild(vTerm);
  buildStick.appendChild(vBrowser);
  buildStick.appendChild(blk1);
  sBuild.appendChild(buildStick);

  const sStats = makeEl('section', 's-stats', ['v-tall'], {}, { rect: { top: 1200, bottom: 1950, width: 1200, height: 750 } });
  const statsStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const odoEl = makeEl('div', '', ['v-odo-n'], { to: '42' });
  const odoCols = [];
  Object.defineProperty(odoEl, 'innerHTML', {
    get() { return ''; },
    set(v) {
      odoEl.children = [];
      odoCols.length = 0;
      const matches = String(v).match(/class="v-odo-col"/g) || [];
      matches.forEach(() => {
        const colWrap = makeEl('span', '', ['v-odo-col']);
        const innerSpan = makeEl('span');
        colWrap.appendChild(innerSpan);
        odoEl.appendChild(colWrap);
        odoCols.push(innerSpan);
      });
    },
  });
  const vHeat = makeEl('div', 'vHeat', ['v-heat']);
  for (let i = 0; i < 10; i++) {
    vHeat.appendChild(makeEl('i', '', ['on'], { n: String((i % 3) + 1) }));
  }
  const vHeatN = makeEl('span', 'vHeatN', [], { final: '20' }, { textContent: '20' });
  statsStick.appendChild(odoEl);
  statsStick.appendChild(vHeat);
  statsStick.appendChild(vHeatN);
  sStats.appendChild(statsStick);

  const sGit = makeEl('section', 's-git', [], {}, { rect: { top: 1800, bottom: 3000, width: 1200, height: 1200 } });
  const vGit = makeEl('div', 'vGit', ['v-git']);
  const vGitSvg = makeEl('svg');
  const vHead = makeEl('span', 'vHead', ['v-head']);
  const vCommits = makeEl('ol', 'vCommits');
  const gitMsgs = [];
  const gitCommits = [
    { lane: '0', msg: 'Første commit til forsiden', top: 0 },
    { lane: '1', msg: 'Tilføj mørkt tema og tokens', top: 90 },
    { lane: '0', msg: 'Optimer billeder og cache', top: 180 },
  ].map(c => {
    const li = makeEl('li', '', ['v-commit'], { lane: c.lane }, { offsetTop: c.top, offsetHeight: 60 });
    const msgEl = makeEl('span', '', ['msg'], {}, { textContent: c.msg, offsetHeight: 24 });
    li.appendChild(msgEl);
    vCommits.appendChild(li);
    gitMsgs.push(msgEl);
    return li;
  });
  vGit.appendChild(vGitSvg);
  vGit.appendChild(vHead);
  vGit.appendChild(vCommits);
  sGit.appendChild(vGit);

  const sSkills = makeEl('section', 's-skills', ['v-tall'], {}, { rect: { top: 2400, bottom: 3150, width: 1200, height: 750 } });
  const skillsStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const vTable = makeEl('ul', 'vTable', ['v-table']);
  const sk = makeEl('li', '', ['v-sk']);
  const skIn = makeEl('div', '', ['v-sk-in']);
  const skBarWrap = makeEl('div', '', ['v-bar']);
  const skBarI = makeEl('i');
  skBarWrap.appendChild(skBarI);
  const skFront = makeEl('div', '', ['v-face', 'v-front']);
  const skLink = makeEl('a', '', ['n'], {}, { tabIndex: 0 });
  const skState = makeEl('span', '', ['v-state', 'done']);
  skFront.appendChild(skLink);
  skFront.appendChild(skBarWrap);
  skFront.appendChild(skState);
  sk.appendChild(skIn);
  sk.appendChild(skFront);
  vTable.appendChild(sk);
  skillsStick.appendChild(vTable);
  sSkills.appendChild(skillsStick);

  const sProj = makeEl('section', 's-proj', ['v-tall'], {}, { rect: { top: 3600, bottom: 4350, width: 1200, height: 750 } });
  const projStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const vTrack = makeEl('div', 'vTrack', ['v-track'], {}, { tabIndex: 0 });
  const card = makeEl('article', '', ['v-pc']);
  const shot = makeEl('img', '', ['v-shot']);
  card.appendChild(shot);
  vTrack.appendChild(card);
  projStick.appendChild(vTrack);
  sProj.appendChild(projStick);

  const sFinal = makeEl('section', 's-final', ['v-tall'], {}, { rect: { top: 4800, bottom: 5550, width: 1200, height: 750 } });
  const finalStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const vFinal = makeEl('div', 'vFinal', ['v-final'], { tiles: '40' });
  const vEnd = makeEl('div', 'vEnd', ['v-end']);
  const vibeCta = makeEl('button', '', ['vibe-cta']);
  vEnd.appendChild(vibeCta);
  finalStick.appendChild(vFinal);
  finalStick.appendChild(vEnd);
  sFinal.appendChild(finalStick);

  const vibeBoot = makeEl('div', 'vibeBoot', ['v-boot'], {}, { hidden: true });
  const vibeBootBackdrop = makeEl('div', '', ['v-boot-backdrop']);
  const vibeBootShell = makeEl('div', '', ['v-boot-shell']);
  const vibeBootWin = makeEl('div', 'vibeBootWin', ['v-boot-win']);
  const vibeBootLog = makeEl('div', 'vibeBootLog', ['v-boot-body']);
  const vibeBootSkip = makeEl('button', 'vibeBootSkip', ['v-boot-skip'], {}, { textContent: 'Spring over' });
  vibeBootWin.appendChild(vibeBootLog);
  vibeBootShell.appendChild(vibeBootWin);
  vibeBootShell.appendChild(vibeBootSkip);
  vibeBoot.appendChild(vibeBootBackdrop);
  vibeBoot.appendChild(vibeBootShell);

  const vibeReplayBadge = makeEl('button', 'vibeReplayBadge', ['v-agent-badge'], {}, { hidden: true, textContent: 'bygget af AI · se igen' });

  mainEl.appendChild(sBuild);
  mainEl.appendChild(sStats);
  mainEl.appendChild(sGit);
  mainEl.appendChild(sSkills);
  mainEl.appendChild(sProj);
  mainEl.appendChild(sFinal);

  const bodyEl = makeEl('body');
  bodyEl.appendChild(mainEl);
  bodyEl.appendChild(vibeBoot);
  bodyEl.appendChild(vibeReplayBadge);
  htmlEl.appendChild(bodyEl);

  const allById = {
    vibe: mainEl, vibeTitle, vTerm, vBrowser, vHeat, vHeatN, vGit, vHead, vCommits, vTable, vTrack, vFinal, vEnd,
    's-build': sBuild, 's-stats': sStats, 's-git': sGit, 's-skills': sSkills, 's-proj': sProj, 's-final': sFinal,
    vibeBoot, vibeBootWin, vibeBootLog, vibeBootSkip, vibeReplayBadge,
  };

  function flatten(node) {
    const out = [node];
    for (const c of node.children || []) out.push(...flatten(c));
    return out;
  }

  function matches(el, sel) {
    sel = sel.trim();
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    if (sel.startsWith('.')) {
      const parts = sel.split(' ');
      if (parts.length === 1) return el.classList.contains(sel.slice(1));
    }
    if (sel === '.v-odo-col > span') return el.tagName === 'SPAN' && el.parentNode?.classList?.contains('v-odo-col');
    if (sel === '.v-bar i') return el.tagName === 'I' && el.parentNode?.classList?.contains('v-bar');
    if (sel === '.v-front a.n') return el.tagName === 'A' && el.classList.contains('n') && el.parentNode?.classList?.contains('v-front');
    if (sel === '.v-ui, .v-shot') return el.classList.contains('v-ui') || el.classList.contains('v-shot');
    if (sel === 'span') return el.tagName === 'SPAN';
    if (sel === 'svg') return el.tagName === 'SVG';
    return false;
  }

  function queryAll(rootNode, sel) {
    if (sel.includes(',')) {
      const parts = sel.split(',').map(s => s.trim());
      return flatten(rootNode).filter(n => n !== rootNode && parts.some(p => matches(n, p)));
    }
    if (sel.startsWith('#') && !sel.includes(' ')) {
      const hit = allById[sel.slice(1)];
      return hit ? [hit] : [];
    }
    return flatten(rootNode).filter(n => n !== rootNode && matches(n, sel));
  }

  function queryOne(rootNode, sel) {
    if (sel.startsWith('#') && !sel.includes(' ')) return allById[sel.slice(1)] || null;
    return queryAll(rootNode, sel)[0] || null;
  }

  const mqState = {
    '(prefers-reduced-motion: reduce)': Boolean(opts.reducedMotion),
    '(prefers-reduced-data: reduce)': Boolean(opts.reducedData),
  };
  const mqObjects = new Map();
  function matchMedia(query) {
    if (!mqObjects.has(query)) {
      const et = createEventTarget();
      mqObjects.set(query, {
        media: query,
        get matches() { return Boolean(mqState[query]); },
        ...et,
      });
    }
    return mqObjects.get(query);
  }

  const connTarget = createEventTarget();
  const connection = opts.noConnection ? undefined : {
    ...connTarget,
    saveData: Boolean(opts.connSaveData),
  };

  const storageStore = new Map(Object.entries(opts.initialStorage || {}));
  const sessionStorage = opts.throwStorage ? {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); },
  } : {
    getItem: k => (storageStore.has(k) ? storageStore.get(k) : null),
    setItem: (k, v) => storageStore.set(k, String(v)),
    removeItem: k => storageStore.delete(k),
  };

  const winTarget = createEventTarget();
  const docTarget = createEventTarget();

  const document = {
    ...docTarget,
    documentElement: htmlEl,
    body: bodyEl,
    get activeElement() { return activeElement; },
    getElementById: id => allById[id] || null,
    querySelector: sel => queryOne(htmlEl, sel),
    querySelectorAll: sel => queryAll(htmlEl, sel),
    createElement: tag => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
    dispatchEvent(evt) {
      eventsFired.push(evt.type);
      return docTarget.dispatchEvent.call(this, evt);
    },
  };

  const windowObj = {
    ...winTarget,
    document,
    innerWidth: opts.innerWidth ?? 1280,
    innerHeight: opts.innerHeight ?? 800,
    scrollY: 0,
    matchMedia,
    sessionStorage,
    navigator: { connection },
    location: { reload: () => {} },
    performance: { now: () => now },
    Event: class Event { constructor(type) { this.type = type; } },
    getComputedStyle: el => ({ top: '71px', paddingLeft: '20px', getPropertyValue: () => '' }),
    scrollTo: arg => {
      const top = typeof arg === 'number' ? arg : arg && arg.top;
      const behavior = typeof arg === 'object' && arg ? arg.behavior : undefined;
      scrollCalls.push({ top, behavior, scrollBehaviorDuring: htmlEl.style.scrollBehavior });
      if (typeof top === 'number' && windowObj.scrollY !== top) {
        windowObj.scrollY = top;
        windowObj.dispatchEvent({ type: 'scroll' });
      }
    },
    setTimeout(fn, delay = 0) {
      const id = nextId++;
      timers.set(id, { fn, at: now + Math.max(0, delay) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) {
      const id = nextId++;
      rafQueue.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) { rafQueue.delete(id); },
    IntersectionObserver: class IntersectionObserver {
      constructor(cb, options) {
        this.cb = cb;
        this.options = options;
        this.targets = new Set();
        observers.push(this);
      }
      observe(el) { this.targets.add(el); }
      unobserve(el) { this.targets.delete(el); }
      disconnect() { this.targets.clear(); }
      trigger(el, isIntersecting = true, intersectionRatio = isIntersecting ? 0.5 : 0) {
        this.cb([{ target: el, isIntersecting, intersectionRatio }]);
      }
    },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
  };

  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.addEventListener = winTarget.addEventListener.bind(windowObj);
  windowObj.removeEventListener = winTarget.removeEventListener.bind(windowObj);
  windowObj.dispatchEvent = winTarget.dispatchEvent.bind(windowObj);

  function advanceBy(ms, stepMs = 50) {
    const target = now + ms;
    while (now < target) {
      now = Math.min(target, now + stepMs);
      for (const [id, t] of [...timers.entries()]) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
      const rafs = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, fn] of rafs) fn(now);
    }
  }

  function run() {
    const ctx = vm.createContext(windowObj);
    vm.runInContext(vibeJsSrc, ctx, { filename: 'js/vibe.js' });
  }

  return {
    window: windowObj,
    document,
    htmlEl,
    mainEl,
    vibeTitle,
    vibeBoot,
    vibeBootBackdrop,
    vibeBootWin,
    vibeBootLog,
    vibeBootSkip,
    vibeReplayBadge,
    sBuild, sStats, sGit, sSkills, sProj, sFinal,
    vGit, vGitSvg, vHead, gitCommits, gitMsgs,
    vTrack, vEnd, skLink, odoEl, odoCols, vHeat,
    sessionStorage,
    storageStore,
    mqState,
    mqObjects,
    connection,
    observers,
    eventsFired,
    scrollCalls,
    get activeElement() { return activeElement; },
    get now() { return now; },
    advanceBy,
    run,
  };
}

// 1. Første besøg: agent-opstart kører, afslutter <= 4000ms, sætter sessionStorage og viser hjørne-badge
{
  const env = createEnv();
  env.run();
  check(env.htmlEl.classList.contains('vibe-booting'), 'første besøg sætter html.vibe-booting');
  check(env.vibeBoot.hidden === false, 'første besøg åbner #vibeBoot');
  check(env.vibeReplayBadge.hidden === true, 'hjørne-badge er skjult under aktiv opstart');

  env.advanceBy(1200);
  const logMid = env.vibeBootLog.textContent;
  check(logMid.includes('byg min vibe-side') && logMid.includes('Jeg starter med overskriften'), 'prompt og agentsvar vises');

  env.advanceBy(2800); // total 4000ms
  const logEnd = env.vibeBootLog.textContent;
  check(logEnd.includes('Skriver overskrift') && logEnd.includes('Henter GitHub-data') && logEnd.includes('Tegner aktivitetskort') && logEnd.includes('✓ Færdig'), 'alle 3 tool calls og ✓ Færdig vises');
  check(!env.htmlEl.classList.contains('vibe-booting'), 'vibe-booting fjernes inden/ved 4000ms');
  check(env.vibeBoot.hidden === true, '#vibeBoot lukkes efter opstart (<= 4000ms)');
  check(env.vibeReplayBadge.hidden === false, 'hjørne-badget vises efter afsluttet opstart');
  check(env.storageStore.get('vibe-agent-booted') === '1', 'sessionStorage-flag gemmes efter opstart');
}

// 2. Genindlæsning / andet besøg i samme fane: springer opstart over
{
  const env = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  env.run();
  check(!env.htmlEl.classList.contains('vibe-booting'), 'andet besøg i samme session springer opstart over');
  check(env.vibeBoot.hidden === true, '#vibeBoot forbliver skjult ved genindlæsning');
  check(env.vibeReplayBadge.hidden === false, 'hjørne-badget vises direkte ved genindlæsning');
}

// 3. sessionStorage kaster fejl: opstart springes over uden fejl, hjørne-badget vises
{
  const env = createEnv({ throwStorage: true });
  env.run();
  check(!env.htmlEl.classList.contains('vibe-booting'), 'fejlende sessionStorage springer opstart over');
  check(env.vibeBoot.hidden === true, '#vibeBoot skjult når sessionStorage kaster');
  check(env.vibeReplayBadge.hidden === false, 'hjørne-badget vises når sessionStorage kaster');
}

// 4. Klik på hjørne-badget starter opstart igen
{
  const env = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  env.run();
  env.vibeReplayBadge.dispatchEvent({ type: 'click' });
  check(env.htmlEl.classList.contains('vibe-booting'), 'klik på hjørne-badget genstarter opstart');
  check(env.vibeBoot.hidden === false, '#vibeBoot vises ved replay');
  env.advanceBy(4000);
  check(!env.htmlEl.classList.contains('vibe-booting') && env.vibeReplayBadge.hidden === false, 'replay afslutter rent og viser hjørne-badge igen');
}

// 5. Alle 4 skip-metoder virker og flytter fokus til hovedindhold (#vibeTitle)
{
  // 5a: Spring over-knap
  const e1 = createEnv();
  e1.run();
  e1.advanceBy(300);
  e1.vibeBootSkip.dispatchEvent({ type: 'click' });
  check(!e1.htmlEl.classList.contains('vibe-booting') && e1.vibeBoot.hidden === true && e1.vibeReplayBadge.hidden === false, 'skip via Spring over-knap afslutter straks');
  check(e1.activeElement === e1.vibeTitle, 'skip via Spring over flytter fokus til #vibeTitle');

  // 5b: Escape
  const e2 = createEnv();
  e2.run();
  e2.advanceBy(300);
  e2.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
  check(!e2.htmlEl.classList.contains('vibe-booting') && e2.vibeBoot.hidden === true, 'skip via Escape afslutter straks');
  check(e2.activeElement === e2.vibeTitle, 'skip via Escape flytter fokus til #vibeTitle');

  // 5c: Klik uden for vinduet (backdrop)
  const e3 = createEnv();
  e3.run();
  e3.advanceBy(300);
  e3.vibeBootBackdrop.dispatchEvent({ type: 'click', target: e3.vibeBootBackdrop });
  check(!e3.htmlEl.classList.contains('vibe-booting') && e3.vibeBoot.hidden === true, 'skip via backdrop-klik afslutter straks');
  check(e3.activeElement === e3.vibeTitle, 'skip via backdrop-klik flytter fokus til #vibeTitle');

  // 5d: Scroll / wheel / touchmove
  for (const evtType of ['wheel', 'touchmove', 'scroll']) {
    const e4 = createEnv();
    e4.run();
    e4.advanceBy(300);
    e4.window.dispatchEvent({ type: evtType });
    check(!e4.htmlEl.classList.contains('vibe-booting') && e4.vibeBoot.hidden === true, `skip via ${evtType} afslutter straks`);
    check(e4.activeElement === e4.vibeTitle, `skip via ${evtType} flytter fokus til #vibeTitle`);
  }
}

// 6. Præferencer + live-ændringer + replay
{
  const eMotion = createEnv({ reducedMotion: true, htmlClasses: [] });
  eMotion.run();
  check(!eMotion.htmlEl.classList.contains('vibe-booting') && eMotion.vibeBoot.hidden === true && eMotion.vibeReplayBadge.hidden === false, 'prefers-reduced-motion: reduce springer opstart over og viser badge');
  check(eMotion.vibeReplayBadge.disabled === true && eMotion.vibeReplayBadge.tabIndex === -1 && eMotion.vibeReplayBadge.textContent.trim() === 'bygget af AI', 'prefers-reduced-motion: badge er statisk (ikke død knap)');

  const eData = createEnv({ reducedData: true });
  eData.run();
  check(!eData.htmlEl.classList.contains('vibe-booting') && eData.vibeBoot.hidden === true && eData.vibeReplayBadge.hidden === false, 'prefers-reduced-data: reduce springer opstart over');
  check(eData.vibeReplayBadge.disabled === false, 'prefers-reduced-data: hjørne-badge er aktiv til manuel replay');
  eData.vibeReplayBadge.dispatchEvent({ type: 'click' });
  check(eData.htmlEl.classList.contains('vibe-booting') && eData.vibeBoot.hidden === false, 'prefers-reduced-data: manuel replay via hjørne-badge virker');
  eData.advanceBy(4000);
  check(!eData.htmlEl.classList.contains('vibe-booting') && eData.vibeBoot.hidden === true, 'prefers-reduced-data: manuel replay afslutter rent');

  const eHeaderSave = createEnv({ mainSaveData: '1' });
  eHeaderSave.run();
  check(!eHeaderSave.htmlEl.classList.contains('vibe-booting') && eHeaderSave.vibeBoot.hidden === true, 'HTTP Save-Data header (data-save-data="1") springer opstart over');
  eHeaderSave.vibeReplayBadge.dispatchEvent({ type: 'click' });
  check(eHeaderSave.htmlEl.classList.contains('vibe-booting') && eHeaderSave.vibeBoot.hidden === false, 'Save-Data: manuel replay via hjørne-badge virker');

  const eConnSave = createEnv({ connSaveData: true });
  eConnSave.run();
  check(!eConnSave.htmlEl.classList.contains('vibe-booting') && eConnSave.vibeBoot.hidden === true, 'navigator.connection.saveData springer opstart over');

  // Live change mid-startup: reduced-motion
  const eLiveMotion = createEnv();
  eLiveMotion.run();
  eLiveMotion.advanceBy(400);
  check(eLiveMotion.htmlEl.classList.contains('vibe-booting'), 'live test: opstart aktiv før ændring');
  eLiveMotion.mqState['(prefers-reduced-motion: reduce)'] = true;
  eLiveMotion.mqObjects.get('(prefers-reduced-motion: reduce)').dispatchEvent({ type: 'change', matches: true });
  check(!eLiveMotion.htmlEl.classList.contains('vibe-booting') && eLiveMotion.vibeBoot.hidden === true, 'live prefers-reduced-motion afbryder opstart med det samme');

  // Live change mid-page (ikke i boot): unvisited scener + badge bliver synlige/statisk
  const eLiveMidPage = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  eLiveMidPage.run();
  check(eLiveMidPage.skLink.tabIndex === -1 && eLiveMidPage.vEnd.style.visibility === 'hidden', 'før live reduced-motion er ubesøgte scener endnu ikke færdige');
  eLiveMidPage.mqState['(prefers-reduced-motion: reduce)'] = true;
  eLiveMidPage.mqObjects.get('(prefers-reduced-motion: reduce)').dispatchEvent({ type: 'change', matches: true });
  check(eLiveMidPage.vEnd.style.visibility === 'visible' && eLiveMidPage.vEnd.style.opacity === 1, 'live reduced-motion gør #vEnd synlig');
  check(eLiveMidPage.vTrack.style.opacity === 1 && eLiveMidPage.skLink.tabIndex === 0, 'live reduced-motion gør #vTrack og #s-skills links synlige/aktiv');
  check(eLiveMidPage.vHeat.children.some(c => c.classList.contains('on')), 'live reduced-motion tænder #vHeat celler');
  check(eLiveMidPage.vibeReplayBadge.disabled === true && eLiveMidPage.vibeReplayBadge.textContent.trim() === 'bygget af AI', 'live reduced-motion gør hjørne-badge statisk');

  // Live change mid-startup: saveData
  const eLiveConn = createEnv();
  eLiveConn.run();
  eLiveConn.advanceBy(400);
  eLiveConn.connection.saveData = true;
  eLiveConn.connection.dispatchEvent({ type: 'change' });
  check(!eLiveConn.htmlEl.classList.contains('vibe-booting') && eLiveConn.vibeBoot.hidden === true, 'live navigator.connection.saveData afbryder opstart med det samme');

  // Replay mens brugeren er scrollet ned
  const eScrollReplay = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  eScrollReplay.run();
  eScrollReplay.htmlEl.style.scrollBehavior = 'smooth';
  eScrollReplay.window.scrollY = 1400;
  eScrollReplay.vibeReplayBadge.dispatchEvent({ type: 'click' });
  check(eScrollReplay.window.scrollY === 0, 'replay scroller siden tilbage til toppen');
  check(eScrollReplay.scrollCalls.length === 1 && eScrollReplay.scrollCalls[0].behavior === 'instant' && eScrollReplay.scrollCalls[0].scrollBehaviorDuring === 'auto' && eScrollReplay.htmlEl.style.scrollBehavior === 'smooth', 'replay bruger behavior: instant med midlertidig scrollBehavior=auto og gendanner bagefter');
  check(eScrollReplay.htmlEl.classList.contains('vibe-booting') && eScrollReplay.vibeBoot.hidden === false, 'programmatisk scroll til toppen annullerer ikke replay');
  eScrollReplay.vibeBootSkip.dispatchEvent({ type: 'click' });
  check(eScrollReplay.activeElement === eScrollReplay.vibeTitle, 'skip efter replay fra scroll flytter fokus til #vibeTitle');
}

// 7. Viewport-aktiverede scener (Part B): tidsbaseret animation ved entry + #vTrack tastaturfokus
{
  const env = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  env.run();
  check(env.observers.length >= 1, 'vibe.js opretter IntersectionObserver til scener');
  check(env.vTrack.tabIndex === 0, '#vTrack beholder tabindex="0" til tastaturnavigation');
  check(env.skLink.tabIndex === -1, '#s-skills link har tabIndex=-1 før viewport-entry');

  // Peek i bunden af viewport (top >= innerHeight * 0.52) må IKKE trigge #s-skills
  env.sSkills._rect = { top: 650, bottom: 1400, width: 1200, height: 750 };
  env.observers[0].trigger(env.sSkills, true, 0.18);
  env.window.dispatchEvent({ type: 'scroll' });
  env.advanceBy(2600);
  check(env.skLink.tabIndex === -1, '#s-skills starter IKKE når den kun kigger ind i bunden (top >= 0.52 * innerHeight)');

  // Trigger #s-skills entry into viewport (top < innerHeight * 0.52 && bottom > innerHeight * 0.35)
  env.sSkills._rect = { top: 100, bottom: 850, width: 1200, height: 750 };
  env.observers[0].trigger(env.sSkills, true, 0.5);
  env.advanceBy(2500);
  check(env.skLink.tabIndex === 0, '#s-skills afspiller automatisk ved viewport-entry og aktiverer link');

  // Trigger #s-final entry into viewport
  env.sFinal._rect = { top: 100, bottom: 850, width: 1200, height: 750 };
  env.observers[0].trigger(env.sFinal, true, 0.5);
  env.advanceBy(2400);
  check(env.vEnd.style.visibility === 'visible' && env.eventsFired.includes('vibe-cta-live'), '#s-final afspiller automatisk ved viewport-entry og udsender vibe-cta-live');

  // Ingen dead zone: scene med 0 < bottom <= innerHeight * 0.35 må ikke sidde fast i idle
  const envDeadZone = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  envDeadZone.run();
  envDeadZone.sSkills._rect = { top: -550, bottom: 200, width: 1200, height: 750 }; // 0.15*800 < bottom <= 0.35*800
  envDeadZone.window.dispatchEvent({ type: 'scroll' });
  envDeadZone.advanceBy(2500);
  check(envDeadZone.skLink.tabIndex === 0, 'ingen dead zone når 0.15*innerHeight < bottom <= 0.35*innerHeight');

  const envTopEdge = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  envTopEdge.run();
  envTopEdge.sSkills._rect = { top: -680, bottom: 70, width: 1200, height: 750 }; // 0 < bottom <= 0.15*800
  envTopEdge.window.dispatchEvent({ type: 'scroll' });
  envTopEdge.advanceBy(50);
  check(envTopEdge.skLink.tabIndex === 0, 'scene næsten forbi øverst (0 < bottom <= 0.15*innerHeight) færdiggøres straks');

  // #vTrack direkte focusin færdiggør #s-proj (fx når projekter ikke har links)
  const envFocus = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  envFocus.run();
  check(envFocus.vTrack.style.opacity === 0, '#vTrack starter skjult før entry/fokus');
  envFocus.vTrack.dispatchEvent({ type: 'focusin', target: envFocus.vTrack });
  check(envFocus.vTrack.style.opacity === 1, 'direkte focusin på #vTrack færdiggør #s-proj med det samme');

  // #s-stats odometer må ikke rulle off-screen under opstart ved scrollY = 0, men skal rulle ved entry
  const envOdo = createEnv();
  envOdo.run();
  envOdo.advanceBy(4000);
  check(envOdo.odoCols.length === 2 && envOdo.odoCols.every(c => !c.style.transform || c.style.transform === 'translateY(0)'), '#s-stats odometer ruller IKKE off-screen under opstart');
  envOdo.sStats._rect = { top: 100, bottom: 850, width: 1200, height: 750 };
  envOdo.window.dispatchEvent({ type: 'scroll' });
  envOdo.advanceBy(2200);
  check(envOdo.odoCols[0].style.transform === 'translateY(-24em)' && envOdo.odoCols[1].style.transform === 'translateY(-22em)', '#s-stats odometer ruller først når #s-stats kommer i viewport');
}

// 8. #s-git som tidsbaseret viewport-scene (2400ms) + fast-scroll + reduced-motion
{
  const env = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  env.run();
  const paths = env.vGitSvg.children.filter(c => c.tagName === 'PATH');
  const dots = env.vGitSvg.children.filter(c => c.tagName === 'CIRCLE');
  check(paths.length >= 1 && dots.length === 3, '#vGit opretter SVG-stier og cirkler ved layoutGit');
  check(paths.every(p => p.style.strokeDashoffset === 200), '#s-git starter med utegnede stier før entry');
  check(dots.every(d => d.getAttribute('r') === '0') && env.gitCommits.every(c => !c.classList.contains('on')), '#s-git commits og prikker er slukkede før entry');

  // Peek i bunden (top >= 0.65 * 800 = 520) må ikke trigge #s-git
  env.sGit._rect = { top: 620, bottom: 1820, width: 1200, height: 1200 };
  env.window.dispatchEvent({ type: 'scroll' });
  env.advanceBy(1000);
  check(env.gitCommits.every(c => !c.classList.contains('on')), '#s-git starter IKKE før top < 0.65 * innerHeight');

  // Entry i viewport (top < 0.65 * innerHeight && bottom > 0.2 * innerHeight)
  env.sGit._rect = { top: 300, bottom: 1500, width: 1200, height: 1200 };
  env.observers[0].trigger(env.sGit, true, 0.25);
  env.advanceBy(1200);
  check(env.gitCommits[0].classList.contains('on') && /translate\(/.test(env.vHead.style.transform || ''), '#s-git tænder commits og flytter #vHead under afspilning');

  env.advanceBy(2000); // færdiggør både 2400ms scene og 700ms scramble
  check(paths.every(p => p.style.strokeDashoffset === 0), '#s-git tegner alle stier færdig ved slutningen (strokeDashoffset = 0)');
  check(dots.every(d => d.getAttribute('r') === '7') && env.gitCommits.every(c => c.classList.contains('on')), '#s-git tænder alle prikker (r=7) og .v-commit.on');
  check(env.gitMsgs[0].textContent === 'Første commit til forsiden' && env.gitMsgs[2].textContent === 'Optimer billeder og cache', '#s-git dekoder alle commit-beskeder til originaltekst');

  // Fast-scroll helt forbi #s-git (bottom <= 0) afslutter med det samme uden scramble-ventetid
  const envFast = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  envFast.run();
  envFast.sGit._rect = { top: -1500, bottom: -100, width: 1200, height: 1200 };
  envFast.window.dispatchEvent({ type: 'scroll' });
  envFast.advanceBy(50);
  const fastPaths = envFast.vGitSvg.children.filter(c => c.tagName === 'PATH');
  const fastDots = envFast.vGitSvg.children.filter(c => c.tagName === 'CIRCLE');
  check(fastPaths.every(p => p.style.strokeDashoffset === 0) && fastDots.every(d => d.getAttribute('r') === '7') && envFast.gitCommits.every(c => c.classList.contains('on')), 'fast-scroll forbi #s-git færdiggør stier, prikker og commits øjeblikkeligt');
  check(envFast.gitMsgs[2].textContent === 'Optimer billeder og cache', 'fast-scroll forbi #s-git efterlader .msg udekodet/læsbar med det samme');

  // Live prefers-reduced-motion fuldfører også #s-git rent
  const envRm = createEnv({ initialStorage: { 'vibe-agent-booted': '1' } });
  envRm.run();
  envRm.mqState['(prefers-reduced-motion: reduce)'] = true;
  envRm.mqObjects.get('(prefers-reduced-motion: reduce)').dispatchEvent({ type: 'change', matches: true });
  const rmPaths = envRm.vGitSvg.children.filter(c => c.tagName === 'PATH');
  const rmDots = envRm.vGitSvg.children.filter(c => c.tagName === 'CIRCLE');
  check(rmPaths.every(p => p.style.strokeDashoffset === 0) && rmDots.every(d => d.getAttribute('r') === '7') && envRm.gitCommits.every(c => c.classList.contains('on')) && envRm.gitMsgs[1].textContent === 'Tilføj mørkt tema og tokens', 'live prefers-reduced-motion fuldfører #s-git rent');
}

console.log(fails ? `\n${fails} fejl` : '\nAlle agent-opstart tests bestået');
process.exit(fails ? 1 : 0);
