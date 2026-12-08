/**
 * tests/remove_origami_test.mjs — Issue #54: origami-tranen er fjernet og .vibe-teaser bevaret
 * Kør: node tests/remove_origami_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const rd = f => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '');

let fails = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) fails++;
}

// ---- 1. Ingen HTML/PHP-sider indlæser js/origami.js eller origami-markup ----
const pages = fs.readdirSync(root).filter(f => /\.(html|php)$/i.test(f));
const withScript = pages.filter(f => /origami\.js/i.test(rd(f)));
check(
  withScript.length === 0,
  'ingen HTML/PHP-sider indlæser js/origami.js' + (withScript.length ? ' — fundet i: ' + withScript.join(', ') : '')
);

const origamiMarkupRe = /origami-(?:layer|route|trail|bird|bob|sheet|wing|landing|note|back)|has-origami/i;
const withMarkup = pages.filter(f => origamiMarkupRe.test(rd(f)));
check(
  withMarkup.length === 0,
  'ingen HTML/PHP-sider indeholder origami-markup eller -klasser' + (withMarkup.length ? ' — fundet i: ' + withMarkup.join(', ') : '')
);

// ---- 2. js/origami.js er slettet ----
check(
  !fs.existsSync(path.join(root, 'js', 'origami.js')),
  'js/origami.js er fjernet fra repoet'
);

// ---- 3. js/main.js har ingen resterende origami-hooks ----
const mainJs = rd('js/main.js');
check(
  !/origami/i.test(mainJs),
  'js/main.js har ingen rester af origami-selektorer eller -hooks'
);

// ---- 4. css/style.css har ingen resterende origami-variabler, -klasser eller keyframes ----
const styleCss = rd('css/style.css');
check(
  !/--origami-|--paper(?:-ink)?\b|\.origami-|\.has-origami|@keyframes\s+origami|#origamiTrail/i.test(styleCss),
  'css/style.css har ingen origami-CSS-variabler, -regler eller -keyframes'
);

// ---- 5. index.html bevarer .vibe-teaser split-kort og har ingen GitHub-API-kald ved load ----
const indexHtml = rd('index.html');
check(
  /<section[^>]*class="[^"]*\bvibe-teaser\b[^"]*"/.test(indexHtml) &&
    indexHtml.includes('class="vibe-teaser-body"') &&
    indexHtml.includes('class="vibe-teaser-copy"'),
  'index.html bevarer .vibe-teaser split-kortet'
);
check(
  indexHtml.includes('class="vibe-teaser-term"') && indexHtml.includes('git log --oneline'),
  'index.html bevarer .vibe-teaser-term med git log --oneline'
);
check(
  /href="vibe"/.test(indexHtml),
  'index.html linker stadig til vibe'
);
check(
  !/api\/github\.php|api\.github\.com/i.test(indexHtml),
  'index.html laver ingen eksterne/lokale GitHub-API-kald ved indlæsning'
);
check(
  indexHtml.includes('class="scroll-hint"'),
  'index.html bevarer .scroll-hint i hero'
);

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
