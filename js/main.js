/* ============================================
   Z. POLONIUS — SHARED JAVASCRIPT
   ============================================ */

/* ---- GLOBALS ---- */
let currentCSRFToken = '';

/* ---- UTILS ---- */
function esc(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Centraliseret indlæsning af indhold (api/content.php, skjulte elementer filtreret) med fejlhåndtering og caching
 */
let contentDataPromise = null;

window.loadContentData = async function() {
  if (window.contentData) return window.contentData;
  if (contentDataPromise) return contentDataPromise;

  contentDataPromise = (async () => {
    try {
      const response = await fetch('api/content.php?t=' + Date.now());
      if (!response.ok) throw new Error('Kunne ikke hente data-filen (HTTP ' + response.status + ')');
      const data = await response.json();
      window.contentData = data;
      return data;
    } catch (err) {
      console.error('Data-fejl:', err);
      // Vis en brugerbesked hvis muligt
      const main = document.querySelector('main') || document.body;
      if (main && typeof main.prepend === 'function' && (!main.querySelector || !main.querySelector('.error-state'))) {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-state';
        errorDiv.innerHTML = `
          <div style="padding: 100px 40px; text-align: center; color: var(--text-faint);">
            <h2 style="color: var(--text); margin-bottom: 16px;">Hov! Indholdet kunne ikke indlæses 📡</h2>
            <p>Der opstod en fejl ved hentning af portefølje-data. Prøv at genindlæse siden eller kontakt mig direkte.</p>
            <button onclick="location.reload()" class="btn-outline" style="margin-top: 24px;">Genindlæs side ↻</button>
          </div>
        `;
        main.prepend(errorDiv);
      }
      return null;
    } finally {
      contentDataPromise = null;
    }
  })();

  return contentDataPromise;
};

document.addEventListener('DOMContentLoaded', () => {
  // Apply entry animation
  requestAnimationFrame(() => {
    document.body.classList.add('page-ready');
  });

  initSharedLayout();
  initTheme();
  initContactOverlay();
  initParallax();
  initMagneticCTA();
  initPageTransitions();
  initCookieConsent();
  initAnalytics();
  initEventTracking();
});

/* ---- ANALYTICS SYSTEM ---- */
function initAnalytics() {
  const page = window.location.pathname;
  // Vi venter lige et sekund for ikke at blokere for vigtigere indlæsning
  setTimeout(() => {
    fetch('api/track.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: page })
    }).catch(err => console.warn('Analytics error:', err));
  }, 1000);
}

function initEventTracking() {
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-track]');
    if (target) {
      const eventName = target.getAttribute('data-track');
      trackEvent(eventName);
    }
  });
}

function trackEvent(name) {
  fetch('api/track.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: name })
  }).catch(err => console.warn('Event tracking error:', err));
}

/* ---- COOKIE CONSENT SYSTEM ---- */
function initCookieConsent() {
  const consent = localStorage.getItem('zp-cookie-consent');
  
  if (!consent) {
    showCookieBanner();
  } else if (consent === 'accepted') {
    loadDeferredContent();
  } else {
    showDeferredPlaceholders();
  }
}

function showCookieBanner() {
  const banner = document.createElement('div');
  banner.className = 'cookie-banner';
  // Første lag er kort (roadmap X3); detaljerne ligger bag "Læs mere".
  // Teksten er den oprindelige samtykketekst — kun opdelt, ikke omskrevet.
  banner.innerHTML = `
    <div class="cookie-content">
      <div class="cookie-title">Cookies & Privatliv 🍪</div>
      <p class="cookie-text">
        Jeg bruger cookies, bl.a. til indlejret indhold fra Spotify.
        <button type="button" class="cookie-more" aria-expanded="false" aria-controls="cookieDetails">Læs mere</button>
      </p>
      <p class="cookie-details" id="cookieDetails" hidden>
        Jeg bruger cookies til at forbedre din oplevelse, herunder indlejret indhold fra Spotify.
        Anonymiseret besøgsstatistik registreres uden cookies og uden deling af IP-adresser med tredjeparter.
        Ved at klikke "Acceptér alle", giver du samtykke til Spotify-indhold. Vælger du "Kun nødvendige",
        vises Spotify-indholdet ikke.
      </p>
    </div>
    <div class="cookie-actions">
      <button class="btn-cookie-decline" onclick="handleConsent('declined')">Kun nødvendige</button>
      <button class="btn-primary" onclick="handleConsent('accepted')">Acceptér alle</button>
    </div>
  `;
  const more = banner.querySelector('.cookie-more');
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(open));
    banner.querySelector('#cookieDetails').hidden = !open;
    more.textContent = open ? 'Vis mindre' : 'Læs mere';
  });
  document.body.appendChild(banner);
  setTimeout(() => banner.classList.add('show'), 1000);
}

window.handleConsent = function(status) {
  localStorage.setItem('zp-cookie-consent', status);
  const banner = document.querySelector('.cookie-banner');
  if (banner) {
    banner.classList.remove('show');
    setTimeout(() => banner.remove(), 600);
  }
  
  if (status === 'accepted') {
    loadDeferredContent();
  } else {
    showDeferredPlaceholders();
  }
};

window.activateSpotify = function(btn) {
  const container = btn.closest('.deferred-content');
  const src = container.getAttribute('data-src');
  const title = container.getAttribute('data-title');
  
  container.innerHTML = `
    <iframe title="${esc(title)}" 
            style="border-radius:12px" 
            src="${src}${src.includes('?') ? '&' : '?'}autoplay=1" 
            width="100%" height="152" 
            frameBorder="0" 
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" 
            loading="lazy"></iframe>
  `;
};

function loadDeferredContent() {
  document.querySelectorAll('.deferred-content').forEach(container => {
    const type = container.getAttribute('data-type');
    const title = container.getAttribute('data-title');

    if (type === 'spotify') {
      const cover = container.getAttribute('data-cover');
      const coverImg = cover
        ? `<img class="facade-cover-bg" src="${esc(cover)}" alt="" aria-hidden="true" loading="lazy" decoding="async">`
        : '';
      container.innerHTML = `
        <button type="button" class="spotify-facade" aria-label="Indlæs og afspil Spotify-podcast"${cover ? ' data-has-cover' : ''} onclick="activateSpotify(this)">
          ${coverImg}
          <span class="facade-content">
            <span class="facade-play-btn">
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </span>
            <span class="facade-info">
              <span class="facade-title">${esc(title)}</span>
              <span class="facade-sub">Klik for at indlæse afspiller fra Spotify</span>
            </span>
          </span>
        </button>
      `;
    }
  });
}

function showDeferredPlaceholders() {
  document.querySelectorAll('.deferred-content').forEach(container => {
    container.innerHTML = `
      <div class="deferred-content-placeholder">
        <div class="deferred-text">Indhold fra Spotify er blokeret pga. dine cookie-indstillinger.</div>
        <button class="btn-enable-content" onclick="handleConsent('accepted')">Tillad cookies og vis indhold</button>
      </div>
    `;
  });
}

function initPageTransitions() {
  document.addEventListener('click', e => {
    // Et andet script har allerede håndteret klikket (fx skip-linket)
    if (e.defaultPrevented) return;
    const a = e.target.closest('a');
    if (!a) return;
    
    const href = a.getAttribute('href');
    const target = a.getAttribute('target');
    
    // Kun interne links, ikke popups, ikke nye faner, ikke # links
    if (href && !href.startsWith('http') && !href.startsWith('#') && target !== '_blank' && !a.hasAttribute('data-contact')) {
      e.preventDefault();
      document.body.classList.add('page-leaving');
      setTimeout(() => {
        window.location.href = href;
      }, 400); // Lidt længere tid til at fade ud
    }
  });
}

window.contentData = null; // Global cache for bento & common data

/* ---- TILBUD (OFFERS) ----
   Sidens primære tilbud styrer tekster på menuknap, flydende knap, bundmenu og
   kontaktvinduets titel. Standard er "checkout" (uændret på alle sider). En side
   vælger et andet tilbud med <body data-offer="ai">. Knapper i et tilbud med
   topic bærer data-topic, og openContact() forhåndsvælger det matchende emne. */
const OFFERS = {
  checkout: {
    navBtn: 'Tjek min checkout →',
    floating: 'Tjek min checkout →',
    bottomAria: 'Kontakt – tjek min checkout',
    topic: '',
    title: 'En god kop kaffe<br>og et ærligt blik på din checkout'
  },
  ai: {
    navBtn: 'Kom i gang med AI →',
    floating: 'Kom i gang med AI →',
    bottomAria: 'Kontakt – kom i gang med AI',
    topic: 'AI & automation',
    title: 'En god kop kaffe<br>og en snak om AI'
  }
};

function getOffer() {
  const key = document.body && document.body.dataset ? document.body.dataset.offer : '';
  return Object.prototype.hasOwnProperty.call(OFFERS, key) ? OFFERS[key] : OFFERS.checkout;
}

// Kontaktvinduets standardtitel for denne side (sat da layoutet blev tegnet)
let defaultContactTitle = OFFERS.checkout.title;

/* ---- SHARED LAYOUT SYSTEM ---- */
function initSharedLayout() {
  const header = document.getElementById('global-header');
  const footer = document.getElementById('global-footer');
  const contact = document.getElementById('global-contact');
  const bottomNav = document.getElementById('global-bottom-nav');
  const floatingCta = document.getElementById('global-floating-cta');
  const ctaBar = document.getElementById('global-cta-bar');
  const menu = document.getElementById('global-menu');
  const bentoGlobal = document.getElementById('global-bento');

  const offer = getOffer();
  defaultContactTitle = offer.title;
  const topicAttr = offer.topic ? ` data-topic="${esc(offer.topic)}"` : '';

  const navHtml = `
    <nav class="nav">
      <a href="/" class="nav-logo">Z<span>.</span>Polonius</a>
      <ul class="nav-links desktop-only">
        <li><a href="/">Hjem</a></li>
        <li><a href="projects">Projekter</a></li>
        <li><a href="insights">Indsigter</a></li>
        <li class="nav-secondary"><a href="about">Om mig</a></li>
        <li class="nav-secondary"><a href="cv">CV & Erfaring</a></li>
        <li class="nav-secondary"><a href="recommendations">Anbefalinger</a></li>
        <li class="nav-secondary"><a href="vibe">Vibe-kode</a></li>
        <li class="nav-secondary"><a href="ai-wrapped">AI Wrapped 2026</a></li>
        <li class="nav-secondary"><a href="vacation-reply">Ferie-autosvar 🏖</a></li>
        <li><a href="#" data-contact data-track="contact-open-header">Kontakt</a></li>
      </ul>
      <div class="nav-right">
        <button class="nav-hamburger mobile-only" id="hamburgerBtn" aria-label="Menu" aria-expanded="false">
          <svg class="icon-menu" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
          <svg class="icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
        <button class="theme-switch" type="button" onclick="toggleTheme()" title="Skift til lyst tema" aria-label="Skift til lyst tema">☀</button>
        <button class="nav-btn desktop-only" data-contact${topicAttr} data-track="contact-open-header-cta">${offer.navBtn}</button>
      </div>
    </nav>
  `;

  const menuHtml = `
    <ul class="nav-burger-links" id="burgerLinks">
      <li class="burger-close-row">
        <button class="burger-close-btn" id="burgerCloseBtn" aria-label="Luk menu">✕ Luk</button>
      </li>
      <li class="mobile-only"><a href="/">Hjem</a></li>
      <li class="mobile-only"><a href="projects">Projekter</a></li>
      <li class="mobile-only"><a href="insights">Indsigter</a></li>
      <li><a href="about">Om mig</a></li>
      <li><a href="cv">CV & Erfaring</a></li>
      <li><a href="recommendations">Anbefalinger</a></li>
      <li><a href="vibe">Vibe-kode</a></li>
      <li><a href="ai-wrapped">AI Wrapped 2026</a></li>
      <li><a href="vacation-reply">Ferie-autosvar 🏖</a></li>
      <li class="mobile-only"><a href="#" data-contact data-track="contact-open-mobile">Kontakt</a></li>
    </ul>
  `;

  const footerHtml = `
    <div class="footer-col footer-brand">
      <a href="/" class="nav-logo">Z<span>.</span>Polonius</a>
      <p class="footer-tagline">Bygger bro mellem kompleks teknologi og målbar forretningsværdi.</p>
      <div class="footer-left" style="margin-top: 24px;">Bjæverskov, Danmark</div>
      <!-- Kontaktdata som klikbar brødtekst, ikke som label (roadmap S2) -->
      <ul class="footer-contact">
        <li><a href="mailto:zacharias@polonius.dk" data-track="email-footer">zacharias@polonius.dk</a></li>
        <li><a href="tel:+4530687041" data-track="phone-footer">3068 7041</a></li>
      </ul>
    </div>

    <div class="footer-col">
      <div class="footer-col-title">Sider</div>
      <ul class="footer-nav">
        <li><a href="/">Hjem</a></li>
        <li><a href="about">Om mig</a></li>
        <li><a href="projects">Projekter</a></li>
        <li><a href="insights">Indsigter</a></li>
        <li><a href="cv">CV & Erfaring</a></li>
        <li><a href="recommendations">Anbefalinger</a></li>
        <li><a href="vibe">Vibe-kode</a></li>
        <li><a href="ai-wrapped">AI Wrapped 2026</a></li>
      </ul>
    </div>

    <div class="footer-col">
      <div class="footer-col-title">Platform & Værktøjer</div>
      <div class="footer-credits">
        <p>Made with Claude, Gemini CLI and Antigravity.</p>
        <div class="credit-logos">
          <svg class="credit-logo" viewBox="0 0 24 24" fill="currentColor"><path d="m3.127 10.604 3.135-1.76.053-.153-.053-.085H6.11l-.525-.032-1.791-.048-1.554-.065-1.505-.08-.38-.081L0 7.832l.036-.234.32-.214.455.04 1.009.069 1.513.105 1.097.064 1.626.17h.259l.036-.105-.089-.065-.068-.064-1.566-1.062-1.695-1.121-.887-.646-.48-.327-.243-.306-.104-.67.435-.48.585.04.15.04.593.456 1.267.981 1.654 1.218.242.202.097-.068.012-.049-.109-.181-.9-1.626-.96-1.655-.428-.686-.113-.411a2 2 0 0 1-.068-.484l.496-.674L4.446 0l.662.089.279.242.411.94.666 1.48 1.033 2.014.302.597.162.553.06.17h.105v-.097l.085-1.134.157-1.392.154-1.792.052-.504.25-.605.497-.327.387.186.319.456-.045.294-.19 1.23-.37 1.93-.243 1.29h.142l.161-.16.654-.868 1.097-1.372.484-.545.565-.601.363-.287h.686l.505.751-.226.775-.707.895-.585.759-.839 1.13-.524.904.048.072.125-.012 1.897-.403 1.024-.186 1.223-.21.553.258.06.263-.218.536-1.307.323-1.533.307-2.284.54-.028.02.032.04 1.029.098.44.024h1.077l2.005.15.525.346.315.424-.053.323-.807.411-3.631-.863-.872-.218h-.12v.073l.726.71 1.331 1.202 1.667 1.55.084.383-.214.302-.226-.032-1.464-1.101-.565-.497-1.28-1.077h-.084v.113l.295.432 1.557 2.34.08.718-.112.234-.404.141-.444-.08-.911-1.28-.94-1.44-.759-1.291-.093.053-.448 4.821-.21.246-.484.186-.403-.307-.214-.496.214-.98.258-1.28.21-1.016.19-1.263.112-.42-.008-.028-.092.012-.953 1.307-1.448 1.957-1.146 1.227-.274.109-.477-.247.045-.44.266-.39 1.586-2.018.956-1.25.617-.723-.004-.105h-.036l-4.212 2.736-.75.096-.324-.302.04-.496.154-.162 1.267-.871z"/></svg>
          <svg class="credit-logo" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>
          <svg class="credit-logo" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L4.5 20.29L5.21 21L12 18L18.79 21L19.5 20.29L12 2z"/></svg>
        </div>
        <p style="margin-top: 16px; font-size: 11px;">Designed with Google Stitch.<br>Vibed by Zacharias Bakahuge Polonius.</p>
      </div>
    </div>

    <div class="footer-col">
      <div class="footer-col-title">Social</div>
      <div class="footer-social">
        <a href="https://www.linkedin.com/in/zpolonius/" target="_blank" rel="noopener noreferrer" class="social-icon" title="LinkedIn" aria-label="Zacharias Polonius på LinkedIn (åbner i ny fane)" data-track="linkedin-footer">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle></svg>
        </a>
        <a href="https://www.instagram.com/zackp91/" target="_blank" rel="noopener noreferrer" class="social-icon" title="Instagram" aria-label="Zacharias Polonius på Instagram (åbner i ny fane)" data-track="instagram-footer">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
        </a>
        <a href="https://www.facebook.com/zpolonius" target="_blank" rel="noopener noreferrer" class="social-icon" title="Facebook" aria-label="Zacharias Polonius på Facebook (åbner i ny fane)" data-track="facebook-footer">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>
        </a>
      </div>
    </div>
  `;

  const contactHtml = `
    <div class="overlay" id="contactOverlay" aria-hidden="true">
      <div class="overlay-bg"></div>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="contactModalTitle">
        <div id="contactFormView">
          <div class="modal-header">
            <div>
              <div class="modal-label">Kontakt</div>
              <div class="modal-title" id="contactModalTitle">${offer.title}</div>
              <div class="modal-sub">Jeg svarer når kaffen er klar.</div>
            </div>
            <button class="modal-close" type="button" onclick="closeContact()" aria-label="Luk kontaktvindue"><span aria-hidden="true">✕</span></button>
          </div>
          <div class="modal-progress"><div class="modal-progress-bar" id="contactProgressBar"></div></div>
          <div class="modal-divider"></div>
          <div class="modal-body">
            <div class="field-row">
              <div class="field"><label class="field-label" for="f-name">Navn</label><input class="input" type="text" id="f-name" placeholder="Dit fulde navn"><div class="field-error" id="err-name" aria-live="polite"></div></div>
              <div class="field"><label class="field-label" for="f-company">Firma</label><input class="input" type="text" id="f-company" placeholder="Virksomhedsnavn"></div>
            </div>
            <div class="field"><label class="field-label" for="f-url">Webshop URL (valgfrit)</label><input class="input" type="text" id="f-url" placeholder="https://dinshop.dk"></div>
            <div class="field"><label class="field-label" for="f-email">Email</label><input class="input" type="email" id="f-email" placeholder="din@email.dk"><div class="field-error" id="err-email" aria-live="polite"></div></div>
            <div class="field">
              <label class="field-label">Emne</label>
              <div class="pills" style="margin-top:4px;">
                <button class="pill">Checkout analyse</button>
                <button class="pill">Teknisk rådgivning </button>
                <button class="pill">AI & automation</button>
                <button class="pill">Foredrag</button>
                <button class="pill">Rekruttering</button>
              </div>
            </div>
            <div class="field" style="margin-top:18px;">
              <label class="field-label" for="f-msg">Besked</label>
              <textarea class="input" id="f-msg" placeholder="Fortæl mig lidt om hvad du har i tankerne..."></textarea>
              <div class="field-error" id="err-msg" aria-live="polite"></div>
            </div>
            <div class="modal-footer">
              <div class="modal-contact-info">
                <span data-track="contact-email-copy">zacharias@polonius.dk</span>
                <span data-track="contact-phone-copy">3068 7041</span>
              </div>
              <button class="btn-primary" id="contactSubmit" data-track="contact-submit">Send besked →</button>
            </div>
          </div>
          <div class="modal-social">
            <a href="https://www.linkedin.com/in/zpolonius/" target="_blank" data-track="linkedin-modal">LinkedIn</a>
            <span class="modal-social-sep">·</span>
            <a href="https://www.instagram.com/zackp91/" target="_blank" data-track="instagram-modal">Instagram</a>
            <span class="modal-social-sep">·</span>
            <a href="https://www.facebook.com/zpolonius" target="_blank" data-track="facebook-modal">Facebook</a>
          </div>
        </div>
        <div class="success-view" id="contactSuccessView">
          <div class="success-icon">
            <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
          </div>
          <div class="success-title">Besked sendt!</div>
          <div class="success-sub">Tak for din henvendelse. Jeg vender tilbage inden for 24 timer.</div>
          <button class="btn-primary" onclick="closeContact()" style="margin-top:8px;">Luk vindue</button>
        </div>
      </div>
    </div>
  `;

  const bottomNavHtml = `
    <nav class="bottom-nav" id="bottomNav">
      <a class="bottom-nav-item" href="/" data-page="hjem">
        <span class="bottom-nav-icon">⌂</span>
        <span class="bottom-nav-label">Hjem</span>
      </a>
      <div class="bottom-nav-divider"></div>
      <a class="bottom-nav-item" href="projects" data-page="projekter">
        <span class="bottom-nav-icon">◈</span>
        <span class="bottom-nav-label">Projekter</span>
      </a>
      <div class="bottom-nav-divider"></div>
      <a class="bottom-nav-item" href="insights" data-page="indsigter">
        <span class="bottom-nav-icon">📝</span>
        <span class="bottom-nav-label">Indsigter</span>
      </a>
      <div class="bottom-nav-divider"></div>
      <button class="bottom-nav-contact" data-contact-mobile${topicAttr} data-track="contact-open-bottom-nav" aria-label="${offer.bottomAria}">
        <span class="bottom-nav-icon">✉</span>
        <span class="bottom-nav-label">Kontakt</span>
      </button>
      <div class="bottom-nav-divider"></div>
      <button class="bottom-nav-item" id="mobileBurgerBtn" data-page="mere">
        <span class="bottom-nav-icon">☰</span>
        <span class="bottom-nav-label">Mere</span>
      </button>
    </nav>
  `;

  const floatingCtaHtml = `
    <button class="floating-cta" data-contact${topicAttr} data-track="contact-open-floating">
      <img class="floating-cta-avatar" src="assets/photo/avatar.jpg" alt="Zacharias Polonius" onerror="this.style.display='none'">
      ${offer.floating}
    </button>
  `;

  const ctaBarHtml = `
    <div class="cta-bar-central">
      <div class="cta-bar-content">
        <p class="cta-bar-title">Klar til at optimere jeres digitale setup?</p>
        <p class="cta-bar-sub">Lad os tage en uforpligtende snak om jeres forretningsmål.</p>
      </div>
      <button class="btn-primary" data-contact${topicAttr} data-track="contact-open-cta-bar">${offer.navBtn}</button>
    </div>
  `;

  // Synlig H2 over profilkortene (roadmap N3): kortenes titler er H3
  const bentoHtml = `
    <section class="bento-section" aria-labelledby="bentoTitle">
      <div class="section-header"><h2 class="section-title" id="bentoTitle">Kort fortalt</h2></div>
      <div class="card-hand" id="bentoGrid" aria-busy="true"></div>
    </section>`;
  

  if (header) header.innerHTML = navHtml;
  if (footer) footer.innerHTML = footerHtml;
  if (contact) contact.innerHTML = contactHtml;
  if (bottomNav) bottomNav.innerHTML = bottomNavHtml;
  if (floatingCta) floatingCta.innerHTML = floatingCtaHtml;
  if (ctaBar) ctaBar.innerHTML = ctaBarHtml;
  if (menu) menu.innerHTML = menuHtml;
  if (bentoGlobal) bentoGlobal.innerHTML = bentoHtml;

  initSkipLink();
  initCtaVisibility();

  // Re-init interactive parts
  initHamburger();
  initBottomNav();
  initActiveNav();
  initContactOverlay();
  // Only inject global bento on subpages — index.html manages its own
  const isIndex = window.location.pathname.endsWith('index.html') || window.location.pathname === '/' || window.location.pathname.endsWith('/');
  if (!isIndex) initGlobalBento();
}

/* ---- ÉN PRIMÆR CTA AD GANGEN (roadmap X1) ----
   Der må kun være én "Tjek min checkout"-knap i billedet ad gangen:
   - Menuknappen skjules, mens sidens egen hero-knap er i billedet.
   - Den flydende knap skjules, så længe en anden kontaktknap er i billedet,
     og på forsiden indtil man har scrollet forbi hero'en.
   Klasserne sættes på <body>, og selve skjulningen ligger i style.css. */
const PAGE_HERO_CTA = '.hero-btn-primary, .about-hero-btn-p, .vibe-cta';
const INLINE_CTAS = '.nav-btn, .hero-btn-primary, .about-hero-btn-p, ' +
  '.cta-bar-central .btn-primary, .detail-cta .btn-primary, .vibe-cta';

function initCtaVisibility() {
  if (!('IntersectionObserver' in window)) return; // gammel browser: alle knapper som før
  const body = document.body;
  const heroCta = document.querySelector(PAGE_HERO_CTA);
  // En CTA som siden har skjult (fx finale-knappen på /vibe før den vises) tæller ikke som "i billedet"
  const live = el => !el.classList.contains('is-hidden');
  const hero = document.querySelector('.hero');

  // Startværdier svarer til en frisk indlæsning øverst på siden, så
  // knapperne ikke blinker frem, før observeren har meldt tilbage.
  body.classList.add('inline-cta-in-view');
  if (heroCta && live(heroCta)) body.classList.add('hero-cta-in-view');
  if (hero) body.classList.add('has-hero');

  const inView = new Set();
  const update = () => {
    body.classList.toggle('inline-cta-in-view', [...inView].some(live));
    if (heroCta) body.classList.toggle('hero-cta-in-view', inView.has(heroCta) && live(heroCta));
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
    update();
  });
  document.addEventListener('vibe-cta-live', update);
  document.querySelectorAll(INLINE_CTAS).forEach(el => io.observe(el));

  if (hero) {
    new IntersectionObserver(([entry]) => {
      // Forbi hero = hero'en er ude af skærmen OG ligger over den
      body.classList.toggle('past-hero', !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(hero);
  }
}

/* ---- SKIP-LINK (WCAG 2.4.1) ----
   Første Tab på siden viser et link, der springer navigationen over.
   Fokus flyttes med JS: siderne har <base href="/">, så et rent
   href="#main-content" ville navigere til forsiden i stedet. */
function initSkipLink() {
  const main = document.querySelector('main');
  if (!main || document.querySelector('.skip-link')) return;

  if (!main.id) main.id = 'main-content';
  main.setAttribute('tabindex', '-1'); // kan modtage fokus, men er ikke et Tab-stop

  const link = document.createElement('a');
  link.className = 'skip-link';
  link.href = location.pathname + location.search + '#' + main.id;
  link.textContent = 'Spring til hovedindhold';
  link.addEventListener('click', e => {
    e.preventDefault();
    main.focus();
  });
  document.body.prepend(link);
}

function renderBentoFallback(bGrid, isError) {
  if (!bGrid) return;
  bGrid.removeAttribute('aria-busy');
  bGrid.removeAttribute('role');
  bGrid.innerHTML = `<div class="section-empty-state" role="status" style="grid-column: 1 / -1; width: 100%; max-width: 560px; margin: 0 auto; padding: 36px 24px; text-align: center; border: 0.5px solid var(--border-md); border-radius: 16px; background: var(--bg-card); color: var(--text-muted); font-size: 15px; line-height: 1.6;">${
    isError
      ? 'Kunne ikke indlæse profilkort lige nu. Prøv at genindlæse siden.'
      : 'Ingen profilkort at vise endnu.'
  }</div>`;
}

window.renderBentoSection = function(bGrid, data) {
  if (!bGrid) return;
  if (!data) {
    renderBentoFallback(bGrid, true);
    return;
  }
  const items = Array.isArray(data.bento) ? data.bento : [];
  if (items.length === 0 || !window.renderCardHand) {
    renderBentoFallback(bGrid, false);
    return;
  }
  window.renderCardHand(bGrid, items);
  bGrid.removeAttribute('aria-busy');
};

window.initGlobalBento = async function() {
  const bGrid = document.getElementById('bentoGrid');
  if (!bGrid) return;

  try {
    const data = window.contentData || await window.loadContentData();
    window.renderBentoSection(bGrid, data);
  } catch (err) {
    console.error('Bento-fejl:', err);
    renderBentoFallback(bGrid, true);
  } finally {
    bGrid.removeAttribute('aria-busy');
  }
};

/* ---- TYPEWRITER ---- */
window.initTypewriter = function(element, words) {
  let wordIndex = 0;
  let charIndex = 0;
  let isDeleting = false;

  function type() {
    const currentWord = words[wordIndex];
    if (isDeleting) {
      charIndex--;
    } else {
      charIndex++;
    }

    element.textContent = currentWord.substring(0, charIndex);

    let typeSpeed = isDeleting ? 40 : 80;

    if (!isDeleting && charIndex === currentWord.length) {
      typeSpeed = 2000;
      isDeleting = true;
    } else if (isDeleting && charIndex === 0) {
      isDeleting = false;
      wordIndex = (wordIndex + 1) % words.length;
      typeSpeed = 500;
    }

    setTimeout(type, typeSpeed);
  }
  
  type();
};

/* ---- PARALLAX ---- */
function initParallax() {
  // Forsiden har ingen .hero-img længere — der forskydes baggrundslaget i
  // stedet, så figuren og dens maske bliver stående. Øvrige sider er uændrede.
  const heroImg = document.querySelector('.hero-img, .hero-bg');
  if (!heroImg) return;
  const isBackdrop = heroImg.classList.contains('hero-bg');
  // Respekter brugerens motion-præference
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let latestScroll = 0;
  let ticking = false;

  const update = () => {
    if (latestScroll < 800) {
      heroImg.style.transform = isBackdrop
        ? `translateY(${latestScroll * 0.18}px)`
        : `translateY(${latestScroll * 0.4}px) scale(1.05)`;
    }
    ticking = false;
  };

  window.addEventListener('scroll', () => {
    latestScroll = window.pageYOffset;
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });
}

/* ---- SCROLL REVEAL ----
   Afslører [data-reveal] / [data-reveal-stagger] når de scroller ind i view.
   Stagger-grids forskyder deres børn, så kort lander ét ad gangen.
   Børnene aflæses ved trigger-tidspunkt, så dynamisk-renderet indhold også fanges. */
function initScrollReveal() {
  const items = document.querySelectorAll('[data-reveal], [data-reveal-stagger]');
  if (!items.length) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !('IntersectionObserver' in window)) {
    items.forEach(el => el.classList.add('is-visible'));
    return;
  }

  const io = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      if (el.hasAttribute('data-reveal-stagger')) {
        Array.from(el.children).forEach((child, i) => {
          child.style.transitionDelay = (i * 90) + 'ms';
        });
      }
      el.classList.add('is-visible');
      obs.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

  items.forEach(el => io.observe(el));
}
window.initScrollReveal = initScrollReveal;

/* ---- MAGNETISKE CTA-KNAPPER ----
   Primær-CTA'erne "trækkes" let mod musemarkøren og snapper blødt tilbage.
   Kun desktop (hover + fin pointer) og kun hvis brugeren tillader bevægelse. */
function initMagneticCTA() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const strength = 0.4;  // hvor stærkt knappen følger musen
  const maxShift = 12;   // px-loft, så den aldrig "stikker af"
  const clamp = v => Math.max(-maxShift, Math.min(maxShift, v));

  const targets = document.querySelectorAll(
    '.hero-btn-primary, .nav-btn, .cta-bar-central .btn-primary, .floating-cta'
  );

  targets.forEach(btn => {
    let frame = null;
    btn.addEventListener('pointermove', e => {
      const rect = btn.getBoundingClientRect();
      const x = clamp((e.clientX - (rect.left + rect.width / 2)) * strength);
      const y = clamp((e.clientY - (rect.top + rect.height / 2)) * strength);
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        btn.style.transform = `translate(${x}px, ${y}px)`;
      });
    });
    btn.addEventListener('pointerleave', () => {
      if (frame) cancelAnimationFrame(frame);
      btn.style.transform = '';
    });
  });
}
window.initMagneticCTA = initMagneticCTA;

/* ---- THEME ---- */
function initTheme() {
  const saved = localStorage.getItem('zp-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  if (saved) {
    document.documentElement.setAttribute('data-theme', saved);
  } else if (!prefersDark) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
  updateThemeIcon();

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (!localStorage.getItem('zp-theme')) {
      document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
      updateThemeIcon();
    }
  });
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('zp-theme', next);
  updateThemeIcon();
}

function updateThemeIcon() {
  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  const label = isDark ? 'Skift til lyst tema' : 'Skift til mørkt tema';
  document.querySelectorAll('.theme-switch').forEach(btn => {
    btn.textContent = isDark ? '☀' : '☽';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  });
}

/* ---- ACTIVE NAV ---- */
function initActiveNav() {
  const norm = p => {
    const seg = (p || '').replace(/^\/+|\/+$/g, '').split('/')[0] || '';
    const base = seg.replace(/\.(html|php)$/i, '');
    const aliases = { '': 'index', projekter: 'projects', artikler: 'insights', anbefalinger: 'recommendations' };
    const key = aliases[base] || base;
    return key === 'index' ? '/' : key;
  };
  const page = norm(location.pathname);

  document.querySelectorAll('.nav-links a, .nav-burger-links a').forEach(a => {
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    if (norm(href) === page) {
      a.classList.add('active');
    }
  });
}

/* ---- HAMBURGER & BURGER MENU ---- */
function initHamburger() {
  const burgerLinks = document.getElementById('burgerLinks');
  const hamburgerBtn = document.getElementById('hamburgerBtn');
  const mobileBurgerBtn = document.getElementById('mobileBurgerBtn');
  const burgerCloseBtn = document.getElementById('burgerCloseBtn');

  if (!burgerLinks) return;

  function setOpen(open) {
    burgerLinks.classList.toggle('open', open);
    if (hamburgerBtn) {
      hamburgerBtn.setAttribute('aria-expanded', open);
      hamburgerBtn.querySelector('.icon-menu').style.display = open ? 'none' : '';
      hamburgerBtn.querySelector('.icon-close').style.display = open ? '' : 'none';
    }
    if (mobileBurgerBtn) mobileBurgerBtn.classList.toggle('active', open || mobileBurgerBtn.dataset?.activePage === 'true');
    // Prevent body scroll when menu open
    document.body.style.overflow = open ? 'hidden' : '';
  }

  function toggleMenu() { setOpen(!burgerLinks.classList.contains('open')); }

  hamburgerBtn?.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  mobileBurgerBtn?.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  burgerCloseBtn?.addEventListener('click', () => setOpen(false));

  // Close menu when clicking outside
  document.addEventListener('click', (e) => {
    if (burgerLinks.classList.contains('open')) {
      if (!burgerLinks.contains(e.target) &&
          !hamburgerBtn?.contains(e.target) &&
          !mobileBurgerBtn?.contains(e.target)) {
        setOpen(false);
      }
    }
  });

  // Close menu when clicking a link
  burgerLinks.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => setOpen(false));
  });
}

/* ---- FLOATING BOTTOM NAV ---- */
function initBottomNav() {
  const nav = document.getElementById('bottomNav');
  if (!nav) return;

  const page = location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '';
  const map = {
    'index.html':           'hjem',
    'index.php':            'hjem',
    '':                     'hjem',
    'index':                'hjem',
    'projects.html':        'projekter',
    'projects.php':         'projekter',
    'projects':             'projekter',
    'projekter':            'projekter',
    'insights':             'indsigter',
    'insights.html':        'indsigter',
    'insights.php':         'indsigter',
    'artikler':             'indsigter',
    'cv.html':              'mere',
    'cv.php':               'mere',
    'cv':                   'mere',
    'recommendations.html': 'mere',
    'recommendations.php':  'mere',
    'recommendations':      'mere',
    'anbefalinger':         'mere',
    'about.html':           'mere',
    'about.php':            'mere',
    'about':                'mere',
    'vibe':                 'mere',
    'vibe.php':             'mere',
    'ai-wrapped':           'mere',
    'ai-wrapped.php':       'mere',
    'vacation-reply':       'mere',
    'vacation-reply.html':  'mere',
    'contact.html':         'kontakt',
    'contact':              'kontakt',
  };
  const activeKey = map[page] || map[page.replace(/\.(html|php)$/i, '')];
  if (activeKey) {
    const target = nav.querySelector(`[data-page="${activeKey}"]`);
    if (target) {
      target.classList.add('active');
      if (target.dataset) target.dataset.activePage = 'true';
    }
  }

  nav.querySelector('[data-contact-mobile]')?.addEventListener('click', openContact);

  // Del navens faktiske højde med CSS, så footeren kan reservere præcis
  // den plads navigationen dækker (se footer.footer i style.css).
  // ResizeObserver fanger også skift mellem desktop (skjult) og mobil.
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      const h = nav.offsetHeight;
      if (h > 0) document.documentElement.style.setProperty('--bottom-nav-h', Math.ceil(h) + 'px');
    }).observe(nav);
  }
}

/* ---- CONTACT OVERLAY ---- */
const CONTACT_ERROR_FIELDS = {
  'f-name': 'err-name',
  'f-email': 'err-email',
  'f-msg': 'err-msg',
};
const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MODAL_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
let lastContactFocus = null;
let contactFocusTimer = null;

function isElementInDom(el) {
  if (!el) return false;
  if (typeof el.isConnected === 'boolean') return el.isConnected;
  if (typeof document.contains === 'function') return document.contains(el);
  return true;
}

function isModalElementVisible(el, modal) {
  let cur = el;
  while (cur && cur !== modal) {
    if (cur.hidden || cur.hasAttribute?.('hidden')) return false;
    if (cur.inert || cur.hasAttribute?.('inert')) return false;
    if (cur.getAttribute?.('aria-hidden') === 'true') return false;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return false;
    if (cur.classList?.contains('success-view') && !cur.classList.contains('show')) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const cs = window.getComputedStyle(cur);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    }
    cur = cur.parentElement;
  }
  return true;
}

function getFocusableModalElements(modal) {
  return Array.from(modal.querySelectorAll(MODAL_FOCUSABLE_SELECTOR))
    .filter(el =>
      !el.disabled &&
      !el.hasAttribute?.('disabled') &&
      el.getAttribute?.('tabindex') !== '-1' &&
      isModalElementVisible(el, modal)
    );
}

function handleContactKeydown(e) {
  const overlay = document.getElementById('contactOverlay');
  if (!overlay || !overlay.classList.contains('active')) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    closeContact();
    return;
  }

  if (e.key !== 'Tab') return;
  const modal = overlay.querySelector('.modal');
  if (!modal) return;
  const focusables = getFocusableModalElements(modal);
  if (!focusables.length) {
    e.preventDefault();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const inModal = typeof modal.contains === 'function' ? modal.contains(active) : focusables.includes(active);

  if (e.shiftKey) {
    if (active === first || !inModal) {
      e.preventDefault();
      last.focus();
    }
  } else if (active === last || !inModal) {
    e.preventDefault();
    first.focus();
  }
}

function validateContactField(fieldId) {
  const el = document.getElementById(fieldId);
  if (!el) return '';
  const val = el.value.trim();
  if (fieldId === 'f-name') return val ? '' : 'Skriv dit navn.';
  if (fieldId === 'f-email') {
    if (!val) return 'Skriv din e-mailadresse.';
    return CONTACT_EMAIL_RE.test(val) ? '' : 'Skriv en gyldig e-mailadresse (fx navn@domæne.dk).';
  }
  if (fieldId === 'f-msg') return val ? '' : 'Skriv en besked.';
  return '';
}

function setFieldError(fieldId, message) {
  const el = document.getElementById(fieldId);
  const errId = CONTACT_ERROR_FIELDS[fieldId];
  const errEl = errId ? document.getElementById(errId) : null;
  if (el) {
    el.classList.add('error');
    el.classList.remove('valid');
    el.setAttribute('aria-invalid', 'true');
    if (errId) {
      const tokens = (el.getAttribute('aria-describedby') || '').trim().split(/\s+/).filter(Boolean);
      if (!tokens.includes(errId)) tokens.push(errId);
      el.setAttribute('aria-describedby', tokens.join(' '));
    }
  }
  if (errEl && errEl.textContent !== message) errEl.textContent = message;
}

function clearFieldError(fieldId) {
  const el = document.getElementById(fieldId);
  const errId = CONTACT_ERROR_FIELDS[fieldId];
  const errEl = errId ? document.getElementById(errId) : null;
  if (el) {
    el.classList.remove('error');
    el.removeAttribute('aria-invalid');
    if (errId) {
      const tokens = (el.getAttribute('aria-describedby') || '').trim().split(/\s+/).filter(t => t && t !== errId);
      if (tokens.length) el.setAttribute('aria-describedby', tokens.join(' '));
      else el.removeAttribute('aria-describedby');
    }
  }
  if (errEl && errEl.textContent !== '') errEl.textContent = '';
}

function initContactOverlay() {
  const overlay = document.getElementById('contactOverlay');
  if (!overlay) return;

  // Kontakt-links i nav/burger er <a href="#">. Med <base href="/"> peger "#"
  // på forsiden (/#), så uden preventDefault navigerer klikket væk fra
  // undersider i stedet for kun at åbne overlayet. preventDefault gør også,
  // at initPageTransitions (som tjekker e.defaultPrevented) lader klikket være.
  document.querySelectorAll('[data-contact]').forEach(btn => {
    if (btn._contactBound) return;
    btn._contactBound = true;
    btn.addEventListener('click', e => {
      e.preventDefault();
      openContact(e);
    });
  });

  if (overlay._contactInit) return;
  overlay._contactInit = true;

  overlay.querySelector('.overlay-bg')?.addEventListener('click', closeContact);

  if (!document._contactKeydownBound) {
    document._contactKeydownBound = true;
    document.addEventListener('keydown', e => handleContactKeydown(e));
  }

  overlay.querySelectorAll('.pill').forEach(pill => {
    pill.addEventListener('click', () => {
      overlay.querySelectorAll('.pill').forEach(p => p.classList.remove('selected'));
      pill.classList.add('selected');
      updateProgress();
    });
  });

  ['f-name','f-email','f-msg'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => {
      updateProgress();
      const el = document.getElementById(id);
      if (el && (el.classList.contains('error') || el.getAttribute('aria-invalid') === 'true')) {
        const errMsg = validateContactField(id);
        if (!errMsg) clearFieldError(id);
        else setFieldError(id, errMsg);
      }
    });
  });

  document.getElementById('contactSubmit')?.addEventListener('click', submitContact);
}

function openContact(e) {
  const overlay = document.getElementById('contactOverlay');
  // Knappen der åbnede vinduet kan bære data-topic (fx "AI & automation")
  const trigger = e && e.currentTarget && e.currentTarget.getAttribute ? e.currentTarget : null;
  if (!overlay?.classList.contains('active')) {
    const activeEl = document.activeElement;
    const candidate = trigger || activeEl;
    lastContactFocus = (candidate && candidate !== document.body && candidate !== document.documentElement) ? candidate : null;
  }
  const topic = trigger ? (trigger.getAttribute('data-topic') || '').trim() : '';

  // Reset formular til frisk start
  const formView    = document.getElementById('contactFormView');
  const successView = document.getElementById('contactSuccessView');
  const submitBtn   = document.getElementById('contactSubmit');
  if (formView)    formView.style.display = '';
  if (successView) successView.classList.remove('show');
  if (submitBtn)   { submitBtn.classList.remove('sending'); submitBtn.textContent = 'Send besked →'; }

  const bar = document.getElementById('contactProgressBar');
  if (bar) bar.style.width = '0%';
  document.querySelectorAll('#contactOverlay .pill').forEach(p => {
    p.classList.remove('selected');
    if (topic && p.textContent.trim() === topic) p.classList.add('selected');
  });
  // Titel: det tilbud emnet hører til, ellers sidens standardtitel
  const titleEl = document.querySelector('#contactOverlay .modal-title');
  if (titleEl) {
    const match = Object.keys(OFFERS).find(k => topic && OFFERS[k].topic === topic);
    titleEl.innerHTML = match ? OFFERS[match].title : defaultContactTitle;
  }
  ['f-name','f-email','f-company','f-url','f-msg'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.value = ''; el.classList.remove('error','valid'); }
    if (CONTACT_ERROR_FIELDS[id]) clearFieldError(id);
  });
  if (topic) updateProgress(); // forhåndsvalgt emne tæller med i fremdriften

  overlay?.classList.add('active');
  overlay?.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  // Hent CSRF token
  fetch('api/csrf.php')
    .then(r => r.json())
    .then(data => { if (data.ok) currentCSRFToken = data.token; });

  clearTimeout(contactFocusTimer);
  contactFocusTimer = setTimeout(() => {
    const currentOverlay = document.getElementById('contactOverlay');
    const modal = currentOverlay?.querySelector('.modal');
    if (!currentOverlay?.classList.contains('active') || !modal) return;
    const active = document.activeElement;
    const alreadyInModal = typeof modal.contains === 'function'
      ? modal.contains(active)
      : getFocusableModalElements(modal).includes(active);
    if (!alreadyInModal) document.getElementById('f-name')?.focus();
  }, 400);
}

function closeContact() {
  clearTimeout(contactFocusTimer);
  contactFocusTimer = null;
  const overlay = document.getElementById('contactOverlay');
  const wasActive = overlay?.classList.contains('active');
  overlay?.classList.remove('active');
  overlay?.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  const target = lastContactFocus;
  lastContactFocus = null;
  if (wasActive && target && typeof target.focus === 'function' && isElementInDom(target)) {
    target.focus();
  }
}

function updateProgress() {
  const vals = [
    document.getElementById('f-name')?.value.trim(),
    document.getElementById('f-email')?.value.trim(),
    document.getElementById('f-msg')?.value.trim(),
    document.querySelector('#contactOverlay .pill.selected') ? 'x' : ''
  ];
  const pct = (vals.filter(v => v && v.length).length / vals.length) * 100;
  const bar = document.getElementById('contactProgressBar');
  if (bar) bar.style.width = pct + '%';

  const emailEl = document.getElementById('f-email');
  if (emailEl) emailEl.classList.toggle('valid', CONTACT_EMAIL_RE.test(emailEl.value.trim()));
}

function submitContact() {
  let firstInvalid = null;

  ['f-name', 'f-email', 'f-msg'].forEach(id => {
    const errMsg = validateContactField(id);
    if (errMsg) {
      setFieldError(id, errMsg);
      if (!firstInvalid) firstInvalid = document.getElementById(id);
    } else {
      clearFieldError(id);
    }
  });

  if (firstInvalid) {
    firstInvalid.focus?.();
    return;
  }

  const name  = document.getElementById('f-name')?.value.trim();
  const email = document.getElementById('f-email')?.value.trim();
  const msg   = document.getElementById('f-msg')?.value.trim();

  const btn = document.getElementById('contactSubmit');
  if (btn) { btn.classList.add('sending'); btn.textContent = 'Sender...'; }

  fetch('api/contact.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name, email,
      company: document.getElementById('f-company')?.value.trim(),
      url: document.getElementById('f-url')?.value.trim(),
      subject: document.querySelector('#contactOverlay .pill.selected')?.textContent,
      message: msg,
      csrf_token: currentCSRFToken
    })
  })
  .then(r => r.json())
  .then(res => {
    if (res.ok) {
      showContactSuccess();
    } else {
      btn.classList.remove('sending');
      btn.textContent = 'Send besked →';
      alert('Fejl: ' + (res.error || 'Kunne ikke sende besked'));
    }
  })
  .catch(() => {
    btn.classList.remove('sending');
    btn.textContent = 'Send besked →';
    alert('Der opstod en netværksfejl. Prøv venligst igen.');
  });
}

function showContactSuccess() {
  document.getElementById('contactFormView').style.display = 'none';
  const successView = document.getElementById('contactSuccessView');
  successView.classList.add('show');
  successView.querySelector('button')?.focus();
}


/* ---- HTML TYPEWRITER ---- */
window.typeHTML = function(element, htmlString, speed = 8) {
  element.innerHTML = '';
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = htmlString;
  
  let skip = false;
  const skipHandler = () => { skip = true; };
  // Bind to any click in the document to skip typing
  document.addEventListener('click', skipHandler, { once: true });

  function typeNode(node, targetNode, callback) {
    if (node.nodeType === Node.TEXT_NODE) {
      let text = node.textContent;
      let i = 0;
      function typeChar() {
        if (skip) {
          targetNode.textContent += text.substring(i);
          callback();
          return;
        }
        if (i < text.length) {
          targetNode.textContent += text.charAt(i);
          i++;
          setTimeout(typeChar, speed);
        } else {
          callback();
        }
      }
      typeChar();
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const newElem = document.createElement(node.tagName);
      for (let attr of node.attributes) {
        newElem.setAttribute(attr.name, attr.value);
      }
      targetNode.appendChild(newElem);
      
      let childNodes = Array.from(node.childNodes);
      let childIndex = 0;
      function processNextChild() {
        if (childIndex < childNodes.length) {
          typeNode(childNodes[childIndex], newElem, () => {
            childIndex++;
            processNextChild();
          });
        } else {
          callback();
        }
      }
      processNextChild();
    } else {
      callback();
    }
  }

  let rootChildNodes = Array.from(tempDiv.childNodes);
  let rootIndex = 0;
  function processNextRootChild() {
    if (rootIndex < rootChildNodes.length) {
      typeNode(rootChildNodes[rootIndex], element, () => {
        rootIndex++;
        processNextRootChild();
      });
    } else {
      document.removeEventListener('click', skipHandler);
    }
  }
  processNextRootChild();
};
/* ---- HELPERS ---- */
window.getReadingTime = function(html) {
  if (!html) return 0;
  const text = html.replace(/<[^>]*>/g, ' '); // Fjern HTML tags
  const words = text.trim().split(/\s+/).length;
  return Math.ceil(words / 200); // Gennemsnitlig læsehastighed: 200 ord/min
};
