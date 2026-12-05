/* ============================================================
   KORT-HÅNDEN — widget til "Kort fortalt" (css/card-hand.css)
   ============================================================
   Tegner profilkortene fra content.json (data.bento) som en hånd
   spillekort:  window.renderCardHand(containerElement, data.bento)

   Forsiden viser etiket, titel og undertitel med det samme. Man "trækker"
   et kort (klik, tryk, Enter/mellemrum eller træk op med musen) for at
   vende det og læse bagsiden. Kun ét kort er vendt ad gangen, og Escape
   lægger det tilbage. Al tekst ligger i HTML'en (også for søgemaskiner).

   SÅDAN RETTER DU: skift værdierne i CONFIG herunder. Udseendet rettes i
   css/card-hand.css. Husk at sætte ?v= op i <script>-tagget bagefter.
   ============================================================ */
(() => {
  'use strict';

  const CONFIG = {
    // Kulør pr. accentfarve fra admin. blå = fag, grøn = menneske.
    suits: { blue: '♦', green: '♥' },
    defaultSuit: '♠',
    // Bogstav i hjørnet: første bogstav i kortets etiket ("Profil" → "P")
    rank: card => (card.label || '').trim().charAt(0).toUpperCase(),
    // Monogram på bagsiden
    monogram: 'ZP',
    // Små hjælpetekster (vises ikke for skærmlæsere). Forsidens tekst kan
    // rettes pr. kort i admin ("Knaptekst"); står feltet tomt, bruges denne.
    hintFront: 'Træk kortet ↑',
    hintBack: '↓ Læg kortet tilbage',
    // Så langt (px) skal kortet trækkes op med musen, før det vendes
    dragToFlip: 40
  };

  // Escaper tekst fra admin, før den sættes ind som HTML (også anførselstegn)
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // featured kan være gemt som tekst ("True"/"False") i ældre indhold
  const isOn = v => v === true || v === 'true' || v === 'True';

  function cardHtml(b, i, idBase) {
    // Kun kendte farver må ende i class-attributten
    const accent = CONFIG.suits[b.accent] ? b.accent : '';
    const suit = CONFIG.suits[accent] || CONFIG.defaultSuit;
    const rank = esc(CONFIG.rank(b));
    const id = idBase + i;
    const index = end => `
            <span class="card-index${end ? ' card-index-end' : ''}" aria-hidden="true">
              <span>${rank}</span><span class="card-index-suit">${suit}</span>
            </span>`;
    return `
      <div class="hand-card${accent ? ' accent-' + accent : ''}${isOn(b.featured) ? ' bento-featured' : ''}" role="listitem" style="--i:${i}">
        <div class="hand-card-body">
          <div class="card-face card-front">${index(false)}
            <span class="cell-label">${esc(b.label)}</span>
            <h3 class="cell-title" id="${id}Title">${esc(b.value)}</h3>
            <span class="cell-sub">${esc(b.sub)}</span>
            <span class="card-pip" aria-hidden="true">${suit}</span>
            <span class="card-hint" aria-hidden="true">${esc((b.cta || '').trim() || CONFIG.hintFront)}</span>${index(true)}
          </div>
          <div class="card-face card-back" id="${id}Back">
            <div class="card-back-panel">
              <span class="card-monogram" aria-hidden="true">${esc(CONFIG.monogram)}</span>
              <span class="cell-label">${esc(b.label)}</span>
              <p class="cell-desc">${esc(b.desc)}</p>
              ${b.info_val ? `<p class="card-info">${esc(b.info_val)}</p>` : ''}
              <span class="card-hint" aria-hidden="true">${esc(CONFIG.hintBack)}</span>
            </div>
          </div>
        </div>
        <button type="button" class="card-toggle" aria-expanded="false"
                aria-labelledby="${id}Title" aria-controls="${id}Back"></button>
      </div>`;
  }

  function setOpen(card, open) {
    card.classList.toggle('is-flipped', open);
    card.querySelector('.card-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function bindCard(card, flip) {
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
      if (dy < -CONFIG.dragToFlip) {
        draggedAt = performance.now();
        if (!card.classList.contains('is-flipped')) flip(card);
      }
    };
    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);
  }

  window.renderCardHand = function (grid, items) {
    if (!grid) return;
    const list = Array.isArray(items) ? items : [];
    grid.className = 'card-hand';
    grid.setAttribute('role', 'list');
    grid.removeAttribute('aria-busy');
    grid.style.setProperty('--n', list.length || 1);
    grid.innerHTML = list.map((b, i) => cardHtml(b, i, grid.id + 'Card')).join('');

    const cards = [...grid.querySelectorAll('.hand-card')];
    const flip = card => {
      const open = !card.classList.contains('is-flipped');
      cards.forEach(c => { if (c !== card) setOpen(c, false); });
      setOpen(card, open);
    };
    cards.forEach(card => bindCard(card, flip));

    // Lyttes på griddet (som består, selv om kortene tegnes igen), derfor kun én gang
    if (!grid.dataset.handReady) {
      grid.dataset.handReady = '1';
      grid.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const open = grid.querySelector('.hand-card.is-flipped');
        if (!open) return;
        setOpen(open, false);
        open.querySelector('.card-toggle').focus();
      });
    }
  };
})();
