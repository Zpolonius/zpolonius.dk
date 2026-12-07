<?php
/**
 * api/config.example.php
 *
 * Omdøb denne fil til config.php og indsæt dine egne værdier.
 */

// Generer et nyt password-hash med scripts/generate-hash.php (læser kodeordet fra tastaturet).
// Se DEPLOY_SIMPLY.md, afsnittet "Generer hash til admin-kodeordet".
define('ADMIN_PASSWORD_HASH', 'INDSÆT_DIT_HASH_HER');

// Session navn — gør det unikt
define('SESSION_NAME', 'zp_admin_sess');

// Session timeout i sekunder (8 timer)
define('SESSION_TIMEOUT', 28800);

// Sti til content.json
define('CONTENT_FILE', __DIR__ . '/../data/content.json');

// Gemini AI API Key (Hentes fra Google AI Studio)
define('GEMINI_API_KEY', 'INDSÆT_DIN_GEMINI_API_KEY_HER');

// Absolut sti til assets-mappen — bruges til sikkerhedsvalidering i save.php
define('ASSETS_DIR', realpath(__DIR__ . '/../assets'));

// Database (MySQL) — findes under Databaser i Simply's kontrolpanel.
// Bruges af api/db.php. Del aldrig disse værdier — heller ikke med AI.
define('DB_HOST', 'INDSÆT_HOST_HER');
define('DB_NAME', 'INDSÆT_DATABASENAVN_HER');
define('DB_USER', 'INDSÆT_BRUGERNAVN_HER');
define('DB_PASS', 'INDSÆT_PASSWORD_HER');

// GitHub-statistik til /vibe (api/github.php) — alle valgfri.
// Brugernavn hvis det ikke er Zpolonius (kun bogstaver, tal og bindestreg):
// define('GITHUB_USER', 'Zpolonius');
// Personligt token (kun læseadgang til offentlige data) giver højere rate limit:
// define('GITHUB_TOKEN', 'INDSÆT_DIT_TOKEN_HER');
// Anden API-base-URL (bruges kun til test mod en mock):
// define('GITHUB_API_BASE', 'https://api.github.com');
