/**
 * tests/upload_zone_escaping_test.mjs — stored/self-XSS i upload-zonerne i admin.html
 *
 * Filnavne og stier (fra content.json eller fra serverens svar) må aldrig
 * sættes rå ind i HTML. De skal enten igennem escAttr(...) i template-strengen
 * eller sættes med .textContent / .value / .src (DOM-egenskaber, ikke HTML).
 *
 * Testen er statisk (læser kildeteksten) og kører derudover selve
 * template-funktionerne med ondsindede filnavne og tjekker outputtet.
 *
 * Kør: node tests/upload_zone_escaping_test.mjs   (exit 0 = alt bestået)
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');

let fails = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) fails++;
}

// Klip en top-level funktion ud af admin.html (fra "function navn(" til næste top-level "function ").
function extractFn(name) {
  const start = admin.search(new RegExp('^[ \\t]*function ' + name + '\\(', 'm'));
  if (start < 0) return '';
  const rest = admin.slice(start + 1);
  const next = rest.search(/\r?\n[ \t]*function [A-Za-z0-9_]+\(/);
  return next < 0 ? admin.slice(start) : admin.slice(start, start + 1 + next);
}

const UPLOAD_FNS = ['createUploadZone', 'createFileZone', 'createPositionSelector'];
const fnSrc = Object.fromEntries(UPLOAD_FNS.map(n => [n, extractFn(n)]));

// ---- 1. Statisk: ingen rå interpolation af stier/filnavne i templates ----
// Variabler, der må interpoleres rå: id/folder er hårdkodede konstanter fra kaldestederne.
const ALLOWED_RAW = new Set(['id', 'folder']);
for (const name of UPLOAD_FNS) {
  const src = fnSrc[name];
  check(src.length > 0, `${name}() findes i admin.html`);
  const raw = [];
  // Find alle ${ ... } i funktionen og kig på det yderste udtryk.
  for (const m of src.matchAll(/\$\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)) {
    const expr = m[1].trim();
    if (ALLOWED_RAW.has(expr)) continue;
    if (/^escAttr\(/.test(expr)) continue;
    // Ternære der kun vælger mellem faste strenge / escapede værdier (fx `${currentPath?'show':''}`)
    if (/^[\w.]+\s*\?\s*'[^']*'\s*:\s*'[^']*'$/.test(expr)) continue;
    // Ternære hvis grene er nested templates — grenene tjekkes selv af regex'en
    if (/^[\w.]+\s*\?\s*`/.test(expr)) continue;
    raw.push(expr);
  }
  check(raw.length === 0, `${name}() interpolerer ingen uescapede værdier` + (raw.length ? ` (fandt: ${raw.join(' | ')})` : ''));
}

// Upload-handlerne skal sætte navn/sti via textContent/value/src — aldrig innerHTML.
for (const name of ['uploadImage', 'uploadFile', 'clearUpload']) {
  const src = extractFn(name);
  check(src.length > 0, `${name}() findes i admin.html`);
  check(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(src),
    `${name}() bruger ikke innerHTML/insertAdjacentHTML til serverens svar`);
}
check(/prevname-' \+ id\)\.textContent = res\.name/.test(extractFn('uploadImage')),
  'uploadImage() viser res.name via textContent');
check(/prevname-' \+ id\)\.textContent = res\.name/.test(extractFn('uploadFile')),
  'uploadFile() viser res.name via textContent');

// ---- 2. Dynamisk: kør template-funktionerne med ondsindede input ----
const escSrc = extractFn('escAttr');
check(escSrc.length > 0, 'escAttr() findes i admin.html');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(escSrc + '\n' + UPLOAD_FNS.map(n => fnSrc[n]).join('\n') +
  '\nthis.api = { createUploadZone, createFileZone, createPositionSelector };', ctx);
const { createUploadZone, createFileZone, createPositionSelector } = ctx.api;

const evilName = '"><img src=x onerror=alert(1)>.png';
const evilPath = 'assets/cover/' + evilName;
const imgHtml = createUploadZone('t-cover', 'cover', evilPath);
const fileHtml = createFileZone('t-file', 'assets/docs/"><svg onload=alert(1)>.pdf');
const posHtml = createPositionSelector('t-pos', '1%;"><img src=x onerror=alert(1)> 2%', evilPath);

for (const [label, html] of [['createUploadZone', imgHtml], ['createFileZone', fileHtml], ['createPositionSelector', posHtml]]) {
  check(!/<img src=x|<svg onload/i.test(html), `${label}() med ondsindet filnavn indsætter ingen nye tags`);
  check(html.includes('&quot;&gt;&lt;'), `${label}() escaper anførselstegn og vinkelparenteser i input`);
}
check(imgHtml.includes('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;.png</div>'),
  'createUploadZone() viser filnavnet escapet som tekst i preview-navnet');
check(posHtml.includes('left:50%; top:50%;'),
  'createPositionSelector() falder tilbage til 50% 50% ved ugyldig fokus-værdi');
check(createPositionSelector('t-pos', '26% 79%').includes('left:26%; top:79%;'),
  'createPositionSelector() bevarer gyldige fokus-værdier');

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
