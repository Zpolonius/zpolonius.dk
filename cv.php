<?php
// Log evt. AI-bot crawl (fejler lydløst)
@include __DIR__ . '/api/log_ai_bot.php';

$h = function ($s) { return htmlspecialchars($s ?? '', ENT_QUOTES, 'UTF-8'); };
$plainText = function ($s) { return trim(preg_replace('/\s+/', ' ', strip_tags($s ?? ''))); };
$data = json_decode(@file_get_contents(__DIR__ . '/data/content.json'), true) ?: [];
$cv = $data['cv'] ?? [];
$jobs = array_filter($cv['jobs'] ?? [], function ($j) { return ($j['visible'] ?? true) !== false; });
$workJobs = array_filter($jobs, function ($j) { return empty($j['category']) || $j['category'] === 'work'; });
$volJobs  = array_filter($jobs, function ($j) { return ($j['category'] ?? '') === 'volunteer'; });
$education = array_filter($cv['education'] ?? [], function ($e) { return ($e['visible'] ?? true) !== false; });
$recs = array_slice(array_values(array_filter($cv['recommendations'] ?? [], function ($r) { return ($r['visible'] ?? true) !== false; })), 0, 4);
?>
<!DOCTYPE html>
<html lang="da">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <base href="/">
  <title>CV & Erfaring — Zacharias Polonius</title>
  <meta name="description" content="Min professionelle rejse fra teknisk support til Commercial Lead. Se mine kompetencer, uddannelser og anbefalinger.">
  
  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://zpolonius.dk/cv">
  <meta property="og:description" content="Teknisk profil med kommercielt fokus. Se erhvervserfaring og resultater.">
  <meta property="og:image" content="https://zpolonius.dk/assets/og-cv.jpg">

  <!-- Twitter -->
  <meta property="twitter:card" content="summary_large_image">
  <meta property="twitter:url" content="https://zpolonius.dk/cv">
  <meta property="twitter:title" content="CV — Zacharias Polonius | Erfaring">
  <meta property="twitter:description" content="Teknisk profil med kommercielt fokus. Se erhvervserfaring og resultater.">
  <meta property="twitter:image" content="https://zpolonius.dk/assets/og-cv.jpg">
  <link rel="canonical" href="https://zpolonius.dk/cv">

  <!-- Structured Data -->
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": "Zacharias Polonius",
    "url": "https://zpolonius.dk/",
    "jobTitle": "Technical Account Manager",
    "worksFor": { "@type": "Organization", "name": "Bring", "url": "https://www.bring.dk/" },
    "sameAs": [
      "https://www.linkedin.com/in/zpolonius/",
      "https://github.com/zpolonius",
      "https://www.instagram.com/zackp91/"
    ]
  }
  </script>
  <link rel="stylesheet" href="css/style.css?v=1.5.4">
  <link rel="stylesheet" href="css/card-hand.css?v=1.0.0">
  <style>
    /* CV SPECIFIC REFINEMENTS */
    .page-hero {
      padding: 60px 40px 48px;
      border-bottom: 0.5px solid var(--border);
      background: linear-gradient(to bottom, var(--bg-deep), var(--bg));
    }

    .page-hero-label {
      font-size: var(--fs-label);
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: var(--blue);
      margin-bottom: 14px;
    }

    .page-hero-title {
      font-size: 48px;
      font-weight: 700;
      letter-spacing: -0.04em;
      color: var(--text);
      line-height: 1.0;
      margin-bottom: 16px;
    }

    .page-hero-desc {
      font-size: 15px;
      color: var(--text-muted);
      line-height: 1.7;
      max-width: 580px;
    }

    /* DOWNLOAD BAR */
    .download-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 40px;
      border-bottom: 0.5px solid var(--border);
      background: var(--bg-card);
    }

    .download-bar-text {
      font-size: 12px;
      color: var(--text-faint);
    }

    .download-btn {
      font-size: 11px;
      color: var(--blue);
      border: 0.5px solid var(--border-blue);
      background: transparent;
      padding: 7px 18px;
      cursor: pointer;
      font-family: var(--font);
      letter-spacing: 0.04em;
      transition: all 0.2s;
      border-radius: 100px;
    }

    .download-btn:hover {
      background: rgba(65, 143, 255, 0.08);
      transform: translateY(-1px);
    }

    /* TIMELINE */
    .timeline {
      display: grid;
      grid-template-columns: 200px 1fr;
    }

    .timeline-year {
      padding: 32px 28px;
      border-right: 0.5px solid var(--border);
      border-bottom: 0.5px solid var(--border);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      background: var(--bg-deep);
    }

    .timeline-year-val {
      font-size: 11px;
      color: var(--blue);
      letter-spacing: 0.08em;
      font-weight: 600;
    }

    .timeline-year-dot {
      width: 7px;
      height: 7px;
      background: var(--blue);
      border-radius: 50%;
      margin-top: 12px;
      box-shadow: 0 0 10px var(--blue);
    }

    .timeline-content {
      padding: 32px 40px;
      border-bottom: 0.5px solid var(--border);
      display: block;
      transition: all 0.3s ease;
      position: relative;
      background: var(--bg);
    }

    .timeline-content:hover {
      background: var(--bg-card);
      padding-left: 48px;
    }

    .timeline-content:hover .timeline-arrow {
      opacity: 1;
      transform: translateY(-50%) translateX(10px);
    }

    .timeline-role {
      font-size: 17px;
      font-weight: 600;
      color: var(--text);
      letter-spacing: -0.02em;
      margin-bottom: 4px;
    }

    .timeline-company {
      font-size: 14px;
      color: var(--blue);
      margin-bottom: 12px;
      font-weight: 500;
    }

    .timeline-desc {
      font-size: 14px;
      color: var(--text-muted);
      line-height: 1.7;
      max-width: 640px;
    }

    .timeline-arrow {
      position: absolute;
      right: 40px;
      top: 50%;
      transform: translateY(-50%);
      font-size: 14px;
      color: var(--blue);
      opacity: 0;
      transition: all 0.3s ease;
    }

    /* EDUCATION */
    .edu-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      background: var(--bg);
    }

    .edu-card {
      padding: 32px 40px;
      border-right: 0.5px solid var(--border);
      border-bottom: 0.5px solid var(--border);
      display: block;
      transition: all 0.3s ease;
      background: var(--bg);
    }

    .edu-card:hover {
      background: var(--bg-card);
      transform: translateY(-2px);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
      z-index: 2;
    }

    .edu-card:nth-child(3n) {
      border-right: none;
    }

    .edu-period {
      font-size: 10px;
      color: var(--blue);
      letter-spacing: 0.1em;
      margin-bottom: 8px;
      font-weight: 600;
    }

    .edu-title {
      font-size: 16px;
      font-weight: 600;
      color: var(--text);
      letter-spacing: -0.01em;
      margin-bottom: 4px;
    }

    /* PRINT STYLES FOR PDF */
    @media print {
      body { background: white; color: black; font-size: 12pt; }
      #global-header, .download-bar, #global-cta-bar, .timeline-arrow, .sidebar-view-btn, #global-footer, .section-link { display: none !important; }
      .page-hero { padding: 40px 0; background: none; border-bottom: 2px solid #000; }
      .page-hero-title { color: black; font-size: 32pt; }
      .page-hero-desc { color: #333; max-width: 100%; }
      .timeline { display: block; page-break-inside: auto; }
      .timeline-year { 
        display: inline-block; width: 100%; border: none; background: none; 
        padding: 10px 0 0; font-weight: bold; border-top: 0.5px solid #ccc;
      }
      .timeline-content { 
        display: block; border: none; padding: 5px 0 20px; 
        background: none !important; page-break-inside: avoid;
      }
      .timeline-role { color: black; font-size: 14pt; }
      .timeline-company { color: #418FFF; font-weight: bold; }
      .timeline-desc { color: #444; font-size: 11pt; }
      .section-header { page-break-before: always; margin-top: 40px; border-bottom: 1px solid #000; }
      .section-title { color: black; font-size: 18pt; }
      .edu-grid { display: block; }
      .edu-card { border: none; padding: 15px 0; page-break-inside: avoid; }
      .edu-title { color: black; }
      
      /* Undgå at klippe midt i et job */
      .timeline-year, .timeline-content { page-break-inside: avoid; }
    }

    .edu-inst {
      font-size: 13px;
      color: var(--text-muted);
      margin-bottom: 12px;
    }

    .edu-desc {
      font-size: 12px;
      color: var(--text-faint);
      line-height: 1.6;
    }

    /* RECOMMENDATIONS */
    .rec-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      background: var(--bg-deep);
    }

    /* ---- BENTO GRID ---- */
    /* CSS flyttet til style.css for konsistens */

    /* ---- BENTO DETAIL ---- */
    .detail-panel { display: none; border-bottom: 0.5px solid var(--border); background: var(--bg-card); }
    .detail-panel.active { display: block; }
    .detail-inner { padding: 36px 40px; display: grid; grid-template-columns: 1fr 320px; gap: 40px; }
    .detail-tag { display: inline-block; font-size: var(--fs-label); letter-spacing: 0.15em; text-transform: uppercase; padding: 3px 8px; margin-bottom: 14px; border: 0.5px solid var(--border-blue); color: var(--blue); }
    .detail-title { font-size: 26px; font-weight: 700; color: var(--text); margin-bottom: 12px; line-height: 1.1; }
    .detail-desc { font-size: 13px; color: var(--text-muted); line-height: 1.75; margin-bottom: 22px; }
    .detail-close { background: transparent; color: var(--text-muted); border: 0.5px solid var(--border-md); padding: 9px 18px; font-size: 12px; transition: all 0.2s; border-radius: 4px; cursor: pointer; }
    .detail-close:hover { color: var(--text); border-color: var(--blue); color: var(--blue); }
    .detail-meta { display: flex; flex-direction: column; }
    .detail-row { display: flex; gap: 12px; padding: 12px 0; border-bottom: 0.5px solid var(--border); align-items: baseline; }
    .detail-key { font-size: var(--fs-label); text-transform: uppercase; color: var(--text-faint); min-width: 80px; }
    .detail-val { font-size: 13px; color: var(--text-muted); }

    @media (max-width: 768px) {
      .detail-inner { grid-template-columns: 1fr; gap: 20px; padding: 24px 20px; }
      .timeline { grid-template-columns: 80px 1fr; }
      .timeline-year { padding: 24px 15px; }
      .timeline-content { padding: 24px 20px; }
      .rec-grid { grid-template-columns: 1fr; }
      .edu-grid { grid-template-columns: 1fr; }
    }

    .rec-company-logo {
      height: 24px; width: auto; max-width: 90px;
      object-fit: contain; opacity: 0.45; filter: grayscale(1);
      margin-bottom: 20px; display: block;
    }
    .rec-card {
      padding: 48px 40px;
      border-right: 0.5px solid var(--border);
      border-bottom: 0.5px solid var(--border);
      background: var(--bg);
      transition: background 0.3s ease;
    }

    .rec-card:hover {
      background: var(--bg-card);
    }

    .rec-card:nth-child(2n) {
      border-right: none;
    }

    .rec-mark {
      font-size: 32px;
      color: var(--blue);
      font-weight: 700;
      line-height: 1;
      margin-bottom: 16px;
      opacity: 0.4;
    }

    .rec-text {
      font-size: 15px;
      color: var(--text-muted);
      line-height: 1.8;
      font-style: italic;
      margin-bottom: 24px;
    }

    /* SKILLS STRIP */
    .skills-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-bottom: 0.5px solid var(--border);
      background: var(--bg-deep);
    }

    .skill-group {
      padding: 32px 40px;
      border-right: 0.5px solid var(--border);
    }

    .skill-group:last-child {
      border-right: none;
    }

    .skill-group-title {
      font-size: var(--fs-label);
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: var(--text-faint);
      margin-bottom: 16px;
    }

    .skill-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    /* VOLUNTEER SECTION */
    .vol-section {
      background: var(--bg-deep);
      padding: 40px;
      border-bottom: 0.5px solid var(--border);
    }

    .vol-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
    }

    .vol-card {
      padding: 24px 28px;
      background: var(--bg-card);
      border: 0.5px solid var(--border-md);
      border-radius: 12px;
      transition: all 0.3s ease;
    }

    .vol-card:hover {
      border-color: var(--blue);
      transform: translateY(-2px);
    }

    @media (max-width: 768px) {
      /* PAGE HERO */
      .page-hero {
        padding: 32px 20px 28px;
      }
      .page-hero-title { font-size: 32px; }
      .page-hero-desc { font-size: 13px; }

      /* DOWNLOAD BAR */
      .download-bar {
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
        padding: 16px 20px;
      }

      /* TIMELINE — compact sidebar */
      .timeline { grid-template-columns: 72px minmax(0, 1fr); }
      .timeline-year { padding: 20px 12px; }
      .timeline-year-val { font-size: 10px; }
      .timeline-content { padding: 20px; }
      .timeline-content:hover { padding-left: 20px; } /* No shift on mobile */
      .timeline-role { font-size: 15px; }
      .timeline-desc { font-size: 13px; }

      /* EDUCATION — 1 column */
      .edu-grid { grid-template-columns: 1fr; }
      .edu-card { padding: 24px 20px; border-right: none; }

      /* RECOMMENDATIONS — 1 column */
      .rec-grid { grid-template-columns: 1fr; }
      .rec-card { padding: 28px 20px; border-right: none; }
      .rec-text { font-size: 13px; }

      /* SKILLS — 2 columns */
      .skills-strip { grid-template-columns: 1fr 1fr; }
      .skill-group { padding: 20px; border-right: 0.5px solid var(--border); }
      .skill-group:nth-child(2n) { border-right: none; }
      .skill-group:nth-child(n+3) { border-top: 0.5px solid var(--border); }

      /* VOLUNTEER */
      .vol-section { padding: 24px 20px; }
      .vol-grid { grid-template-columns: 1fr; gap: 12px; }
      .vol-card { padding: 18px; }
    }
  </style>
</head>

<body>
  <!-- SHARED WIDGETS -->
  <header id="global-header"></header>
  <div id="global-menu"></div>
  <div id="global-contact"></div>
  <nav id="global-bottom-nav"></nav>
  <div id="global-floating-cta"></div>

  <main>
  <div class="page-hero fade-up fade-up-1">
    <div class="page-hero-label">Curriculum Vitae</div>
    <h1 class="page-hero-title">Erfaring &<br>Kompetencer</h1>
    <p class="page-hero-desc">10+ år i spændingsfeltet mellem teknologi og forretning. Mit fokus er at bygge bro mellem
      komplekse systemer og målbar bundlinjeværdi.</p>
  </div>

  <div class="download-bar">
    <span class="download-bar-text">Behov for en print-version?</span>
    <a href="cv-print" class="download-btn" target="_blank" data-track="cv-download">Se PDF-version →</a>
  </div>

  <!-- ANSÆTTELSER -->
  <div class="section-header">
    <h2 class="section-title">Erhvervserfaring</h2>
  </div>
  <div id="jobTimeline" class="timeline">
<?php foreach ($workJobs as $j): ?>
    <div class="timeline-year">
      <div class="timeline-year-val"><?= $h($j['period'] ?? '') ?></div>
      <div class="timeline-year-dot"></div>
    </div>
    <a class="timeline-content" href="cv/<?= $h($j['id'] ?? '') ?>">
      <div class="timeline-role"><?= $h($j['role'] ?? '') ?></div>
      <div class="timeline-company"><?= $h($j['company'] ?? '') ?></div>
      <div class="timeline-desc"><?= $h($plainText($j['desc'] ?? '')) ?></div>
      <span class="timeline-arrow">→</span>
    </a>
<?php endforeach; ?>
  </div>

  <!-- KOMPETENCER -->
  <div class="section-header">
    <h2 class="section-title">Kernekompetencer</h2>
  </div>
  <div class="skills-strip" id="skillsStrip">
    <!-- Rendered dynamically by JS -->
  </div>

  <!-- ANBEFALINGER -->
  <div class="section-header" id="anbefalinger">
    <h2 class="section-title">Udvalgte Anbefalinger</h2>
    <a href="recommendations" class="section-link">Se alle →</a>
  </div>
  <div class="rec-grid" id="recGrid">
<?php foreach ($recs as $r):
    $recText = $r['intro'] ?? (isset($r['text']) ? mb_substr($plainText($r['text']), 0, 150) . '...' : ''); ?>
    <div class="rec-card">
      <div class="rec-mark">"</div>
      <p class="rec-text"><?= $h($plainText($recText)) ?></p>
      <?php if (!empty($r['logo'])): ?><img src="<?= $h($r['logo']) ?>" alt="" class="rec-company-logo" aria-hidden="true"><?php endif; ?>
      <div class="rec-author-wrap">
        <?php if (!empty($r['photo'])): ?><img src="<?= $h($r['photo']) ?>" alt="<?= $h($r['name'] ?? '') ?>" class="rec-avatar" style="object-position: <?= $h($r['photo_pos'] ?? 'center center') ?>"><?php endif; ?>
        <div class="rec-meta">
          <div class="rec-name"><?= $h($r['name'] ?? '') ?></div>
          <div class="rec-role"><?= $h($r['role'] ?? '') ?></div>
        </div>
      </div>
      <a href="recommendations/<?= $h($r['id'] ?? '') ?>" class="section-link" style="margin-top:24px; display:inline-block; font-size:12px;">Læs hele udtalelsen →</a>
    </div>
<?php endforeach; ?>
  </div>

  <!-- UDDANNELSE -->
  <div class="section-header" id="uddannelse">
    <h2 class="section-title">Uddannelse & Certificeringer</h2>
  </div>
  <div class="edu-grid" id="eduGrid">
<?php foreach ($education as $e): ?>
    <a class="edu-card" href="cv/<?= $h($e['id'] ?? '') ?>">
      <div class="edu-period"><?= $h($e['period'] ?? '') ?></div>
      <div class="edu-title"><?= $h($e['title'] ?? '') ?></div>
      <div class="edu-inst"><?= $h($e['institution'] ?? '') ?></div>
      <div class="edu-desc"><?= $h($plainText($e['desc'] ?? '')) ?></div>
    </a>
<?php endforeach; ?>
  </div>

  <!-- FRIVILLIGT ARBEJDE -->
  <div class="section-header" id="frivilligt">
    <h2 class="section-title">Anden erfaring & Frivilligt arbejde</h2>
  </div>
  <div class="timeline" id="volTimeline">
<?php foreach ($volJobs as $j): ?>
    <div class="timeline-year">
      <div class="timeline-year-val"><?= $h($j['period'] ?? '') ?></div>
      <div class="timeline-year-dot" style="background: var(--text-ghost); box-shadow: none;"></div>
    </div>
    <a class="timeline-content" href="cv/<?= $h($j['id'] ?? '') ?>" style="opacity: 0.8;">
      <div class="timeline-role"><?= $h($j['role'] ?? '') ?></div>
      <div class="timeline-company"><?= $h($j['company'] ?? 'Frivilligt arbejde') ?></div>
      <div class="timeline-desc"><?= $h($plainText($j['desc'] ?? '')) ?></div>
      <span class="timeline-arrow">→</span>
    </a>
<?php endforeach; ?>
  </div>

  <!-- CENTRAL CTA BAR -->
  <div id="global-cta-bar"></div>

  <!-- GLOBAL BENTO -->
  <div id="global-bento"></div>
  <div id="global-detail-panel"></div>

  </main>

  <!-- SHARED FOOTER -->
  <footer id="global-footer" class="footer"></footer>


  <script src="js/card-hand.js?v=1.0.0"></script>


  <script src="js/main.js?v=1.5.4"></script>
  <script>
    function esc(str) {
      if (!str) return '';
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    loadContentData().then(data => {
      if (!data) return;
      const cv = data.cv || {};

        // --- 1. JOBS (WORK ONLY) ---
        const tl = document.getElementById('jobTimeline');
        tl.innerHTML = ''; // ryd server-renderet indhold før hydrering
        const workJobs = (cv.jobs || []).filter(j => j.visible !== false && (j.category === 'work' || !j.category));

        workJobs.forEach(j => {
          tl.innerHTML += `
            <div class="timeline-year">
              <div class="timeline-year-val">${esc(j.period)}</div>
              <div class="timeline-year-dot"></div>
            </div>
            <a class="timeline-content" href="cv/${j.id}">
              <div class="timeline-role">${esc(j.role)}</div>
              <div class="timeline-company">${esc(j.company)}</div>
              <div class="timeline-desc">${esc(j.desc || '')}</div>
              <span class="timeline-arrow">→</span>
            </a>`;
        });

        // --- 2. SKILLS ---
        const ks = document.getElementById('skillsStrip');
        if (ks) {
          const komp = data.om?.kompetencer || [];
          ks.innerHTML = komp.map(grp => `
            <div class="skill-group">
              <div class="skill-group-title">${esc(grp.category)}</div>
              <div class="skill-tags">
                ${grp.tags.map(t => {
            const cleanTag = t.replace(/<\/?[^>]+(>|$)/g, "").trim();
            const isBlue = ["ai", "tech", "checkout", "api", "flutter", "coding", "software", "sql", "xml", "cro", "optimization"].some(key => grp.category.toLowerCase().includes(key) || cleanTag.toLowerCase().includes(key));
            return `<span class="skill-tag ${isBlue ? 'blue' : ''}">${esc(cleanTag)}</span>`;
          }).join('')}
              </div>
            </div>
          `).join('');
        }

        // --- 3. RECOMMENDATIONS ---
        const rg = document.getElementById('recGrid');
        rg.innerHTML = ''; // ryd server-renderet indhold før hydrering
        (cv.recommendations || []).slice(0, 4).forEach(r => {
          if (r.visible === false) return;
          rg.innerHTML += `
            <div class="rec-card">
              <div class="rec-mark">"</div>
              <p class="rec-text">${esc(r.intro || (r.text ? r.text.substring(0, 150) + '...' : ''))}</p>
              ${r.logo ? `<img src="${esc(r.logo)}" alt="" class="rec-company-logo" aria-hidden="true">` : ''}
              <div class="rec-author-wrap">
                ${r.photo ? `<img src="${r.photo}" alt="${esc(r.name)}" class="rec-avatar" style="object-position: ${r.photo_pos || 'center center'}">` : ''}
                <div class="rec-meta">
                  <div class="rec-name">${esc(r.name)}</div>
                  <div class="rec-role">${esc(r.role)}</div>
                </div>
              </div>
              <a href="recommendations/${r.id}" class="section-link" style="margin-top:24px; display:inline-block; font-size:12px;">Læs hele udtalelsen →</a>
            </div>`;
        });

        // --- 4. EDUCATION ---
        const eg = document.getElementById('eduGrid');
        eg.innerHTML = ''; // ryd server-renderet indhold før hydrering
        (cv.education || []).forEach(e => {
          if (e.visible === false) return;
          eg.innerHTML += `
            <a class="edu-card" href="cv/${e.id}">
              <div class="edu-period">${esc(e.period)}</div>
              <div class="edu-title">${esc(e.title)}</div>
              <div class="edu-inst">${esc(e.institution)}</div>
              <div class="edu-desc">${esc(e.desc || '')}</div>
            </a>`;
        });

        // --- 5. VOLUNTEER ---
        const vt = document.getElementById('volTimeline');
        vt.innerHTML = ''; // ryd server-renderet indhold før hydrering
        const volJobs = (cv.jobs || []).filter(j => j.visible !== false && j.category === 'volunteer');

        if (volJobs.length > 0) {
          volJobs.forEach(j => {
            vt.innerHTML += `
              <div class="timeline-year">
                <div class="timeline-year-val">${esc(j.period)}</div>
                <div class="timeline-year-dot" style="background: var(--text-ghost); box-shadow: none;"></div>
              </div>
              <a class="timeline-content" href="cv/${j.id}" style="opacity: 0.8;">
                <div class="timeline-role">${esc(j.role)}</div>
                <div class="timeline-company">${esc(j.company || 'Frivilligt arbejde')}</div>
                <div class="timeline-desc">${esc(j.desc || '')}</div>
                <span class="timeline-arrow">→</span>
              </a>`;
          });
        } else {
          const fSec = document.getElementById('frivilligt');
          if(fSec) fSec.style.display = 'none';
        }

        // --- 6. BENTO GRID (GLOBAL) ---
        const bGrid = document.getElementById('global-bento');
        if (bGrid && data.bento) {
          // main.js will handle this if we let it
          window.contentData = data;
          initGlobalBento();
        }
      })
      .catch(err => {
        console.error('Error loading content:', err);
      });
  </script>
</body>

</html>
