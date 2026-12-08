/**
 * tests/vibe_teaser_typewriter_test.mjs — Typewriter-effekt på .vibe-teaser-term i index.html
 * Kør: node tests/vibe_teaser_typewriter_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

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

// ---- 1. Statiske markup- & CSS-tjek ----
check('index.html: .vibe-teaser-term bevarer aria-hidden="true" og alt statisk terminalindhold', () => {
  assert.match(indexHtml, /<div class="vibe-teaser-term" aria-hidden="true">/);
  assert.match(indexHtml, /<div class="vibe-teaser-term-bar"><i><\/i><i><\/i><i><\/i><span>git log --oneline<\/span><\/div>/);
  const commits = indexHtml.match(/<div class="vibe-teaser-commit">/g) || [];
  assert.strictEqual(commits.length, 4, 'skal have 4 statiske commit-linjer til no-JS fallback');
  assert.match(indexHtml, /<div class="vibe-teaser-total">… 107 commits på denne side<\/div>/);
});

check('index.html: responsivt @media (max-width: 860px) layout er bevaret', () => {
  assert.match(indexHtml, /@media \(max-width: 860px\)\s*\{[\s\S]*?\.vibe-teaser-body\s*\{[\s\S]*?\.vibe-teaser-term-body\s*\{/);
});

check('index.html: CSS har blinkende cursor (.vibe-teaser-typing) og prefers-reduced-motion: reduce', () => {
  assert.match(indexHtml, /\.vibe-teaser-typing::after/);
  assert.match(indexHtml, /@keyframes\s+vibeTeaserBlink/);
  assert.match(indexHtml, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

check('index.html: definerer initVibeTeaserTypewriter med IntersectionObserver', () => {
  assert.match(indexHtml, /function initVibeTeaserTypewriter\s*\(/);
  assert.match(indexHtml, /IntersectionObserver/);
});

// ---- Hjælper til at udtrække initVibeTeaserTypewriter fra index.html ----
function extractInitFn() {
  const start = indexHtml.indexOf('function initVibeTeaserTypewriter(');
  assert.ok(start >= 0, 'initVibeTeaserTypewriter findes ikke i index.html');
  const marker = '\n    initVibeTeaserTypewriter();';
  const end = indexHtml.indexOf(marker, start);
  assert.ok(end > start, 'kaldet initVibeTeaserTypewriter() findes ikke efter funktionen');
  return indexHtml.slice(start, end);
}

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach(c => set.add(c)),
    remove: (...cls) => cls.forEach(c => set.delete(c)),
    contains: c => set.has(c),
  };
}

function createFakeEl(opts = {}) {
  let _text = opts.textContent || '';
  const _height = opts.height || 0;
  const el = {
    textContent: _text,
    style: {},
    classList: createClassList(opts.classes || []),
    offsetHeight: _height,
    getBoundingClientRect() {
      // Hvis tekst er ryddet og der ikke er låst minHeight, falder højden til 0 (simulerer CLS!)
      const locked = parseFloat(this.style.minHeight) || 0;
      const natural = this.textContent.length > 0 || opts.alwaysHeight ? _height : 0;
      return { height: Math.max(locked, natural) };
    },
    querySelector: opts.querySelector || (() => null),
    querySelectorAll: opts.querySelectorAll || (() => []),
  };
  return el;
}

function createEnv({ reducedMotion = false, hasIO = true } = {}) {
  let now = 0;
  let nextTimerId = 1;
  const timers = new Map();
  const observers = [];

  const cmdSpan = createFakeEl({ textContent: 'git log --oneline', height: 18 });
  const bar = createFakeEl({
    alwaysHeight: true,
    height: 38,
    querySelector: sel => (sel === 'span' ? cmdSpan : null),
  });

  const commitData = [
    ['a74c139', 'Move the card hand into its own widget'],
    ['cb54a3e', 'Turn the profile boxes into a hand of cards'],
    ['d135d39', 'Use the card hint from admin'],
    ['9ea98cf', 'Add /vibe with live GitHub data'],
  ];

  const commitRows = commitData.map(([sha, msg]) => {
    const shaEl = createFakeEl({ textContent: sha, height: 22 });
    const msgEl = createFakeEl({ textContent: msg, height: 22 });
    const row = createFakeEl({
      height: 22,
      querySelector: sel => {
        if (sel === '.vibe-teaser-sha') return shaEl;
        if (sel === '.vibe-teaser-msg') return msgEl;
        return null;
      },
    });
    // Når row indeholder shaEl/msgEl, afhænger naturlig højde af om de har tekst
    row.getBoundingClientRect = function () {
      const locked = parseFloat(this.style.minHeight) || 0;
      const hasText = shaEl.textContent.length > 0 || msgEl.textContent.length > 0;
      return { height: Math.max(locked, hasText ? 22 : 0) };
    };
    return { row, shaEl, msgEl };
  });

  const totalEl = createFakeEl({ textContent: '… 107 commits på denne side', height: 28 });
  const termBody = createFakeEl({ height: 172 });
  termBody.getBoundingClientRect = function () {
    const locked = parseFloat(this.style.minHeight) || 0;
    const anyText = commitRows.some(c => c.shaEl.textContent || c.msgEl.textContent) || totalEl.textContent;
    return { height: Math.max(locked, anyText ? 172 : 0) };
  };

  const term = createFakeEl({
    height: 210,
    querySelector: sel => {
      if (sel === '.vibe-teaser-term-bar') return bar;
      if (sel === '.vibe-teaser-term-bar span') return cmdSpan;
      if (sel === '.vibe-teaser-term-body') return termBody;
      if (sel === '.vibe-teaser-total') return totalEl;
      return null;
    },
    querySelectorAll: sel => {
      if (sel === '.vibe-teaser-commit') return commitRows.map(c => c.row);
      return [];
    },
  });

  const documentMock = {
    querySelector: sel => (sel === '.vibe-teaser-term' ? term : null),
  };

  const windowMock = {
    matchMedia: q => ({
      matches: q.includes('prefers-reduced-motion') ? reducedMotion : false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };

  if (hasIO) {
    windowMock.IntersectionObserver = class {
      constructor(cb, options) {
        this.cb = cb;
        this.options = options;
        this.observed = [];
        this.unobserved = [];
        this.disconnected = false;
        observers.push(this);
      }
      observe(el) { this.observed.push(el); }
      unobserve(el) { this.unobserved.push(el); }
      disconnect() { this.disconnected = true; }
      trigger(isIntersecting) {
        this.cb([{ isIntersecting, target: this.observed[0] }], this);
      }
    };
  }

  const ctx = {
    window: windowMock,
    document: documentMock,
    IntersectionObserver: windowMock.IntersectionObserver,
    setTimeout: (fn, ms = 0) => {
      const id = nextTimerId++;
      timers.set(id, { id, at: now + ms, fn });
      return id;
    },
    clearTimeout: id => {
      timers.delete(id);
    },
  };

  function advanceBy(ms) {
    const target = now + ms;
    while (true) {
      let earliest = null;
      for (const t of timers.values()) {
        if (t.at <= target && (!earliest || t.at < earliest.at)) earliest = t;
      }
      if (!earliest) break;
      timers.delete(earliest.id);
      now = earliest.at;
      earliest.fn();
    }
    now = target;
  }

  return {
    ctx,
    term,
    bar,
    cmdSpan,
    termBody,
    commitRows,
    commitData,
    totalEl,
    observers,
    timers,
    advanceBy,
    run() {
      const fnSrc = extractInitFn();
      vm.runInNewContext(fnSrc + '\ninitVibeTeaserTypewriter();', ctx);
    },
  };
}

// ---- 2. Runtime-adfærdstests ----
check('prefers-reduced-motion: reduce viser alt øjeblikkeligt uden timere eller cursor', () => {
  const env = createEnv({ reducedMotion: true });
  env.run();
  assert.strictEqual(env.cmdSpan.textContent, 'git log --oneline');
  assert.strictEqual(env.commitRows[0].shaEl.textContent, 'a74c139');
  assert.strictEqual(env.commitRows[0].msgEl.textContent, 'Move the card hand into its own widget');
  assert.strictEqual(env.totalEl.textContent, '… 107 commits på denne side');
  assert.strictEqual(env.timers.size, 0, 'ingen timere må startes ved reduced-motion');
  assert.strictEqual(env.observers.length, 0, 'ingen IntersectionObserver nødvendig ved reduced-motion');
  assert.strictEqual(env.cmdSpan.classList.contains('vibe-teaser-typing'), false);
});

check('IntersectionObserver: låser højder (0 CLS) før rydning og starter først ved viewport-entry', () => {
  const env = createEnv({ reducedMotion: false, hasIO: true });
  env.run();
  assert.strictEqual(env.observers.length, 1, 'skal oprette IntersectionObserver');
  assert.strictEqual(env.observers[0].observed[0], env.term, 'skal observere .vibe-teaser-term');

  // Højden skal være låst så intet layout-shift opstår når teksten ryddes
  assert.strictEqual(env.termBody.getBoundingClientRect().height, 172, 'termBody-højde må ikke kollapse');
  assert.strictEqual(env.commitRows[0].row.getBoundingClientRect().height, 22, 'commit-linje må ikke kollapse');
  assert.strictEqual(env.totalEl.getBoundingClientRect().height, 28, 'total-linje må ikke kollapse');

  // Før viewport-entry: tomme felter og ingen skrivning endnu
  assert.strictEqual(env.cmdSpan.textContent, '');
  env.advanceBy(1000);
  assert.strictEqual(env.cmdSpan.textContent, '', 'må ikke skrive før elementet er i viewport');

  // Ikke-intersecting callback skal ignoreres
  env.observers[0].trigger(false);
  env.advanceBy(500);
  assert.strictEqual(env.cmdSpan.textContent, '', 'isIntersecting: false må ikke starte skrivning');

  // Intersecting! Nu starter skrivemaskinen
  env.observers[0].trigger(true);
  env.advanceBy(150);
  assert.ok(
    env.cmdSpan.textContent.length > 0 && env.cmdSpan.textContent.length < 'git log --oneline'.length,
    'kommandoen skrives gradvist efter viewport-entry'
  );
  assert.strictEqual(env.cmdSpan.classList.contains('vibe-teaser-typing'), true, 'viser blinkende cursor under skrivning');
  assert.strictEqual(env.termBody.getBoundingClientRect().height, 172, 'termBody-højde er stabil under skrivning');

  // Efter hele sekvensen er alt indhold skrevet, cursor fjernet og højdelås ryddet
  env.advanceBy(10000);
  assert.strictEqual(env.cmdSpan.textContent, 'git log --oneline');
  env.commitData.forEach(([sha, msg], i) => {
    assert.strictEqual(env.commitRows[i].shaEl.textContent, sha);
    assert.strictEqual(env.commitRows[i].msgEl.textContent, msg);
  });
  assert.strictEqual(env.totalEl.textContent, '… 107 commits på denne side');
  assert.strictEqual(env.cmdSpan.classList.contains('vibe-teaser-typing'), false);
  assert.strictEqual(env.totalEl.classList.contains('vibe-teaser-typing'), false);
  assert.strictEqual(env.termBody.getBoundingClientRect().height, 172, 'endelig højde er uændret (0 CLS)');
});

check('Fallback uden IntersectionObserver: kører rent uden fejl og skriver alt indhold', () => {
  const env = createEnv({ reducedMotion: false, hasIO: false });
  env.run();
  env.advanceBy(10000);
  assert.strictEqual(env.cmdSpan.textContent, 'git log --oneline');
  assert.strictEqual(env.commitRows[3].msgEl.textContent, 'Add /vibe with live GitHub data');
  assert.strictEqual(env.totalEl.textContent, '… 107 commits på denne side');
});

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
