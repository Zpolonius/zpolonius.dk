<?php
/**
 * api/github_stats.php — GitHub-statistik til /vibe (kun funktioner, ingen output)
 *
 * Henter offentlige, ikke-fork repos og commits fra det seneste år (uanset
 * forfatter — også dem Claude har skrevet), udelader merge-commits og tæller
 * flettede PR'er. Resultatet caches i data/github-cache.json.
 *
 * Konfiguration i api/config.php (alle valgfri, se config.example.php):
 *   GITHUB_USER      — GitHub-brugernavn (standard: Zpolonius)
 *   GITHUB_TOKEN     — token der giver højere rate limit
 *   GITHUB_API_BASE  — base-URL (standard https://api.github.com; bruges i test)
 *
 * Alt der kommer fra GitHub valideres, og beskeder er ren tekst — der
 * gengives aldrig HTML fra GitHub.
 *
 * Indstillinger ($o) kan sendes ind, så biblioteket kan testes uden netværk:
 *   'cache' => sti til cachefilen, 'get' => function ($sti): [status, data],
 *   'now'   => unix-tid.
 */

const ZP_GH_FRESH_SECONDS   = 3600;  // cachen er frisk i 1 time
const ZP_GH_BACKOFF_SECONDS = 600;   // efter et mislykket forsøg venter vi 10 min
const ZP_GH_MAX_REPOS       = 20;    // repos vi henter commits for
const ZP_GH_MAX_PAGES       = 5;     // sider à 100 commits pr. repo
const ZP_GH_LATEST          = 9;     // commits på listen
const ZP_GH_DEADLINE_SECONDS = 20;   // samlet tidsgrænse for en hel opdatering

function zp_gh_valid_user($u) {
    return is_string($u) && preg_match('/^[A-Za-z0-9-]{1,39}$/D', $u) === 1;
}

function zp_gh_user() {
    if (defined('GITHUB_USER') && zp_gh_valid_user(GITHUB_USER)) return GITHUB_USER;
    return 'Zpolonius';
}

function zp_gh_cache_file() {
    return __DIR__ . '/../data/github-cache.json';
}

function zp_gh_opts(array $o = []) {
    $o += ['cache' => zp_gh_cache_file(), 'get' => 'zp_gh_http_get', 'now' => time()];
    return $o;
}

/* ---------- HTTP ---------- */

function zp_gh_base() {
    if (defined('GITHUB_API_BASE') && is_string(GITHUB_API_BASE)
        && preg_match('#^https?://[A-Za-z0-9.:\-]+(/[A-Za-z0-9._\-/]*)?$#', GITHUB_API_BASE)) {
        return rtrim(GITHUB_API_BASE, '/');
    }
    return 'https://api.github.com';
}

/** Standard-hentefunktion. Returnerer [HTTP-status, afkodet JSON eller null]. */
function zp_gh_http_get($path) {
    $headers = ['Accept: application/vnd.github+json', 'X-GitHub-Api-Version: 2022-11-28'];
    if (defined('GITHUB_TOKEN') && is_string(GITHUB_TOKEN) && GITHUB_TOKEN !== '' && GITHUB_TOKEN !== 'INDSÆT_DIT_TOKEN_HER') {
        $headers[] = 'Authorization: Bearer ' . GITHUB_TOKEN;
    }
    $ch = curl_init(zp_gh_base() . $path);
    if ($ch === false) return [0, null];
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_USERAGENT      => 'zpolonius.dk',
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    if ($body === false) return [0, null];
    $json = json_decode($body, true);
    return [$status, is_array($json) ? $json : null];
}

/* ---------- Validering ---------- */

/** Ren tekst: kun første linje, uden styretegn, højst $max tegn. */
function zp_gh_clean_text($s, $max = 140) {
    if (!is_string($s)) return '';
    $s = trim(preg_split('/\r\n|\r|\n/', $s, 2)[0]);
    $conv = @iconv('UTF-8', 'UTF-8//IGNORE', $s);
    $s = $conv === false ? '' : $conv;
    $s = preg_replace('/[\x00-\x1f\x7f]/u', '', $s);
    $s = preg_replace('/[\x{0080}-\x{009f}\x{200b}-\x{200f}\x{202a}-\x{202e}\x{2066}-\x{2069}\x{feff}]/u', '', $s);
    $s = trim((string) $s);
    $chars = preg_split('//u', $s, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    if (count($chars) > $max) $s = implode('', array_slice($chars, 0, $max - 1)) . '…';
    return $s;
}

function zp_gh_valid_repo_name($n) {
    return is_string($n) && $n !== '.' && $n !== '..' && preg_match('/^[A-Za-z0-9._-]{1,100}$/D', $n) === 1;
}

function zp_gh_ts($s) {
    if (!is_string($s) || strlen($s) > 40) return null;
    $t = strtotime($s);
    return $t === false ? null : $t;
}

/** Validerer ét commit-objekt fra GitHub. Returnerer null for ugyldige og merge-commits. */
function zp_gh_commit($c, $repo, $user, $since, $until) {
    if (!is_array($c)) return null;
    $sha = $c['sha'] ?? null;
    if (!is_string($sha) || !preg_match('/^[0-9a-f]{40}$/D', $sha)) return null;
    if (!isset($c['parents']) || !is_array($c['parents'])) return null;
    if (count($c['parents']) > 1) return null; // merge-commit
    $url = $c['html_url'] ?? null;
    if (!is_string($url) || !preg_match('#^https://github\.com/[A-Za-z0-9._/-]+$#D', $url)) return null;
    $ci = isset($c['commit']) && is_array($c['commit']) ? $c['commit'] : [];
    $date = zp_gh_ts($ci['author']['date'] ?? null);
    if ($date === null) $date = zp_gh_ts($ci['committer']['date'] ?? null);
    if ($date === null || $date < $since || $date > $until) return null;
    return [
        'repo' => $repo,
        'sha'  => substr($sha, 0, 7),
        'full' => $sha,
        'msg'  => zp_gh_clean_text($ci['message'] ?? '', 140),
        'ts'   => $date,
        'url'  => $url,
    ];
}

/* ---------- Opbygning af statistik ---------- */

/**
 * Henter og beregner statistikken. Returnerer null hvis noget centralt fejler
 * (så vi aldrig gemmer halve tal).
 */
function zp_gh_build_stats($user, $get, $now, $deadline = null) {
    // Samlet tidsgrænse (rigtig tid), så en hængende GitHub ikke kan holde forespørgslen i minutter
    $deadline = $deadline === null ? time() + ZP_GH_DEADLINE_SECONDS : $deadline;
    $since = $now - 365 * 86400;
    $sinceIso = gmdate('Y-m-d\TH:i:s\Z', $since);

    if (time() > $deadline) return null;
    [$st, $list] = $get('/users/' . rawurlencode($user) . '/repos?type=owner&sort=pushed&per_page=100');
    if ($st !== 200 || !is_array($list)) return null;

    $repos = [];
    foreach ($list as $r) {
        if (!is_array($r)) continue;
        if (($r['private'] ?? null) !== false || ($r['fork'] ?? null) !== false) continue;
        $name = $r['name'] ?? null;
        if (!zp_gh_valid_repo_name($name)) continue;
        $repos[] = ['name' => $name, 'pushed' => zp_gh_ts($r['pushed_at'] ?? null)];
    }
    $recent = array_values(array_filter($repos, function ($r) use ($since) {
        return $r['pushed'] !== null && $r['pushed'] >= $since;
    }));
    usort($recent, function ($a, $b) { return $b['pushed'] <=> $a['pushed']; });
    $recent = array_slice($recent, 0, ZP_GH_MAX_REPOS);

    $tz = new DateTimeZone('Europe/Copenhagen');
    $days = [];
    $all = [];
    $seen = [];
    $total = 0;
    foreach ($recent as $r) {
        for ($page = 1; $page <= ZP_GH_MAX_PAGES; $page++) {
            $path = '/repos/' . rawurlencode($user) . '/' . rawurlencode($r['name'])
                  . '/commits?since=' . $sinceIso . '&per_page=100&page=' . $page;
            if (time() > $deadline) return null;
            [$cs, $rows] = $get($path);
            if ($cs === 409 || $cs === 404) break; // tomt repo
            if ($cs !== 200 || !is_array($rows)) return null;
            foreach ($rows as $row) {
                $c = zp_gh_commit($row, $r['name'], $user, $since, $now + 86400);
                if ($c === null) continue;
                $key = $r['name'] . '/' . $c['full'];
                if (isset($seen[$key])) continue;
                $seen[$key] = true;
                $total++;
                $d = (new DateTime('@' . $c['ts']))->setTimezone($tz)->format('Y-m-d');
                $days[$d] = ($days[$d] ?? 0) + 1;
                $all[] = $c;
            }
            if (count($rows) < 100) break;
        }
    }

    usort($all, function ($a, $b) { return $b['ts'] <=> $a['ts']; });
    $latest = [];
    foreach (array_slice($all, 0, ZP_GH_LATEST) as $c) {
        $latest[] = [
            'repo' => $c['repo'],
            'sha'  => $c['sha'],
            'msg'  => $c['msg'],
            'date' => gmdate('Y-m-d\TH:i:s\Z', $c['ts']),
            'url'  => $c['url'],
        ];
    }
    ksort($days);

    // Flettede PR'er (offentlige). Fejler søgningen, er tallet null.
    $q = 'author:' . $user . ' type:pr is:merged is:public';
    if (time() > $deadline) return null;
    [$ps, $pr] = $get('/search/issues?q=' . rawurlencode($q) . '&per_page=1');
    $prs = ($ps === 200 && is_array($pr) && isset($pr['total_count']) && is_int($pr['total_count']) && $pr['total_count'] >= 0)
        ? $pr['total_count'] : null;

    return [
        'ok'           => true,
        'updated'      => $now,
        'checked'      => $now,
        'user'         => $user,
        'repos'        => count($repos),
        'prs'          => $prs,
        'year_commits' => $total,
        'days'         => $days,
        'commits'      => $latest,
    ];
}

/* ---------- Cache ---------- */

/** Læser cachefilen. null = findes ikke eller er ulæselig. */
function zp_gh_read_cache($file) {
    $raw = is_file($file) ? @file_get_contents($file) : false;
    if ($raw === false) return null;
    $c = json_decode($raw, true);
    return is_array($c) ? $c : null;
}

/** Indeholder cachen rigtige tal (og ikke kun en backoff-markør)? */
function zp_gh_has_data($c) {
    return is_array($c) && ($c['ok'] ?? false) === true && isset($c['updated'], $c['year_commits'])
        && is_int($c['updated']) && is_int($c['year_commits']);
}

function zp_gh_is_fresh($c, $now) {
    return zp_gh_has_data($c) && ($now - $c['updated']) < ZP_GH_FRESH_SECONDS;
}

function zp_gh_write_cache($file, array $c) {
    $json = json_encode($c, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) return false;
    $tmp = $file . '.tmp' . getmypid();
    if (@file_put_contents($tmp, $json) === false) { @unlink($tmp); return false; }
    if (!@rename($tmp, $file)) { @unlink($tmp); return false; }
    return true;
}

/**
 * Forsøger at opdatere cachen. Returnerer:
 *   'fresh'   — cachen er frisk, intet gjort
 *   'backoff' — et forsøg mislykkedes for nylig, venter
 *   'busy'    — en anden forespørgsel opdaterer lige nu
 *   'ok'      — opdateret
 *   'failed'  — GitHub svarede ikke; gammel cache er bevaret
 */
function zp_gh_refresh(array $o = []) {
    $o = zp_gh_opts($o);
    $file = $o['cache'];
    $now = $o['now'];

    $cache = zp_gh_read_cache($file);
    if (zp_gh_is_fresh($cache, $now)) return 'fresh';
    if (is_array($cache) && isset($cache['checked']) && is_int($cache['checked'])
        && ($now - $cache['checked']) < ZP_GH_BACKOFF_SECONDS && $cache['checked'] <= $now) return 'backoff';

    $lock = @fopen($file . '.lock', 'c');
    if (!$lock) return 'busy';
    if (!flock($lock, LOCK_EX | LOCK_NB)) { fclose($lock); return 'busy'; }

    try {
        // En anden forespørgsel kan have opdateret, mens vi ventede
        $cache = zp_gh_read_cache($file);
        if (zp_gh_is_fresh($cache, $now)) return 'fresh';
        if (is_array($cache) && isset($cache['checked']) && is_int($cache['checked'])
            && ($now - $cache['checked']) < ZP_GH_BACKOFF_SECONDS && $cache['checked'] <= $now) return 'backoff';

        $stats = zp_gh_build_stats(zp_gh_user(), $o['get'], $now, $o['deadline'] ?? null);
        if ($stats === null) {
            // Behold den gamle cache; notér kun tidspunktet for forsøget
            $keep = is_array($cache) ? $cache : ['ok' => false];
            $keep['checked'] = $now;
            zp_gh_write_cache($file, $keep);
            return 'failed';
        }
        if ($stats['prs'] === null && zp_gh_has_data($cache) && isset($cache['prs']) && is_int($cache['prs'])) {
            $stats['prs'] = $cache['prs']; // behold sidst kendte PR-antal
        }
        zp_gh_write_cache($file, $stats);
        return 'ok';
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/** Til api/github.php: forsøg refresh hvis nødvendigt, og returnér data (evt. forældede) eller null. */
function zp_gh_serve(array $o = []) {
    $o = zp_gh_opts($o);
    zp_gh_refresh($o);
    $c = zp_gh_read_cache($o['cache']);
    return zp_gh_has_data($c) ? $c : null;
}

/**
 * Til vibe.php: blokerer ALDRIG på GitHub. Findes der ingen data, renderes siden uden
 * statistik, og sidens JS henter api/github.php i baggrunden. Returnerer data + om de er forældede.
 */
function zp_gh_for_page(array $o = []) {
    $o = zp_gh_opts($o);
    $c = zp_gh_read_cache($o['cache']);
    if (!zp_gh_has_data($c)) return ['data' => null, 'stale' => true];
    return ['data' => $c, 'stale' => !zp_gh_is_fresh($c, $o['now'])];
}
