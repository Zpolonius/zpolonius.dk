/**
 * tests/projects_nav_active_test.mjs — Issue #53:
 * 1. Ensartet navngivning ("Projekter") for /projects i nav, burgermenu,
 *    bottom-nav, footer og forsidens sektionsoverskrift.
 * 2. initActiveNav() og initBottomNav() markerer aktivt punkt på ruter
 *    både med og uden .php / .html (samt detail-stier og Mere-undersider).
 *
 * Kør: node tests/projects_nav_active_test.mjs   (exit 0 = alt bestået)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainJs = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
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

function extractConstTemplate(name) {
  const marker = `const ${name} = \``;
  const start = mainJs.indexOf(marker);
  assert.ok(start >= 0, `${name} findes ikke i js/main.js`);
  const bodyStart = start + marker.length;
  const end = mainJs.indexOf('`;', bodyStart);
  assert.ok(end > bodyStart, `slutning på ${name} ikke fundet`);
  return mainJs.slice(bodyStart, end);
}

function extractFn(name) {
  const start = mainJs.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' findes ikke i js/main.js');
  const next = mainJs.indexOf('\nfunction ', start + 1);
  return mainJs.slice(start, next < 0 ? undefined : next);
}

// ---- 1. Ensartet navngivning: "Projekter" ----
const navHtml = extractConstTemplate('navHtml');
const menuHtml = extractConstTemplate('menuHtml');
const footerHtml = extractConstTemplate('footerHtml');
const bottomNavHtml = extractConstTemplate('bottomNavHtml');

check('top-nav linker til projects som "Projekter"', () => {
  assert.match(navHtml, /<li><a href="projects">Projekter<\/a><\/li>/);
});

check('burgermenu linker til projects som "Projekter"', () => {
  assert.match(menuHtml, /<li[^>]*><a href="projects">Projekter<\/a><\/li>/);
});

check('bottom-nav linker til projects som "Projekter"', () => {
  assert.match(bottomNavHtml, /<a class="bottom-nav-item" href="projects" data-page="projekter">[\s\S]*?<span class="bottom-nav-label">Projekter<\/span>/);
});

check('footer linker til projects som "Projekter" (ikke "Business Cases")', () => {
  assert.match(footerHtml, /<li><a href="projects">Projekter<\/a><\/li>/);
  assert.doesNotMatch(footerHtml, /Business Cases/);
});

check('forsidens #projectsSection overskrift er "Projekter" (ikke "Business Cases & ROI")', () => {
  const secMatch = indexHtml.match(/<div id="projectsSection">[\s\S]*?<\/div>\s*<!-- INDSIGTER/);
  assert.ok(secMatch, '#projectsSection ikke fundet i index.html');
  assert.match(secMatch[0], /<h2 class="section-title">Projekter<\/h2>/);
  assert.doesNotMatch(secMatch[0], /Business Cases & ROI/);
});

check('vigtige cache-busters og URL-struktur er bevaret', () => {
  assert.match(indexHtml, /css\/style\.css\?v=1\.5\.5/);
  assert.match(indexHtml, /js\/main\.js\?v=1\.5\.7/);
});

// ---- 2. initActiveNav() med fake DOM ----
function extractAnchors(html) {
  const anchors = [];
  const re = /<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const classes = new Set();
    anchors.push({
      href: m[1],
      text: m[2].replace(/<[^>]+>/g, '').trim(),
      getAttribute(attr) { return attr === 'href' ? this.href : null; },
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        contains: c => classes.has(c),
      },
    });
  }
  return anchors;
}

function runActiveNav(pathname) {
  const navLinksMatch = navHtml.match(/<ul class="nav-links[^"]*">[\s\S]*?<\/ul>/);
  assert.ok(navLinksMatch, 'ul.nav-links ikke fundet i navHtml');
  const topAnchors = extractAnchors(navLinksMatch[0]);
  const burgerAnchors = extractAnchors(menuHtml);
  const allAnchors = [...topAnchors, ...burgerAnchors];
  const ctx = {
    location: { pathname },
    document: {
      querySelectorAll(sel) {
        if (sel === '.nav-links a, .nav-burger-links a') return allAnchors;
        return [];
      },
    },
  };
  vm.runInNewContext(extractFn('initActiveNav') + '\ninitActiveNav();', ctx);
  return {
    topActive: topAnchors.filter(a => a.classList.contains('active')).map(a => a.href),
    burgerActive: burgerAnchors.filter(a => a.classList.contains('active')).map(a => a.href),
  };
}

const activeNavCases = [
  ['/', ['/']],
  ['/index.html', ['/']],
  ['/projects', ['projects']],
  ['/projects.php', ['projects']],
  ['/projects/checkout-case', ['projects']],
  ['/vibe', ['vibe']],
  ['/vibe.php', ['vibe']],
  ['/about.php', ['about']],
  ['/insights.php', ['insights']],
  ['/cv.php', ['cv']],
  ['/recommendations.php', ['recommendations']],
  ['/ai-wrapped.php', ['ai-wrapped']],
  ['/vacation-reply', ['vacation-reply']],
  ['/vacation-reply.html', ['vacation-reply']],
  ['/contact.html', []],
];

for (const [pathname, expected] of activeNavCases) {
  check(`initActiveNav("${pathname}") aktiverer [${expected.join(', ')}] i top-nav og burgermenu`, () => {
    const res = runActiveNav(pathname);
    assert.deepStrictEqual(res.topActive, expected);
    assert.deepStrictEqual(res.burgerActive, expected);
  });
}

// ---- 3. initBottomNav() med fake DOM ----
function extractBottomPages(html) {
  const items = [];
  const re = /<(a|button)\b([^>]*data-page="([^"]+)"[^>]*)>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[2];
    const idMatch = attrs.match(/id="([^"]+)"/);
    const classes = new Set(['bottom-nav-item']);
    const dataset = {};
    items.push({
      id: idMatch ? idMatch[1] : null,
      page: m[3],
      dataset,
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, force) => {
          const shouldHave = force === undefined ? !classes.has(c) : Boolean(force);
          if (shouldHave) classes.add(c); else classes.delete(c);
        },
        contains: c => classes.has(c),
      },
      addEventListener: () => {},
    });
  }
  return items;
}

function runBottomNav(pathname) {
  const items = extractBottomPages(bottomNavHtml);
  const navEl = {
    querySelector(sel) {
      const m = sel.match(/^\[data-page="([^"]+)"\]$/);
      if (m) return items.find(i => i.page === m[1]) || null;
      return null;
    },
  };
  const ctx = {
    location: { pathname },
    window: {},
    openContact: () => {},
    document: {
      getElementById: id => (id === 'bottomNav' ? navEl : null),
      documentElement: { style: { setProperty: () => {} } },
    },
  };
  vm.runInNewContext(extractFn('initBottomNav') + '\ninitBottomNav();', ctx);
  return items.filter(i => i.classList.contains('active')).map(i => i.page);
}

const bottomNavCases = [
  ['/', ['hjem']],
  ['/index.html', ['hjem']],
  ['/projects', ['projekter']],
  ['/projects.php', ['projekter']],
  ['/projects/checkout-case', ['projekter']],
  ['/insights', ['indsigter']],
  ['/insights.php', ['indsigter']],
  ['/vibe', ['mere']],
  ['/vibe.php', ['mere']],
  ['/vacation-reply', ['mere']],
  ['/vacation-reply.html', ['mere']],
  ['/about.php', ['mere']],
  ['/cv.php', ['mere']],
  ['/recommendations.php', ['mere']],
  ['/ai-wrapped.php', ['mere']],
];

for (const [pathname, expected] of bottomNavCases) {
  check(`initBottomNav("${pathname}") aktiverer [${expected.join(', ')}] i bottom-nav`, () => {
    const active = runBottomNav(pathname);
    assert.deepStrictEqual(active, expected);
  });
}

check('initHamburger bevarer active på #mobileBurgerBtn når menuen lukkes på en Mere-side', () => {
  const items = extractBottomPages(bottomNavHtml);
  const mereBtn = items.find(i => i.page === 'mere');
  assert.ok(mereBtn, 'bottomNavHtml mangler data-page="mere" på #mobileBurgerBtn');
  const burgerClasses = new Set();
  const burgerListeners = {};
  const burgerLinks = {
    classList: {
      toggle: (c, force) => {
        const next = force === undefined ? !burgerClasses.has(c) : Boolean(force);
        if (next) burgerClasses.add(c); else burgerClasses.delete(c);
        return next;
      },
      contains: c => burgerClasses.has(c),
    },
    querySelectorAll: () => [],
    contains: () => false,
  };
  mereBtn.addEventListener = (type, fn) => { burgerListeners[type] = fn; };
  const navEl = {
    querySelector(sel) {
      const m = sel.match(/^\[data-page="([^"]+)"\]$/);
      if (m) return items.find(i => i.page === m[1]) || null;
      return null;
    },
  };
  const ctx = {
    location: { pathname: '/vibe.php' },
    window: {},
    openContact: () => {},
    document: {
      body: { style: {} },
      getElementById: id => {
        if (id === 'bottomNav') return navEl;
        if (id === 'burgerLinks') return burgerLinks;
        if (id === 'mobileBurgerBtn') return mereBtn;
        return null;
      },
      addEventListener: () => {},
    },
  };
  vm.runInNewContext(
    extractFn('initHamburger') + '\n' + extractFn('initBottomNav') + '\ninitHamburger();\ninitBottomNav();',
    ctx
  );
  assert.strictEqual(mereBtn.classList.contains('active'), true, 'Mere bør være aktiv på /vibe.php');
  burgerListeners.click({ stopPropagation: () => {} });
  burgerListeners.click({ stopPropagation: () => {} });
  assert.strictEqual(mereBtn.classList.contains('active'), true, 'Mere bør forblive aktiv efter åbn/luk');
});

if (fails) {
  console.log(`\n${fails} test(s) fejlede`);
  process.exit(1);
}
console.log('\nAlle tests bestået');
