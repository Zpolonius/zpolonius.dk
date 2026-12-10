/**
 * tests/vibe_test.mjs — /vibe-siden, AI-tilbuddet og GitHub-statistikken (statiske tjek)
 * Kør: node tests/vibe_test.mjs   (exit 0 = alt bestået)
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

// ---- 1. vibe.php ----
const vibe = rd('vibe.php');
check(vibe !== '', 'vibe.php findes');
check(vibe.includes('api/public_content.php') && vibe.includes('zp_public_content('), 'vibe.php filtrerer indhold med zp_public_content()');
check(vibe.includes('htmlspecialchars'), 'vibe.php escaper med htmlspecialchars');
check(vibe.includes('<base href="/">'), 'vibe.php har <base href="/">');
check(vibe.includes('<link rel="canonical" href="https://zpolonius.dk/vibe">'), 'vibe.php har canonical https://zpolonius.dk/vibe');
check(/<body[^>]*data-offer="ai"/.test(vibe), 'vibe.php: <body data-offer="ai">');
check(!vibe.includes('global-cta-bar'), 'vibe.php har ikke #global-cta-bar (finalen har sin egen CTA)');
for (const id of ['global-header', 'global-menu', 'global-contact', 'global-bottom-nav', 'global-floating-cta', 'global-footer']) {
  check(vibe.includes(`id="${id}"`), `vibe.php har #${id}`);
}
check(vibe.includes('css/vibe.css?v=1.0.0') && vibe.includes('js/vibe.js?v=1.0.0'), 'vibe.css og vibe.js indlæses med ?v=1.0.0');
check(vibe.includes('js/main.js?v='), 'vibe.php indlæser js/main.js');
check(/class="[^"]*vibe-cta[^"]*"[^>]*data-contact[^>]*data-topic="AI &amp; automation"[^>]*data-track="contact-open-vibe-ai"|data-topic="AI &amp; automation"[^>]*data-track="contact-open-vibe-ai"/.test(vibe), 'finale-CTA har data-contact, data-topic og data-track');
check(vibe.includes('Kom i gang med AI →') && vibe.includes('Første snak er gratis'), 'finalen har AI-CTA og mikrotekst');
check(vibe.includes('Vil du også i gang med AI? Lad os tage en uforpligtende snak om, hvor det kan spare dig tid.'), 'finalen har AI-teksten');
check(vibe.includes('github_stats.php'), 'vibe.php læser GitHub-cachen via biblioteket');
check(/\$vibe\s*=.*\['vibe'\]|array_key_exists\('vibe'/.test(vibe) || vibe.includes("'vibe'"), 'vibe.php læser vibe-nøglen fra content.json');
check(/standard|default/i.test(vibe) && vibe.includes('admin.html'), 'vibe.php forklarer at standardlisterne skal holdes i sync med admin.html');
for (const n of ['linkedin-opslag', 'dev-review-loop', 'darkio-issue', 'tirsdag-issue', 'projekt-issue', 'traenings-gennemgang', 'zpolonius.dk', 'DarkIO', 'Tirsdag 2.0', 'agent_control_tower', 'Skafferiet', 'CheckoutChecker']) {
  check(vibe.includes(n) && rd('admin.html').includes(n), `standardindhold "${n}" findes i både vibe.php og admin.html`);
}
check(/accent|\['blue',\s*'green',\s*'purple'\]/.test(vibe) && vibe.includes("'purple'"), 'vibe.php tillader kun kendte accentværdier');
check(vibe.includes("https://"), 'vibe.php kræver https:// for projekt-url');

// ---- 2. CSS + JS ----
const css = rd('css/vibe.css'), js = rd('js/vibe.js');
check(css !== '' && js !== '', 'css/vibe.css og js/vibe.js findes');
check(css.includes('prefers-reduced-motion'), 'vibe.css håndterer prefers-reduced-motion');
check(css.includes('overflow-x: clip') || css.includes('overflow-x:clip'), 'vibe.css bruger overflow-x: clip');
check(css.includes('position: sticky') || css.includes('position:sticky'), 'vibe.css har sticky scener');
check(/var\(--bg\)/.test(css) && /var\(--text\)/.test(css) && /var\(--border-md\)/.test(css), 'vibe.css bruger sidens tokens (--bg, --text, --border-md)');
check(!/light-dark\(/.test(css), 'vibe.css bruger ikke light-dark() (sidens data-theme styrer temaet)');
check((js.match(/requestAnimationFrame\(frame\)/g) || []).length >= 1 && js.includes("addEventListener('scroll'"), 'vibe.js har én scroll-løkke (rAF)');
check(js.includes("fetch('api/github.php") && js.includes("credentials: 'same-origin'"), "vibe.js henter api/github.php i baggrunden med credentials: 'same-origin'");
check(js.includes('prefers-reduced-motion'), 'vibe.js respekterer prefers-reduced-motion');
check(!/\.style\.(top|left|right|bottom|width|height)\s*=/.test(js.replace(/el\.style\.height\s*=\s*(''|el\.offsetHeight \+ 'px')/g, '')), 'vibe.js animerer kun transform/opacity (ingen top/left/width pr. frame; msg-højden låses kun mod layoutskift)');
check(js.includes('scaleX(') && js.includes('translate(') && /\.v-head[^}]*will-change: transform/.test(css), 'HEAD-mærke og statusbjælke animeres med transform');
check(js.includes('scramble'), 'vibe.js har scramble-dekodning');

// ---- 3. main.js: tilbud og links ----
const main = rd('js/main.js');
check(/const OFFERS\s*=/.test(main), 'main.js har ét OFFERS-map');
check(/checkout\s*:/.test(main) && /\bai\s*:/.test(main), 'OFFERS har checkout og ai');
check(main.includes('document.body.dataset.offer'), 'aktivt tilbud læses fra document.body.dataset.offer');
check(main.includes('Kom i gang med AI →') && main.includes('Kontakt – kom i gang med AI') && main.includes('AI & automation'), 'AI-tilbuddets tekster findes');
check(main.includes('En god kop kaffe<br>og en snak om AI'), 'AI-tilbuddets modaltitel findes');
check(main.includes('Tjek min checkout →') && main.includes('Kontakt – tjek min checkout'), 'checkout-tilbuddets tekster er bevaret');
check(/INLINE_CTAS\s*=[\s\S]*?\.vibe-cta/.test(main), "'.vibe-cta' er med i INLINE_CTAS (X1)");
check(main.includes('dataset.topic') || main.includes("getAttribute('data-topic')"), 'openContact læser data-topic');
check((main.match(/href="vibe"/g) || []).length >= 3 && main.includes('Vibe-kode'), 'nav, burgermenu og footer linker til "Vibe-kode"');
check(/nav-secondary"><a href="vibe">Vibe-kode/.test(main), 'desktop-nav har Vibe-kode som nav-secondary');
// tidligere rettelser holder stadig
check(main.includes('function initSkipLink') && main.includes('initCtaVisibility'), 'skip-link og X1-logik er bevaret');
check(main.includes('window.initGlobalBento') && main.includes('function openContact') && main.includes('renderCardHand'), 'initGlobalBento, openContact og renderCardHand er bevaret');

// ---- 4. Forside, sitemap, llms.txt, gitignore, config ----
const index = rd('index.html');
check(/Vibe-kode<\/h2>/.test(index) && index.includes('href="vibe"') && index.includes('Jeg bygger med AI. Se commits, skills og projekter – live.'), 'forsiden har Vibe-kode-teaser med tekst og link');
check(index.includes('Åbn vibe-kode →') && !/vibe[^>]*class="[^"]*(hero-btn-primary|btn-primary)/.test(index), 'teaseren er et sekundært link (ikke primær CTA)');
check(index.includes('git log --oneline') && index.includes('Hele zpolonius.dk er bygget sammen med AI-agenter'), 'forsidens Vibe-kode-teaser har terminal-forhåndsvisning (git log --oneline)');
check(index.includes('Tjek min checkout'), 'forsidens primære tilbud er stadig "Tjek min checkout"');
check(rd('sitemap.php').includes('"vibe"'), 'sitemap.php indeholder vibe');
check(/zpolonius\.dk\/vibe/.test(rd('llms.txt')), 'llms.txt nævner /vibe');
const gi = rd('.gitignore');
check(gi.includes('data/github-cache'), '.gitignore dækker data/github-cache*');
const cfg = rd('api/config.example.php');
check(cfg.includes('GITHUB_USER') && cfg.includes('GITHUB_TOKEN') && cfg.includes('GITHUB_API_BASE'), 'config.example.php dokumenterer GITHUB_USER, GITHUB_TOKEN og GITHUB_API_BASE');
check(!/^define\('GITHUB_/m.test(cfg), 'GITHUB_*-konstanterne er udkommenteret i config.example.php');

// ---- 5. GitHub-filer ----
for (const f of ['api/github_stats.php', 'api/github.php']) {
  const src = rd(f);
  check(src !== '', `${f} findes`);
  check(!/\bcurl_close\s*\(/.test(src), `${f} bruger ikke curl_close()`);
}
check(rd('api/github_stats.php').includes('data/github-cache.json'), 'cache ligger i data/github-cache.json');

// ---- 6. admin.html ----
const admin = rd('admin.html');
check(admin.includes("showSection('vibe')") && /vibe\s*:\s*\{\s*title/.test(admin), 'admin har sidebar-punkt og sectionMeta for vibe');
check(admin.includes('function renderVibe') && admin.includes('renderers') && /vibe:\s*renderVibe/.test(admin), 'admin har renderVibe i renderers');
check(/deleteEntry[\s\S]{0,900}'vibe-skill'|'vibe-skill'[\s\S]{0,900}deleteEntry/.test(admin) && admin.includes("'vibe-project'"), 'deleteEntry håndterer vibe-skills og -projekter');
check(admin.includes('data.vibe') && admin.includes('moveVibe'), 'admin redigerer data.vibe og kan flytte elementer');
check(/escAttr\(\s*s\.name/.test(admin) || /escAttr\(\s*(it|item|p)\.name/.test(admin), 'admin escaper vibe-værdier med escAttr');

// ---- 6b. Billeder, sidetekster og skill-links ----
check(admin.includes("createUploadZone('vp-image','cover'") && admin.includes("getUploadPath('vp-image'") && admin.includes('image_alt'), 'admin: projektbillede via createUploadZone/getUploadPath + alt-tekst');
check(admin.includes('VIBE_TEXT_FIELDS') && admin.includes('syncVibeTexts') && /currentSection === 'vibe'/.test(admin), 'admin: Sidetekster synkroniseres i saveAll');
check(admin.includes('Link til GitHub (valgfrit)') && admin.includes("https://github.com/"), 'admin: skill-link kun til github.com');
check(vibe.includes("preg_match('#^assets/") && vibe.includes("'..'") && vibe.includes('loading="lazy"') && vibe.includes('decoding="async"') && vibe.includes('width="840"'), 'vibe.php: billeder kun fra assets/ (uden ..), lazy, async og reserveret størrelse');
check(vibe.includes('https://github\\.com/') && vibe.includes('rel="noopener"'), 'vibe.php: skill-link kun til github.com med rel=noopener');
for (const k of ['hero_title', 'hero_lead', 'stats_title', 'git_title', 'git_lead', 'skills_title', 'skills_lead', 'projects_title', 'final_lead']) {
  check(vibe.includes("'" + k + "'") && admin.includes(k), `vibe.texts.${k} findes i vibe.php og admin.html`);
}
check(js.includes('tabIndex = up ? 0 : -1') && js.includes('pointerEvents') && !js.includes("toggleAttribute('inert'"), 'vibe.js: kun linket på nedadvendte skills er inaktivt (ikke hele kortet)');
check(js.includes('v-sr') && css.includes('.v-sr'), 'tællere har skjult tekst til skærmlæsere');
check(css.includes('overflow: clip') && js.includes("addEventListener('focusin'"), 'sticky scener bruger overflow: clip, og fokus på projektkort scroller siden');
check(js.includes('vibe-cta-live') && rd('js/main.js').includes("classList.contains('is-hidden')"), 'skjult finale-CTA tæller ikke i X1-logikken');
check(/target="_blank" rel="noopener"/.test(vibe.split("class=\"n v-mono\" href")[1] || ''), 'skill-links åbner som projekt-links (target=_blank, rel=noopener)');
check(!/v-build \.v-lead\s*\{\s*display:\s*none/.test(css), 'hero_lead skjules ikke på telefoner');
check(!vibe.includes('zp_gh_refresh(') && js.includes("main.dataset.ghEmpty"), 'vibe.php refresher aldrig synkront; JS henter manglende data');
check(/\.v-shot/.test(css) && js.includes('.v-shot'), 'parallax ligger på skærmbilledet');

// ---- 6c. Agent-opstart (#42) + viewport-drevne scener ----
check(vibe.includes('HTTP_SAVE_DATA') && vibe.includes('data-save-data'), 'vibe.php eksponerer HTTP_SAVE_DATA som data-save-data');
check(vibe.includes('id="vibeBoot"') && /id="vibeBootWin"[^>]*aria-hidden="true"/.test(vibe), 'vibe.php har #vibeBoot med aria-hidden="true" på agentvinduet');
check(vibe.includes('id="vibeBootSkip"') && vibe.includes('Spring over') && vibe.includes('id="vibeReplayBadge"') && vibe.includes('bygget af AI · se igen'), 'vibe.php har Spring over-knap og hjørne-badge til replay');
check(/id="vibeTitle"[^>]*tabindex="-1"/.test(vibe), 'vibeTitle har tabindex="-1" til fokus ved Spring over');
check(css.includes('.vibe-booting') && css.includes('.v-boot-skip') && /min-height:\s*44px/.test(css) && /min-width:\s*44px/.test(css), 'vibe.css har .vibe-booting og >=44px Spring over-knap');
check(css.includes('.v-agent-badge') && !/height:\s*(260|280|300|340)vh/.test(css), 'vibe.css har hjørne-badge og kompakte scene-højder uden 260-340vh tracks');
check(js.includes('prefers-reduced-data') && js.includes('saveData') && js.includes('IntersectionObserver'), 'vibe.js tjekker prefers-reduced-data, saveData og bruger IntersectionObserver til scener');
check(js.includes('byg min vibe-side') && js.includes('Skriver overskrift') && js.includes('Henter GitHub-data') && js.includes('Tegner aktivitetskort') && js.includes('✓ Færdig'), 'vibe.js har den komplette agent-opstartstekst og tool calls');

// ---- 7. Versioner ----
const pages = [];
for (const f of fs.readdirSync(root)) {
  if (/\.(php|html)$/.test(f) && f !== 'admin.html') pages.push(f);
}
const STYLE_VERSION = '1.5.6';
const MAIN_VERSION = '1.5.8';
let bad = [];
for (const f of pages) {
  const src = rd(f);
  const s = src.match(/css\/style\.css\?v=([\d.]+)/g), m = src.match(/js\/main\.js\?v=([\d.]+)/g);
  if (s && !s.every(x => x.endsWith('=' + STYLE_VERSION))) bad.push(f + ' style.css');
  if (m && !m.every(x => x.endsWith('=' + MAIN_VERSION))) bad.push(f + ' main.js');
}
check(bad.length === 0, `style.css er ${STYLE_VERSION} og main.js er ${MAIN_VERSION} på alle sider` + (bad.length ? ' — forkert: ' + bad.join(', ') : ''));
check(
  pages.some(f => rd(f).includes(`css/style.css?v=${STYLE_VERSION}`)) && vibe.includes(`js/main.js?v=${MAIN_VERSION}`),
  'versionerne er faktisk bumpet (ikke bare fraværende)'
);

console.log(fails ? `\n${fails} fejl` : '\nAlle tests bestået');
process.exit(fails ? 1 : 0);
