/* ============================================
   /VIBE — scroll-motor til vibe.php
   Én rAF-løkke, kun transform/opacity, sticky scener, ingen scroll-hijacking.
   Uden JS eller med prefers-reduced-motion vises alt fladt i sin endelige
   tilstand af css/vibe.css (så her sker der kun baggrundsopdatering af cachen).
   ============================================ */
(function () {
  'use strict';

  const $ = s => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const main = document.getElementById('vibe');
  if (!main) return;

  /* ---------- GitHub-data ----------
     Siden blokerer aldrig på GitHub. Er cachen forældet, opdateres den i baggrunden, så næste
     besøgende får friske tal. Mangler der data helt, hentes de nu, og siden genindlæses én gang. */
  if (main.dataset.ghEmpty === '0') {
    try { sessionStorage.removeItem('vibe-gh-reload'); } catch (e) {}
  }

  if (main.dataset.ghStale === '1') {
    const empty = main.dataset.ghEmpty === '1';
    const note = document.getElementById('vGhNote');
    setTimeout(() => {
      fetch('api/github.php', { credentials: 'same-origin' })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
        .then(() => {
          if (!empty) return;
          let again = false;
          try { again = sessionStorage.getItem('vibe-gh-reload') === '1'; sessionStorage.setItem('vibe-gh-reload', '1'); } catch (e) { again = true; }
          if (!again) location.reload();
          else if (note) note.textContent = 'GitHub-data kunne ikke vises lige nu.';
        })
        .catch(() => { if (empty && note) note.textContent = 'GitHub-data er ikke tilgængelige lige nu.'; });
    }, empty ? 0 : 1500);
  }

  if (reduce || !document.documentElement.classList.contains('vibe-motion')) return;

  // Seedet tilfældighed, så finalens fliser ligger ens hver gang
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  /* ---------- 1. Siden bygger sig selv ---------- */
  const term = $('#vTerm'), browser = $('#vBrowser');
  const blocks = [...document.querySelectorAll('.v-blk')];
  const LINES = term ? [...term.querySelectorAll('span')].map(s => [s.className, s.textContent]) : [];
  let lastTerm = null;
  function build(p) {
    if (!term || !LINES.length) return;
    const n = LINES.length, span = 0.86 / n;
    let html = '', typing = -1;
    LINES.forEach(([cls, txt], i) => {
      const t = seg(p, 0.04 + i * span, 0.04 + (i + 0.8) * span);
      if (t <= 0) return;
      if (t < 1) typing = i;
      html += `<span class="${esc(cls)}">${esc(txt.slice(0, Math.ceil(txt.length * t)))}</span>${t < 1 ? '' : '\n'}`;
    });
    if (typing < 0) html += '<span class="v-cursor"></span>';
    if (html !== lastTerm) { term.innerHTML = html; lastTerm = html; }
    blocks.forEach(b => {
      const i = +b.dataset.at, t = ease(seg(p, 0.04 + i * span + span * 0.5, 0.04 + (i + 1) * span + span * 0.3));
      b.style.opacity = t;
      b.style.transform = `translateY(${(1 - t) * 18}px) scale(${0.96 + 0.04 * t})`;
    });
    if (browser) browser.classList.toggle('done', p > 0.93);
  }

  /* ---------- 2. Tællere + aktivitetskort ---------- */
  const odos = [...document.querySelectorAll('.v-odo-n')];
  odos.forEach(el => {
    const to = String(el.dataset.to || '0').replace(/\D/g, '') || '0';
    el.dataset.to = to;
    // Tallet står som skjult tekst til skærmlæsere; rullehjulene er kun pynt
    el.innerHTML = `<span class="v-sr">${to}</span>` + [...to].map(() => `<span class="v-odo-col" aria-hidden="true"><span>${'0123456789012345678901234567890'.split('').map(d => `<b>${d}</b>`).join('')}</span></span>`).join('');
  });
  let odoDone = false;
  function rollOdos(on) {
    odos.forEach((el, k) => {
      [...el.querySelectorAll('.v-odo-col > span')].forEach((col, i) => {
        const d = +el.dataset.to[i];
        col.style.transitionDelay = (k * 0.15 + i * 0.12) + 's';
        col.style.transform = on ? `translateY(-${20 + d}em)` : 'translateY(0)';
      });
    });
  }
  const heat = $('#vHeat'), heatN = $('#vHeatN');
  const cells = heat ? [...heat.children] : [];
  const counts = cells.map(c => +(c.dataset.n || 0));
  cells.forEach(c => c.classList.remove('on')); // serveren leverer den endelige tilstand; her tændes de med scroll
  if (heatN) {
    // Fast bredde (endelige tal) så tickende tal ikke flytter resten af linjen
    heatN.style.display = 'inline-block';
    heatN.style.minWidth = heatN.textContent.length + 'ch';
    heatN.style.textAlign = 'right';
    heatN.textContent = '0';
  }
  let lit = 0;
  function stats(p) {
    if (!odoDone && p > 0.02 && odos.length) { odoDone = true; rollOdos(true); }
    if (!cells.length) return;
    const target = Math.round(ease(seg(p, 0.12, 0.9)) * cells.length);
    if (target === lit) return;
    for (let k = Math.min(lit, target); k < Math.max(lit, target); k++) if (counts[k]) cells[k].classList.toggle('on', k < target);
    lit = target;
    let sum = 0; for (let k = 0; k < target; k++) sum += counts[k];
    if (heatN) heatN.textContent = sum.toLocaleString('da-DK');
  }

  /* ---------- 3. Git-graf + dekodning ---------- */
  const gitEl = $('#vGit'), head = $('#vHead');
  const items = gitEl ? [...gitEl.querySelectorAll('.v-commit')] : [];
  const LANE_COLORS = ['var(--blue)', 'var(--green)', 'var(--v-purple)'];
  const GLYPHS = '!<>-_\\/[]{}=+*^?#ABCDEFabcdef0123456789';
  items.forEach(it => { const m = it.querySelector('.msg'); if (m) m.dataset.full = m.textContent; });

  // Beskeden "dekodes": tegn afsløres fra venstre; til sidst står den præcise originaltekst
  // Højden låses til den endelige, så linjeskift i de dekodede tegn ikke får kortene til at hoppe
  function scramble(el, text) {
    cancelAnimationFrame(el._raf);
    el.textContent = text;
    el.style.height = el.offsetHeight + 'px';
    el.style.overflow = 'hidden';
    const chars = Array.from(text), start = performance.now(), dur = 700;
    const step = now => {
      const t = clamp((now - start) / dur);
      if (t >= 1) { el.textContent = text; el.style.height = ''; el.style.overflow = ''; return; }
      const n = Math.floor(chars.length * t);
      el.textContent = chars.slice(0, n).join('') + chars.slice(n).map(ch => (ch === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('');
      el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }
  function unscramble(el, text) { cancelAnimationFrame(el._raf); el.textContent = text; el.style.height = ''; el.style.overflow = ''; }

  let geo = null;
  function layoutGit() {
    if (!gitEl || !items.length) return;
    const svg = gitEl.querySelector('svg');
    svg.innerHTML = '';
    const NS = 'http://www.w3.org/2000/svg';
    const narrow = innerWidth <= 860, x0 = narrow ? 18 : 40, step = narrow ? 11 : 22;
    const n = items.length;
    const ys = items.map(it => it.offsetTop + it.offsetHeight / 2);
    const lanes = items.map(it => +it.dataset.lane || 0);
    const xOf = k => x0 + k * step;
    const paths = [];
    const addPath = (d, color, from, to) => {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', d); el.setAttribute('stroke', color);
      svg.appendChild(el);
      const len = el.getTotalLength();
      el.style.strokeDasharray = len;
      paths.push({ el, len, from, to });
    };
    if (n > 1) addPath(`M${x0},${ys[0]} L${x0},${ys[n - 1]}`, LANE_COLORS[0], ys[0], ys[n - 1]);
    // Sidegrene: ét spor pr. repo; grenen forlader hovedsporet før sit første commit og vender tilbage efter det sidste
    for (let k = 1; k < 3; k++) {
      const idx = lanes.map((l, i) => (l === k ? i : -1)).filter(i => i >= 0);
      if (!idx.length) continue;
      const a = idx[0], b = idx[idx.length - 1], x = xOf(k);
      const y0 = a > 0 ? ys[a - 1] : ys[a] - 24;
      const d0 = Math.min(40, ys[a] - y0);
      let d = `M${x0},${y0} C${x},${y0} ${x},${y0} ${x},${y0 + d0} `;
      let to = ys[b];
      if (b < n - 1) {
        const y1 = ys[b + 1], d1 = Math.min(40, y1 - ys[b]);
        d += `L${x},${y1 - d1} C${x},${y1} ${x},${y1} ${x0},${y1}`;
        to = y1;
      } else {
        d += `L${x},${ys[b]}`;
      }
      addPath(d, LANE_COLORS[k], y0, to);
    }
    const dots = ys.map((y, i) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', xOf(lanes[i])); c.setAttribute('cy', y); c.setAttribute('r', 0);
      c.setAttribute('fill', 'var(--bg)'); c.setAttribute('stroke', LANE_COLORS[lanes[i]] || LANE_COLORS[0]); c.setAttribute('stroke-width', 3);
      svg.appendChild(c);
      return c;
    });
    gitEl.classList.add('is-ready');
    geo = { ys, first: ys[0], last: ys[n - 1], paths, dots };
  }

  function git() {
    if (!geo) return;
    const tip = innerHeight * 0.62 - gitEl.getBoundingClientRect().top;
    const { ys, first, last } = geo;
    geo.paths.forEach(({ el, len, from, to }) => {
      el.style.strokeDashoffset = len * (1 - clamp((tip - from) / Math.max(1, to - from)));
    });
    if (head) {
      head.style.transform = `translate(${innerWidth <= 860 ? 0 : -8}px, ${clamp(tip, first, last)}px)`;
    }
    items.forEach((it, i) => {
      const on = tip >= ys[i];
      geo.dots[i].setAttribute('r', on ? 7 : 0);
      if (on !== it.classList.contains('on')) {
        it.classList.toggle('on', on);
        const m = it.querySelector('.msg');
        if (m && m.dataset.full != null) (on ? scramble : unscramble)(m, m.dataset.full);
      }
    });
  }

  /* ---------- 4. Skills deles ud som kort ---------- */
  const table = $('#vTable');
  const sks = table ? [...table.querySelectorAll('.v-sk')] : [];
  const skBars = sks.map(sk => sk.querySelector('.v-bar i'));
  const skStates = sks.map(sk => sk.querySelector('.v-state'));
  const skLinks = sks.map(sk => sk.querySelector('.v-front a.n'));
  const skUp = sks.map(() => null);
  const skIns = sks.map(sk => sk.querySelector('.v-sk-in'));
  function skills(p) {
    if (!sks.length) return;
    const N = sks.length, stepP = N > 1 ? 0.6 / (N - 1) : 0;
    const W = table.clientWidth, H = table.clientHeight, cw = sks[0].offsetWidth, ch = sks[0].offsetHeight, narrow = innerWidth < 720;
    const rows = Math.ceil(N / 2);
    const rowStep = rows > 1 ? Math.min(ch + 10, Math.max(24, (H - ch) / (rows - 1))) : 0;
    sks.forEach((sk, i) => {
      const a = 0.06 + i * stepP;
      const t = ease(seg(p, a, a + 0.16));
      const f = seg(p, a + 0.08, a + 0.2);
      const inst = seg(p, a + 0.18, a + 0.3);
      const off = i - (N - 1) / 2;
      const tx = narrow ? ((i % 2) - 0.5) * (cw + 12) : off * Math.min(cw * 1.08, (W - cw) / Math.max(1, N - 1));
      const ty = narrow ? (Math.floor(i / 2) - (rows - 1) / 2) * rowStep : off * off * Math.min(6, 36 / Math.max(1, N / 3));
      const rot = narrow ? 0 : off * Math.min(4, 24 / Math.max(1, N - 1));
      const deck = { x: 0, y: H * 0.18 - i * 2, r: -6 + i * 2 };
      sk.style.transform = `translate(${deck.x + (tx - deck.x) * t}px, ${deck.y + (ty - deck.y) * t}px) rotate(${deck.r + (rot - deck.r) * t}deg)`;
      sk.style.zIndex = t > 0.5 ? 10 + i : 6 - i;
      skIns[i].style.transform = `rotateY(${180 * ease(f)}deg)`;
      skBars[i].style.transform = `scaleX(${inst})`;
      // Kun et kort med forsiden opad kan klikkes og tabbes til (links på nedadvendte kort er inaktive)
      const up = ease(f) > 0.5;
      if (up !== skUp[i]) {
        skUp[i] = up;
        // Kun linket er inaktivt på nedadvendte kort; navn og tekst forbliver læsbare for hjælpemidler
        if (skLinks[i]) {
          skLinks[i].tabIndex = up ? 0 : -1;
          skLinks[i].style.pointerEvents = up ? '' : 'none';
        }
      }
      const done = inst >= 1;
      skStates[i].textContent = done ? 'installeret ✓' : inst > 0 ? `installerer … ${Math.round(inst * 100)}%` : 'i kø';
      skStates[i].classList.toggle('done', done);
    });
  }

  /* ---------- 5. Projekter kører sidelæns ---------- */
  const track = $('#vTrack');
  const uis = track ? [...track.querySelectorAll('.v-ui, .v-shot')] : []; // tegnet skærm eller skærmbillede (parallax)
  if (track) track.removeAttribute('tabindex'); // rækken scroller ikke selv, mens den styres af siden
  // Fokus (Tab) på et kort uden for billedet: scroll siden til den fremdrift, hvor kortet er synligt
  if (track) track.addEventListener('focusin', e => {
    const card = e.target.closest && e.target.closest('.v-pc');
    const sec = $('#s-proj');
    if (!card || !sec) return;
    const stick = sec.querySelector('.v-stick');
    const dist = Math.max(0, track.scrollWidth - innerWidth + 40);
    if (dist <= 0) return;
    const x = clamp(card.offsetLeft - (parseFloat(getComputedStyle(track).paddingLeft) || 0), 0, dist);
    const t = 1 - Math.pow(1 - x / dist, 1 / 3); // omvendt ease()
    const p = 0.08 + t * 0.84;
    const range = Math.max(1, sec.offsetHeight - stick.offsetHeight);
    const top = parseFloat(getComputedStyle(stick).top) || 0;
    const secTop = sec.getBoundingClientRect().top + scrollY;
    scrollTo({ top: secTop - top + p * range, behavior: 'instant' });
  });
  function proj(p) {
    if (!track) return;
    const dist = Math.max(0, track.scrollWidth - innerWidth + 40);
    track.style.transform = `translateX(${-dist * ease(seg(p, 0.08, 0.92))}px)`;
    uis.forEach((ui, i) => { ui.style.transform = `translateX(${(p - i / uis.length) * -40}px)`; });
  }

  /* ---------- 6. Finalen: commits samler sig til én side ---------- */
  const fin = $('#vFinal'), endEl = $('#vEnd');
  const COLORS = ['var(--blue)', 'var(--green)', 'var(--v-purple)', 'var(--blue)'];
  const total = Math.max(40, Math.min(160, parseInt(fin && fin.dataset.tiles, 10) || 40));
  const tiles = fin ? Array.from({ length: total }, (_, i) => {
    const el = document.createElement('i');
    el.className = 'v-tile';
    el.setAttribute('aria-hidden', 'true');
    el.style.background = COLORS[i % 4];
    fin.appendChild(el);
    return { el, sx: rnd() * 2 - 1, sy: rnd() * 2 - 1, sr: rnd() * 360 - 180, i };
  }) : [];
  function finale(p) {
    if (!fin) return;
    const W = fin.clientWidth, H = fin.clientHeight;
    const cols = Math.ceil(Math.sqrt(total * 1.9)), rows = Math.ceil(total / cols);
    const gw = Math.min(W * 0.86, 900), gh = Math.min(H * 0.5, gw * rows / cols);
    const t = Math.min(gw / cols, gh / rows) * 0.82;
    fin.style.setProperty('--t', t + 'px');
    const gather = ease(seg(p, 0.05, 0.5)), fade = seg(p, 0.55, 0.75);
    tiles.forEach(({ el, sx, sy, sr, i }) => {
      const gx = ((i % cols) - (cols - 1) / 2) * (gw / cols), gy = (Math.floor(i / cols) - (rows - 1) / 2) * (gh / rows);
      const x = sx * W * 0.6 * (1 - gather) + gx * gather, y = sy * H * 0.6 * (1 - gather) + gy * gather;
      el.style.transform = `translate(${x}px, ${y}px) rotate(${sr * (1 - gather)}deg) scale(${1 - fade * 0.6})`;
      el.style.opacity = (0.35 + 0.65 * gather) * (1 - fade);
    });
    const e = seg(p, 0.62, 0.8);
    endEl.style.opacity = e;
    endEl.style.transform = `translateY(${(1 - e) * 24}px)`;
    endEl.style.visibility = e < 0.02 ? 'hidden' : 'visible'; // usynlig CTA må ikke kunne tabbes til
    setCtaLive(e >= 0.02);
  }

  // Menuknappen/den flydende knap (X1 i main.js) må kun regne finale-CTA'en med, når den er til at se
  const cta = $('.vibe-cta');
  let ctaLive = null;
  function setCtaLive(live) {
    if (!cta || live === ctaLive) return;
    ctaLive = live;
    cta.classList.toggle('is-hidden', !live);
    document.dispatchEvent(new Event('vibe-cta-live'));
  }
  setCtaLive(false);

  /* ---------- Scroll-motor ---------- */
  const SCENES = [['#s-build', build], ['#s-stats', stats], ['#s-skills', skills], ['#s-proj', proj], ['#s-final', finale]]
    .map(([sel, fn]) => [$(sel), fn]).filter(([el]) => el);

  // Fremdrift 0..1 gennem en fastholdt scene (aflæst mod menuens faste højde)
  function progress(el) {
    const stick = el.querySelector('.v-stick');
    const top = parseFloat(getComputedStyle(stick).top) || 0;
    const r = el.getBoundingClientRect();
    return clamp((top - r.top) / Math.max(1, r.height - stick.offsetHeight));
  }

  let queued = false;
  function frame() {
    queued = false;
    SCENES.forEach(([el, fn]) => fn(progress(el)));
    git();
  }
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { layoutGit(); request(); }).observe(main);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutGit(); request(); });
  layoutGit();
  frame();
})();
