/* ============================================
   /VIBE — agent-opstart + viewport-drevne scener
   Én rAF-løkke, kun transform/opacity, sticky scener, ingen scroll-hijacking.
   Uden JS eller med prefers-reduced-motion vises alt fladt i sin endelige
   tilstand af css/vibe.css (så her sker der kun baggrundsopdatering af cachen
   samt visning af hjørne-badge).
   ============================================ */
(function () {
  'use strict';

  const $ = s => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mqMotion = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const mqData = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-data: reduce)') : { matches: false };
  const main = document.getElementById('vibe');
  if (!main) return;

  const isSaveData = () => (
    document.documentElement.dataset.saveData === '1'
    || main.dataset.saveData === '1'
    || Boolean(navigator.connection && navigator.connection.saveData === true)
  );
  const canAnimateMotion = () => !mqMotion.matches && document.documentElement.classList.contains('vibe-motion');
  const canAnimateBoot = () => canAnimateMotion() && !mqData.matches && !isSaveData();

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

  /* ---------- Agent-opstart (#42) ---------- */
  const BOOT_KEY = 'vibe-agent-booted';
  const BOOT_PROMPT = '❯ byg min vibe-side';
  const bootWrap = document.getElementById('vibeBoot');
  const bootWin = document.getElementById('vibeBootWin');
  const bootLog = document.getElementById('vibeBootLog');
  const bootSkip = document.getElementById('vibeBootSkip');
  const replayBadge = document.getElementById('vibeReplayBadge');
  const heroTitle = document.getElementById('vibeTitle');

  let bootActive = false;
  let bootTimers = [];
  let bootRafId = 0;
  let ignoreScrollUntil = 0;
  let onBootReset = null;
  let onBootStep = null;
  let onBootFinish = null;
  let onReducedMotionEnable = null;

  function clearBootTimers() {
    bootTimers.forEach(id => clearTimeout(id));
    bootTimers = [];
    if (bootRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(bootRafId);
    }
    bootRafId = 0;
  }

  function focusMainContent() {
    if (!heroTitle) return;
    if (heroTitle.tabIndex !== -1) heroTitle.tabIndex = -1;
    try { heroTitle.focus({ preventScroll: true }); } catch (e) { heroTitle.focus(); }
  }

  function onBootKeyDown(e) {
    if (e.key === 'Escape') finishBoot({ focusMain: true });
  }
  function onBootScrollSkip(e) {
    if (e && e.type === 'scroll' && performance.now() < ignoreScrollUntil) return;
    finishBoot({ focusMain: true });
  }
  function onBootBackdropClick(e) {
    const t = e.target;
    if (t && typeof t.closest === 'function') {
      if (t.closest('#vibeBootWin') || t.closest('#vibeBootSkip')) return;
    }
    finishBoot({ focusMain: true });
  }

  function bindBootSkipListeners() {
    document.addEventListener('keydown', onBootKeyDown);
    window.addEventListener('wheel', onBootScrollSkip, { passive: true });
    window.addEventListener('touchmove', onBootScrollSkip, { passive: true });
    window.addEventListener('scroll', onBootScrollSkip, { passive: true });
    if (bootWrap) bootWrap.addEventListener('click', onBootBackdropClick);
  }

  function unbindBootSkipListeners() {
    document.removeEventListener('keydown', onBootKeyDown);
    window.removeEventListener('wheel', onBootScrollSkip);
    window.removeEventListener('touchmove', onBootScrollSkip);
    window.removeEventListener('scroll', onBootScrollSkip);
    if (bootWrap) bootWrap.removeEventListener('click', onBootBackdropClick);
  }

  function setBootClasses(step) {
    const cl = document.documentElement.classList;
    cl.toggle('vibe-boot-1', step >= 1);
    cl.toggle('vibe-boot-2', step >= 2);
    cl.toggle('vibe-boot-3', step >= 3);
  }

  function finishBoot(opts = {}) {
    clearBootTimers();
    unbindBootSkipListeners();
    const wasActive = bootActive;
    bootActive = false;

    const cl = document.documentElement.classList;
    cl.remove('vibe-booting', 'vibe-boot-1', 'vibe-boot-2', 'vibe-boot-3');

    const activeInsideBoot = bootWrap && document.activeElement && typeof document.activeElement.closest === 'function' && document.activeElement.closest('#vibeBoot');
    if (bootWrap) {
      bootWrap.classList.remove('is-leaving');
      bootWrap.hidden = true;
    }
    if (replayBadge) replayBadge.hidden = false;

    if (wasActive && typeof onBootFinish === 'function') onBootFinish();
    if (opts.focusMain || activeInsideBoot) focusMainContent();
  }

  function addLogLine(cls, text) {
    if (!bootLog) return null;
    const line = document.createElement('div');
    line.className = cls;
    line.textContent = text;
    bootLog.appendChild(line);
    return line;
  }

  function syncReplayBadge() {
    if (!replayBadge) return;
    const reduced = mqMotion.matches;
    replayBadge.disabled = reduced;
    replayBadge.tabIndex = reduced ? -1 : 0;
    replayBadge.classList.toggle('is-static', reduced);
    if (reduced) replayBadge.setAttribute('aria-disabled', 'true');
    else replayBadge.removeAttribute('aria-disabled');
    replayBadge.innerHTML = `<span class="v-agent-dot" aria-hidden="true"></span>${reduced ? 'bygget af AI' : 'bygget af AI · se igen'}`;
  }

  function typeBootPrompt(promptLine) {
    if (!promptLine) return;
    const chars = Array.from(BOOT_PROMPT);
    if (!chars.length) return;
    const duration = 420;
    if (typeof requestAnimationFrame !== 'function') {
      const charStep = Math.floor(duration / chars.length);
      chars.forEach((_, idx) => {
        bootTimers.push(setTimeout(() => {
          if (!bootActive || !promptLine) return;
          promptLine.textContent = chars.slice(0, idx + 1).join('');
        }, idx * charStep));
      });
      return;
    }
    const startedAt = performance.now();
    let shown = 1;
    promptLine.textContent = chars[0];
    const step = now => {
      if (!bootActive) { bootRafId = 0; return; }
      const ts = typeof now === 'number' ? now : performance.now();
      const elapsed = Math.max(0, ts - startedAt);
      const target = Math.min(chars.length, Math.max(1, Math.floor((elapsed / duration) * chars.length) + 1));
      if (target !== shown) {
        shown = target;
        promptLine.textContent = chars.slice(0, shown).join('');
      }
      if (shown < chars.length) bootRafId = requestAnimationFrame(step);
      else bootRafId = 0;
    };
    bootRafId = requestAnimationFrame(step);
  }

  function startBoot(opts = {}) {
    const allowed = opts.manual ? canAnimateMotion() : canAnimateBoot();
    if (!bootWrap || !bootLog || !allowed) {
      finishBoot({ focusMain: false });
      return;
    }
    clearBootTimers();
    bootActive = true;
    if (replayBadge) replayBadge.hidden = true;

    if (opts.manual && (window.scrollY || 0) > 2) {
      ignoreScrollUntil = performance.now() + 120;
      const docStyle = document.documentElement.style;
      const prevSB = docStyle.scrollBehavior;
      docStyle.scrollBehavior = 'auto';
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
      docStyle.scrollBehavior = prevSB;
    } else {
      ignoreScrollUntil = 0;
    }
    if (opts.manual && typeof onBootReset === 'function') onBootReset();

    const cl = document.documentElement.classList;
    cl.add('vibe-booting');
    setBootClasses(0);

    bootLog.innerHTML = '';
    const promptLine = addLogLine('v-boot-prompt', '');
    bootWrap.classList.remove('is-leaving');
    bootWrap.hidden = false;
    bindBootSkipListeners();

    // Skriv prompten jævnt tegn for tegn over ~420ms via rAF
    typeBootPrompt(promptLine);

    let t1 = null, t2 = null, t3 = null;
    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      addLogLine('v-boot-say', 'Jeg starter med overskriften…');
    }, 520));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      t1 = addLogLine('v-boot-tool', 'Skriver overskrift');
      setBootClasses(1);
      if (typeof onBootStep === 'function') onBootStep(1);
    }, 860));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      if (t1) t1.classList.add('is-done');
      t2 = addLogLine('v-boot-tool', 'Henter GitHub-data');
      setBootClasses(2);
      if (typeof onBootStep === 'function') onBootStep(2);
    }, 1480));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      if (t2) t2.classList.add('is-done');
      t3 = addLogLine('v-boot-tool', 'Tegner aktivitetskort');
      setBootClasses(3);
      if (typeof onBootStep === 'function') onBootStep(3);
    }, 2120));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      if (t3) t3.classList.add('is-done');
      addLogLine('v-boot-done', '✓ Færdig');
    }, 2820));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      bootWrap.classList.add('is-leaving');
      cl.remove('vibe-booting', 'vibe-boot-1', 'vibe-boot-2', 'vibe-boot-3');
    }, 3180));

    bootTimers.push(setTimeout(() => {
      if (!bootActive) return;
      finishBoot({ focusMain: false });
    }, 3560));
  }

  function checkBootSession() {
    try {
      const seen = sessionStorage.getItem(BOOT_KEY) === '1';
      sessionStorage.setItem(BOOT_KEY, '1');
      return !seen;
    } catch (e) {
      return false;
    }
  }

  if (bootSkip) bootSkip.addEventListener('click', () => finishBoot({ focusMain: true }));
  if (replayBadge) {
    replayBadge.addEventListener('click', () => {
      if (canAnimateMotion()) startBoot({ manual: true });
    });
  }

  function onPrefChange() {
    syncReplayBadge();
    if (!canAnimateBoot() && bootActive) {
      finishBoot({ focusMain: false });
    }
    if (mqMotion.matches) {
      document.documentElement.classList.remove('vibe-motion');
      if (typeof onReducedMotionEnable === 'function') onReducedMotionEnable();
    }
  }
  const listenPref = (obj, fn) => {
    if (!obj) return;
    if (typeof obj.addEventListener === 'function') obj.addEventListener('change', fn);
    else if (typeof obj.addListener === 'function') obj.addListener(fn);
  };
  listenPref(mqMotion, onPrefChange);
  listenPref(mqData, onPrefChange);
  listenPref(navigator.connection, onPrefChange);
  syncReplayBadge();

  if (!canAnimateMotion()) {
    if (replayBadge) replayBadge.hidden = false;
    return;
  }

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
  cells.forEach(c => c.classList.remove('on')); // serveren leverer den endelige tilstand; her tændes de ved entry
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

  function git(p = 0) {
    if (!geo) return;
    const { ys, first, last } = geo;
    const tip = p <= 0 ? first - 1 : p >= 1 ? last + 1 : first + (last - first) * ease(p);
    geo.paths.forEach(({ el, len, from, to }) => {
      el.style.strokeDashoffset = p <= 0 ? len : p >= 1 ? 0 : len * (1 - clamp((tip - from) / Math.max(1, to - from)));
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

  /* ---------- 5. Projekter kører ind i billedet ---------- */
  const track = $('#vTrack');
  const uis = track ? [...track.querySelectorAll('.v-ui, .v-shot')] : []; // tegnet skærm eller skærmbillede (parallax)
  if (track) track.addEventListener('focusin', e => {
    const card = e.target && typeof e.target.closest === 'function' ? e.target.closest('.v-pc') : null;
    const sec = $('#s-proj');
    if (!sec || (!card && e.target !== track)) return;
    completeScene(SCENES.find(s => s.el === sec));
    if (card && typeof card.scrollIntoView === 'function') {
      try { card.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' }); } catch (err) {}
    }
  });
  function proj(p) {
    if (!track) return;
    const t = ease(seg(p, 0.04, 0.9));
    track.style.opacity = clamp(p * 3, 0, 1);
    track.style.transform = `translateX(${(1 - t) * 140}px)`;
    uis.forEach((ui, i) => { ui.style.transform = `translateX(${(p - i / Math.max(1, uis.length)) * -40}px)`; });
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

  /* ---------- Viewport-styret tidsmotor (én rAF-løkke) ---------- */
  const SCENES = [
    ['#s-build', build, 1800],
    ['#s-stats', stats, 2000],
    ['#s-git', git, 2400],
    ['#s-skills', skills, 2400],
    ['#s-proj', proj, 1800],
    ['#s-final', finale, 2200],
  ].map(([sel, fn, dur]) => ({ el: $(sel), fn, dur, state: 'idle', start: 0, p: 0 })).filter(s => s.el);

  const sceneByEl = new Map(SCENES.map(s => [s.el, s]));

  function triggerScene(s, now = performance.now()) {
    if (!s || s.state !== 'idle') return;
    s.state = 'playing';
    s.start = now;
  }

  function completeScene(s) {
    if (!s || s.state === 'done') return;
    s.state = 'done';
    s.p = 1;
    s.fn(1);
    if (s.el.id === 's-git') completeGit();
  }

  onBootReset = () => {
    const buildScene = SCENES.find(s => s.el && s.el.id === 's-build');
    const statsScene = SCENES.find(s => s.el && s.el.id === 's-stats');
    if (buildScene) {
      buildScene.state = 'idle';
      buildScene.p = 0;
      lastTerm = null;
      build(0);
    }
    if (statsScene) {
      statsScene.state = 'idle';
      statsScene.p = 0;
      odoDone = false;
      rollOdos(false);
      lit = 0;
      cells.forEach(c => c.classList.remove('on'));
      if (heatN) heatN.textContent = '0';
    }
  };

  onBootStep = step => {
    const buildScene = SCENES.find(s => s.el && s.el.id === 's-build');
    const statsScene = SCENES.find(s => s.el && s.el.id === 's-stats');
    const statsVisible = Boolean(statsScene && statsScene.el.getBoundingClientRect().top < innerHeight * 0.95);
    if (step === 2) {
      if (statsVisible && !odoDone && odos.length) { odoDone = true; rollOdos(true); }
      if (buildScene) { triggerScene(buildScene, performance.now()); request(); }
    } else if (step === 3) {
      if (buildScene) {
        if (buildScene.state === 'idle') triggerScene(buildScene, performance.now());
        request();
      }
      if (statsVisible) {
        triggerScene(statsScene, performance.now());
        request();
      }
    }
  };

  onBootFinish = () => {
    completeScene(SCENES.find(s => s.el && s.el.id === 's-build'));
    request();
  };

  let motionDisabled = false;
  let io = null;
  let queued = false;

  function completeGit() {
    if (!geo) return;
    geo.paths.forEach(({ el }) => { el.style.strokeDashoffset = 0; });
    if (head) head.style.transform = `translate(${innerWidth <= 860 ? 0 : -8}px, ${geo.last}px)`;
    items.forEach((it, i) => {
      if (geo.dots[i]) geo.dots[i].setAttribute('r', 7);
      it.classList.add('on');
      const m = it.querySelector('.msg');
      if (m && m.dataset.full != null) unscramble(m, m.dataset.full);
    });
  }

  onReducedMotionEnable = () => {
    motionDisabled = true;
    queued = false;
    if (io) io.disconnect();
    removeEventListener('scroll', request);
    removeEventListener('resize', request);
    SCENES.forEach(s => {
      s.state = 'done';
      s.p = 1;
      s.fn(1);
    });
    sks.forEach((sk, i) => {
      sk.style.transform = '';
      if (skIns[i]) skIns[i].style.transform = '';
      if (skBars[i]) skBars[i].style.transform = '';
    });
    if (track) track.style.transform = '';
    if (endEl) {
      endEl.style.opacity = 1;
      endEl.style.visibility = 'visible';
      endEl.style.transform = '';
    }
    completeGit();
  };

  function syncGitAfterLayout() {
    const gitScene = sceneByEl.get($('#s-git'));
    if (!gitScene) return;
    if (gitScene.state === 'done') completeGit();
    else git(gitScene.p);
  }

  function frame(now = performance.now()) {
    queued = false;
    if (motionDisabled) return;
    let active = false;
    SCENES.forEach(s => {
      if (s.state === 'idle' && !(bootActive && s.el.id === 's-build')) {
        const r = s.el.getBoundingClientRect();
        const maxTop = innerHeight * (s.el.id === 's-git' ? 0.65 : 0.52);
        if (r.bottom <= 0) {
          completeScene(s);
        } else if (r.top < maxTop && r.bottom > 0) {
          if (r.bottom <= innerHeight * 0.15) completeScene(s);
          else triggerScene(s, now);
        }
      }
      if (s.state === 'playing') {
        s.p = clamp((now - s.start) / s.dur);
        s.fn(s.p);
        if (s.p >= 1) s.state = 'done';
        else active = true;
      }
    });
    if (active) request();
  }

  const request = () => {
    if (!motionDisabled && !queued) {
      queued = true;
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
      else setTimeout(() => frame(performance.now()), 16);
    }
  };

  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) request();
    }, { threshold: [0, 0.15, 0.3, 0.45, 0.6] });
    SCENES.forEach(s => io.observe(s.el));
  }

  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (motionDisabled) return;
      layoutGit();
      syncGitAfterLayout();
      request();
    }).observe(main);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutGit(); syncGitAfterLayout(); request(); });

  layoutGit();
  SCENES.forEach(s => s.fn(0));

  // Start agent-opstart første gang pr. session, ellers vis hjørne-badge og spil første scene
  if (canAnimateBoot() && checkBootSession()) {
    startBoot();
  } else {
    if (replayBadge) replayBadge.hidden = false;
    frame(performance.now());
  }
})();
