/**
 * tests/contact_link_test.mjs — Kontakt-links må ikke navigere til forsiden
 * Kør: node tests/contact_link_test.mjs   (exit 0 = alt bestået)
 *
 * Baggrund: Nav og burger-menu har <a href="#" data-contact>Kontakt</a>.
 * Alle sider bruger <base href="/">, så "#" peger på /#. Uden
 * e.preventDefault() i [data-contact]-handleren navigerer klikket på
 * undersider (cv, about …) til forsiden i stedet for kun at åbne overlayet.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let fails = 0;
function check(name, fn) {
  try { fn(); console.log('PASS ' + name); }
  catch (e) { console.log('FAIL ' + name + ' — ' + e.message.split('\n')[0]); fails++; }
}

const src = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');

/** Udtræk en top-level funktion fra main.js (til næste top-level "function "). */
function extractFn(name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' findes ikke i js/main.js');
  const next = src.indexOf('\nfunction ', start + 1);
  return src.slice(start, next < 0 ? undefined : next);
}

check('nav: Kontakt-link beholder data-contact, data-track og tekst', () => {
  assert.match(src, /<a href="#" data-contact data-track="contact-open-header">Kontakt<\/a>/);
});

check('burger-menu: Kontakt-link beholder data-contact, data-track og tekst', () => {
  assert.match(src, /<a href="#" data-contact data-track="contact-open-mobile">Kontakt<\/a>/);
});

// Kør initContactOverlay mod en minimal fake-DOM og simulér et klik.
function runOverlay() {
  const listeners = [];
  const contactEl = { addEventListener: (type, fn) => listeners.push({ type, fn }) };
  const overlay = { querySelector: () => null, querySelectorAll: () => [] };
  let opened = 0;
  const ctx = {
    openContact: () => { opened++; },
    closeContact: () => {},
    updateProgress: () => {},
    submitContact: () => {},
    document: {
      getElementById: id => (id === 'contactOverlay' ? overlay : null),
      querySelectorAll: sel => (sel === '[data-contact]' ? [contactEl] : []),
      addEventListener: () => {},
    },
  };
  vm.runInNewContext(extractFn('initContactOverlay') + '\ninitContactOverlay();', ctx);
  const click = listeners.find(l => l.type === 'click');
  assert.ok(click, 'ingen click-listener på [data-contact]');
  const evt = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  click.fn(evt);
  return { evt, opened: () => opened };
}

check('[data-contact]-klik kalder preventDefault (ingen navigation til /#)', () => {
  const { evt } = runOverlay();
  assert.strictEqual(evt.defaultPrevented, true);
});

check('[data-contact]-klik åbner kontakt-overlayet', () => {
  const { opened } = runOverlay();
  assert.strictEqual(opened(), 1);
});

check('initPageTransitions respekterer e.defaultPrevented', () => {
  assert.match(extractFn('initPageTransitions'), /if \(e\.defaultPrevented\) return;/);
});

if (fails) { console.log(`\n${fails} test(s) fejlede`); process.exit(1); }
console.log('\nAlle tests bestået');
