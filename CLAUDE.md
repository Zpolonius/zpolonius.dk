# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal portfolio and lightweight CMS for Zacharias Polonius. Zero-framework philosophy: Vanilla JS frontend + PHP 7.4+ backend with `data/content.json` as a flat-file database. No build step and no package manager in production; Node.js and PHP CLI are used for automated tests in `tests/`.

## Dev Environment

Requires Apache with `.htaccess` enabled and PHP 7.4+ (8.1+ recommended; PHP 8.5 compatible). Local dev via XAMPP, MAMP, or Docker.

**First-time setup:**
```bash
cp api/config.example.php api/config.php
php scripts/generate-hash.php
# Set the generated ADMIN_PASSWORD_HASH and credentials in api/config.php
# Ensure data/ and assets/ are writable by the web server
```

**Tests:**
- Run JS test suites: `node tests/<test_name>.mjs`
- Run PHP test suites: `php tests/<test_name>.php`

## Architecture

Three layers:

1. **Presentation** — Public pages mix static HTML (`index.html`, `contact.html`, `vacation-reply.html`, `cv-print.html`, `404.html`) and PHP pages (`about.php`, `cv.php`, `projects.php`, `insights.php`, `recommendations.php`, `detail.php`, `vibe.php`, `ai-wrapped.php`, `sitemap.php`). Public frontend JS fetches filtered content from `api/content.php` (never directly from `data/content.json`, which is blocked by `data/.htaccess`).
2. **Admin** — `admin.html` is a full CMS UI using [Quill](https://quilljs.com/) for rich text. It manages all content, media uploads, SEO alt-text, `spor` tagging, and draft visibility without touching code.
3. **Data API** — PHP endpoints in `/api/` handle filtered public content (`content.php`, `public_content.php`), admin CRUD (`load.php`, `save.php`, `upload.php`), session/auth (`session.php`, `auth.php`, `login.php`, `logout.php`, `csrf.php`), contact & AI features (`contact.php`, `vacation_reply.php`, `optimize.php`, `models.php`), GitHub stats (`github_stats.php`, `github.php`), and analytics (`track.php`, `analytics.php`, `analytics_store.php`, `log_ai_bot.php`).

**Shared frontend bootstrap** (`js/main.js`): On every page, `DOMContentLoaded` triggers `loadContentData()` → fetch `api/content.php` → `initSharedLayout()` (nav/footer) → page-specific renderers → theme, analytics, cookie consent, parallax, transitions.

**Feature modules:**
- **Profile cards widget** ("Kort fortalt"): `css/card-hand.css` + `js/card-hand.js`, entry point `window.renderCardHand(container, data.bento)`. Used on the front page and on `about.php`, `cv.php`, and `projects.php`. Settings live at the top of each file (CSS custom properties, JS `CONFIG`). Bump their `?v=` on all four pages when they change.
- **Vibe-code page** (`/vibe`): `vibe.php`, `css/vibe.css`, `js/vibe.js`, backed by `api/github_stats.php` and `api/github.php`.
- **AI Wrapped 2026** (`/ai-wrapped`): `ai-wrapped.php`, `css/wrapped.css`, `js/wrapped.js`, backed by `data/wrapped-2026.json`.
- **Spor filtering:** `js/spor.js` handles `spor` filtering for tagged projects, articles, and recommendations.

## Content Data Model

`data/content.json` is the single source of truth for CMS content. Top-level keys: `site`, `hero`, `specialer`, `bento`, `om`, `projects`, `cv` (contains `jobs`, `education`, `recommendations`). The admin panel saves the entire object atomically via `api/save.php`, which also writes a `.bak` backup. `data/wrapped-2026.json` holds the static figures for `/ai-wrapped`.

## Coding Conventions (from GEMINI.md)

- **No frameworks:** Keep logic in clean, functional Vanilla JS. Do not introduce React/Vue.
- **Design System:** Use existing CSS variables (`--blue`, `--blue-solid`, `--bg`, `--border-md`, `--border-control`, etc.) from `css/style.css`. Both light and dark modes must be tested when changing styles.
- **Fetch calls to API:** Always include `credentials: 'same-origin'` for protected endpoints.
- **Fetching public content:** Fetch `api/content.php?t=' + Date.now()` for cache-busting (via `loadContentData()`).
- **ID generation:** Use the `slug(str)` helper in `js/main.js` for consistent slugs.
- **Atomic saves:** The admin panel syncs the entire local `data` object before calling `saveAll()`. Never partially update `content.json`.

## Adding a New Section

1. Update the `content.json` structure (and the admin panel renderer in `admin.html`).
2. Add a renderer to the relevant frontend page(s).
3. Expose a management UI in `admin.html`.

## Security Notes

- `api/config.php` is git-ignored — never commit it.
- `.htaccess` files block direct access to `data/` (`.json`, `.bak`), `api/config.php*`, and `api/auth.php`.
- Auth: bcrypt password in `config.php` (generated via `scripts/generate-hash.php`), session cookies managed by `api/session.php` (`HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS), 8-hour timeout, rate-limited login (10 attempts / 15 min per IP).
- File uploads: MIME-type verified via `finfo`; safe filenames generated server-side.

## Documentation

- Release notes: `docs/releases/`
- Historical plans & handovers: `docs/history/`
- Role reports: `docs/reports/`
- Deployment guide: `DEPLOY_SIMPLY.md`

## Deployment

Copy all files to an Apache server root. Ensure `.htaccess` is active in `/`, `/api/`, and `/data/`. If `.htaccess` files were renamed to `htaccess.txt` during transfer, rename them back.
