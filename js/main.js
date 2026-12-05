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
window.loadContentData = async function() {
  if (window.contentData) return window.contentData;
  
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
    return null;
  }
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
      container.innerHTML = `
        <div class="spotify-facade" onclick="activateSpotify(this)">
          <div class="facade-content">
            <div class="facade-play-btn">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </div>
            <div class="facade-info">
              <div class="facade-title">${esc(title)}</div>
              <div class="facade-sub">Klik for at indlæse afspiller fra Spotify</div>
            </div>
          </div>
        </div>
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
  const detailPanelGlobal = document.getElementById('global-detail-panel');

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
        <li class="nav-secondary"><a href="vacation-reply">Ferie-autosvar 🏖</a></li>
        <li><a href="#" data-contact data-track="contact-open-header">Kontakt</a></li>
      </ul>
      <div class="nav-right">
        <button class="nav-hamburger mobile-only" id="hamburgerBtn" aria-label="Menu" aria-expanded="false">
          <svg class="icon-menu" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
          <svg class="icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
        <button class="theme-switch" onclick="toggleTheme()" title="Skift tema">☀</button>
        <button class="nav-btn desktop-only" data-contact data-track="contact-open-header-cta">Tjek min checkout →</button>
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
        <li><a href="projects">Business Cases</a></li>
        <li><a href="insights">Indsigter</a></li>
        <li><a href="cv">CV & Erfaring</a></li>
        <li><a href="recommendations">Anbefalinger</a></li>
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
        <a href="https://www.linkedin.com/in/zpolonius/" target="_blank" class="social-icon" title="LinkedIn" data-track="linkedin-footer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle></svg>
        </a>
        <a href="https://www.instagram.com/zackp91/" target="_blank" class="social-icon" title="Instagram" data-track="instagram-footer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
        </a>
        <a href="https://www.facebook.com/zpolonius" target="_blank" class="social-icon" title="Facebook" data-track="facebook-footer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>
        </a>
      </div>
    </div>
  `;

  const contactHtml = `
    <div class="overlay" id="contactOverlay">
      <div class="overlay-bg"></div>
      <div class="modal">
        <div id="contactFormView">
          <div class="modal-header">
            <div>
              <div class="modal-label">Kontakt</div>
              <div class="modal-title">En god kop kaffe<br>og et ærligt blik på din checkout</div>
              <div class="modal-sub">Jeg svarer når kaffen er klar.</div>
            </div>
            <button class="modal-close" onclick="closeContact()">✕</button>
          </div>
          <div class="modal-progress"><div class="modal-progress-bar" id="contactProgressBar"></div></div>
          <div class="modal-divider"></div>
          <div class="modal-body">
            <div class="field-row">
              <div class="field"><label class="field-label">Navn</label><input class="input" type="text" id="f-name" placeholder="Dit fulde navn"></div>
              <div class="field"><label class="field-label">Firma</label><input class="input" type="text" id="f-company" placeholder="Virksomhedsnavn"></div>
            </div>
            <div class="field"><label class="field-label">Webshop URL (valgfrit)</label><input class="input" type="text" id="f-url" placeholder="https://dinshop.dk"></div>
            <div class="field"><label class="field-label">Email</label><input class="input" type="email" id="f-email" placeholder="din@email.dk"></div>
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
              <label class="field-label">Besked</label>
              <textarea class="input" id="f-msg" placeholder="Fortæl mig lidt om hvad du har i tankerne..."></textarea>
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
      <button class="bottom-nav-contact" data-contact-mobile data-track="contact-open-bottom-nav" aria-label="Kontakt – tjek min checkout">
        <span class="bottom-nav-icon">✉</span>
        <span class="bottom-nav-label">Kontakt</span>
      </button>
      <div class="bottom-nav-divider"></div>
      <button class="bottom-nav-item" id="mobileBurgerBtn">
        <span class="bottom-nav-icon">☰</span>
        <span class="bottom-nav-label">Mere</span>
      </button>
    </nav>
  `;

  const floatingCtaHtml = `
    <button class="floating-cta" data-contact data-track="contact-open-floating">
      <img class="floating-cta-avatar" src="assets/photo/avatar.jpg" alt="Zacharias Polonius" onerror="this.style.display='none'">
      Tjek min checkout →
    </button>
  `;

  const ctaBarHtml = `
    <div class="cta-bar-central">
      <div class="cta-bar-content">
        <p class="cta-bar-title">Klar til at optimere jeres digitale setup?</p>
        <p class="cta-bar-sub">Lad os tage en uforpligtende snak om jeres forretningsmål.</p>
      </div>
      <button class="btn-primary" data-contact data-track="contact-open-cta-bar">Tjek min checkout →</button>
    </div>
  `;

  // Synlig H2 over profilkortene (roadmap N3): kortenes titler er H3
  const bentoHtml = `
    <section class="bento-section" aria-labelledby="bentoTitle">
      <div class="section-header"><h2 class="section-title" id="bentoTitle">Kort fortalt</h2></div>
      <div class="card-hand" id="bentoGrid" aria-busy="true"></div>
    </section>`;
  
  const detailPanelHtml = `
    <div class="detail-panel" id="detailPanel">
      <div class="detail-content">
        <div class="detail-header">
          <div class="tag tag-ai" id="dTag"></div>
          <h2 class="detail-title" id="dTitle"></h2>
        </div>
        <div class="detail-body">
          <p class="detail-desc" id="dDesc"></p>
          <div class="detail-actions">
            <a href="#" class="detail-btn" id="dBtn" style="display:none;">Se mere</a>
            <button class="detail-close" onclick="closeDetail()">Luk ✕</button>
          </div>
        </div>
        <div class="detail-meta" id="dMeta"></div>
      </div>
    </div>
  `;

  if (header) header.innerHTML = navHtml;
  if (footer) footer.innerHTML = footerHtml;
  if (contact) contact.innerHTML = contactHtml;
  if (bottomNav) bottomNav.innerHTML = bottomNavHtml;
  if (floatingCta) floatingCta.innerHTML = floatingCtaHtml;
  if (ctaBar) ctaBar.innerHTML = ctaBarHtml;
  if (menu) menu.innerHTML = menuHtml;
  if (bentoGlobal) bentoGlobal.innerHTML = bentoHtml;
  if (detailPanelGlobal) detailPanelGlobal.innerHTML = detailPanelHtml;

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
const PAGE_HERO_CTA = '.hero-btn-primary, .about-hero-btn-p';
const INLINE_CTAS = '.nav-btn, .hero-btn-primary, .about-hero-btn-p, ' +
  '.cta-bar-central .btn-primary, .detail-cta .btn-primary, .origami-note';

function initCtaVisibility() {
  if (!('IntersectionObserver' in window)) return; // gammel browser: alle knapper som før
  const body = document.body;
  const heroCta = document.querySelector(PAGE_HERO_CTA);
  const hero = document.querySelector('.hero');

  // Startværdier svarer til en frisk indlæsning øverst på siden, så
  // knapperne ikke blinker frem, før observeren har meldt tilbage.
  body.classList.add('inline-cta-in-view');
  if (heroCta) body.classList.add('hero-cta-in-view');
  if (hero) body.classList.add('has-hero');

  const inView = new Set();
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
    body.classList.toggle('inline-cta-in-view', inView.size > 0);
    if (heroCta) body.classList.toggle('hero-cta-in-view', inView.has(heroCta));
  });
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

/* ---- PROFILKORT SOM EN HÅND KORT ("Kort fortalt") ----
   Kortene ligger som en vifte på computer og som en række, man swiper i, på
   mobil. Forsiden viser overskrift og undertekst med det samme; man "trækker"
   et kort (klik, tryk, Enter/mellemrum eller træk op med musen) for at vende
   det og læse bagsiden. Kun ét kort er vendt ad gangen, og Escape lægger det
   tilbage. Al tekst ligger i HTML'en, så den også kan læses af søgemaskiner. */
const CARD_SUITS = { blue: '♦', green: '♥' }; // blå = fag, grøn = menneske

window.renderCardHand = function(grid, items) {
  if (!grid) return;
  const list = Array.isArray(items) ? items : [];
  // featured kan være gemt som tekst ("True"/"False") i ældre indhold
  const isOn = v => v === true || v === 'true' || v === 'True';
  grid.className = 'card-hand';
  grid.setAttribute('role', 'list');
  grid.removeAttribute('aria-busy');
  grid.style.setProperty('--n', list.length || 1);
  grid.innerHTML = list.map((b, i) => {
    // Kun kendte farver må ende i class-attributten
    const accent = CARD_SUITS[b.accent] ? b.accent : '';
    const suit = CARD_SUITS[accent] || '♠';
    const id = grid.id + 'Card' + i;
    return `
      <div class="hand-card${accent ? ' accent-' + accent : ''}${isOn(b.featured) ? ' bento-featured' : ''}" role="listitem" style="--i:${i}">
        <div class="hand-card-body">
          <div class="card-face card-front">
            <span class="card-suit" aria-hidden="true">${suit}</span>
            <span class="cell-label">${esc(b.label)}</span>
            <h3 class="cell-title" id="${id}Title">${esc(b.value)}</h3>
            <span class="cell-sub">${esc(b.sub)}</span>
            <span class="card-suit card-suit-center" aria-hidden="true">${suit}</span>
            <span class="card-hint" aria-hidden="true">Træk kortet ↑</span>
            <span class="card-suit card-suit-end" aria-hidden="true">${suit}</span>
          </div>
          <div class="card-face card-back" id="${id}Back">
            <span class="cell-label">${esc(b.label)}</span>
            <p class="cell-desc">${esc(b.desc)}</p>
            ${b.info_val ? `<p class="card-info">${esc(b.info_val)}</p>` : ''}
            <span class="card-hint" aria-hidden="true">↓ Læg kortet tilbage</span>
          </div>
        </div>
        <button type="button" class="card-toggle" aria-expanded="false"
                aria-labelledby="${id}Title" aria-controls="${id}Back"></button>
      </div>`;
  }).join('');

  const cards = [...grid.querySelectorAll('.hand-card')];
  const setOpen = (card, open) => {
    card.classList.toggle('is-flipped', open);
    card.querySelector('.card-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  const flip = card => {
    const open = !card.classList.contains('is-flipped');
    cards.forEach(c => { if (c !== card) setOpen(c, false); });
    setOpen(card, open);
  };

  cards.forEach(card => {
    const btn = card.querySelector('.card-toggle');
    let startY = null, draggedAt = 0;

    btn.addEventListener('click', () => {
      // Klikket lige efter et træk er en del af trækket, som allerede har vendt kortet
      if (performance.now() - draggedAt < 400) return;
      flip(card);
    });

    // Træk op med mus/pen. Touch bruger tryk, så swipe og scroll virker som normalt.
    btn.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      startY = e.clientY;
      btn.setPointerCapture(e.pointerId);
    });
    btn.addEventListener('pointermove', e => {
      if (startY === null) return;
      const dy = Math.max(-60, Math.min(0, e.clientY - startY));
      if (dy < -4) card.classList.add('is-dragging');
      card.style.setProperty('--drag', dy + 'px');
    });
    const endDrag = e => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      startY = null;
      card.classList.remove('is-dragging');
      card.style.removeProperty('--drag');
      if (dy < -40) { draggedAt = performance.now(); if (!card.classList.contains('is-flipped')) flip(card); }
    };
    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);
  });

  // Lyttes på griddet (som består, selv om kortene tegnes igen), derfor kun én gang
  if (!grid.dataset.handReady) {
    grid.dataset.handReady = '1';
    grid.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const open = grid.querySelector('.hand-card.is-flipped');
      if (!open) return;
      open.classList.remove('is-flipped');
      const btn = open.querySelector('.card-toggle');
      btn.setAttribute('aria-expanded', 'false');
      btn.focus();
    });
  }
};

window.initGlobalBento = function() {
  const bGrid = document.getElementById('bentoGrid');
  if (!bGrid) return;

  const render = data => window.renderCardHand(bGrid, data.bento);

  if (window.contentData) {
    render(window.contentData);
  } else {
    fetch('api/content.php?t=' + Date.now())
      .then(r => r.json())
      .then(data => {
        window.contentData = data;
        render(data);
      });
  }
};

window.toggleBentoExpand = function(el) {
  const isExpanded = el.classList.contains('expanded');
  document.querySelectorAll('.bento-cell').forEach(c => c.classList.remove('expanded', 'selected'));
  if (!isExpanded) {
    el.classList.add('expanded');
  }
};

window.openDetail = function(index) {
  if (!window.contentData) return;
  const d = window.contentData.bento[index];
  if (!d) return;
  
  const tag = document.getElementById('dTag');
  const title = document.getElementById('dTitle');
  const desc = document.getElementById('dDesc');
  const panel = document.getElementById('detailPanel');
  
  if (tag) tag.textContent = d.label;
  if (title) title.textContent = d.value;
  if (desc) desc.textContent = d.desc;
  
  if (panel) {
    panel.classList.add('active');
  }
  
  document.querySelectorAll('.bento-cell').forEach(c => c.classList.remove('selected', 'expanded'));
  if (window.event && window.event.currentTarget) {
    window.event.currentTarget.classList.add('selected');
  }
  
  const meta = document.getElementById('dMeta');
  if (meta) meta.innerHTML = `<div class="detail-row"><span class="detail-key">Info</span><span class="detail-val">${esc(d.info_val || d.sub)}</span></div>`;
};

window.closeDetail = function() {
  const panel = document.getElementById('detailPanel');
  if (panel) panel.classList.remove('active');
  document.querySelectorAll('.bento-cell').forEach(c => c.classList.remove('selected'));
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
  document.querySelectorAll('.theme-switch').forEach(btn => {
    btn.textContent = isDark ? '☀' : '☽';
    btn.title = isDark ? 'Skift til lys tilstand' : 'Skift til mørk tilstand';
  });
}

/* ---- ACTIVE NAV ---- */
function initActiveNav() {
  let page = location.pathname.split('/').pop() || '/';
  if (page === '') page = '/';
  
  document.querySelectorAll('.nav-links a, .nav-burger-links a').forEach(a => {
    const href = a.getAttribute('href');
    if (href === page || (page === '/' && href === '/') || href === page + '.html') {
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
    if (mobileBurgerBtn) mobileBurgerBtn.classList.toggle('active', open);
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

  const page = location.pathname.split('/').pop() || '';
  const map = {
    'index.html':           'hjem',
    '':                     'hjem',
    'index':                'hjem',
    'projects.html':        'projekter',
    'projects':             'projekter',
    'cv.html':              'cv',
    'cv':                   'cv',
    'recommendations.html': 'anbefalinger',
    'recommendations':      'anbefalinger',
    'about.html':           'om',
    'about':                'om',
    'contact.html':         'kontakt',
    'contact':              'kontakt',
    'insights':             'indsigter',
    'insights.html':        'indsigter',
  };
  const activeKey = map[page];
  if (activeKey) {
    nav.querySelector(`[data-page="${activeKey}"]`)?.classList.add('active');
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
function initContactOverlay() {
  const overlay = document.getElementById('contactOverlay');
  if (!overlay) return;

  document.querySelectorAll('[data-contact]').forEach(btn => {
    btn.addEventListener('click', openContact);
  });

  overlay.querySelector('.overlay-bg')?.addEventListener('click', closeContact);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeContact();
  });

  overlay.querySelectorAll('.pill').forEach(pill => {
    pill.addEventListener('click', () => {
      overlay.querySelectorAll('.pill').forEach(p => p.classList.remove('selected'));
      pill.classList.add('selected');
      updateProgress();
    });
  });

  ['f-name','f-email','f-msg'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateProgress);
  });

  document.getElementById('contactSubmit')?.addEventListener('click', submitContact);
}

function openContact() {
  // Reset formular til frisk start
  const formView    = document.getElementById('contactFormView');
  const successView = document.getElementById('contactSuccessView');
  const submitBtn   = document.getElementById('contactSubmit');
  if (formView)    formView.style.display = '';
  if (successView) successView.classList.remove('show');
  if (submitBtn)   { submitBtn.classList.remove('sending'); submitBtn.textContent = 'Send besked →'; }

  const bar = document.getElementById('contactProgressBar');
  if (bar) bar.style.width = '0%';
  document.querySelectorAll('#contactOverlay .pill').forEach(p => p.classList.remove('selected'));
  ['f-name','f-email','f-company','f-url','f-msg'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.value = ''; el.classList.remove('error','valid'); }
  });

  document.getElementById('contactOverlay')?.classList.add('active');
  document.body.style.overflow = 'hidden';
  
  // Hent CSRF token
  fetch('api/csrf.php')
    .then(r => r.json())
    .then(data => { if (data.ok) currentCSRFToken = data.token; });

  setTimeout(() => document.getElementById('f-name')?.focus(), 400);
}

function closeContact() {
  document.getElementById('contactOverlay')?.classList.remove('active');
  document.body.style.overflow = '';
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
  if (emailEl) emailEl.classList.toggle('valid', emailEl.value.includes('@'));
}

function submitContact() {
  const name  = document.getElementById('f-name')?.value.trim();
  const email = document.getElementById('f-email')?.value.trim();
  const msg   = document.getElementById('f-msg')?.value.trim();
  let valid = true;

  [['f-name', name], ['f-email', email], ['f-msg', msg]].forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (!val) {
      el?.classList.add('error');
      setTimeout(() => el?.classList.remove('error'), 1500);
      valid = false;
    }
  });
  if (!valid) return;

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
  document.getElementById('contactSuccessView').classList.add('show');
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
