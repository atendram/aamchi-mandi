import { backgroundRangoli } from './festival-rangoli.js';
import { storefrontSettings } from './storefront-settings.js';
import { bannerImage, copyMarkup, normalizeCopy, normalizeDecor } from './campaign-content.js';

const motifs = {
  custom: '<path d="M12 12C5 11 4 6 7 4c3 0 5 4 5 8Zm0 0c7-1 8-6 5-8-3 0-5 4-5 8Zm0 0c-7 1-8 6-5 8 3 0 5-4 5-8Zm0 0c7 1 8 6 5 8-3 0-5-4-5-8Z" fill="currentColor" opacity=".72"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  candle: '<path d="M12 2c2 2 3.5 4 3.5 6a3.5 3.5 0 0 1-7 0c0-2 1.5-4 3.5-6Z" fill="#e5af58"/><rect x="8" y="11" width="8" height="13" rx="1.8" fill="currentColor"/><path d="M5 24h14v2H5z" fill="currentColor"/>',
  christmas: '<path d="m12 2 2.1 6.1L20 6l-2.1 5.9L24 14l-6.1 2.1L20 22l-5.9-2.1L12 26l-2.1-6.1L4 22l2.1-5.9L0 14l6.1-2.1L4 6l5.9 2.1Z" fill="currentColor"/><circle cx="12" cy="14" r="2.3" fill="#fff5dd"/>',
  diwali: '<path d="M2 15h20v1a10 8 0 0 1-20 0Z" fill="currentColor"/><path d="M12 2c4 4 5 7 4 9-1 4-7 4-8 0C7 8 10 5 12 2Z" fill="currentColor" opacity=".62"/>',
  holi: '<circle cx="6" cy="10" r="5" fill="currentColor"/><circle cx="15" cy="17" r="7" fill="currentColor" opacity=".48"/><circle cx="20" cy="5" r="3" fill="currentColor" opacity=".66"/>',
  ganesh: '<path d="M12 21c-3-2-8-5-9-10 3 0 5 1 6 3 0-5 1-8 3-11 2 3 3 6 3 11 1-2 3-3 6-3-1 5-6 8-9 10Z" fill="currentColor"/>',
  gudi: '<path d="M3 5c7 1 10 1 16 0L8 20 5 13Z" fill="currentColor"/><path d="M20 2v20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  newyear: '<path d="M12 2l1.9 7.1L21 7l-5 5 5 5-7.1-2.1L12 22l-1.9-7.1L3 17l5-5-5-5 7.1 2.1Z" fill="currentColor"/>'
};

function ornament(theme, className = '') {
  if (!Object.hasOwn(motifs, theme)) return '';
  return `<svg class="${className}" viewBox="0 0 24 28" aria-hidden="true" focusable="false">${motifs[theme]}</svg>`;
}

function garland(theme, motion) {
  const points = [
    [12, 55, 12], [24, 74, 17], [37, 66, 12], [50, 30, 16],
    [63, 66, 12], [76, 74, 17], [88, 55, 12]
  ];
  return `<div class="festival-garland" data-decoration-motion="${motion}" aria-hidden="true">
    <svg viewBox="0 0 1000 60" preserveAspectRatio="none"><path d="M0 8Q250 76 500 18Q750 76 1000 8" fill="none" stroke="currentColor" opacity=".47"/>
    <path d="M0 7Q250 72 500 17Q750 72 1000 7" fill="none" stroke="currentColor" stroke-width="3" opacity=".21" stroke-dasharray="1 21" stroke-linecap="round"/></svg>
    ${points.map(([position, drop, cord], index) => `<span class="festival-hanger"
      style="--position:${position}%;--drop:${drop}%;--cord:${cord}px;--phase:-${index * 0.86}s">
      ${ornament(theme === 'christmas' && [1, 5].includes(index) ? 'candle' : theme)}
    </span>`).join('')}
  </div>`;
}

function mountPageAccents(theme, decor) {
  if (decor.pages === 'off') return;
  document.body.dataset.festivalPages = decor.pages;
  if (decor.pages === 'sections') {
    document.querySelector('.topline > .wrap').insertAdjacentHTML('beforeend', ornament(theme, 'festival-accent'));
    const heading = document.querySelector('#main .page-heading, #main .detail-info h1, #main > .section .section-heading');
    if (heading) {
      const mark = document.createElement('span');
      mark.className = 'festival-section-mark';
      mark.dataset.decorationMotion = decor.motion;
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = ornament(theme);
      heading.before(mark);
    }
  }

  const footer = document.querySelector('.footer');
  footer.insertAdjacentHTML('afterbegin', `<div class="festival-footer-trim wrap" data-decoration-motion="${decor.motion}" aria-hidden="true">
    <span>${ornament(theme)}</span><span>${ornament(theme === 'christmas' ? 'candle' : theme)}</span><span>${ornament(theme)}</span>
  </div>`);
}

function setupFestiveMotion(icon) {
  const decorations = [...document.querySelectorAll('[data-decoration-motion]:not([data-decoration-motion="static"])')];
  if (!decorations.length) return;
  const controls = document.querySelector('.campaign-controls') || document.querySelector('.footer-bottom');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'festival-motion-control';
  controls.append(button);

  const preferenceKey = 'am-fresh-festive-motion-paused';
  let paused = false;
  try { paused = sessionStorage.getItem(preferenceKey) === '1'; } catch {}
  function updateMotion() {
    document.body.toggleAttribute('data-festival-paused', paused || document.hidden);
  }
  function updateControl() {
    button.setAttribute('aria-pressed', String(paused));
    button.innerHTML = icon(paused ? 'play' : 'pause') +
      (paused ? ' <span>Resume festive motion</span>' : ' <span>Pause festive motion</span>');
    updateMotion();
  }
  button.addEventListener('click', () => {
    paused = !paused;
    try { sessionStorage.setItem(preferenceKey, paused ? '1' : '0'); } catch {}
    updateControl();
  });
  document.addEventListener('visibilitychange', updateMotion);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry =>
      entry.target.toggleAttribute('data-decoration-offscreen', !entry.isIntersecting)));
    decorations.forEach(decoration => observer.observe(decoration));
  }
  updateControl();
}

const campaignLink = './shop.html?offer=festival';

export function mountStorefrontExtras({ page, campaigns, esc, icon, money, cartLines, orderReference }) {
  const active = campaigns.find(campaign => campaign.theme && campaign.theme !== 'none');
  if (active && Object.hasOwn(motifs, active.theme)) {
    document.body.dataset.storefrontTheme = active.theme;
    mountPageAccents(active.theme, normalizeDecor(active.decor));
  }
  if (page === 'index' && campaigns.length) {
    mountOffers(document.querySelector('#main > .hero'), campaigns, esc, icon);
  }
  setupFestiveMotion(icon);
  mountSupport({ esc, icon, money, cartLines, orderReference });
}

function mountOffers(hero, campaigns, esc, icon) {
  let current = 0;
  const shell = document.createElement('section');
  shell.className = 'hero-carousel wrap';
  shell.setAttribute('aria-label', 'Homepage banners');
  shell.setAttribute('aria-roledescription', 'carousel');
  shell.innerHTML = `<div class="hero-slides">${campaigns.map((campaign, index) => {
    const { theme, offer } = campaign;
    const decor = normalizeDecor(campaign.decor);
    const festive = theme !== 'none' && Object.hasOwn(motifs, theme);
    const hasGarland = festive && decor.banner;
    const hasRangoli = festive && decor.rangoli;
    const art = bannerImage(theme, campaign.image, campaign.customImage);
    const titleStyle = normalizeCopy(campaign.titleStyle, 'serif');
    const descriptionStyle = normalizeCopy(campaign.descriptionStyle, 'sans');
    return `<section class="hero festival-hero" data-festival-slide="${esc(theme)}" data-banner role="group" aria-roledescription="slide" aria-label="${esc(campaign.label)}" ${hasGarland ? 'data-has-garland' : ''} ${hasRangoli ? 'data-has-rangoli' : ''} ${index ? 'hidden' : ''}>
      ${hasGarland ? garland(theme, decor.motion) : ''}
      ${hasRangoli ? backgroundRangoli(decor.motion, index) : ''}
      <div class="hero-copy">
        <span class="campaign-kicker">${esc(campaign.label)}${campaign.isDemo ? '<span>Demo offer</span>' : ''}</span>
        <h1 data-copy-font="${titleStyle.font}" data-copy-color="${titleStyle.color}">${copyMarkup(campaign.titleRuns, campaign.title, esc)}</h1>
        <p data-copy-font="${descriptionStyle.font}" data-copy-color="${descriptionStyle.color}">${copyMarkup(campaign.descriptionRuns, campaign.description, esc)}</p>
        <div class="hero-actions">
          <a class="button primary" href="${offer?.percent ? campaignLink : campaign.id === 'fruit-picks' ? './shop.html?category=fruits' : './shop.html'}">${offer?.percent ? 'Shop the offer' : campaign.id === 'fruit-picks' ? 'Shop fruits' : 'Shop the mandi'} ${icon('basket')}</a>
          ${offer?.percent ? `<button type="button" class="campaign-terms" data-offer-details="${index}">Offer details</button>` : ''}
        </div>
      </div>
      <div class="festival-visual">
        <img src="${esc(art.src)}" alt="${esc(art.alt)}" width="${art.width}" height="${art.height}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
      </div>
    </section>`;
  }).join('')}</div>
  <div class="campaign-controls" role="group" aria-label="Choose a homepage banner">
    ${[...campaigns.map(campaign => campaign.label), 'Everyday mandi'].map((label, index) =>
      `<button type="button" data-offer-slide="${index}" aria-pressed="${index === 0}">${esc(label)}</button>`).join('')}
  </div>
  <span class="sr-only" data-campaign-announcer aria-live="polite"></span>`;
  hero.before(shell);
  hero.classList.remove('wrap');
  hero.setAttribute('data-banner', '');
  hero.setAttribute('aria-label', 'Everyday mandi');
  hero.setAttribute('aria-roledescription', 'slide');
  hero.hidden = true;
  shell.querySelector('.hero-slides').append(hero);

  const panels = [...shell.querySelectorAll('[data-banner]')];
  const controls = [...shell.querySelectorAll('[data-offer-slide]')];
  const dialog = document.createElement('dialog');
  dialog.className = 'campaign-dialog';
  dialog.setAttribute('aria-labelledby', 'campaign-dialog-heading');
  dialog.innerHTML = `<form method="dialog" class="dialog-heading">
    <h2 id="campaign-dialog-heading"></h2>
    <button class="icon-button" autofocus aria-label="Close offer">${icon('close')}</button>
  </form><p data-campaign-terms></p><a class="button primary" href="${campaignLink}">Shop the offer</a>`;
  document.body.append(dialog);

  function showDetails(index) {
    const { offer, label } = campaigns[index];
    const eligible = offer.productIds.length ? 'selected produce packs' : 'all produce packs';
    dialog.querySelector('h2').textContent = label;
    dialog.querySelector('[data-campaign-terms]').textContent =
      `${offer.percent}% off ${eligible}. The demo discount is applied automatically. Free sample delivery starts at ₹499 after discounts.`;
    if (!dialog.open) dialog.showModal();
  }

  shell.addEventListener('click', event => {
    const button = event.target.closest('[data-offer-slide], [data-offer-details]');
    if (!button) return;
    if (button.hasAttribute('data-offer-details')) {
      showDetails(Number(button.dataset.offerDetails));
      return;
    }
    const next = Number(button.dataset.offerSlide);
    if (current === next) return;
    panels[current].hidden = true;
    controls[current].setAttribute('aria-pressed', 'false');
    current = next;
    panels[current].hidden = false;
    controls[current].setAttribute('aria-pressed', 'true');
    shell.querySelector('[data-campaign-announcer]').textContent = button.textContent;
  });

  const popupIndex = campaigns.findIndex(campaign => campaign.autoPopup && campaign.offer?.percent > 0);
  if (popupIndex >= 0) {
    const { id, revision } = campaigns[popupIndex];
    const key = `am-fresh-campaign:${id}:${revision}`;
    window.setTimeout(() => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, 'shown');
      } catch {
        return;
      }
      showDetails(popupIndex);
    }, 4500);
  }
}

const contactTopics = [
  { id: 'order', label: 'Place an order', icon: 'basket' },
  { id: 'issue', label: 'Order or delivery issue', icon: 'box' },
  { id: 'question', label: 'General enquiry', icon: 'help' }
];
const chatIcon = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
  <path d="M20.6 11.8a8.4 8.4 0 0 1-12.3 7.5L4 20.5l1.2-4A8.4 8.4 0 1 1 20.6 11.8Z"/>
  <path d="M9.2 8.4c-.8-.8-1.8.2-1.7 1.3.3 2.4 3 5.2 5.6 5.8 1.1.3 2.3-.9 1.5-1.6l-1.6-1-1 .7c-1.1-.5-2-1.4-2.5-2.5l.7-.9-1-1.8Z"/>
</svg>`;

function mountSupport({ esc, icon, money, cartLines, orderReference }) {
  const { whatsappNumber, hoursLabel } = storefrontSettings.support;
  const hasWhatsApp = /^[1-9]\d{7,14}$/.test(whatsappNumber);
  document.body.insertAdjacentHTML('beforeend', `<button type="button" class="support-launcher" aria-haspopup="dialog" aria-controls="support-dialog">
    ${chatIcon}<span>Need help?</span>
  </button>
  <dialog class="support-dialog" id="support-dialog" aria-labelledby="support-heading">
    <form class="dialog-heading" method="dialog">
      <h2 id="support-heading">Aamchi Mandi help</h2>
      <button class="icon-button" autofocus aria-label="Close enquiry">${icon('close')}</button>
    </form>
    <p>${hasWhatsApp ? 'Choose a topic and continue on WhatsApp.' : 'Choose a topic to prepare a message. WhatsApp is unavailable in this preview.'}</p>
    ${hoursLabel ? `<p class="support-hours">${icon('clock')} ${esc(hoursLabel)}</p>` : ''}
    <div class="support-topics" role="group" aria-label="Enquiry topic">
      ${contactTopics.map(topic => `<button type="button" data-support-topic="${topic.id}" aria-pressed="false">${icon(topic.icon)} ${topic.label}</button>`).join('')}
    </div>
    <div class="support-message" hidden>
      <label for="support-draft">Message draft</label>
      <textarea id="support-draft" rows="4" readonly></textarea>
      <div class="support-actions">
        ${hasWhatsApp ? '<a class="button primary" data-support-whatsapp target="_blank" rel="noopener noreferrer">Open WhatsApp</a>' : '<button type="button" class="button primary" data-support-copy>Copy message</button>'}
        <a class="campaign-terms" data-support-guide></a>
      </div>
      <p class="support-feedback" role="status"></p>
    </div>
  </dialog>`);

  const launcher = document.querySelector('.support-launcher');
  const dialog = document.querySelector('#support-dialog');
  const output = dialog.querySelector('.support-message');
  const draft = dialog.querySelector('#support-draft');
  const guide = dialog.querySelector('[data-support-guide]');
  const feedback = dialog.querySelector('.support-feedback');
  const topicButtons = [...dialog.querySelectorAll('[data-support-topic]')];

  launcher.addEventListener('click', () => {
    output.hidden = true;
    feedback.textContent = '';
    topicButtons.forEach(button => button.setAttribute('aria-pressed', 'false'));
    if (!dialog.open) dialog.showModal();
  });

  topicButtons.forEach(button => button.addEventListener('click', () => {
    const topic = button.dataset.supportTopic;
    const greeting = 'Hi Aamchi Mandi!';
    let message = `${greeting} I have an enquiry about fresh produce or delivery.`;
    let guideText = 'Help & FAQs';
    let guideHref = './help.html';

    if (topic === 'order') {
      const lines = cartLines();
      message = `${greeting} I’d like to place an order.`;
      if (lines.length) {
        const listing = lines.map(line => `• ${line.qty} × ${line.weight} ${line.name}`);
        message += `\n\nMy tokri:\n${listing.join('\n')}\n\n${hasWhatsApp ? 'Please confirm the current prices and total.' : `Sample subtotal: ${money(lines.reduce((total, line) => total + line.amount, 0))}`}`;
      }
      guideText = lines.length ? 'View my tokri' : 'Browse the mandi';
      guideHref = lines.length ? './cart.html' : './shop.html';
    } else if (topic === 'issue') {
      const reference = orderReference();
      message = `${greeting} I need help with an order.${reference ? ` Order reference: ${reference}.` : ''}`;
      guideText = reference ? 'Track this order' : 'View my orders';
      guideHref = reference ? './track.html?id=' + encodeURIComponent(reference) : './orders.html';
    }

    topicButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    draft.value = message;
    guide.textContent = guideText;
    guide.href = guideHref;
    feedback.textContent = '';
    if (hasWhatsApp) dialog.querySelector('[data-support-whatsapp]').href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    output.hidden = false;
  }));

  dialog.querySelector('[data-support-copy]')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      feedback.textContent = 'Message copied.';
    } catch {
      draft.focus();
      draft.select();
      feedback.textContent = 'Message selected. Use your device’s Copy command.';
    }
  });
}
