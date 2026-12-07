<?php
/**
 * api/github.php — Offentligt endpoint med GitHub-statistik til /vibe
 *
 * Tager ingen parametre fra brugeren. Serverer cachen (data/github-cache.json);
 * er den forældet, opdateres den her (højst én ad gangen), og ved fejl
 * serveres den gamle cache. Uden nogen data: HTTP 503.
 */
@set_time_limit(60);
if (is_file(__DIR__ . '/config.php')) require_once __DIR__ . '/config.php';
require_once __DIR__ . '/github_stats.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$stats = zp_gh_serve();
if ($stats === null) {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'Statistik utilgængelig']);
    exit;
}

// Tom days skal blive til {} og ikke []
if (isset($stats['days']) && is_array($stats['days'])) $stats['days'] = (object) $stats['days'];

echo json_encode($stats, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
