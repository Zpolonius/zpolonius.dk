/**
 * tests/contrast_wcag_aa_test.mjs — WCAG 2.1 AA tekst- og kantkontrast i lys og mørk tilstand (#49)
 * Kør: node tests/contrast_wcag_aa_test.mjs   (exit 0 = alt bestået)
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

/* ---- WCAG 2.1 relativ luminans, alpha-komposit og kontrast ---- */
function parseColor(raw) {
  const s = raw.trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] !== undefined ? Number(rgba[4]) : 1,
    };
  }
  throw new Error(`Ukendt farveformat: ${raw}`);
}

function compositeOver(fg, bg) {
  const a = fg.a;
  return {
    r: a * fg.r + (1 - a) * bg.r,
    g: a * fg.g + (1 - a) * bg.g,
    b: a * fg.b + (1 - a) * bg.b,
    a: 1,
  };
}

function linearize(channel8Bit) {
  const c = channel8Bit / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(rgb) {
  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

function contrastRatio(fgRaw, bgRaw) {
  const bg = parseColor(bgRaw);
  const fg = parseColor(fgRaw);
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/* ---- CSS-blokparser ---- */
function extractBlock(source, startRegex) {
  const m = startRegex.exec(source);
  if (!m) return null;
  let i = m.index + m[0].length;
  let depth = 1;
  let body = '';
  while (i < source.length && depth > 0) {
    const ch = source[i++];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    if (depth > 0) body += ch;
  }
  return body;
}

function parseVars(block) {
  const vars = {};
  if (!block) return vars;
  const clean = block.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(clean)) !== null) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

/* ---- 1. Hent tema-tokens fra css/style.css og hero fra index.html ---- */
const darkBlock = extractBlock(styleCss, /:root\s*\{/);
const lightAttrBlock = extractBlock(styleCss, /\[data-theme="light"\]\s*\{/);
const lightMediaOuter = extractBlock(styleCss, /@media\s*\(prefers-color-scheme:\s*light\)\s*\{/);
const lightMediaBlock = lightMediaOuter
  ? extractBlock(lightMediaOuter, /:root:not\(\[data-theme="dark"\]\)\s*\{/)
  : null;

const heroDarkBlock = extractBlock(indexHtml, /\.hero\s*\{/);
const heroLightAttrBlock = extractBlock(indexHtml, /\[data-theme="light"\]\s+\.hero\s*\{/);
const heroLightMediaOuter = extractBlock(indexHtml, /@media\s*\(prefers-color-scheme:\s*light\)\s*\{/);
const heroLightMediaBlock = heroLightMediaOuter
  ? extractBlock(heroLightMediaOuter, /:root:not\(\[data-theme="dark"\]\)\s+\.hero\s*\{/)
  : null;

const modes = [
  { name: 'dark (:root)', vars: parseVars(darkBlock), heroVars: parseVars(heroDarkBlock) },
  { name: 'light ([data-theme="light"])', vars: parseVars(lightAttrBlock), heroVars: parseVars(heroLightAttrBlock) },
  { name: 'light (@media prefers-color-scheme)', vars: parseVars(lightMediaBlock), heroVars: parseVars(heroLightMediaBlock) },
];

for (const mode of modes) {
  const { name, vars, heroVars } = mode;
  check(Boolean(vars['--bg']) && Boolean(vars['--bg-deep']), `${name}: --bg og --bg-deep er defineret`);
  check(Boolean(vars['--text-ghost']), `${name}: --text-ghost er defineret i css/style.css`);
  check(Boolean(vars['--border-control']), `${name}: --border-control er defineret i css/style.css`);
  const heroFaint = heroVars['--hero-faint'] || vars['--hero-faint'];
  check(Boolean(heroFaint), `${name}: --hero-faint er defineret`);

  if (vars['--text-ghost'] && vars['--bg'] && vars['--bg-deep']) {
    const crBg = contrastRatio(vars['--text-ghost'], vars['--bg']);
    const crDeep = contrastRatio(vars['--text-ghost'], vars['--bg-deep']);
    check(
      crBg >= 4.5 && crDeep >= 4.5,
      `${name}: --text-ghost (${vars['--text-ghost']}) >= 4.5:1 mod --bg (${crBg.toFixed(2)}:1) og --bg-deep (${crDeep.toFixed(2)}:1)`
    );
  }

  if (heroFaint && vars['--bg'] && vars['--bg-deep']) {
    const crBg = contrastRatio(heroFaint, vars['--bg']);
    const crDeep = contrastRatio(heroFaint, vars['--bg-deep']);
    check(
      crBg >= 4.5 && crDeep >= 4.5,
      `${name}: --hero-faint (${heroFaint}) >= 4.5:1 mod --bg (${crBg.toFixed(2)}:1) og --bg-deep (${crDeep.toFixed(2)}:1)`
    );
  }

  if (vars['--border-control'] && vars['--bg'] && vars['--bg-deep']) {
    const crBg = contrastRatio(vars['--border-control'], vars['--bg']);
    const crDeep = contrastRatio(vars['--border-control'], vars['--bg-deep']);
    check(
      crBg >= 3.0 && crDeep >= 3.0,
      `${name}: --border-control (${vars['--border-control']}) >= 3.0:1 mod --bg (${crBg.toFixed(2)}:1) og --bg-deep (${crDeep.toFixed(2)}:1)`
    );
  }
}

/* ---- 2. Tjek minimums-alpha på --text-ghost (lys) og --hero-faint (lys/mørk) ---- */
const lightGhostAlpha = parseColor(modes[1].vars['--text-ghost'] || 'rgba(0,0,0,0)').a;
check(lightGhostAlpha >= 0.58, `light --text-ghost alpha (${lightGhostAlpha}) >= 0.58`);

const darkHeroFaintAlpha = parseColor(modes[0].heroVars['--hero-faint'] || modes[0].vars['--hero-faint'] || 'rgba(255,255,255,0)').a;
const lightHeroFaintAlpha = parseColor(modes[1].heroVars['--hero-faint'] || modes[1].vars['--hero-faint'] || 'rgba(0,0,0,0)').a;
check(darkHeroFaintAlpha >= 0.50, `dark --hero-faint alpha (${darkHeroFaintAlpha}) >= 0.50`);
check(lightHeroFaintAlpha >= 0.58, `light --hero-faint alpha (${lightHeroFaintAlpha}) >= 0.58`);

/* ---- 3. Tjek at alle 7 interaktive kontrol-selektorer bruger var(--border-control) ---- */
const cleanCss = styleCss.replace(/\/\*[\s\S]*?\*\//g, '');
const controlSelectors = [
  '.input',
  '.pill',
  '.btn-outline',
  '.theme-switch',
  '.nav-hamburger',
  '.modal-close',
  '.btn-cookie-decline',
];

for (const sel of controlSelectors) {
  const escaped = sel.replace('.', '\\.');
  const ruleRe = new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, 'g');
  const bodies = [];
  let m;
  while ((m = ruleRe.exec(cleanCss)) !== null) {
    bodies.push(m[1]);
  }
  const withBorder = bodies.filter(b => /(?:^|;)\s*border(?:-color)?\s*:/.test(b));
  check(
    withBorder.length > 0 && withBorder.every(b => /border(?:-color)?\s*:[^;]*var\(--border-control\)/.test(b)),
    `${sel} bruger var(--border-control) i alle kant-definitioner (${withBorder.length} blok(ke))`
  );
}
check(
  !/\.pill:hover\s*\{[^}]*var\(--border(?:-md)?\)/.test(cleanCss),
  '.pill:hover nedgraderer ikke kantkontrasten til --border eller --border-md'
);

/* ---- 4. Dekorative skillelinjer bevarer --border / --border-md ---- */
check(
  /\.nav\s*\{[^}]*var\(--border\)/.test(cleanCss) &&
  /\.section-header\s*\{[^}]*var\(--border\)/.test(cleanCss) &&
  /\.bento-grid\s+\.bento-cell\s*\{[^}]*var\(--border-md\)/.test(cleanCss),
  'dekorative skillelinjer og kortkanter bevarer --border / --border-md'
);

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
