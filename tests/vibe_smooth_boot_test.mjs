/**
 * tests/vibe_smooth_boot_test.mjs — Tester glattere agent-opstart og side-opbygning på /vibe
 * Kør: node tests/vibe_smooth_boot_test.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const vibeJsSrc = fs.readFileSync(path.join(root, 'js/vibe.js'), 'utf8');
const vibeCssSrc = fs.readFileSync(path.join(root, 'css/vibe.css'), 'utf8');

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
  const rafCalls = [];
  const canceledRafs = [];
  let activeElement = null;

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

  const htmlEl = makeEl('html', '', ['vibe-motion'], { saveData: '0' });
  const mainEl = makeEl('main', 'vibe', [], { ghStale: '0', ghEmpty: '0', saveData: '0' });
  const vibeTitle = makeEl('h1', 'vibeTitle', [], {}, { tabIndex: -1, textContent: 'Jeg bygger med AI.' });
  const sBuild = makeEl('section', 's-build', ['v-tall'], {}, { rect: { top: 0, bottom: 750, width: 1200, height: 750 } });
  const buildStick = makeEl('div', '', ['v-stick'], {}, { offsetHeight: 700 });
  const vTerm = makeEl('div', 'vTerm', ['v-term-body']);
  vTerm.appendChild(makeEl('span', '', ['p'], {}, { textContent: '❯ byg min forside' }));
  const vBrowser = makeEl('div', 'vBrowser', ['v-browser']);
  buildStick.appendChild(vibeTitle);
  buildStick.appendChild(vTerm);
  buildStick.appendChild(vBrowser);
  sBuild.appendChild(buildStick);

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
  const bodyEl = makeEl('body');
  bodyEl.appendChild(mainEl);
  bodyEl.appendChild(vibeBoot);
  bodyEl.appendChild(vibeReplayBadge);
  htmlEl.appendChild(bodyEl);

  const allById = {
    vibe: mainEl, vibeTitle, vTerm, vBrowser, 's-build': sBuild,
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
    if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
    if (sel === 'span') return el.tagName === 'SPAN';
    return false;
  }
  function queryAll(rootNode, sel) {
    if (sel.startsWith('#') && !sel.includes(' ')) return allById[sel.slice(1)] ? [allById[sel.slice(1)]] : [];
    return flatten(rootNode).filter(n => n !== rootNode && matches(n, sel));
  }
  function queryOne(rootNode, sel) {
    if (sel.startsWith('#') && !sel.includes(' ')) return allById[sel.slice(1)] || null;
    return queryAll(rootNode, sel)[0] || null;
  }

  const mqState = {
    '(prefers-reduced-motion: reduce)': false,
    '(prefers-reduced-data: reduce)': false,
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

  const storageStore = new Map();
  const sessionStorage = {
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
  };

  const windowObj = {
    ...winTarget,
    document,
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    matchMedia,
    sessionStorage,
    navigator: {},
    location: { reload: () => {} },
    performance: { now: () => now },
    Event: class Event { constructor(type) { this.type = type; } },
    getComputedStyle: () => ({ top: '71px', paddingLeft: '20px', getPropertyValue: () => '' }),
    scrollTo: () => {},
    setTimeout(fn, delay = 0) {
      const id = nextId++;
      timers.set(id, { fn, at: now + Math.max(0, delay) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    ...(opts.noRaf ? {} : {
      requestAnimationFrame(fn) {
        const id = nextId++;
        rafQueue.set(id, fn);
        rafCalls.push(id);
        return id;
      },
      cancelAnimationFrame(id) {
        if (rafQueue.has(id)) canceledRafs.push(id);
        rafQueue.delete(id);
      },
    }),
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.addEventListener = winTarget.addEventListener.bind(windowObj);
  windowObj.removeEventListener = winTarget.removeEventListener.bind(windowObj);
  windowObj.dispatchEvent = winTarget.dispatchEvent.bind(windowObj);

  function advanceBy(ms, stepMs = 16) {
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
    vm.runInContext(vibeJsSrc, vm.createContext(windowObj), { filename: 'js/vibe.js' });
  }

  return {
    window: windowObj,
    document,
    htmlEl,
    vibeBoot,
    vibeBootLog,
    vibeBootSkip,
    vibeReplayBadge,
    mqState,
    mqObjects,
    rafCalls,
    canceledRafs,
    rafQueue,
    timers,
    advanceBy,
    run,
  };
}

// ---- 1. rAF-baseret prompt-typing i js/vibe.js ----
{
  check(
    /function clearBootTimers[\s\S]*?cancelAnimationFrame/.test(vibeJsSrc) && /function typeBootPrompt[\s\S]*?requestAnimationFrame/.test(vibeJsSrc),
    'js/vibe.js bruger typeBootPrompt med requestAnimationFrame og annullerer i clearBootTimers med cancelAnimationFrame'
  );

  const env = createEnv();
  env.run();
  check(env.rafCalls.length >= 1, 'startBoot planlægger requestAnimationFrame til prompt-typing');

  const promptEl = env.vibeBootLog.children[0];
  check(promptEl && promptEl.className === 'v-boot-prompt', 'første linje er .v-boot-prompt');

  env.advanceBy(160);
  const midText = promptEl.textContent;
  check(midText.length > 1 && midText.length < '❯ byg min vibe-side'.length, `prompt skriver gradvist via rAF ("${midText}")`);

  env.advanceBy(320); // total 480ms
  check(promptEl.textContent === '❯ byg min vibe-side', 'prompt skriver færdig via rAF inden 480ms');

  const countAt480 = env.rafCalls.length;
  env.advanceBy(200);
  check(env.rafCalls.length === countAt480, 'rAF-typing stopper efter fuld prompt (ingen unødige rAF-kald)');
}

// ---- 2. Oprydning af rAF-handle ved finishBoot / skip / live reduced-motion ----
{
  const envSkip = createEnv();
  envSkip.run();
  envSkip.advanceBy(100);
  const typingRafIds = [...envSkip.rafQueue.keys()];
  const promptBeforeSkip = envSkip.vibeBootLog.children[0].textContent;
  envSkip.vibeBootSkip.dispatchEvent({ type: 'click' });
  envSkip.advanceBy(400);
  check(
    typingRafIds.length === 1 && envSkip.canceledRafs.includes(typingRafIds[0]) && envSkip.vibeBootLog.children[0].textContent === promptBeforeSkip,
    'finishBoot via Spring over annullerer aktiv typing-rAF med cancelAnimationFrame og stopper videre skrivning'
  );

  const envLive = createEnv();
  envLive.run();
  envLive.advanceBy(100);
  const liveTypingRafIds = [...envLive.rafQueue.keys()];
  const promptBeforeLive = envLive.vibeBootLog.children[0].textContent;
  envLive.mqState['(prefers-reduced-motion: reduce)'] = true;
  envLive.mqObjects.get('(prefers-reduced-motion: reduce)').dispatchEvent({ type: 'change', matches: true });
  envLive.advanceBy(400);
  check(
    liveTypingRafIds.length === 1 && envLive.canceledRafs.includes(liveTypingRafIds[0]) && envLive.vibeBootLog.children[0].textContent === promptBeforeLive,
    'live prefers-reduced-motion annullerer aktiv typing-rAF rent og stopper videre skrivning'
  );
}

// ---- 3. Fallback når requestAnimationFrame mangler ----
{
  const envNoRaf = createEnv({ noRaf: true });
  let threw = false;
  try {
    envNoRaf.run();
    envNoRaf.advanceBy(480);
  } catch (e) {
    threw = true;
  }
  const promptEl = envNoRaf.vibeBootLog.children[0];
  check(!threw && promptEl && promptEl.textContent === '❯ byg min vibe-side', 'fallback uden requestAnimationFrame skriver hele prompten via setTimeout uden fejl');
  envNoRaf.advanceBy(3600);
  check(envNoRaf.vibeBoot.hidden === true && envNoRaf.vibeReplayBadge.hidden === false, 'fallback uden requestAnimationFrame afslutter boot rent');
}

// ---- 4. CSS: Glattere boot-overgange og indgangsanimationer ----
{
  check(/cubic-bezier\(\s*0\.22,\s*1,\s*0\.36,\s*1\s*\)/.test(vibeCssSrc), 'css/vibe.css bruger cubic-bezier(0.22, 1, 0.36, 1)');
  check(/@keyframes\s+v-boot-line-in[\s\S]*?opacity:\s*0[\s\S]*?transform:/.test(vibeCssSrc), 'css/vibe.css har @keyframes v-boot-line-in med opacity og transform');
  check(/\.v-boot-say[\s\S]*?\.v-boot-tool[\s\S]*?animation:\s*v-boot-line-in/.test(vibeCssSrc), '.v-boot-say og .v-boot-tool animeres ind med v-boot-line-in');
  check(/@keyframes\s+v-boot-shell-in[\s\S]*?opacity:\s*0[\s\S]*?transform:/.test(vibeCssSrc) && /\.v-boot:not\(\.is-leaving\)\s+\.v-boot-shell[\s\S]*?animation:\s*v-boot-shell-in/.test(vibeCssSrc), '.v-boot-shell har glat indgangsanimation uden at blokere is-leaving');
  check(/@keyframes\s+v-agent-badge-in/.test(vibeCssSrc) && /\.v-agent-badge[\s\S]*?animation:\s*v-agent-badge-in/.test(vibeCssSrc), '.v-agent-badge har glat indgangsanimation');
}

// ---- 5. CSS: Forskudte (staggered) transition-delays i .vibe-boot-1..3 ----
{
  const bootSection = vibeCssSrc.split('/* ---- Agent-opstart')[1] || '';
  check(/\.vibe-booting\.vibe-boot-1\s+#s-build\s+\.v-kicker\s*\{[^}]*transition-delay:\s*0/.test(bootSection), 'trin 1: .v-kicker har transition-delay: 0ms');
  check(/\.vibe-booting\.vibe-boot-1\s+#vibeTitle\s*\{[^}]*transition-delay:\s*[1-9]\d*ms/.test(bootSection), 'trin 1: #vibeTitle har forskudt transition-delay');
  check(/\.vibe-booting\.vibe-boot-1\s+#s-build\s+\.v-lead\s*\{[^}]*transition-delay:\s*[1-9]\d*ms/.test(bootSection), 'trin 1: .v-lead har forskudt transition-delay');
  check(/\.vibe-booting\.vibe-boot-3\s+#s-build\s+\.v-browser\s*\{[^}]*transition-delay:\s*[1-9]\d*ms/.test(bootSection), 'trin 3: .v-browser har forskudt transition-delay efter .v-term');
  check(/\.vibe-booting\.vibe-boot-3\s+#s-stats\s+\.v-heat\s*\{[^}]*transition-delay:\s*[1-9]\d*ms/.test(bootSection), 'trin 3: .v-heat har forskudt transition-delay');
  check(/\.vibe-booting\.vibe-boot-3\s+#s-stats\s+\.v-months\s*\{[^}]*transition-delay:\s*[1-9]\d*ms/.test(bootSection), 'trin 3: .v-months har forskudt transition-delay');
}

// ---- 6. CSS: prefers-reduced-motion: reduce slår nye boot-animationer og transitions fra ----
{
  const rmMatch = vibeCssSrc.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);
  const rmBlock = rmMatch ? rmMatch[1] : '';
  check(rmBlock.includes('transition: none !important') && rmBlock.includes('animation: none !important'), 'prefers-reduced-motion: reduce har både transition: none !important og animation: none !important');
  check(rmBlock.includes('.v-boot-shell') && rmBlock.includes('.v-boot-say') && rmBlock.includes('.v-boot-tool') && rmBlock.includes('.v-agent-badge'), 'prefers-reduced-motion: reduce dækker boot-shell, log-linjer og agent-badge');
}

console.log(fails ? `\n${fails} fejl` : '\nAlle smooth-boot tests bestået');
process.exit(fails ? 1 : 0);
