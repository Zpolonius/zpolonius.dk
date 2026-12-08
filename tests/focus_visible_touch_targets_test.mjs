/**
 * tests/focus_visible_touch_targets_test.mjs — Global :focus-visible-ramme og >= 44×44 px trykflader (#50)
 * Kør: node tests/focus_visible_touch_targets_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);

const styleCss = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

let fails = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) fails++;
}

/* ---- CSS-parser (udtrækker regler både globalt og inde i @media) ---- */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseRules(cssSource) {
  const clean = stripComments(cssSource);
  const rules = [];

  function walk(src, media = null) {
    let i = 0;
    while (i < src.length) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (i >= src.length) break;

      const braceOpen = src.indexOf('{', i);
      if (braceOpen === -1) break;

      const header = src.slice(i, braceOpen).trim();
      let depth = 1;
      let j = braceOpen + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') depth--;
        j++;
      }
      const body = src.slice(braceOpen + 1, j - 1);

      if (header.startsWith('@media') || header.startsWith('@supports')) {
        walk(body, header);
      } else if (!header.startsWith('@')) {
        const selectors = header.split(',').map(s => s.trim().replace(/\s+/g, ' '));
        rules.push({ selectors, body, media });
      }
      i = j;
    }
  }

  walk(clean);
  return rules;
}

function getPropValues(body, prop) {
  const vals = [];
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'gi');
  let m;
  while ((m = re.exec(body)) !== null) {
    vals.push(m[1].trim());
  }
  return vals;
}

function parsePx(val) {
  const m = String(val).match(/^([\d.]+)px\b/i);
  return m ? Number(m[1]) : null;
}

const styleRules = parseRules(styleCss);

/* ---- 1. Global :focus-visible-ramme ---- */
const focusVisibleRules = styleRules.filter(
  r =>
    !r.media &&
    /outline\s*:\s*2px\s+solid\s+var\(--blue\)/i.test(r.body) &&
    /outline-offset\s*:\s*2px/i.test(r.body)
);

const allFocusSelectors = focusVisibleRules.flatMap(r => r.selectors);
const requiredFocusTargets = [
  { label: 'a:focus-visible', re: /^a:focus-visible$/ },
  { label: 'button:focus-visible', re: /^button:focus-visible$/ },
  { label: '.input:focus-visible', re: /^\.input:focus-visible$/ },
  { label: 'input:focus-visible', re: /^input:focus-visible$/ },
  { label: 'textarea:focus-visible', re: /^textarea:focus-visible$/ },
  { label: 'select:focus-visible', re: /^select:focus-visible$/ },
  { label: '[tabindex]...:focus-visible', re: /^\[tabindex\](?::not\(\[tabindex="-1"\]\))?:focus-visible$/ },
];

for (const t of requiredFocusTargets) {
  check(
    allFocusSelectors.some(sel => t.re.test(sel)),
    `css/style.css: global :focus-visible (2px solid var(--blue), offset 2px) dækker ${t.label}`
  );
}

/* ---- 2. .input og :focus { outline: none } må ikke undertrykke :focus-visible ---- */
const inputBaseRules = styleRules.filter(r => !r.media && r.selectors.includes('.input'));
const inputFocusRules = styleRules.filter(
  r => !r.media && r.selectors.some(s => /^\.input:focus$/.test(s))
);
check(
  inputBaseRules.length > 0 &&
    inputBaseRules.every(r => !/outline\s*:\s*(none|0)\b/i.test(r.body)),
  'css/style.css: .input undertrykker ikke :focus-visible med outline: none'
);
check(
  inputFocusRules.every(r => !/outline\s*:\s*(none|0)\b/i.test(r.body)),
  'css/style.css: .input:focus undertrykker ikke :focus-visible med outline: none'
);

const strayOutlineNone = styleRules.filter(
  r =>
    /outline\s*:\s*(none|0)\b/i.test(r.body) &&
    !r.selectors.every(
      s => s === '#main-content:focus' || s.includes(':not(:focus-visible)')
    )
);
check(
  strayOutlineNone.length === 0,
  'css/style.css: ingen uafskærmede outline: none/0-regler uden :not(:focus-visible) (undtagen #main-content:focus)'
);

/* ---- 3. Mindst 44×44 px trykflader på ikonknapper ---- */
for (const sel of ['.theme-switch', '.nav-hamburger', '.modal-close', '.rec-nav-arrow']) {
  const baseMatching = styleRules.filter(r => !r.media && r.selectors.includes(sel));
  const minW = baseMatching.flatMap(r => getPropValues(r.body, 'min-width')).map(parsePx).filter(n => n !== null);
  const minH = baseMatching.flatMap(r => getPropValues(r.body, 'min-height')).map(parsePx).filter(n => n !== null);

  check(
    minW.some(v => v >= 44) && minH.some(v => v >= 44),
    `css/style.css: ${sel} har min-width >= 44px og min-height >= 44px`
  );

  const allMatching = styleRules.filter(r => r.selectors.includes(sel));
  const smallOverride = allMatching.some(r => {
    for (const p of ['min-width', 'min-height', 'width', 'height']) {
      for (const raw of getPropValues(r.body, p)) {
        const px = parsePx(raw);
        if (px !== null && px < 44) return true;
      }
    }
    return false;
  });
  check(
    !smallOverride,
    `css/style.css: ${sel} har ingen desktop- eller @media-regler under 44px`
  );
}

/* Tjek også inline <style> i index.html for .rec-nav-arrow */
const indexStyleMatch = indexHtml.match(/<style>([\s\S]*?)<\/style>/i);
const indexRules = indexStyleMatch ? parseRules(indexStyleMatch[1]) : [];
const indexRecArrow = indexRules.filter(r => r.selectors.includes('.rec-nav-arrow'));
const indexRecTooSmall = indexRecArrow.some(r => {
  for (const p of ['min-width', 'min-height', 'width', 'height']) {
    for (const raw of getPropValues(r.body, p)) {
      const px = parsePx(raw);
      if (px !== null && px < 44) return true;
    }
  }
  return false;
});
check(
  !indexRecTooSmall,
  'index.html: .rec-nav-arrow har ikke width/height under 44px i inline CSS'
);

/* ---- 4. Mindst 44 px højde og centreret tekst på .pill, .nav-btn og .btn-ai ---- */
for (const sel of ['.pill', '.nav-btn', '.btn-ai']) {
  const baseMatching = styleRules.filter(r => !r.media && r.selectors.includes(sel));
  const minH = baseMatching.flatMap(r => getPropValues(r.body, 'min-height')).map(parsePx).filter(n => n !== null);
  const displays = baseMatching.flatMap(r => getPropValues(r.body, 'display'));
  const alignItems = baseMatching.flatMap(r => getPropValues(r.body, 'align-items'));

  check(
    minH.some(v => v >= 44),
    `css/style.css: ${sel} har min-height >= 44px`
  );
  check(
    displays.some(d => d === 'inline-flex' || d === 'flex') &&
      alignItems.some(a => a === 'center'),
    `css/style.css: ${sel} centrerer tekst lodret (inline-flex/flex + align-items: center)`
  );

  const allMatching = styleRules.filter(r => r.selectors.includes(sel));
  const smallOverride = allMatching.some(r => {
    for (const p of ['min-height', 'height']) {
      for (const raw of getPropValues(r.body, p)) {
        const px = parsePx(raw);
        if (px !== null && px < 44) return true;
      }
    }
    return false;
  });
  check(
    !smallOverride,
    `css/style.css: ${sel} har ingen @media-regler med height/min-height under 44px`
  );
}

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
