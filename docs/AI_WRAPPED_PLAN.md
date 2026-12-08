# AI Wrapped 2026 på zpolonius.dk — implementeringsforslag

Kilde: `C:\Users\zacha\Downloads\ai-wrapped-2026.html` (14 kort, 5 looks, selvkørende story).
Mål: få den på sitet uden at den føles som en fremmed fil, der er uploadet ved siden af.

## Status

**Fase 1 er bygget og merget** ([PR #62](https://github.com/Zpolonius/zpolonius.dk/pull/62) + testopdatering i [PR #64](https://github.com/Zpolonius/zpolonius.dk/pull/64)), med variant A på forsiden: `ai-wrapped.php`, `css/wrapped.css`,
`js/wrapped.js`, `data/wrapped-2026.json`, talstriben i `index.html`, og nav + sitemap + `llms.txt`.

Afprøvet i browseren i lyst og mørkt tema, på desktop og mobil, via en statisk kopi af siden
(maskinen har ingen PHP, så `ai-wrapped.php` er ikke kørt — kun CSS, JS og markup er set live).
Siden bør derfor åbnes én gang på en rigtig PHP-server, før den går i luften.

**På telefon skifter man kort ved at swipe, ikke ved at trykke.** Sporet snapper allerede
vandret (`scroll-snap-type: x mandatory`), så Tilbage/Næste er skjult under 760px og erstattet
af linjen "Swipe for at skifte kort". Det løser samtidig, at sidens faste bundnavigation er
71px høj og lå oven på netop de to knapper; scenen afsætter nu pladsen med
`padding-bottom: var(--bottom-nav-h)`. Vandret swipe frem for lodret scroll, fordi siden selv
scroller lodret ned til tabellen — at kapre den ville slå læsningen i stykker.

**Udestår fra fase 2:** et rigtigt OG-billede. Siden peger indtil videre på
`assets/cover.webp`, som er det eneste delebillede, der faktisk findes i repoet
(`og-about.jpg`, `og-cv.jpg`, `og-projects.jpg`, `og-insights.jpg` og `og-contact.jpg` er
henvist til fra andre sider, men ligger ikke i `assets/` — et selvstændigt problem).

---

## Anbefaling i én sætning

Egen side på `/ai-wrapped` med sitets normale nav og footer, hvor story'en lever i en
indlejret player (max 560px bred), efterfulgt af en server-renderet "Hele året i tal"-sektion —
kun Midnight-looket, koblet til sitets lys/mørk-knap, og alle tal i én JSON-fil.

Begrundelse: story-formatet kræver fuldskærm og `overflow:hidden`, hvilket ikke kan sameksistere
med `global-header`, `global-bottom-nav` og footer. En indlejret player i en egen side giver både
Wrapped-oplevelsen *og* en rigtig zpolonius.dk-side med tekst, som Google og LLM'er kan læse
(jf. GEO-arbejdet: alt vigtigt skal stå i kilden, ikke kun i JS).

---

## 1. Filer og route

| Fil | Rolle |
|---|---|
| `ai-wrapped.php` | Siden. SSR af tal + sidens skal (nav/footer/kontakt-placeholders) |
| `css/wrapped.css?v=1.0.0` | Kortene, player, grafikker — scoped, ingen `html,body`-regler |
| `js/wrapped.js?v=1.0.0` | Player, countUp, ur, søjler, konfetti |
| `data/wrapped-2026.json` | Alle tal og lister ét sted |
| `assets/og-wrapped-2026.jpg` | Delebillede (1200×630) |

**Routing kræver ingen `.htaccess`-ændring.** Regel 5b (`RewriteCond %{REQUEST_FILENAME}.php -f`)
gør `/ai-wrapped` til `ai-wrapped.php` automatisk, præcis som `/vibe` → `vibe.php`.

**Ting der skal opdateres, ellers er siden usynlig:**

1. `sitemap.php` → `$staticPages`: `"ai-wrapped" => 0.8`
2. `js/main.js` → tre lister: desktop-nav (`nav-secondary`), burger-menu, footer "Sider".
   Bump derefter `js/main.js?v=` på **alle** sider (index, about, cv, projects, insights,
   recommendations, contact, vibe, detail, 404, vacation-reply).
3. `llms.txt` → ny linje under `## Sider`:
   `- [AI Wrapped 2026](https://zpolonius.dk/ai-wrapped): Mit år med AI-agenter i tal`
4. `@include __DIR__ . '/api/log_ai_bot.php';` øverst i `ai-wrapped.php`, som de andre PHP-sider.

---

## 2. Sidens opbygning

```
global-header / global-menu / global-contact / global-bottom-nav   (uændret)

1  Hero          h1 "AI Wrapped 2026" + én sætning + [Start story] [Del]
2  Story-player  .wrapped-stage — kortene, swipe, piletaster, autoplay, fuldskærm-knap
3  Hele året i tal   statisk, server-renderet: commits, linjer, tokens, prompts, skills,
                     sprog, repos, timer. Tabel + korte sætninger.
4  Sådan er tallene lavet   metode: 13 repos, 1. jan–7. dec, hvad der IKKE tælles med
                            (lockfiler, build-output, Tirsdag efter flytning til Bring)
5  CTA-bar + footer  (uændret)
```

Punkt 3 og 4 er det, der gør den til en zpolonius.dk-side og ikke en widget: de giver
skærmlæsere en læsbar version, Google noget at indeksere, og LLM'er noget at citere.

**Teknisk ændring i den nuværende fil:** `html,body{height:100%;overflow:hidden}` og
`.app{height:100%;grid-template-rows:...}` skal væk. I stedet:

```css
.wrapped-stage{
  max-width:560px; margin:0 auto;
  height:min(78vh,860px);
  display:grid; grid-template-rows:auto minmax(0,1fr) auto;  /* bars, track, nav */
}
```

Og en `[Fuldskærm]`-knap, der kalder `requestFullscreen()` på `.wrapped-stage`, for den rene
oplevelse på mobil.

---

## 3. Look: kun Midnight

Kommentaren i filen siger det selv — Midnight *er* zpolonius.dk's design (Midnight Kinetic,
hairline borders, blå-violet gradient, Inter tight, small caps labels). De fire andre looks er
sjove som demo, men på sitet bliver look-vælgeren en fremmed kontrol øverst på siden.

**Forslag:**

- Slet `kvittering`, `blueprint`, `riso`, `avis` og hele `.looks`-rækken,
  `setLook()`, `localStorage`-nøglen og `#hash`-routeren.
- **Gevinst:** hele `fonts.googleapis.com`-kaldet med 7 fontfamilier forsvinder, fordi Midnight
  kun bruger Inter — som sitet allerede loader. Det er den største performance-vinding i hele
  opgaven.
- Map Midnight-variablerne til sitets egne tokens, så ☀-knappen virker på Wrapped'en:

  | Wrapped | zpolonius.dk |
  |---|---|
  | `--app` | `--bg-deep` |
  | `--nav` | `--text` |
  | `--A-bg` / `--C-bg` | `--bg` / `--bg-card` |
  | `--B-bg` | `--blue-solid` (solid — se farvenoten nedenfor) |
  | `--C-hl` | `--green` |
  | `--D-bg` / `--slip` | `--paper` / `--paper-ink` |
  | `--acc` | `--origami-a` |

  Light mode kommer så gratis, fordi `[data-theme="light"]` allerede omdefinerer dem alle.

### Farvenote: ingen gradient-tekst

Den blå-violette gradient `linear-gradient(135deg, #418FFF, #9b51e0)` findes **ét** sted i
`css/style.css` (linje 151): `.btn-ai` — den lille 10px AI-knap i admin. Den er altså sidens
AI-markør, men som et knap-fyld på en pille, ikke som en display-behandling.

Brugt som gradient-tekst på et 40px tal bliver den straks den generiske "AI-landingsside"-manér,
som enhver AI-genereret side har. **Gradienten bruges derfor ikke på tal — hverken på forsiden
eller på Wrapped-siden.** Store tal står i `--text`. Accenten kommer fra sidens egne to
betydningsfarver:

- `--blue` = links, CTA, navigation
- `--green` = bevis, "det virkede" (jf. `--border-green` og `.vibe-teaser-total`)

98 %-tallet er et *bevis*-tal → `--green`. Det er sidens egen logik, ikke AI-manér.

*Alternativ, hvis du vil beholde legetøjet:* behold de fem paletter i CSS'en, men uden UI —
kun aktiverbare med `?look=riso`. Ingen ekstra fonts loades, medmindre nogen beder om det.

---

## 4. Tal fra JSON i stedet for hardkodede JS-konstanter

Samme mønster som `vibe.php`: læs filen, valider, escape med `$h`, skriv de store tal direkte
i HTML, og giv arrays videre til JS i én blok:

```php
$w = json_decode(@file_get_contents(__DIR__.'/data/wrapped-2026.json'), true) ?: [];
```
```html
<script type="application/json" id="wrapped-data"><?= json_encode($arrays, JSON_UNESCAPED_UNICODE|JSON_HEX_TAG) ?></script>
```

Fordele: tallene står i HTML-kilden (SEO/GEO), de store tal vises også uden JS, og næste år er
det `cp data/wrapped-2026.json data/wrapped-2027.json` + nye tal fra `ai-wrapped`-skillen.

**Ingen admin-UI.** `vibe` ligger i `content.json`, fordi den redigeres løbende. Wrapped'en er
frosset et år ad gangen — en JSON-fil i repoet er det rigtige niveau, og `content.json` holdes ren.

---

## 5. Småting i den nuværende fil, der skal rettes med

- `<output id="pos">1 / 11</output>` siger 11, men der er 14 kort. JS retter det ved load, så det
  er kosmetisk — men kilden skal være rigtig.
- **Kvitterings-metaforen** (`Ordre #2026`, `Fri fragt`, `Levering: 2027`, `I alt — Et godt år`)
  er født i Kvittering-looket. Den fungerer stadig i Midnight og er charmerende, men beslut
  bevidst: bliver den, eller skrives kort 1 + sidste kort om til sidens egen stemme?
- `data-offer="ai"` på `<body>`, så kontaktvinduet får AI-vinklen — samme som `/vibe`.
- Autoplay er 7 s × 14 kort = **98 sekunder**. Overvej 5 s, eller at den ikke starter af sig selv
  på desktop (kun på mobil, hvor story-formatet er vant).
- JSON-LD: kopiér `WebPage`-blokken fra `vibe.php` med ny `name`/`url`.
- CSP er allerede på plads: `script-src 'self' 'unsafe-inline'`, `style-src` ditto,
  `font-src fonts.gstatic.com`. Intet at ændre.
- Kortet med 1.014 prikker laver 1.014 DOM-noder. Det er fint, men hold det i tankerne hvis
  tallet vokser næste år.

---

## 6. Teaser på forsiden

### Placering: lige **efter** Vibe-kode-teaseren

Forsidens rækkefølge i dag:

```
Hero → Kort fortalt (bento) → Vibe-kode → Hvad folk siger → Business Cases
→ Indsigter → Podcast → Kommerciel Erfaring → Uddannelse → Frivilligt arbejde
```

AI Wrapped skal ind som nr. 4, mellem Vibe-kode og "Hvad folk siger". Grunden: Vibe-kode
*påstår* noget ("Jeg bygger med AI"), og Wrapped'en er **beviset**. Står den før, kommer tallene
uden kontekst. Står den længere nede, er du videre til credentials. Rækkefølgen
"indhold før credentials" med CV sidst er uberørt.

### Form: en talstribe, ikke endnu et to-kolonne-kort

Det vigtigste designvalg. `.vibe-teaser` er allerede copy-til-venstre + terminal-til-højre.
Bygger vi Wrapped-teaseren i samme form, får forsiden to næsten identiske blokke lige efter
hinanden, og begge taber. Wrapped'en skal have sin **egen silhuet**: én vandret række store tal
med hairline-skillelinjer — en kvitterings-totallinje. Den er lav (~150px mod teaserens ~320px),
læses på et halvt sekund, og dupletterer ikke noget andet på siden.

Fire tal, valgt så de fortæller en historie og ikke bare er store:

| Tal | Label | Hvorfor netop det |
|---|---|---|
| **1.014** | commits i 13 repos | volumen |
| **98 %** | skrevet af en AI-agent | **hooket** — det tal folk husker |
| **259.806** | linjer kode tilføjet | skala |
| **11** | egne skills bygget | at du automatiserer dig selv |

### Markup (klar til at indsætte efter linje 885 i `index.html`)

```html
<!-- AI WRAPPED 2026 — talstribe; beviset under Vibe-kode-påstanden.
     Sæsonbetonet: dec–jan. Derefter ned til én linje i /vibe-hero'en. -->
<section class="wrapped-teaser" aria-labelledby="wrappedTeaserTitle" data-reveal>
  <div class="section-header">
    <h2 class="section-title" id="wrappedTeaserTitle">AI Wrapped 2026</h2>
    <a href="ai-wrapped" class="section-link">Se hele året →</a>
  </div>
  <a href="ai-wrapped" class="wrapped-teaser-band" data-track="wrapped-teaser-front">
    <div class="wrapped-teaser-nums" data-reveal-stagger>
      <div class="wrapped-teaser-num">
        <strong>1.014</strong><span>commits i 13 repos</span>
      </div>
      <div class="wrapped-teaser-num is-hero">
        <strong>98 %</strong><span>skrevet af en AI-agent</span>
      </div>
      <div class="wrapped-teaser-num">
        <strong>259.806</strong><span>linjer kode tilføjet</span>
      </div>
      <div class="wrapped-teaser-num">
        <strong>11</strong><span>egne skills bygget</span>
      </div>
    </div>
    <span class="wrapped-teaser-cta">Swipe gennem året →</span>
  </a>
</section>
```

### CSS (ind i `index.html`s `<style>`, ved `.vibe-teaser`-reglerne)

```css
.wrapped-teaser { border-bottom: 0.5px solid var(--border); }
.wrapped-teaser-band {
  display: block;
  margin: 0 40px 36px;
  padding: 28px 32px;
  border: 0.5px solid var(--border-md);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  text-decoration: none;
  color: inherit;
  transition: border-color .25s ease, transform .25s ease;
}
.wrapped-teaser-band:hover {
  border-color: var(--border-blue);
  transform: translateY(-2px);
}
.wrapped-teaser-nums {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
}
.wrapped-teaser-num {
  padding: 0 22px;
  border-left: 0.5px solid var(--border);
  min-width: 0;
}
.wrapped-teaser-num:first-child { border-left: 0; padding-left: 0; }
.wrapped-teaser-num strong {
  display: block;
  font-size: clamp(30px, 3.4vw, 42px);
  font-weight: 800;
  letter-spacing: -0.045em;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}
.wrapped-teaser-num span {
  display: block;
  margin-top: 8px;
  font-size: var(--fs-label);
  font-weight: 600;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--text-faint);
}
/* Hook-tallet er et bevis-tal og får derfor husets grønne, ikke en gradient.
   Samme farvelogik som .vibe-teaser-total lige ovenfor på forsiden. */
.wrapped-teaser-num.is-hero strong { color: var(--green); }
.wrapped-teaser-cta {
  display: block;
  margin-top: 24px;
  padding-top: 18px;
  border-top: 0.5px solid var(--border);
  font-size: 14px;
  font-weight: 600;
  color: var(--blue);
}
@media (max-width: 760px) {
  .wrapped-teaser-band { margin: 0 20px 28px; padding: 22px; }
  .wrapped-teaser-nums { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 0; }
  .wrapped-teaser-num:nth-child(odd) { border-left: 0; padding-left: 0; }
  .wrapped-teaser-num { padding: 0 16px; }
}
```

### Variant B: striben som papirseddel

Hvis striben skal knytte sig endnu tættere til sitet, findes der et bedre greb end farver:
**origami-tranens seddel.** `css/style.css:1356` (`.origami-note`) er allerede et papirstykke på
forsiden — `--paper` med to foldelinje-gradienter og `--origami-ink` på CTA'en.

Wrapped'en har sin egen kvitterings-metafor (`Ordre #2026`, `I alt — Et godt år`). De to passer
sammen: lad talstriben være en kvittering på samme papir som tranens seddel.

```css
.wrapped-teaser-band.is-paper {
  background:
    linear-gradient(135deg, transparent 49.6%, rgba(23,21,31,0.06) 50%, transparent 50.4%),
    linear-gradient(45deg, transparent 49.6%, rgba(23,21,31,0.05) 50%, transparent 50.4%),
    var(--paper);
  color: var(--paper-ink);
  border-radius: var(--radius-sm);
}
.is-paper .wrapped-teaser-num span { color: rgba(23,21,31,.62); }
.is-paper .wrapped-teaser-num { border-left-color: rgba(23,21,31,.14); }
.is-paper .wrapped-teaser-num.is-hero strong { color: var(--origami-ink); }
.is-paper .wrapped-teaser-cta { color: var(--origami-ink); border-top-color: rgba(23,21,31,.14); }
```

**Afvejningen:** papiret er umiskendeligt dit, og det binder forside, trane og Wrapped sammen.
Men det er et lyst felt på en mørk side, så det trækker mere opmærksomhed end variant A — og
tranens seddel ligger allerede på forsiden, så to papirstykker kan komme til at konkurrere.
Variant A er den sikre; B er den, der har en idé.

### Tre detaljer, der er nemme at overse

**Origami-tranen får automatisk et nyt hvilepunkt.** `js/origami.js:188` løber alle
`main .section-title` igennem og sætter fuglen i højre side af hver, foran `.section-link`.
En ny sektion med overskrift *og* link passer derfor ind af sig selv — ingen kode at rette.
Ville du have striben uden `.section-header`, ville fuglen springe den over.

**Ingen count-up på forsiden.** Tallene bruger `data-reveal-stagger`, så de glider ind én for én,
men de tæller ikke op. Hero'ens typewriter skal være det eneste, der "skriver" på forsiden —
to animerede tekstelementer tæt på hinanden konkurrerer. Count-up hører til på selve
Wrapped-siden, hvor den er pointen.

**Hele striben er ét `<a>`.** Et stort kliksmål frem for fire små, og `data-track` giver dig
tallet på, hvor mange der går den vej — mod `section-link`-klikket.

### Sæsonplan

- **Dec–jan:** striben ligger på forsiden som ovenfor.
- **Feb og frem:** fjern sektionen fra forsiden, og lad `/vibe`-hero'en bære en enkelt linje
  (`Se AI Wrapped 2026 →`). Så bliver forsiden ikke et arkiv, og Wrapped'en bliver ikke væk.
- **Dec 2027:** samme stribe igen med nye tal. Fire `<strong>`-værdier at rette.

---

## 7. Deling

- OG-billede + `og:image:width/height` + `twitter:card=summary_large_image`.
- "Kopiér link"-knap i hero + LinkedIn-del-link.
- Opslaget skrives med din `linkedin-opslag`-skill og linker til `/ai-wrapped`.
  98 %-tallet er hooket.
- Behold linket "Lav din egen AI Wrapped" → `github.com/Zpolonius/ai-wrapped` på sidste kort.

---

## Faser

**Fase 1 — kernen (den rigtige side).**
`ai-wrapped.php`, `css/wrapped.css`, `js/wrapped.js`, `data/wrapped-2026.json`,
Midnight-only + temakobling, "Hele året i tal"-sektionen, nav + sitemap + llms.txt.
Dette er det meste af arbejdet og kan være én PR.

**Fase 2 — deling og synlighed.**
OG-billede, forside-teaser, kopiér-link, LinkedIn-opslag.

**Fase 3 — finpuds.**
Fuldskærm-knap, analytics-events (`wrapped-open`, `wrapped-complete`, `wrapped-share`),
arkiv-route til næste år (`/ai-wrapped/2026` + `/ai-wrapped` peger på nyeste).

---

## Alternativer, hvis fase 1 er for meget

**B — sektion nederst på `/vibe`.** Mindre arbejde, passer tematisk perfekt. Men story'en får
ingen egen URL at dele, og `/vibe` er allerede en lang side.

**C — artikel under `/insights`.** Får `detail.php`-skabelonen, deling og sitemap gratis. Men
Quill-indholdet i admin kan ikke rumme en interaktiv story — den ville skulle hardkodes ind i
`detail.php` alligevel.

**D — filen 1:1 som `/ai-wrapped.html`.** Hurtigst af alle (upload + sitemap-linje). Ingen nav,
intet tema, ingen indekserbar tekst, 7 fontfamilier hentes. God som "prøv den live"-udgave
mens fase 1 bygges — men ikke som slutresultat.
