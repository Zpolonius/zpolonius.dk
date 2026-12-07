<?php
/**
 * tests/github_stats_test.php — /vibe: GitHub-statistik (api/github_stats.php)
 * Kør: php tests/github_stats_test.php   (exit 0 = alt bestået)
 *
 * Biblioteket testes mod en injiceret "hent"-funktion (ingen netværk):
 * validering, merge-commits, commits uanset forfatter, private repos/forks,
 * samt cache: frisk / forældet / backoff / mislykket opdatering / lås.
 */

$root = dirname(__DIR__);
$fails = 0;
function check($cond, $msg) {
    global $fails;
    echo ($cond ? "PASS " : "FAIL ") . $msg . PHP_EOL;
    if (!$cond) $fails++;
}

$lib = $root . '/api/github_stats.php';
check(file_exists($lib), 'api/github_stats.php findes');
check(file_exists($root . '/api/github.php'), 'api/github.php findes');
if (!file_exists($lib)) { echo "\n$fails fejl\n"; exit(1); }
require_once $lib;

$NOW = 1796600000; // 2026-12-07 ca.
$sha = function ($c) { return str_repeat($c, 40); };
$iso = function ($ts) { return gmdate('Y-m-d\TH:i:s\Z', $ts); };

// ---- Fixtur: repos ----
$repos = [
    ['name' => 'pub1',  'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 86400)],
    ['name' => 'pub2',  'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 2 * 86400)],
    ['name' => 'gammel', 'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 400 * 86400)],
    ['name' => 'hemmelig', 'private' => true, 'fork' => false, 'pushed_at' => $iso($NOW - 86400)],
    ['name' => 'forked', 'private' => false, 'fork' => true, 'pushed_at' => $iso($NOW - 86400)],
    ['name' => 'bad name!', 'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 86400)],
    ['name' => '..', 'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 86400)],
    ['name' => 'uden-flag', 'pushed_at' => $iso($NOW - 86400)], // mangler private/fork => udelades
];
$c = function ($shaChar, $msg, $ts, $parents = 1, $name = 'Zacharias') use ($sha, $iso) {
    $p = [];
    for ($i = 0; $i < $parents; $i++) $p[] = ['sha' => str_repeat('0', 40)];
    return [
        'sha' => $sha($shaChar),
        'commit' => ['author' => ['name' => $name, 'date' => $iso($ts)], 'message' => $msg],
        'html_url' => 'https://github.com/Zpolonius/pub1/commit/' . $sha($shaChar),
        'parents' => $p,
    ];
};
$pub1 = [
    $c('a', "Nyeste commit\n\nlang krop", $NOW - 3600),
    $c('b', "Skrevet af Claude", $NOW - 7200, 1, 'Claude'),
    $c('c', "Merge pull request #1", $NOW - 8000, 2),
    array_merge($c('d', 'Ugyldig sha', $NOW - 9000), ['sha' => 'XYZ']),
    array_merge($c('e', 'Ugyldig url', $NOW - 9500), ['html_url' => 'javascript:alert(1)']),
    array_merge($c('f', 'Ugyldig dato', $NOW - 9600), ['commit' => ['author' => ['date' => 'ikke-en-dato'], 'message' => 'x']]),
    $c('9', "<script>alert(1)</script>\x07 \x1b[31mfarlig\x1b[0m " . str_repeat('å', 200), $NOW - 10000),
    // 2026-12-05 23:30 UTC = 2026-12-06 00:30 i København (CET)
    $c('8', 'Sent om aftenen', gmmktime(23, 30, 0, 12, 5, 2026)),
];
// pub2: 100 commits på side 1, 3 på side 2 => kræver paginering
$pub2p1 = []; $pub2p2 = [];
for ($i = 0; $i < 100; $i++) $pub2p1[] = $c(dechex($i % 16), 'p1-' . $i, $NOW - 100000 - $i * 10);
for ($i = 0; $i < 3; $i++)   $pub2p2[] = $c('7', 'p2-' . $i, $NOW - 200000 - $i * 10);
// unikke shas er ikke et krav for optælling pr. repo; dedup sker på repo+sha, så gør dem unikke
foreach ($pub2p1 as $i => &$x) { $x['sha'] = sprintf('%040x', $i + 1); $x['html_url'] = 'https://github.com/Zpolonius/pub2/commit/' . $x['sha']; } unset($x);
foreach ($pub2p2 as $i => &$x) { $x['sha'] = sprintf('%040x', 1000 + $i); $x['html_url'] = 'https://github.com/Zpolonius/pub2/commit/' . $x['sha']; } unset($x);

$calls = [];
$get = function ($path) use (&$calls, $repos, $pub1, $pub2p1, $pub2p2) {
    $calls[] = $path;
    if (strpos($path, '/users/Zpolonius/repos') === 0) return [200, $repos];
    if (strpos($path, '/repos/Zpolonius/pub1/commits') === 0) return [200, $pub1];
    if (strpos($path, '/repos/Zpolonius/pub2/commits') === 0) {
        return [200, strpos($path, 'page=2') !== false ? $pub2p2 : $pub2p1];
    }
    if (strpos($path, '/search/issues') === 0) return [200, ['total_count' => 41, 'items' => []]];
    return [404, null];
};

// ---- 1. Brugernavn ----
check(zp_gh_valid_user('Zpolonius') && zp_gh_valid_user('a-b-1'), 'gyldige GitHub-brugernavne accepteres');
check(!zp_gh_valid_user('') && !zp_gh_valid_user('a/b') && !zp_gh_valid_user("x\n") && !zp_gh_valid_user(str_repeat('a', 40)) && !zp_gh_valid_user('a b'), 'ugyldige brugernavne afvises');
check(zp_gh_user() === 'Zpolonius', 'standardbruger er Zpolonius');

// ---- 2. Opbygning af statistik ----
$s = zp_gh_build_stats('Zpolonius', $get, $NOW);
check(is_array($s) && $s['ok'] === true, 'build_stats lykkes mod fixture');
check($s['repos'] === 3, 'kun offentlige, ikke-fork repos med gyldigt navn tælles (pub1, pub2, gammel) = ' . ($s['repos'] ?? '?'));
$joined = implode("\n", $calls);
check(strpos($joined, '/repos/Zpolonius/hemmelig/') === false, 'private repos får aldrig hentet commits');
check(strpos($joined, '/repos/Zpolonius/forked/') === false, 'forks får aldrig hentet commits');
check(strpos($joined, '/repos/Zpolonius/gammel/') === false, 'repos uden push seneste år får ikke hentet commits');
check(strpos($joined, 'type=owner') !== false && strpos($joined, 'sort=pushed') !== false && strpos($joined, 'per_page=100') !== false, 'repo-opslag bruger type=owner, sort=pushed, per_page=100');
check(preg_match('#pub1/commits\?since=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z&per_page=100&page=1#', $joined) === 1, 'commits hentes med since (ISO), per_page=100 og page');
check(strpos($joined, 'pub2/commits?since=') !== false && strpos($joined, 'page=2') !== false, 'paginering henter side 2 når side 1 har 100');
check(strpos($joined, 'page=3') === false, 'paginering stopper når en side har under 100');
// pub1: a, b(Claude), 9, 8 = 4 gyldige ikke-merge; pub2: 103
check($s['year_commits'] === 107, 'year_commits = 4 + 103 (Claude-commits tælles, merges og ugyldige udeladt): ' . ($s['year_commits'] ?? '?'));
check(array_sum($s['days']) === 107, 'sum af days = year_commits');
check(isset($s['days'][gmdate('Y-m-d', $NOW)]) || count($s['days']) > 0, 'days har datoer');
check(isset($s['days']['2026-12-06']), 'commit kl. 23:30 UTC lander på næste dag i Europe/Copenhagen (2026-12-06)');
check($s['prs'] === 41, 'merged PR-antal læses fra search total_count');
check(strpos($joined, 'author%3AZpolonius') !== false || strpos($joined, 'author:Zpolonius') !== false, 'PR-søgning er for brugeren');
check(strpos(urldecode($joined), 'is:merged') !== false && strpos(urldecode($joined), 'is:public') !== false && strpos(urldecode($joined), 'type:pr') !== false, 'PR-søgning: type:pr is:merged is:public');
check($s['user'] === 'Zpolonius' && $s['updated'] === $NOW && $s['checked'] === $NOW, 'user/updated/checked sat');
check(count($s['commits']) === 9, 'seneste 9 commits returneres');
$msgs = array_column($s['commits'], 'msg');
check($msgs[0] === 'Nyeste commit', 'nyeste commit først, kun første linje af beskeden');
check(!in_array('Merge pull request #1', $msgs, true), 'merge-commits er ikke på listen');
check(in_array('Skrevet af Claude', $msgs, true), 'commits skrevet af Claude er på listen');
$ok = true;
foreach ($s['commits'] as $cm) {
    if (!preg_match('/^[0-9a-f]{7}$/', $cm['sha'])) $ok = false;
    if (strpos($cm['url'], 'https://github.com/') !== 0) $ok = false;
    if (!preg_match('/^[A-Za-z0-9._-]+$/', $cm['repo'])) $ok = false;
    if (strtotime($cm['date']) === false) $ok = false;
    if (preg_match('/[\x00-\x1f\x7f]/', $cm['msg'])) $ok = false;
    if (mb_strlen($cm['msg'], 'UTF-8') > 140) $ok = false;
}
check($ok, 'alle commit-felter er valideret (sha7, https://github.com/, navn, dato, ingen styretegn, <=140 tegn)');
$all = json_encode($s);
check(strpos($all, 'javascript:') === false && strpos($all, 'Ugyldig sha') === false && strpos($all, 'Ugyldig dato') === false, 'commits med ugyldig sha/url/dato er droppet');
check(strpos($all, "\u0007") === false && strpos($all, '\u001b') === false, 'styretegn er fjernet fra beskeder');
$longs = array_filter($msgs, function ($m) { return strpos($m, 'farlig') !== false; });
check(count($longs) === 1 && mb_strlen(reset($longs), 'UTF-8') <= 140, 'lange beskeder afkortes til 140 tegn');

// søgning fejler => prs null, resten ok
$getNoSearch = function ($p) use ($get) { return strpos($p, '/search/') === 0 ? [403, null] : $get($p); };
$s2 = zp_gh_build_stats('Zpolonius', $getNoSearch, $NOW);
check(is_array($s2) && $s2['prs'] === null && $s2['year_commits'] === 107, 'fejlet PR-søgning giver prs=null uden at vælte resten');
// repo-liste fejler => null
check(zp_gh_build_stats('Zpolonius', function ($p) { return [500, null]; }, $NOW) === null, 'fejlet repo-opslag giver null (ingen halve tal)');
// commit-opslag fejler => null; tomt repo (409) => 0 commits
$getFail = function ($p) use ($get) { return strpos($p, 'pub2/commits') !== false ? [502, null] : $get($p); };
check(zp_gh_build_stats('Zpolonius', $getFail, $NOW) === null, 'fejlet commit-opslag giver null');
$getEmpty = function ($p) use ($get) { return strpos($p, 'pub2/commits') !== false ? [409, ['message' => 'Git Repository is empty.']] : $get($p); };
$s3 = zp_gh_build_stats('Zpolonius', $getEmpty, $NOW);
check(is_array($s3) && $s3['year_commits'] === 4, 'tomt repo (409) tæller som 0 commits');
// 20 repos max
$many = []; for ($i = 0; $i < 30; $i++) $many[] = ['name' => 'r' . $i, 'private' => false, 'fork' => false, 'pushed_at' => $iso($NOW - 3600)];
$n = 0;
zp_gh_build_stats('Zpolonius', function ($p) use ($many, &$n) {
    if (strpos($p, '/users/') === 0) return [200, $many];
    if (strpos($p, '/search/') === 0) return [200, ['total_count' => 0]];
    $n++; return [200, []];
}, $NOW);
check($n === 20, 'højst 20 repos får hentet commits (' . $n . ')');

// ---- 3. Cache ----
$tmp = sys_get_temp_dir() . '/zp-gh-test-' . getmypid();
@mkdir($tmp);
$cacheFile = $tmp . '/github-cache.json';
$count = 0;
$okGet = function ($p) use ($get, &$count) { $count++; return $get($p); };
$o = ['cache' => $cacheFile, 'get' => $okGet, 'now' => $NOW];

check(zp_gh_read_cache($cacheFile) === null, 'ingen cache => read_cache giver null');
$res = zp_gh_refresh($o);
check($res === 'ok' && is_file($cacheFile), 'første refresh opretter cachen');
check(glob($tmp . '/*.tmp*') === [], 'ingen tmp-filer efterlades (atomisk skrivning)');
$c1 = zp_gh_read_cache($cacheFile);
check(zp_gh_has_data($c1) && $c1['year_commits'] === 107, 'cachen indeholder statistikken');
check(zp_gh_is_fresh($c1, $NOW + 3599) && !zp_gh_is_fresh($c1, $NOW + 3600), 'frisk i 3600 sekunder');

$count = 0;
$res = zp_gh_refresh(['now' => $NOW + 100] + $o);
check($res === 'fresh' && $count === 0, 'frisk cache => ingen kald til GitHub');

// forældet + fejl => gammel cache bevares, backoff
$failCount = 0;
$failGet = function ($p) use (&$failCount) { $failCount++; return [500, null]; };
$later = $NOW + 4000;
$res = zp_gh_refresh(['get' => $failGet, 'now' => $later] + $o);
check($res === 'failed' && $failCount > 0, 'forældet cache => refresh forsøges (og fejler)');
$c2 = zp_gh_read_cache($cacheFile);
check(zp_gh_has_data($c2) && $c2['year_commits'] === 107 && $c2['updated'] === $NOW, 'mislykket refresh bevarer den gode cache (updated uændret)');
check($c2['checked'] === $later, 'mislykket forsøg noteres i checked');
$failCount = 0;
$res = zp_gh_refresh(['get' => $failGet, 'now' => $later + 599] + $o);
check($res === 'backoff' && $failCount === 0, 'inden for 600 s efter mislykket forsøg forsøges der ikke igen');
$res = zp_gh_refresh(['get' => $failGet, 'now' => $later + 600] + $o);
check($res === 'failed' && $failCount > 0, 'efter 600 s forsøges igen');
// stale serveres
$served = zp_gh_serve(['get' => $failGet, 'now' => $later + 5000] + $o);
check(is_array($served) && $served['year_commits'] === 107, 'forældet cache serveres, når refresh fejler');

// lås: en anden proces holder låsen => ingen parallel refresh, stale serveres
$lockFh = fopen($cacheFile . '.lock', 'c');
flock($lockFh, LOCK_EX);
$count = 0;
$res = zp_gh_refresh(['now' => $NOW + 90000] + $o);
check($res === 'busy' && $count === 0, 'lås optaget => ingen parallel refresh');
$served = zp_gh_serve(['now' => $NOW + 90000] + $o);
check(is_array($served) && $served['year_commits'] === 107 && $count === 0, 'lås optaget => forældet cache serveres uden at blokere');
flock($lockFh, LOCK_UN); fclose($lockFh);

// vellykket refresh efter forældelse
$count = 0;
$res = zp_gh_refresh(['now' => $NOW + 90000] + $o);
check($res === 'ok' && $count > 0, 'forældet + ledig lås => refresh lykkes');
check(zp_gh_read_cache($cacheFile)['updated'] === $NOW + 90000, 'updated opdateret efter vellykket refresh');

// prs bevares fra tidligere cache hvis søgning fejler
$res = zp_gh_refresh(['get' => $getNoSearch, 'now' => $NOW + 200000] + $o);
check($res === 'ok' && zp_gh_read_cache($cacheFile)['prs'] === 41, 'fejlet PR-søgning bevarer tidligere PR-antal');

// helt uden cache og fejl => ingen data, backoff-markør
$tmp2 = $tmp . '/b'; @mkdir($tmp2);
$f2 = $tmp2 . '/github-cache.json';
$o2 = ['cache' => $f2, 'get' => $failGet, 'now' => $NOW];
check(zp_gh_serve($o2) === null, 'ingen cache + fejl => serve giver null (api svarer 503)');
$m = zp_gh_read_cache($f2);
check(is_array($m) && !zp_gh_has_data($m) && $m['checked'] === $NOW, 'fejl uden cache efterlader kun en backoff-markør');
$failCount = 0;
check(zp_gh_serve(['now' => $NOW + 60] + $o2) === null && $failCount === 0, 'backoff gælder også uden cache');
// korrupt cache behandles som ingen cache
file_put_contents($f2, '{ikke json');
check(zp_gh_read_cache($f2) === null, 'korrupt cache => null');

// siden: aldrig blokering (ingen synkron refresh, heller ikke uden cache)
$tmp3 = $tmp . '/c'; @mkdir($tmp3);
$f3 = $tmp3 . '/github-cache.json';
$count = 0;
$pg = zp_gh_for_page(['cache' => $f3, 'get' => $okGet, 'now' => $NOW]);
check($pg['data'] === null && $pg['stale'] === true && $count === 0, 'siden: ingen cache => ingen synkron refresh (JS henter i baggrunden)');
zp_gh_refresh(['cache' => $f3, 'get' => $okGet, 'now' => $NOW]);
$count = 0;
$pg = zp_gh_for_page(['cache' => $f3, 'get' => $okGet, 'now' => $NOW + 99999]);
check($pg['data'] !== null && $pg['stale'] === true && $count === 0, 'siden: forældet cache blokerer ikke, men markeres stale');

// samlet tidsgrænse: overskredet deadline giver null uden at kalde GitHub
$dc = 0;
check(zp_gh_build_stats('Zpolonius', function ($p) use (&$dc) { $dc++; return [200, []]; }, $NOW, time() - 1) === null && $dc === 0, 'overskredet deadline afbryder opdateringen uden kald');
$dc = 0;
check(zp_gh_build_stats('Zpolonius', function ($p) use (&$dc) { $dc++; sleep(1); return [200, strpos($p, '/users/') === 0 ? $GLOBALS['repos'] : []]; }, $NOW, time() + 1) === null && $dc <= 3, 'deadline midt i opdateringen giver null (' . $dc . ' kald)');
check(strpos($libSrcEarly = file_get_contents($lib), 'ZP_GH_DEADLINE_SECONDS') !== false, 'biblioteket har en samlet tidsgrænse');

// ---- 4. Statisk: filerne ----
$libSrc = file_get_contents($lib);
$apiSrc = file_exists($root . '/api/github.php') ? file_get_contents($root . '/api/github.php') : '';
check(!preg_match('/\bcurl_close\s*\(/', $libSrc . $apiSrc), 'ingen curl_close()');
check(strpos($libSrc, 'CURLOPT_TIMEOUT') !== false && strpos($libSrc, 'CURLOPT_CONNECTTIMEOUT') !== false, 'curl har timeouts');
check(strpos($libSrc, 'GITHUB_API_BASE') !== false && strpos($libSrc, 'GITHUB_TOKEN') !== false, 'GITHUB_API_BASE og GITHUB_TOKEN understøttes');
check(strpos($libSrc, 'LOCK_NB') !== false && strpos($libSrc, 'rename(') !== false, 'ikke-blokerende lås og atomisk rename');
check(strpos($apiSrc, '405') !== false && strpos($apiSrc, '503') !== false && strpos($apiSrc, 'nosniff') !== false && strpos($apiSrc, 'no-cache') !== false, 'api/github.php: 405, 503, nosniff, no-cache');
check(strpos($apiSrc, '$_GET') === false && strpos($apiSrc, '$_POST') === false && strpos($apiSrc, '$_REQUEST') === false, 'api/github.php læser ingen brugerparametre');

// ryd op
function rrm($d) { foreach (glob($d . '/{,.}*', GLOB_BRACE) as $f) { if (in_array(basename($f), ['.', '..'])) continue; is_dir($f) ? rrm($f) : @unlink($f); } @rmdir($d); }
rrm($tmp);

echo $fails ? "\n$fails fejl\n" : "\nAlle tests bestået\n";
exit($fails ? 1 : 0);
