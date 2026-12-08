<?php
// Log evt. AI-bot crawl (fejler lydløst)
@include __DIR__ . '/api/log_ai_bot.php';

// Valgfri konfiguration (GITHUB_USER, GITHUB_TOKEN, GITHUB_API_BASE) — filen er git-ignoreret
if (is_file(__DIR__ . '/api/config.php')) require_once __DIR__ . '/api/config.php';
require_once __DIR__ . '/api/public_content.php';
require_once __DIR__ . '/api/github_stats.php';

$h = function ($s) { return htmlspecialchars((string) ($s ?? ''), ENT_QUOTES, 'UTF-8'); };

/* ---------- Indhold: kun det offentlige (visible:false er fjernet) ---------- */
$raw  = @file_get_contents(__DIR__ . '/data/content.json');
$data = $raw !== false ? json_decode($raw, true) : null;
$data = is_array($data) ? zp_public_content($data) : [];

/* Standardindhold, når content.json ikke har en "vibe"-nøgle.
   VIGTIGT: Listerne skal holdes i sync med VIBE_DEFAULTS i admin.html. */
$defaultSkills = [
    ['name' => 'linkedin-opslag',      'desc' => 'Skriver opslag i min stemme, arkiverer dem og ser, hvordan de gik.'],
    ['name' => 'dev-review-loop',      'desc' => 'Udvikler-agent skriver test og fix; tester-agent reviewer til godkendt.'],
    ['name' => 'darkio-issue',         'desc' => 'Løser ét issue i DarkIO med emulator-bevis og sluttjek.'],
    ['name' => 'tirsdag-issue',        'desc' => 'Samme loop for Tirsdag 2.0 med projektets egne regler.'],
    ['name' => 'projekt-issue',        'desc' => 'Skriver et GitHub-issue, der er klar til loopet.'],
    ['name' => 'traenings-gennemgang', 'desc' => 'Månedlig gennemgang af min hjemmetræning med tre råd.'],
];
$defaultProjects = [
    ['name' => 'zpolonius.dk',        'desc' => 'Denne side: CMS, admin, kort-hånd og tranen.', 'meta' => 'PHP · vanilla JS · offentlig', 'accent' => 'blue', 'url' => 'https://github.com/Zpolonius/zpolonius.dk'],
    ['name' => 'DarkIO',              'desc' => 'En Android-launcher, bygget issue for issue med et udvikler-tester-loop.', 'meta' => 'Android · offentlig · nov. 2026', 'accent' => 'green'],
    ['name' => 'Tirsdag 2.0',         'desc' => 'En webapp med sit eget review-loop.', 'meta' => 'privat repo', 'accent' => 'purple'],
    ['name' => 'agent_control_tower', 'desc' => 'Offentligt repo, senest opdateret i november 2026.', 'meta' => 'offentlig · nov. 2026', 'accent' => 'blue'],
    ['name' => 'Skafferiet',          'desc' => 'Offentligt repo, senest opdateret i november 2026.', 'meta' => 'offentlig · nov. 2026', 'accent' => 'green'],
    ['name' => 'CheckoutChecker',     'desc' => 'Internt værktøj, der finder fejl i webshops’ checkout.', 'meta' => 'privat repo', 'accent' => 'purple'],
];

/** Kort tekst: kun strenge, trimmet og afkortet. */
function vibe_text($v, $max) {
    if (!is_string($v)) return '';
    $v = trim(preg_replace('/[\x00-\x1f\x7f]+/u', ' ', $v) ?? '');
    $chars = preg_split('//u', $v, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    return count($chars) > $max ? implode('', array_slice($chars, 0, $max)) : $v;
}

// Findes "vibe" i content.json, bruges den (også tomme lister). Ellers standardindholdet.
$vibeSet = array_key_exists('vibe', $data) && is_array($data['vibe']);
$skillsIn   = $vibeSet ? ($data['vibe']['skills'] ?? [])   : $defaultSkills;
$projectsIn = $vibeSet ? ($data['vibe']['projects'] ?? []) : $defaultProjects;

$skills = [];
foreach (is_array($skillsIn) ? $skillsIn : [] as $s) {
    if (!is_array($s)) continue;
    $name = vibe_text($s['name'] ?? '', 60);
    if ($name === '') continue;
    // Kun GitHub-adresser bliver til link; alt andet ignoreres
    $surl = is_string($s['url'] ?? null) ? trim($s['url']) : '';
    if (!preg_match('#^https://github\.com/[^\s"\'<>]+$#', $surl)) $surl = '';
    $skills[] = ['name' => $name, 'desc' => vibe_text($s['desc'] ?? '', 200), 'url' => $surl];
}
$skills = array_slice($skills, 0, 24);

$accents = ['blue', 'green', 'purple']; // kun kendte værdier når ind i class/style
$projects = [];
foreach (is_array($projectsIn) ? $projectsIn : [] as $p) {
    if (!is_array($p)) continue;
    $name = vibe_text($p['name'] ?? '', 80);
    if ($name === '') continue;
    $url = is_string($p['url'] ?? null) ? trim($p['url']) : '';
    if (!preg_match('#^https://[^\s"\'<>]+$#', $url)) $url = ''; // kun https://
    $accent = in_array($p['accent'] ?? '', $accents, true) ? $p['accent'] : 'blue';
    // Skærmbillede: kun stier under assets/ (ingen "..", intet skema) — ellers vises den tegnede skærm
    $img = is_string($p['image'] ?? null) ? trim($p['image']) : '';
    if (!preg_match('#^assets/[A-Za-z0-9._/-]+$#D', $img) || strpos($img, '..') !== false) $img = '';
    $imgAlt = vibe_text($p['image_alt'] ?? '', 160);
    $projects[] = ['name' => $name, 'desc' => vibe_text($p['desc'] ?? '', 240), 'meta' => vibe_text($p['meta'] ?? '', 80), 'accent' => $accent, 'url' => $url, 'image' => $img, 'alt' => $imgAlt !== '' ? $imgAlt : $name];
}
$projects = array_slice($projects, 0, 24);

/* Sidetekster (vibe.texts): tom/manglende værdi = standardteksten. Kun ren tekst. */
$textsIn = $vibeSet && is_array($data['vibe']['texts'] ?? null) ? $data['vibe']['texts'] : [];
$txt = function ($key, $default, $max = 300) use ($textsIn) {
    $v = vibe_text($textsIn[$key] ?? '', $max);
    return $v !== '' ? $v : $default;
};
// Overskriften må have linjeskift: hver linje escapes for sig, og først derefter samles de med <br>
$heroLines = [];
if (is_string($textsIn['hero_title'] ?? null)) {
    foreach (preg_split('/\r\n|\r|\n/', $textsIn['hero_title']) as $ln) { $ln = vibe_text($ln, 80); if ($ln !== '') $heroLines[] = $ln; }
}
if (!$heroLines) $heroLines = ['Jeg bygger med AI.', 'Hver dag.'];
$heroLines = array_slice($heroLines, 0, 3);

/* ---------- GitHub-statistik: aldrig blokerende (undtagen første besøg uden cache) ---------- */
$gh = zp_gh_for_page();
$stats = $gh['data'];
$ghStale = $gh['stale'];
$hasStats = is_array($stats) && is_int($stats['year_commits'] ?? null);
$yearCommits = $hasStats ? max(0, (int) $stats['year_commits']) : 0;
$prs = $hasStats && is_int($stats['prs'] ?? null) ? max(0, (int) $stats['prs']) : null;
$repoCount = $hasStats && is_int($stats['repos'] ?? null) ? max(0, (int) $stats['repos']) : null;
$days = $hasStats && is_array($stats['days'] ?? null) ? $stats['days'] : [];
$commits = [];
if ($hasStats && is_array($stats['commits'] ?? null)) {
    foreach ($stats['commits'] as $c) {
        if (!is_array($c)) continue;
        $ts = is_string($c['date'] ?? null) ? strtotime($c['date']) : false;
        if ($ts === false
            || !is_string($c['repo'] ?? null) || !preg_match('/^[A-Za-z0-9._-]{1,100}$/D', $c['repo'])
            || !is_string($c['sha'] ?? null) || !preg_match('/^[0-9a-f]{7}$/D', $c['sha'])
            || !is_string($c['url'] ?? null) || strpos($c['url'], 'https://github.com/') !== 0
            || !is_string($c['msg'] ?? null)) continue;
        $commits[] = ['repo' => $c['repo'], 'sha' => $c['sha'], 'msg' => $c['msg'], 'ts' => $ts, 'url' => $c['url']];
    }
}
usort($commits, function ($a, $b) { return $a['ts'] <=> $b['ts']; }); // ældst øverst, nyest nederst
$hasCommits = count($commits) > 0;

// Ét spor pr. repo (flest commits = hovedsporet), højst 3 — resten deler det sidste
$laneOf = [];
if ($hasCommits) {
    $cnt = []; $first = [];
    foreach ($commits as $i => $c) { $cnt[$c['repo']] = ($cnt[$c['repo']] ?? 0) + 1; $first[$c['repo']] = $first[$c['repo']] ?? $i; }
    $repos = array_keys($cnt);
    usort($repos, function ($a, $b) use ($cnt, $first) { return ($cnt[$b] <=> $cnt[$a]) ?: ($first[$a] <=> $first[$b]); });
    foreach ($repos as $i => $r) $laneOf[$r] = min($i, 2);
}

$tz = new DateTimeZone('Europe/Copenhagen');
$monthsShort = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
$monthsLong  = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
$dk = function ($ts) use ($tz) { return (new DateTime('@' . $ts))->setTimezone($tz); };

// Aktivitetskort: 53 uger (kolonner) × 7 dage (rækker, mandag først); fremtiden er tom
$cells = [];
$maxDay = 0;
if ($hasStats && $yearCommits > 0) {
    $today = (new DateTime('@' . time()))->setTimezone($tz)->setTime(0, 0, 0);
    $dow = (int) $today->format('N') - 1; // 0 = mandag
    $start = (clone $today)->modify('-' . ($dow + 52 * 7) . ' days');
    foreach ($days as $n) if (is_int($n) && $n > $maxDay) $maxDay = $n;
    for ($k = 0; $k < 53 * 7; $k++) {
        $d = (clone $start)->modify('+' . $k . ' days');
        $key = $d->format('Y-m-d');
        $future = $d > $today;
        $n = (!$future && isset($days[$key]) && is_int($days[$key]) && $days[$key] > 0) ? $days[$key] : 0;
        $cells[] = ['d' => $key, 'n' => $n, 'future' => $future];
    }
    $monthLabels = [];
    foreach ([0, 13, 26, 39, 52] as $col) {
        $monthLabels[] = $monthsShort[(int) (clone $start)->modify('+' . ($col * 7) . ' days')->format('n') - 1];
    }
}
$hasHeat = count($cells) > 0 && $maxDay > 0;
$heatTotal = 0;
foreach ($cells as $c) $heatTotal += $c['n'];
// Tælleren, aktivitetskortets total og finalens overskrift skal være samme tal
// (dage uden for kortet, fx i morgen efter tidszone, tælles ikke med)
if ($hasHeat) $yearCommits = $heatTotal;

$odos = [];
if ($hasStats) {
    $odos[] = ['v' => $yearCommits, 'l' => 'commits det seneste år', 'c' => ''];
    if ($prs !== null) $odos[] = ['v' => $prs, 'l' => 'pull requests', 'c' => 'blue'];
    if ($repoCount !== null) $odos[] = ['v' => $repoCount, 'l' => 'offentlige repos', 'c' => 'green'];
    if (count($skills)) $odos[] = ['v' => count($skills), 'l' => 'skills bygget', 'c' => ''];
}

$finalTiles = max(40, min($yearCommits, 160));
$oldest = $hasCommits ? $monthsLong[(int) $dk($commits[0]['ts'])->format('n') - 1] : '';
$nf = function ($n) { return number_format($n, 0, ',', '.'); };
$saveData = isset($_SERVER['HTTP_SAVE_DATA']) && in_array(strtolower(trim((string) $_SERVER['HTTP_SAVE_DATA'])), ['on', '1'], true);

$buildLines = [
    ['p',   '❯ byg min forside'],
    ['dim', '  + nav og logo'],
    ['dim', '  + hero: "Jeg taler både API og EBITDA"'],
    ['dim', '  + knap: Tjek min checkout →'],
    ['dim', '  + kort-hånd: 6 profilkort'],
    ['dim', '  + origami-trane'],
    ['ok',  '✓ 0 fejl · 11 skærmbredder · deployet'],
];
?>
<!DOCTYPE html>
<html lang="da">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <base href="/">
  <title>Vibe-kode — Zacharias Polonius</title>
  <meta name="description" content="Jeg bygger med AI hver dag. Se de rigtige commits fra GitHub, mine AI-skills og de projekter, jeg har bygget — live.">

  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://zpolonius.dk/vibe">
  <meta property="og:title" content="Vibe-kode — Zacharias Polonius">
  <meta property="og:description" content="Jeg bygger med AI hver dag. Se commits, skills og projekter — live.">
  <meta property="og:image" content="https://zpolonius.dk/assets/og-about.jpg">

  <!-- Twitter -->
  <meta property="twitter:card" content="summary_large_image">
  <meta property="twitter:url" content="https://zpolonius.dk/vibe">
  <meta property="twitter:title" content="Vibe-kode — Zacharias Polonius">
  <meta property="twitter:description" content="Jeg bygger med AI hver dag. Se commits, skills og projekter — live.">
  <meta property="twitter:image" content="https://zpolonius.dk/assets/og-about.jpg">
  <link rel="canonical" href="https://zpolonius.dk/vibe">

  <script type="application/ld+json"><?= json_encode(['@context' => 'https://schema.org', '@type' => 'WebPage', 'name' => 'Vibe-kode — Zacharias Polonius', 'url' => 'https://zpolonius.dk/vibe', 'inLanguage' => 'da', 'author' => ['@type' => 'Person', 'name' => 'Zacharias Polonius', 'url' => 'https://zpolonius.dk/']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?></script>
  <link rel="stylesheet" href="css/style.css?v=1.5.5">
  <link rel="stylesheet" href="css/vibe.css?v=1.0.0">
  <!-- Bevægelse slås kun til med JS og uden prefers-reduced-motion; ellers vises alt i sin endelige tilstand -->
  <script>if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('vibe-motion');</script>
</head>
<body data-offer="ai">
  <!-- SHARED WIDGETS -->
  <header id="global-header"></header>
  <div id="global-menu"></div>
  <div id="global-contact"></div>
  <nav id="global-bottom-nav"></nav>
  <div id="global-floating-cta"></div>

  <main id="vibe" data-gh-stale="<?= $ghStale ? '1' : '0' ?>" data-gh-empty="<?= $hasStats ? '0' : '1' ?>" data-save-data="<?= $saveData ? '1' : '0' ?>">

<!-- 1. Siden bygger sig selv -->
<section id="s-build" class="v-tall" aria-labelledby="vibeTitle"><div class="v-stick"><div class="v-wrap v-build">
  <div>
    <div class="v-kicker v-mono">● bygget med AI</div>
    <h1 id="vibeTitle" tabindex="-1"><?= implode('<br>', array_map($h, $heroLines)) ?></h1>
    <p class="v-lead"><?= $h($txt('hero_lead', 'Scroll ned, og se hvordan denne side bliver til – fra prompt til færdig forside.')) ?></p>
    <div class="v-term v-mono" role="group" aria-label="Terminal">
      <div class="v-term-bar" aria-hidden="true"><i></i><i></i><i></i>&nbsp;~/zpolonius.dk — claude</div>
      <div class="v-term-body" id="vTerm"><?php foreach ($buildLines as $ln): ?><span class="<?= $h($ln[0]) ?>"><?= $h($ln[1]) ?></span>
<?php endforeach; ?></div>
    </div>
  </div>
  <div class="v-browser" id="vBrowser" role="img" aria-label="Illustration: forsiden bygges">
    <div class="v-browser-bar"><i></i><i></i><i></i><span class="v-url v-mono">zpolonius.dk</span></div>
    <div class="v-site">
      <div class="v-m-nav v-blk" data-at="1">Z.Polonius<span><i></i><i></i><i></i></span></div>
      <div class="v-m-hero v-blk" data-at="2"><b>Jeg taler både API og EBITDA</b><small>Fra forladte kurve til loyale kunder.</small><span class="v-m-cta v-blk" data-at="3">Tjek min checkout →</span></div>
      <div class="v-m-face v-blk" data-at="2"></div>
      <div class="v-m-cards v-blk" data-at="4"><i style="--k:0"></i><i style="--k:1"></i><i style="--k:2"></i><i style="--k:3"></i><i style="--k:4"></i><i style="--k:5"></i></div>
      <div class="v-m-bird v-blk" data-at="5"></div>
    </div>
  </div>
</div></div></section>

<?php if ($hasStats && count($odos)): ?>
<!-- 2. Tællere + aktivitetskort -->
<section id="s-stats" class="v-tall" aria-labelledby="vStatsTitle"><div class="v-stick"><div class="v-wrap v-stats">
  <div class="v-kicker v-mono">● git log --stat</div>
  <h2 id="vStatsTitle"><?= $h($txt('stats_title', 'Tallene bag siden.', 80)) ?></h2>
  <div class="v-odos" id="vOdos">
<?php foreach ($odos as $o): ?>
    <div><div class="v-odo-n"<?= $o['c'] ? ' style="color:var(--' . $h($o['c']) . ')"' : '' ?> data-to="<?= (int) $o['v'] ?>"><?= (int) $o['v'] ?></div><div class="v-odo-l"><?= $h($o['l']) ?></div></div>
<?php endforeach; ?>
  </div>
<?php if ($hasHeat): ?>
  <div class="v-heat-head"><span class="v-odo-l" style="margin:0">Aktivitet de sidste 12 måneder</span><strong><span id="vHeatN" data-final="<?= (int) $heatTotal ?>"><?= $nf($heatTotal) ?></span> commits</strong></div>
  <div class="v-heat" id="vHeat" role="img" aria-label="Aktivitetskort med commits pr. dag det seneste år: <?= (int) $heatTotal ?> commits"><?php
    foreach ($cells as $c) {
        if ($c['future']) { echo '<i class="fut"></i>'; continue; }
        $a = $c['n'] ? (int) round(30 + 70 * $c['n'] / $maxDay) : 0;
        echo '<i', $c['n'] ? ' class="on" data-n="' . (int) $c['n'] . '"' : '', ' style="--a:', $a, '%"></i>';
    }
  ?></div>
  <div class="v-months" aria-hidden="true"><?php foreach ($monthLabels as $m): ?><span><?= $h($m) ?></span><?php endforeach; ?></div>
<?php endif; ?>
</div></div></section>
<?php endif; ?>

<?php if ($hasCommits): ?>
<!-- 3. Git-graf -->
<section id="s-git" aria-labelledby="vGitTitle"><div class="v-wrap">
  <div class="v-kicker v-mono">● git log --graph</div>
  <h2 id="vGitTitle"><?= $h($txt('git_title', 'Hver linje kom i luften.', 80)) ?></h2>
  <p class="v-lead"><?= $h($txt('git_lead', 'Grenen tegner sig i takt med din scroll – fra ' . $oldest . ' til i dag. Alle commits er rigtige og hentes fra GitHub.')) ?></p>
  <div class="v-git" id="vGit">
    <svg aria-hidden="true"></svg>
    <span class="v-head v-mono" id="vHead">HEAD</span>
    <ol id="vCommits">
<?php foreach ($commits as $c): $lane = $laneOf[$c['repo']] ?? 0; $dt = $dk($c['ts']); ?>
      <li class="v-commit" data-lane="<?= (int) $lane ?>">
        <time class="d v-mono" datetime="<?= $h(gmdate('Y-m-d\TH:i:s\Z', $c['ts'])) ?>"><?= $h(sprintf('%02d. %s', (int) $dt->format('j'), $monthsShort[(int) $dt->format('n') - 1])) ?></time>
        <span class="r v-mono v-lane-<?= (int) $lane ?>"><?= $h($c['repo']) ?></span>
        <span class="msg"><?= $h($c['msg']) ?></span>
        <a class="sha v-mono" href="<?= $h($c['url']) ?>" target="_blank" rel="noopener" aria-label="Se commit <?= $h($c['sha']) ?> på GitHub"><?= $h($c['sha']) ?></a>
      </li>
<?php endforeach; ?>
    </ol>
  </div>
</div></section>
<?php endif; ?>

<?php if (!$hasStats): ?>
<!-- Ingen GitHub-data endnu: sidens JS henter dem i baggrunden -->
<p class="v-ghnote v-mono v-wrap" id="vGhNote" role="status">Henter GitHub-data …</p>
<?php endif; ?>

<?php if (count($skills)): ?>
<!-- 4. Skills deles ud som kort -->
<section id="s-skills" class="v-tall" style="--n:<?= count($skills) ?>" aria-labelledby="vSkillsTitle"><div class="v-stick"><div class="v-wrap v-skills">
  <div class="v-kicker v-mono">● /skills</div>
  <h2 id="vSkillsTitle"><?= $h($txt('skills_title', 'Skills deles ud.', 80)) ?></h2>
  <p class="v-lead"><?= $h($txt('skills_lead', 'Opskrifter, mine AI-agenter følger hver gang. Scroll, og bunken deles ud.')) ?></p>
  <ul class="v-table" id="vTable">
<?php foreach ($skills as $s): ?>
    <li class="v-sk"><div class="v-sk-in"><div class="v-face v-back" aria-hidden="true"><b>ZP</b></div><div class="v-face v-front"><?php if ($s['url'] !== ''): ?><a class="n v-mono" href="<?= $h($s['url']) ?>" target="_blank" rel="noopener">/<?= $h($s['name']) ?></a><?php else: ?><span class="n v-mono">/<?= $h($s['name']) ?></span><?php endif; ?><p><?= $h($s['desc']) ?></p><div class="v-bar" aria-hidden="true"><i></i></div><span class="v-state v-mono done">installeret ✓</span></div></div></li>
<?php endforeach; ?>
  </ul>
</div></div></section>
<?php endif; ?>

<?php if (count($projects)): ?>
<!-- 5. Projekter kører sidelæns -->
<section id="s-proj" class="v-tall" aria-labelledby="vProjTitle"><div class="v-stick"><div class="v-proj">
  <div class="v-wrap"><div class="v-kicker v-mono">● ls ~/projekter</div><h2 id="vProjTitle"><?= $h($txt('projects_title', 'Bygget med AI.', 80)) ?></h2></div>
  <div class="v-track" id="vTrack" tabindex="0" role="group" aria-label="Projekter">
<?php foreach ($projects as $p): ?>
    <article class="v-pc v-acc-<?= $h($p['accent']) ?>"><?php if ($p['image'] !== ''): ?><div class="v-screen"><img class="v-shot" src="<?= $h($p['image']) ?>" alt="<?= $h($p['alt']) ?>" width="840" height="400" loading="lazy" decoding="async"></div><?php else: ?><div class="v-screen" aria-hidden="true"><div class="v-ui"><i></i><i style="width:82%"></i><i style="width:64%"></i><i style="width:74%"></i></div></div><?php endif; ?><div class="v-pc-b"><h3><?= $h($p['name']) ?></h3><p><?= $h($p['desc']) ?></p><?php if ($p['meta'] !== ''): ?><span class="v-mono"><?= $h($p['meta']) ?></span><?php endif; ?><?php if ($p['url'] !== ''): ?><a class="v-pc-link" href="<?= $h($p['url']) ?>" target="_blank" rel="noopener">Se projektet →</a><?php endif; ?></div></article>
<?php endforeach; ?>
  </div>
</div></div></section>
<?php endif; ?>

<!-- 6. Finalen -->
<section id="s-final" class="v-tall" aria-labelledby="vFinalTitle"><div class="v-stick"><div class="v-final" id="vFinal" data-tiles="<?= (int) $finalTiles ?>">
  <div class="v-end" id="vEnd"><div class="v-wrap">
    <h2 id="vFinalTitle" class="v-big"><?php if ($hasStats && $yearCommits > 0): ?><?= $h($nf($yearCommits)) ?> commits.<br>Ét år.<?php else: ?>Ét år.<br>Med AI.<?php endif; ?></h2>
    <p><?= $h($txt('final_lead', 'Vil du også i gang med AI? Lad os tage en uforpligtende snak om, hvor det kan spare dig tid.')) ?></p>
    <button type="button" class="vibe-cta" data-contact data-topic="AI &amp; automation" data-track="contact-open-vibe-ai">Kom i gang med AI →</button>
    <small>Første snak er gratis</small>
  </div></div>
</div></div></section>

  </main>

  <!-- Agent-opstart (kun aktiv med JS; skjult uden JS) -->
  <div id="vibeBoot" class="v-boot" hidden>
    <div class="v-boot-backdrop" aria-hidden="true"></div>
    <div class="v-boot-shell">
      <div class="v-boot-win" id="vibeBootWin" aria-hidden="true">
        <div class="v-boot-bar">
          <i></i><i></i><i></i>
          <span class="v-mono">claude — ~/zpolonius.dk/vibe</span>
        </div>
        <div class="v-boot-body v-mono" id="vibeBootLog"></div>
      </div>
      <div class="v-boot-actions">
        <button type="button" id="vibeBootSkip" class="v-boot-skip">Spring over</button>
      </div>
    </div>
  </div>
  <button type="button" id="vibeReplayBadge" class="v-agent-badge v-mono" hidden><span class="v-agent-dot" aria-hidden="true"></span>bygget af AI · se igen</button>

  <!-- SHARED FOOTER -->
  <footer id="global-footer" class="footer"></footer>

  <script src="js/main.js?v=1.5.7"></script>
  <script src="js/vibe.js?v=1.0.0"></script>
</body>
</html>
