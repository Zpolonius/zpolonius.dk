/* ============================================
   AI WRAPPED — story-player
   Tallene kommer fra <script type="application/json" id="wrapped-data">,
   som ai-wrapped.php fylder fra data/wrapped-<år>.json.
   De store tal står allerede i HTML-kilden; denne fil tegner kun
   grafikkerne og styrer kortene.
   ============================================ */
(function () {
  'use strict';

  /* ---------- Kopiér link ----------
     Ligger før alt andet, så knappen også virker, hvis årets tal mangler. */
  (function () {
    var btn = document.getElementById('wCopy');
    if (!btn) return;
    var label = btn.textContent;
    var timer;
    btn.addEventListener('click', function () {
      var url = btn.dataset.url || location.href;
      var done = function (ok) {
        btn.textContent = ok ? 'Linket er kopieret' : url;
        clearTimeout(timer);
        timer = setTimeout(function () { btn.textContent = label; }, 2500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  })();

  var dataEl = document.getElementById('wrapped-data');
  var stage = document.getElementById('wStage');
  if (!dataEl || !stage) return;

  var D;
  try { D = JSON.parse(dataEl.textContent); } catch (e) { return; }
  if (!D || !D.headline) return;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n).toLocaleString('da-DK'); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------- Månedssøjler ---------- */
  function bars(elId, values, labelFrom) {
    var el = $(elId);
    if (!el || !values) return;
    var max = Math.max.apply(null, values);
    if (!max) return;
    el.innerHTML = values.map(function (v, i) {
      var low = v < max * 0.25 ? ' lo' : '';
      var tall = labelFrom && v >= labelFrom ? fmt(v) : '';
      return '<div class="' + low.trim() + '" style="height:' + Math.max(2, v / max * 88) + '%">' +
             '<em>' + tall + '</em><span>' + esc(D.month_labels[i] || '') + '</span></div>';
    }).join('');
  }

  bars('wCommitMonths', D.commits_per_month, 150);
  bars('wLineMonths', D.lines_per_month, 60000);
  bars('wTokenMonths', D.tokens_per_month, 5000000);

  /* ---------- Prikker: én pr. commit ---------- */
  (function () {
    var el = $('wDots');
    var a = D.commit_authors;
    if (!el || !a) return;
    var total = D.headline.commits;
    var signed = a.agent_signed;
    var byMe = signed + a.agent_committed_by_me;
    var out = [];
    for (var i = 0; i < total; i++) {
      out.push('<i class="' + (i < signed ? 'c' : i < byMe ? 'g' : '') + '"></i>');
    }
    el.innerHTML = out.join('');
  })();

  /* ---------- Rækker med søjler ---------- */
  function rows(elId, data, highlight, labelWidth) {
    var el = $(elId);
    if (!el || !data) return;
    var max = data.reduce(function (m, d) { return Math.max(m, d[1]); }, 0);
    el.innerHTML = data.map(function (d, i) {
      return '<div class="r' + (i < highlight ? ' hi' : '') + '">' +
             '<span>' + esc(d[0]) + '</span>' +
             '<i style="width:' + (max ? d[1] / max * 100 : 0) + '%"></i>' +
             '<span>' + fmt(d[1]) + '</span></div>';
    }).join('');
    if (labelWidth) el.style.setProperty('--lbl', labelWidth);
  }

  rows('wWeek', D.commits_per_weekday, 1, '5em');
  rows('wLangs', D.languages, 2, '6.6em');
  rows('wRepos', D.repos, 3, '10.5em');
  rows('wAgents', D.agents, 1, '12em');
  rows('wProjects', D.projects, 1, '9.6em');

  /* ---------- Skills og uger ---------- */
  (function () {
    var el = $('wSkills');
    if (el && D.skills) {
      el.innerHTML = D.skills.map(function (s, i) {
        return '<span class="' + (i === 0 ? 'top' : '') + '">' + esc(s) + '</span>';
      }).join('');
    }
    var w = $('wWeeks');
    var f = D.friday_weeks;
    if (w && f) {
      var out = [];
      for (var n = f.from; n <= f.to; n++) {
        out.push('<i class="' + (f.ok.indexOf(n) > -1 ? 'ok' : '') + '" title="Uge ' + n + '"></i>');
      }
      w.innerHTML = out.join('');
    }
  })();

  /* ---------- Kvittering ---------- */
  (function () {
    var el = $('wReceipt');
    if (!el || !D.receipt) return;
    el.innerHTML = D.receipt.map(function (r) {
      return '<div class="row"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>';
    }).join('') + '<hr><div class="row tot"><span>I alt</span><span>Et godt år</span></div>';
  })();

  /* ---------- 24-timers ur ---------- */
  var clock = $('wClock');
  function drawClock() {
    if (!clock || !D.commits_per_hour) return;
    var W = clock.clientWidth, H = clock.clientHeight;
    if (!W || !H) return;
    var cx = W / 2, cy = H / 2;
    var R = Math.min(W, H) / 2 - 18, r0 = R * 0.34;
    var hours = D.commits_per_hour;
    var max = 0, k;
    for (k in hours) if (hours[k] > max) max = hours[k];
    if (!max) return;
    var s = '';
    var p = function (rad, ang) {
      return (cx + Math.cos(ang) * rad).toFixed(1) + ',' + (cy + Math.sin(ang) * rad).toFixed(1);
    };
    for (var h = 0; h < 24; h++) {
      var v = hours[h] || 0;
      var a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      var a2 = a + Math.PI * 2 / 24 * 0.78;
      var len = r0 + (R - r0) * (v / max);
      var col = h >= 18 ? 'var(--hl)' : 'color-mix(in srgb, var(--fg) 32%, transparent)';
      if (v) {
        s += '<path style="fill:' + col + ';transform-origin:' + cx + 'px ' + cy + 'px;' +
             'transition-delay:' + (0.3 + h * 0.04).toFixed(2) + 's" d="M' + p(r0, a) +
             ' L' + p(len, a) + ' A' + len + ',' + len + ' 0 0 1 ' + p(len, a2) +
             ' L' + p(r0, a2) + ' A' + r0 + ',' + r0 + ' 0 0 0 ' + p(r0, a) + 'Z"/>';
      }
      if (h % 6 === 0) {
        var t = r0 - 14;
        s += '<text x="' + (cx + Math.cos(a + 0.13) * t) + '" y="' +
             (cy + Math.sin(a + 0.13) * t + 4) + '" text-anchor="middle">' + h + '</text>';
      }
    }
    clock.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '">' + s + '</svg>';
  }
  if (clock && 'ResizeObserver' in window) new ResizeObserver(drawClock).observe(clock);
  else drawClock();

  /* ---------- Konfetti ---------- */
  (function () {
    var el = $('wConfetti');
    if (!el) return;
    var cols = ['var(--blue)', 'var(--green)', 'var(--origami-a)', 'var(--paper)'];
    var out = [];
    for (var i = 0; i < 32; i++) {
      out.push('<i style="left:' + (i * 37) % 100 + '%;background:' + cols[i % 4] +
               ';--rot:' + (i % 2 ? 1 : -1) * (200 + i * 23) + 'deg;animation-delay:' +
               (i % 9) * 90 + 'ms"></i>');
    }
    el.innerHTML = out.join('');
  })();

  /* ---------- Trinvis forsinkelse på de mange små elementer ---------- */
  if (!reduce) {
    [['.w-rows .r i', 0.07], ['.w-stamps span', 0.06], ['.w-weeks i', 0.06], ['.w-months div', 0.05]]
      .forEach(function (pair) {
        [].forEach.call(stage.querySelectorAll('.w-card'), function (card) {
          [].forEach.call(card.querySelectorAll(pair[0]), function (el, i) {
            el.style.transitionDelay = (0.35 + i * pair[1]) + 's';
          });
        });
      });
    var ds = stage.querySelectorAll('.w-dots i.c, .w-dots i.g');
    var step = 1.5 / Math.max(1, ds.length);
    [].forEach.call(ds, function (el, i) { el.style.animationDelay = (0.4 + i * step) + 's'; });
  }

  /* ---------- Tal, der tæller op ---------- */
  function countUp(el) {
    var to = +el.dataset.to;
    var pre = el.dataset.pre || '', suf = el.dataset.suf || '';
    if (reduce) { el.textContent = pre + fmt(to) + suf; return; }
    var t0 = performance.now();
    var dur = Math.min(1400, 400 + to * 1.2);
    function frame(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + fmt(Math.round(to * e)) + suf;
      if (k < 1 && el.closest('.w-card').classList.contains('on')) requestAnimationFrame(frame);
      else el.textContent = pre + fmt(to) + suf;
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Player ---------- */
  var track = $('wTrack');
  var cards = [].filter.call(track.children, function (e) { return e.tagName === 'SECTION'; });
  var N = cards.length;
  var DUR = 6000;

  $('wBars').innerHTML = cards.map(function () { return '<i><b></b></i>'; }).join('');
  var bars2 = [].slice.call(document.querySelectorAll('#wBars b'));

  var cur = -1, paused = true, t0 = 0, elapsed = 0, visible = false, started = false;

  function setPause(p) {
    paused = p;
    $('wPlay').setAttribute('aria-label', p ? 'Afspil' : 'Sæt på pause');
    $('wPlayIcon').innerHTML = p
      ? '<path d="M4 2l10 6-10 6z"/>'
      : '<rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/>';
    t0 = performance.now() - elapsed;
  }

  function tick(t) {
    if (!paused && visible && cur < N - 1) {
      elapsed = t - t0;
      if (elapsed >= DUR) go(cur + 1);
      else bars2[cur].style.width = (elapsed / DUR * 100) + '%';
    }
    requestAnimationFrame(tick);
  }

  function show(i) {
    if (i === cur) return;
    cur = i;
    elapsed = 0;
    t0 = performance.now();
    bars2.forEach(function (b, j) {
      b.style.width = j < i ? '100%' : j === i ? (paused || i === N - 1 ? '100%' : '0') : '0';
    });
    cards.forEach(function (c, j) { if (j !== i) c.classList.remove('on'); });
    void cards[i].offsetWidth;
    cards[i].classList.add('on');
    [].forEach.call(cards[i].querySelectorAll('[data-to]'), countUp);
    $('wPos').textContent = (i + 1) + ' / ' + N;
    $('wPrev').disabled = i === 0;
    $('wNext').textContent = i === N - 1 ? 'Forfra' : 'Næste';
  }

  /* scrollIntoView ville også rulle siden, og så kunne en samtidig side-scroll
     afbryde sporets bløde scroll. Så stod .on på ét kort, mens et andet var
     synligt — altså et tomt kort. Her rulles kun sporet, og lander det ikke,
     sættes det på plads. */
  var snapTimer;
  function go(i) {
    i = (i + N) % N;
    var left = cards[i].offsetLeft - cards[0].offsetLeft;
    if (track.scrollTo) track.scrollTo({ left: left, behavior: reduce ? 'auto' : 'smooth' });
    else track.scrollLeft = left;
    show(i);
    clearTimeout(snapTimer);
    snapTimer = setTimeout(function () {
      if (Math.abs(track.scrollLeft - left) > 4) track.scrollLeft = left;
    }, 700);
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (!started) return; // før historien er sat i gang, bestemmer stage-observeren
      es.forEach(function (e) {
        if (e.isIntersecting && e.intersectionRatio > 0.6) show(cards.indexOf(e.target));
      });
    }, { root: track, threshold: [0.6] });
    cards.forEach(function (c) { io.observe(c); });

    /* Historien kører kun, mens den er på skærmen. Ellers ville den være
       løbet til ende, inden man var færdig med at læse tabellen nedenfor —
       og første kort ville have spillet sin åbning, før nogen så den. */
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (!visible) return;
      t0 = performance.now() - elapsed;
      if (!started) { started = true; show(0); }
    }, { threshold: 0.5 }).observe(stage);
  } else {
    visible = true;
    started = true;
    show(0);
  }

  $('wPrev').addEventListener('click', function () { go(cur - 1); });
  $('wNext').addEventListener('click', function () { go(cur === N - 1 ? 0 : cur + 1); });
  $('wPlay').addEventListener('click', function () {
    setPause(!paused);
    if (!paused) bars2[cur].style.width = '0';
  });
  track.addEventListener('pointerdown', function () { if (!paused) setPause(true); });
  track.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); setPause(true); go(Math.min(cur + 1, N - 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPause(true); go(Math.max(cur - 1, 0)); }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && !paused) setPause(true);
  });

  /* ---------- Store tal må ikke løbe ud over kanten ---------- */
  function fitBig() {
    [].forEach.call(stage.querySelectorAll('.w-big'), function (el) {
      el.style.fontSize = '';
      var keep = el.innerHTML;
      if (el.dataset.to) el.textContent = (el.dataset.pre || '') + fmt(+el.dataset.to) + (el.dataset.suf || '');
      var fs = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && fs > 26) {
        fs -= 3;
        el.style.fontSize = fs + 'px';
      }
      if (el.dataset.to) el.innerHTML = keep;
    });
  }
  if ('ResizeObserver' in window) new ResizeObserver(fitBig).observe(track);
  if (document.fonts) {
    document.fonts.ready.then(fitBig);
    document.fonts.addEventListener('loadingdone', fitBig);
  }

  setPause(reduce);
  $('wPrev').disabled = true;
  $('wPos').textContent = '1 / ' + N;
  requestAnimationFrame(tick);
})();
