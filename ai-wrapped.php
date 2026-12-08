<?php
// Log evt. AI-bot crawl (fejler lydløst)
@include __DIR__ . '/api/log_ai_bot.php';

/* ---------- Årets tal ----------
   Én fil pr. år. Næste år: kopier data/wrapped-2026.json til
   data/wrapped-2027.json, ret tallene, og sæt $year nedenfor. */
$year = 2026;

$h = function ($s) { return htmlspecialchars((string) ($s ?? ''), ENT_QUOTES, 'UTF-8'); };
$n = function ($v) { return number_format((float) $v, 0, ',', '.'); };

$raw = @file_get_contents(__DIR__ . '/data/wrapped-' . $year . '.json');
$W = $raw !== false ? json_decode($raw, true) : null;
if (!is_array($W)) {
    http_response_code(503);
    $W = null;
}

// Tallene siden skriver i overskrifterne. Mangler filen, står der en bindestreg
// i stedet for et forkert tal.
$H = is_array($W['headline'] ?? null) ? $W['headline'] : [];
$num = function ($key) use ($H, $n) {
    return isset($H[$key]) && is_numeric($H[$key]) ? $n($H[$key]) : '–';
};
$int = function ($key) use ($H) {
    return isset($H[$key]) && is_numeric($H[$key]) ? (int) $H[$key] : 0;
};

$title = 'AI Wrapped ' . $year . ' — Zacharias Polonius';
$desc  = $num('commits') . ' commits, ' . $num('lines_added') . ' linjer kode og ca. '
       . $num('ai_share') . ' % skrevet af AI-agenter. Mit år med AI som kollega, fortalt i tal.';
$url   = 'https://zpolonius.dk/ai-wrapped';
$img   = 'https://zpolonius.dk/assets/cover.webp';

// Tabellen og metoden vises kun, hvis de er rene strenge
$table = [];
foreach (is_array($W['table'] ?? null) ? $W['table'] : [] as $row) {
    if (!is_array($row) || count($row) < 2) continue;
    $table[] = [(string) $row[0], (string) $row[1], (string) ($row[2] ?? '')];
}
$method = [];
foreach (is_array($W['method'] ?? null) ? $W['method'] : [] as $line) {
    if (is_string($line) && trim($line) !== '') $method[] = trim($line);
}
?>
<!DOCTYPE html>
<html lang="da">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <base href="/">
  <title><?= $h($title) ?></title>
  <meta name="description" content="<?= $h($desc) ?>">

  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:url" content="<?= $h($url) ?>">
  <meta property="og:title" content="<?= $h($title) ?>">
  <meta property="og:description" content="<?= $h($desc) ?>">
  <meta property="og:image" content="<?= $h($img) ?>">

  <!-- Twitter -->
  <meta property="twitter:card" content="summary_large_image">
  <meta property="twitter:url" content="<?= $h($url) ?>">
  <meta property="twitter:title" content="<?= $h($title) ?>">
  <meta property="twitter:description" content="<?= $h($desc) ?>">
  <meta property="twitter:image" content="<?= $h($img) ?>">
  <link rel="canonical" href="<?= $h($url) ?>">

  <script type="application/ld+json"><?= json_encode([
    '@context' => 'https://schema.org',
    '@type' => 'WebPage',
    'name' => $title,
    'description' => $desc,
    'url' => $url,
    'inLanguage' => 'da',
    'author' => ['@type' => 'Person', 'name' => 'Zacharias Polonius', 'url' => 'https://zpolonius.dk/'],
  ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?></script>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="css/style.css?v=1.5.5">
  <link rel="stylesheet" href="css/wrapped.css?v=1.0.0">
  <!-- Bevægelse slås kun til med JS og uden prefers-reduced-motion -->
  <script>if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('w-motion');</script>
</head>
<body data-offer="ai">
  <!-- SHARED WIDGETS -->
  <header id="global-header"></header>
  <div id="global-menu"></div>
  <div id="global-contact"></div>
  <nav id="global-bottom-nav"></nav>

  <main id="main-content">

  <!-- INTRO -->
  <section class="w-intro">
    <div class="w-kicker">Årsopsummering <?= $h($year) ?></div>
    <h1>Mit år med AI<br>som kollega</h1>
    <p class="w-lead">Hele året i tal: <?= $h($num('commits')) ?> commits, <?= $h($num('lines_added')) ?> linjer
      kode og ca. <?= $h($num('ai_share')) ?> % skrevet af en agent. Historien kører selv — tryk på et kort for at
      holde pause, eller brug piletasterne.</p>
    <div class="w-intro-btns">
      <a href="#wStage" class="btn-outline">Start historien ↓</a>
      <button type="button" class="btn-outline" id="wCopy" data-url="<?= $h($url) ?>" data-track="wrapped-copy-link">Kopiér link</button>
    </div>
  </section>

<?php if ($W === null): ?>
  <section class="w-intro">
    <p class="w-lead">Årets tal kunne ikke indlæses lige nu. Prøv igen om lidt.</p>
  </section>
<?php else: ?>

  <!-- STORY -->
  <div class="w-stage" id="wStage">
  <div class="w-bars" id="wBars" aria-hidden="true"></div>
  <div class="w-track" id="wTrack" tabindex="0" role="region" aria-label="Kort i årsopsummeringen. Brug venstre og højre piletast.">

    <!-- 1 — Forside -->
    <section class="w-card w-a" aria-label="Forside">
      <div class="w-line"><span>Ordre #<?= $h($year) ?></span><span>Zacharias Polonius</span></div>
      <h2>Et år på kredit hos mine agenter</h2>
      <p>Jeg bestilte. De byggede. Her er ordresedlen.</p>
      <div class="w-order" role="img" aria-label="Ordreseddel med årets største poster">
        <div class="row"><span>Commits i <?= $h($int('repos')) ?> repos</span><span><?= $h($num('commits')) ?></span></div>
        <div class="row"><span>Linjer kode tilføjet</span><span><?= $h($num('lines_added')) ?></span></div>
        <div class="row"><span>Egne skills bygget</span><span><?= $h($num('skills')) ?></span></div>
        <div class="row"><span>Travleste time</span><span>kl. <?= $h($int('peak_hour')) ?></span></div>
        <div class="row"><span>I alt</span><span>Et år</span></div>
      </div>
      <div class="w-src">Kilder: GitHub, samtaler med Claude og fredagslogbogen</div>
    </section>

    <!-- 2 — Commits -->
    <section class="w-card w-c" aria-label="Commits">
      <div class="w-line"><span>Side 1</span><span>Koden</span></div>
      <div class="w-big" data-to="<?= $h($int('commits')) ?>"><?= $h($num('commits')) ?></div>
      <h2>commits. Flest i januar og november</h2>
      <p>Sommeren var stille: 13 commits i juni, 14 i august. Ferien vandt.</p>
      <div class="w-pic"><div class="w-months" id="wCommitMonths" role="img" aria-label="Commits pr. måned, højest i januar og november"></div></div>
      <div class="w-src">Kilde: <?= $h($int('repos')) ?> GitHub-repos, <?= $h($W['period'] ?? '') ?></div>
    </section>

    <!-- 3 — AI-andelen -->
    <section class="w-card w-b" aria-label="Commits skrevet af AI">
      <div class="w-line"><span>Side 2</span><span>Kollegerne</span></div>
      <div class="w-big" data-to="<?= $h($int('ai_share')) ?>" data-suf=" %"><?= $h($num('ai_share')) ?> %</div>
      <h2>af mine commits er skrevet af en AI-agent</h2>
      <div class="w-key">
        <span><b class="c"></b>Agent, signeret <?= $h($num($W['commit_authors']['agent_signed'] ?? 0)) ?></span>
        <span><b class="g"></b>Agent, committet af mig <?= $h($num($W['commit_authors']['agent_committed_by_me'] ?? 0)) ?></span>
        <span><b></b>Mig selv ca. <?= $h($num($W['commit_authors']['me'] ?? 0)) ?></span>
      </div>
      <div class="w-pic" style="min-height:0"><div class="w-dots" id="wDots" role="img" aria-label="Én prik pr. commit: de fleste skrevet af agenter, ca. 20 af mig selv"></div></div>
      <div class="w-src">Mit eget skøn: ca. 2 % skrev jeg selv. Agenten har signeret sine egne commits; resten har jeg committet for den.</div>
    </section>

    <!-- 4 — Linjer kode -->
    <section class="w-card w-a" aria-label="Linjer kode">
      <div class="w-line"><span>Side 3</span><span>Omfanget</span></div>
      <div class="w-big" data-to="<?= $h($int('lines_added')) ?>"><?= $h($num('lines_added')) ?></div>
      <h2>linjer kode tilføjet. Oktober alene stod for 77.364</h2>
      <p>Jeg styrede. De skrev.</p>
      <div class="w-pic"><div class="w-months" id="wLineMonths" role="img" aria-label="Linjer kode pr. måned, højest i oktober og november"></div></div>
      <div class="w-src">Uden lockfiler, build-output, genereret og minificeret kode. <?= $h($num('lines_deleted')) ?> linjer slettet.</div>
    </section>

    <!-- 5 — Tokens -->
    <section class="w-card w-b" aria-label="Tokens">
      <div class="w-line"><span>Side 4</span><span>Tokens</span></div>
      <div class="w-big" data-to="<?= $h($int('tokens')) ?>"><?= $h($num('tokens')) ?></div>
      <h2>tokens skrev mine agenter. Ca. 22.000 sider tekst</h2>
      <p>November alene stod for 5.783.924. Travleste dag var 24. november.</p>
      <div class="w-pic"><div class="w-months" id="wTokenMonths" role="img" aria-label="Tokens skrevet af agenter pr. måned, højest i november"></div></div>
      <div class="w-src">Claude Code på Mac og Windows. I alt 3,25 mia. tokens, men 97 % var genlæsning af kontekst.</div>
    </section>

    <!-- 6 — Agenterne -->
    <section class="w-card w-c" aria-label="Agenterne">
      <div class="w-line"><span>Side 5</span><span>Agenterne</span></div>
      <div class="w-big" data-to="<?= $h($int('agents')) ?>"><?= $h($num('agents')) ?></div>
      <h2>agenter. Året startede med Gemini og sluttede med Claude</h2>
      <div class="w-rows" id="wAgents"></div>
      <p>Jeg sagde tak <?= $h($int('thanks')) ?> gange og please <?= $h($int('please')) ?> gange.
        <?= $h($int('stops')) ?> gange trykkede jeg stop midt i det hele.</p>
      <div class="w-src">Claude Code: maj–dec. Gemini CLI: jan–jun. Antigravity: feb–dec. Mac og Windows.</div>
    </section>

    <!-- 7 — Døgnet -->
    <section class="w-card w-c" aria-label="Tidspunkt">
      <div class="w-line"><span>Side 6</span><span>Døgnet</span></div>
      <div class="w-big" data-to="<?= $h($int('peak_hour')) ?>" data-pre="kl. ">kl. <?= $h($int('peak_hour')) ?></div>
      <h2>Jeg er en aftenbygger</h2>
      <p>42 % af alle commits kom efter kl. 18. Dagen går med kunder, aftenen med kode.</p>
      <div class="w-pic"><div class="w-clock" id="wClock" role="img" aria-label="24-timers ur med flest commits mellem kl. 19 og 22"></div></div>
      <div class="w-src">Commits pr. time, dansk tid</div>
    </section>

    <!-- 8 — Ugen -->
    <section class="w-card w-a" aria-label="Ugedage">
      <div class="w-line"><span>Side 7</span><span>Ugen</span></div>
      <div class="w-big">Mandag</div>
      <h2>er min bygge-dag. Og søndag hviler ikke</h2>
      <div class="w-rows" id="wWeek"></div>
      <p>Rekorden: 37 commits mandag 26. januar. Længste stime: <?= $h($int('longest_streak')) ?> dage i træk.</p>
      <div class="w-src"><?= $h($int('active_days')) ?> aktive dage med mindst ét commit</div>
    </section>

    <!-- 9 — Stakken -->
    <section class="w-card w-c" aria-label="Sprog">
      <div class="w-line"><span>Side 8</span><span>Stakken</span></div>
      <div class="w-big" data-to="<?= $h($int('platforms')) ?>"><?= $h($num('platforms')) ?></div>
      <h2>platforme på ét år: Flutter, React, Android og PHP</h2>
      <div class="w-rows" id="wLangs"></div>
      <p>Uden at have lært at kode. Jeg leder agenterne, der skriver den.</p>
      <div class="w-src">Antal ændrede filer pr. filtype</div>
    </section>

    <!-- 10 — Projekterne -->
    <section class="w-card w-b" aria-label="Projekter">
      <div class="w-line"><span>Side 9</span><span>Projekterne</span></div>
      <div class="w-big" data-to="<?= $h($int('repos')) ?>"><?= $h($num('repos')) ?></div>
      <h2>repos fik kærlighed i <?= $h($year) ?></h2>
      <div class="w-rows" id="wRepos"></div>
      <div class="w-src">Tirsdag flyttede til Bring på GitHub i april. Commits derefter er ikke talt med.</div>
    </section>

    <!-- 11 — Hovedprojektet -->
    <section class="w-card w-d" aria-label="Tirsdag 2.0">
      <div class="w-line"><span>Side 10</span><span>Hovedprojektet</span></div>
      <div class="w-big" data-to="<?= $h($int('tirsdag_prompts')) ?>"><?= $h($num('tirsdag_prompts')) ?></div>
      <h2>prompts gik til Tirsdag 2.0. Næsten 9 ud af 10</h2>
      <p>Teamets egen app, bygget med agenter og skræddersyet til Digital Kundesucces.</p>
      <div class="w-rows" id="wProjects"></div>
      <div class="w-src">Prompts til Claude Code pr. projekt, Mac og Windows. Prompts uden for et projekt tæller ikke med.</div>
    </section>

    <!-- 12 — Værktøjskassen -->
    <section class="w-card w-a" aria-label="Skills">
      <div class="w-line"><span>Side 11</span><span>Værktøjskassen</span></div>
      <div class="w-big" data-to="<?= $h($int('skills')) ?>"><?= $h($num('skills')) ?></div>
      <h2>egne skills. Jeg automatiserer mig selv</h2>
      <div class="w-stamps" id="wSkills"></div>
      <p>Årets mest brugte: linkedin-opslag, med omkring 20 samtaler om opslag.</p>
      <div class="w-src">Kilde: min skill-liste og samtaler med Claude</div>
    </section>

    <!-- 13 — Læringen -->
    <section class="w-card w-c" aria-label="Fredagsanalysen">
      <div class="w-line"><span>Side 12</span><span>Læringen</span></div>
      <div class="w-big" data-to="<?= $h($int('friday_reviews')) ?>"><?= $h($num('friday_reviews')) ?></div>
      <h2>fredagsanalyser af mit eget AI-brug</h2>
      <div class="w-weeks" id="wWeeks" role="img" aria-label="Uge 37 til 49. Fem uger er fremhævet: et eksperiment, der virkede"></div>
      <div class="w-quote">Det, der ikke bygges ind, falder fra.</div>
      <p>Eksperimenter, der krævede disciplin, døde — fem i træk i uge 37 til 41. De fem, der blev bygget ind i en skill eller et script, lever.</p>
      <div class="w-src">Kilde: fredagslogbogen</div>
    </section>

    <!-- 14 — Kvitteringen -->
    <section class="w-card w-b" aria-label="Kvittering" style="position:relative">
      <div class="w-confetti" id="wConfetti" aria-hidden="true"></div>
      <div class="w-line"><span>Kvittering</span><span>Ordre #<?= $h($year) ?></span></div>
      <h2>Min persona: Agentchefen</h2>
      <p>Tre agenter, <?= $h($int('subagents')) ?> subagenter og én chef, der siger tak.</p>
      <div class="w-receipt" id="wReceipt"></div>
      <div class="w-src">Levering: <?= $h($year + 1) ?>. Fri fragt.</div>
    </section>

  </div>
  <nav class="w-nav" aria-label="Naviger i historien">
    <button id="wPrev" type="button">Tilbage</button>
    <span class="mid">
      <button id="wPlay" type="button" class="pp" aria-label="Sæt på pause">
        <svg viewBox="0 0 16 16" id="wPlayIcon" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>
      </button>
      <output id="wPos" aria-live="polite">1 / 14</output>
      <span class="w-hint">Swipe for at skifte kort</span>
    </span>
    <button id="wNext" type="button" class="go">Næste</button>
  </nav>
  </div>

  <!-- HELE ÅRET I TAL — står i kilden, så den kan læses uden JS -->
  <section aria-labelledby="wTableTitle">
    <div class="section-header">
      <h2 class="section-title" id="wTableTitle">Hele året i tal</h2>
      <a href="vibe" class="section-link">Se hvordan jeg bygger →</a>
    </div>
    <div class="w-table-wrap">
      <table class="w-table">
        <thead><tr><th scope="col">Mål</th><th scope="col">Tal</th><th scope="col">Noter</th></tr></thead>
        <tbody>
<?php foreach ($table as $row): ?>
          <tr><td><?= $h($row[0]) ?></td><td><?= $h($row[1]) ?></td><td><?= $h($row[2]) ?></td></tr>
<?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </section>

  <!-- METODE -->
  <section aria-labelledby="wMethodTitle">
    <div class="section-header">
      <h2 class="section-title" id="wMethodTitle">Sådan er tallene lavet</h2>
    </div>
    <div class="w-method-wrap">
      <ol class="w-method">
<?php foreach ($method as $line): ?>
        <li><?= $h($line) ?></li>
<?php endforeach; ?>
      </ol>
    </div>
  </section>

  <!-- CTA: selve skillen. Opfordringen til at række ud kommer lige under,
       fra sidens egen CTA-bar, som data-offer="ai" giver AI-vinklen. -->
  <section aria-labelledby="wCtaTitle">
    <div class="section-header">
      <h2 class="section-title" id="wCtaTitle">Vil du selv i gang?</h2>
    </div>
    <div class="w-cta-wrap">
      <p class="w-lead">Tallene her er ikke talt i hånden. De er samlet med en skill, jeg har bygget,
        som læser mine egne repos og samtaler og skriver året sammen. Den er fri at bruge.</p>
      <div class="w-intro-btns">
        <a class="btn-outline" href="https://github.com/Zpolonius/ai-wrapped" target="_blank" rel="noopener"
           data-track="wrapped-skill-github">Lav din egen AI Wrapped →</a>
      </div>
    </div>
  </section>

<?php endif; ?>

  </main>

  <div id="global-cta-bar"></div>

  <!-- SHARED FOOTER -->
  <footer id="global-footer" class="footer"></footer>

  <script type="application/json" id="wrapped-data"><?= json_encode($W, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
  <script src="js/main.js?v=1.5.7"></script>
  <script src="js/wrapped.js?v=1.0.0"></script>
</body>
</html>
