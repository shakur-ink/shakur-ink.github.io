import { ARTISTS, FAQ, PRIVATE, SHOP, STORE } from './config.js';

export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

export const bookingConfigured = (number = SHOP.whatsapp) => /^[1-9]\d{7,14}$/.test(number) && number !== '254700000000';
export const bookingNumber = (id) => id === 'any' ? SHOP.whatsapp : ARTISTS.find((a) => a.id === id)?.whatsapp || '';
export const storeNumber = () => bookingNumber(STORE.ownerId);
export const privateArtists = () => PRIVATE.artists.map((id) => ARTISTS.find((a) => a.id === id)).filter(Boolean);
export const privateNumber = (id) => privateArtists().some((a) => a.id === id) ? bookingNumber(id) : '';
const profileURL = (a) => `https://www.instagram.com/${encodeURIComponent(a.instagram)}/`;
export const waLink = (text = '', number = SHOP.whatsapp) => bookingConfigured(number)
  ? `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`
  : '#contact';

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const invalidDate = (date, today) => Boolean(date) && (!/^\d{4}-\d{2}-\d{2}$/.test(date)
  || !Number.isFinite(new Date(`${date}T12:00`).getTime())
  || localDate(new Date(`${date}T12:00`)) !== date || date < today);
const displayDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('en-KE', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

export function validateBooking(data, today = localDate()) {
  if (!data.name?.trim()) return { field: 'name', message: 'Please enter your name.' };
  if (!data.idea?.trim()) return { field: 'idea', message: 'Please describe your tattoo idea.' };
  if (invalidDate(data.date, today)) return { field: 'date', message: 'Choose today or a future date.' };
  if (!data.adult) return { field: 'adult', message: 'You must be 18 or older to book.' };
  return null;
}

export function bookingMessage(data) {
  const artist = ARTISTS.find((a) => a.id === data.artist);
  return [
    `Hi ${SHOP.name}! I'd like to book a tattoo.`, '',
    `Name: ${data.name.trim()}`, `Artist: ${artist?.name || 'Any artist'}`,
    `Style: ${data.style}`, `Size: ${data.size}`,
    data.placement?.trim() ? `Placement: ${data.placement.trim()}` : null,
    data.date ? `Preferred date: ${displayDate(data.date)}` : null,
    data.first ? 'First tattoo: yes' : null, '',
    `Idea: ${data.idea.trim()}`, '', "(I'll attach reference photos here.)",
  ].filter((line) => line !== null).join('\n');
}

export function validateStoreEnquiry(data, items = []) {
  if (!data.name?.trim()) return { field: 'name', message: 'Please enter your name.' };
  if (!items.length && !data.notes?.trim()) {
    return { field: 'notes', message: 'Add at least one item or describe what you are looking for.' };
  }
  return null;
}

export function storeMessage(data, items = []) {
  const owner = ARTISTS.find((a) => a.id === STORE.ownerId)?.name || SHOP.name;
  const list = items.map((item) => {
    const product = STORE.products.find((p) => p.id === item.id);
    const label = product ? `${product.brand} — ${product.name}` : item.name || item.id;
    return `• ${item.qty}× ${label}${item.variant ? ` (${item.variant})` : ''}`;
  });
  return [
    `Hi ${owner}! I'd like to enquire about studio supplies from ${SHOP.name}:`, '',
    ...(list.length ? list : ['• Custom / unlisted supply request']), '',
    `Name: ${data.name.trim()}`,
    data.studio?.trim() ? `Studio / Artist: ${data.studio.trim()}` : null,
    `Fulfilment: ${data.fulfilment === 'delivery' ? 'Nairobi delivery' : 'Studio pickup (Nairobi)'}`,
    data.notes?.trim() ? `Notes: ${data.notes.trim()}` : null, '',
    '(Please confirm stock & pricing.)',
  ].filter((line) => line !== null).join('\n');
}

export function validatePrivate(data, today = localDate()) {
  if (!privateArtists().some((a) => a.id === data.artist)) return { field: 'artist', message: 'Choose Shakur or Braxy to receive your request.' };
  if (!data.name?.trim()) return { field: 'name', message: 'Please enter your name.' };
  if (invalidDate(data.date, today)) return { field: 'date', message: 'Choose today or a future date.' };
  if (!data.adult) return { field: 'adult', message: 'You must be 18 or older to book.' };
  return null;
}

// `needs` is the list of ticked privacy needs (FormData.getAll('needs')).
export function privateMessage(data, needs = []) {
  const artist = ARTISTS.find((a) => a.id === data.artist);
  const picked = needs.filter((need) => PRIVATE.needs.includes(need));
  return [
    `Hi ${artist?.name || SHOP.name}! I'd like to ask about a private session at ${SHOP.name}.`, '',
    `Name: ${data.name.trim()}`,
    data.date ? `Preferred date: ${displayDate(data.date)}` : null,
    picked.length ? `Privacy needs: ${picked.join(', ')}` : null,
    data.notes?.trim() ? `Notes: ${data.notes.trim()}` : null, '',
    'Could you tell me what privacy arrangements are possible?',
  ].filter((line) => line !== null).join('\n');
}

const bookHref = (a) => esc(waLink(`Hi ${a.name}! I'd like to discuss a tattoo.`, bookingNumber(a.id)));
const storeOwnerName = () => ARTISTS.find((a) => a.id === STORE.ownerId)?.name || SHOP.name;
const productAskHref = (p, variant = p.variants[0]) => esc(waLink(
  `Hi ${storeOwnerName()}! I'd like to ask about stock and pricing for: ${p.brand} — ${p.name}${variant ? ` (${variant})` : ''}.`,
  storeNumber(),
));
const postURL = (a, work) => `https://www.instagram.com/${encodeURIComponent(a.instagram)}/p/${encodeURIComponent(work.post)}/`;
const workTile = (a, work) => `<figure class="work__tile"><a href="${esc(postURL(a, work))}" target="_blank" rel="noopener noreferrer">
  <img src="${esc(work.src)}" alt="${esc(work.alt)}" loading="lazy" decoding="async">
  <span class="sr-only">, Instagram post from ${esc(work.posted)}, opens in a new tab</span>
  <figcaption aria-hidden="true"><span>${esc(work.posted)}</span><i>View post ↗</i></figcaption></a></figure>`;
const workGallery = (a) => a.work.length
  ? `<div class="portfolio-gallery">${a.work.map((work) => workTile(a, work)).join('')}</div>`
  : `<p class="portfolio-empty">New pieces are on <a href="${esc(profileURL(a))}" target="_blank" rel="noopener noreferrer">@${esc(a.instagram)} ↗</a></p>`;
const workPeek = (a) => {
  if (!a.work.length) return '';
  const shown = a.work.slice(0, 3);
  const more = a.work.length - shown.length;
  return `<a class="work-peek" href="#work-${a.id}" data-work-link="${a.id}" aria-label="See ${esc(a.name)}’s work (${a.work.length} pieces)">
    ${shown.map((work) => `<img src="${esc(work.src)}" alt="" loading="lazy" decoding="async">`).join('')}
    <span class="work-peek__more"><b>${more > 0 ? `+${more}` : 'See'}</b>${more > 0 ? 'See all' : 'the work'}</span></a>`;
};
const privateNames = (join = ' or ') => privateArtists().map((a) => esc(a.name)).join(join);
const privateHref = (a) => esc(waLink(`Hi ${a.name}! I'd like to ask about a private session.`, privateNumber(a.id)));
const callLink = (a) => bookingConfigured(a.whatsapp)
  ? `<a href="tel:+${esc(a.whatsapp)}">Call +${esc(a.whatsapp.replace(/^254(\d{3})(\d{3})(\d{3})$/, '254 $1 $2 $3'))}</a>` : '';

export function renderContent() {
  const words = ['Fine line', 'Realism', 'Blackwork', 'Cover-ups', 'Custom flash', 'Portraits', 'Lettering', 'Nairobi'];
  const row = words.map((w) => `<span>${w}</span><i>✦</i>`).join('');
  const absolute = (path) => SHOP.url ? new URL(path, SHOP.url).href : path;
  const { building, street, suite } = SHOP.address;
  const pin = encodeURIComponent(`${SHOP.geo.latitude},${SHOP.geo.longitude}`);
  const streetAddress = `${building}, ${street}, ${suite}`;
  const schema = {
    '@context': 'https://schema.org', '@type': 'TattooParlor', name: SHOP.name,
    description: 'A tattoo studio in Nairobi. Meet four artists and enquire about a custom piece.',
    image: absolute('/media/og.jpg'), areaServed: SHOP.city,
    address: { '@type': 'PostalAddress', streetAddress, addressLocality: SHOP.city, addressCountry: 'KE' },
    geo: { '@type': 'GeoCoordinates', ...SHOP.geo }, hasMap: SHOP.maps,
    ...(SHOP.url ? { url: SHOP.url } : {}),
    ...(bookingConfigured() ? { telephone: `+${SHOP.whatsapp}` } : {}),
    ...(SHOP.openingHours.length ? { openingHours: SHOP.openingHours } : {}),
    ...(SHOP.instagram ? { sameAs: [SHOP.instagram] } : {}),
  };
  return {
    head: `<meta property="og:image" content="${esc(absolute('/media/og.jpg'))}">
      <meta property="og:type" content="website">
      <meta property="og:locale" content="en_KE">
      <meta name="twitter:card" content="summary_large_image">
      <meta name="twitter:image" content="${esc(absolute('/media/og.jpg'))}">
      ${SHOP.url ? `<link rel="canonical" href="${esc(SHOP.url)}"><meta property="og:url" content="${esc(SHOP.url)}">` : ''}
      <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`,
    stations: ARTISTS.map((a, i) => `<section class="chapter chapter--station" id="station-${a.id}" data-shot="station" data-index="${i}" aria-labelledby="name-${a.id}">
      <article class="panel panel--station">
        <div class="station__num" aria-hidden="true">${a.station}</div>
        <p class="kicker">Station ${a.station} · ${esc(a.style)}</p>
        <h2 class="station__name" id="name-${a.id}">${esc(a.name)}</h2>
        <ul class="tags">${a.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <p class="station__bio">${esc(a.bio)}</p>
        ${workPeek(a)}
        <p class="station__contacts"><a href="${esc(profileURL(a))}" target="_blank" rel="noopener noreferrer">@${esc(a.instagram)} ↗</a>${callLink(a)}</p>
        <div class="panel__cta">
          <a class="btn btn--gold" href="${bookHref(a)}" data-book="${a.id}">Book with ${esc(a.name)}</a>
          <a class="btn btn--ghost" href="${i < ARTISTS.length - 1 ? `#station-${ARTISTS[i + 1].id}` : '#explore'}">${i < ARTISTS.length - 1 ? 'Next station' : 'Look around'} →</a>
        </div>
      </article>
    </section>`).join(''),
    rail: `${ARTISTS.map((a) => `<li><a href="#station-${a.id}" data-rail="${a.id}"><span>${a.station}</span><em>${esc(a.name)}</em></a></li>`).join('')}<li><a href="#private-stop" data-rail-private><span>05</span><em>Private</em></a></li><li><a href="#store-stop" data-rail-store><span>06</span><em>Supplies</em></a></li>`,
    hotspots: `${ARTISTS.map((a) => `<button type="button" class="hotspot" data-hot="${a.id}" tabindex="-1" aria-hidden="true" aria-label="Book with ${esc(a.name)}, station ${a.station}"><i></i><span><b>${esc(a.name)}</b><small>${esc(a.style)}</small></span></button>`).join('')}<button type="button" class="hotspot hotspot--private" data-private-hot tabindex="-1" aria-hidden="true" aria-label="Request a private session with ${privateNames()}"><i></i><span><b>Private suite</b><small>Request · ${privateNames(' &amp; ')}</small></span></button><button type="button" class="hotspot hotspot--store" data-store-hot tabindex="-1" aria-hidden="true" aria-label="Browse Studio Supplies cabinet"><i></i><span><b>Supplies</b><small>Inks · Needles · Piercing</small></span></button>`,
    chips: [{ name: 'Chandelier', lon: 166, lat: 40 }, { name: 'Lounge', lon: 100, lat: -4 },
      ...ARTISTS.map((a) => ({ name: a.name, ...a.hot })), { name: 'Private suite', ...PRIVATE.hot }, { name: 'Supplies', ...STORE.hot }].map((c) =>
      `<button type="button" class="look-chip" data-look data-lon="${c.lon}" data-lat="${c.lat}">${esc(c.name)}</button>`).join(''),
    privateStop: `<section class="chapter chapter--private" id="private-stop" data-shot="private" aria-labelledby="name-private">
      <article class="panel panel--station panel--private">
        <div class="station__num" aria-hidden="true">05</div>
        <p class="kicker">Private suite · ${privateNames(' &amp; ')}</p>
        <h2 class="station__name" id="name-private">Behind the curtain</h2>
        <ul class="tags"><li>By request</li><li>One-to-one</li><li>Curtain drawn</li></ul>
        <p class="station__bio">Some pieces deserve a quieter room. ${privateNames(' and ')} can draw the curtain around their stations for intimate placements, cover-ups and sessions you’d rather keep low-key. Ask your artist about privacy arrangements when you enquire.</p>
        <p class="station__contacts">${privateArtists().map((a) => `<a href="${privateHref(a)}" target="_blank" rel="noopener noreferrer">Ask ${esc(a.name)} privately ↗</a>`).join('')}</p>
        <div class="panel__cta">
          <a class="btn btn--gold" href="${privateHref(privateArtists()[0])}" data-private-open>Request a private session</a>
          <button type="button" class="btn btn--ghost curtain-peek" data-curtain-peek aria-pressed="false" hidden>Peek inside</button>
        </div>
      </article>
    </section>`,
    privateArtists: privateArtists().map((a, i) => `<label class="pill"><input type="radio" name="artist" value="${a.id}" ${i === 0 ? 'checked' : ''}><span><b>${esc(a.name)}</b><small>Station ${a.station} · ${esc(a.style)}</small></span></label>`).join(''),
    privateNeeds: PRIVATE.needs.map((need) => `<label class="need-chip"><input type="checkbox" name="needs" value="${esc(need)}"><span>${esc(need)}</span></label>`).join(''),
    privateWa: esc(waLink(`Hi ${privateArtists()[0]?.name || SHOP.name}! I'd like to ask about a private session.`, privateNumber(privateArtists()[0]?.id))),
    storeStop: `<section class="chapter chapter--store" id="store-stop" data-shot="store" aria-labelledby="name-store">
      <article class="panel panel--station panel--store">
        <div class="station__num" aria-hidden="true">06</div>
        <p class="kicker">The supply cabinet · Direct from ${esc(storeOwnerName())}</p>
        <h2 class="station__name" id="name-store">Supplies</h2>
        <ul class="tags"><li>Pro inks</li><li>Cartridges</li><li>Disposable tips</li><li>Piercing</li></ul>
        <p class="station__bio">Right next to Braxy’s station, ${esc(storeOwnerName())} stocks authentic tattoo inks, cartridges, tips and piercing jewellery for studio pickup or Nairobi delivery.</p>
        <a class="work-peek" href="#store" aria-label="Browse Studio Supplies (${STORE.products.length} categories)">
          ${STORE.products.slice(0, 3).map((p) => `<img src="${esc(p.src)}" alt="" loading="lazy" decoding="async">`).join('')}
          <span class="work-peek__more"><b>+${STORE.products.length - 3}</b>Browse all</span>
        </a>
        <div class="panel__cta">
          <a class="btn btn--gold" href="#store">Browse supplies</a>
          <a class="btn btn--ghost" href="#explore">Look around →</a>
        </div>
      </article>
    </section>`,
    storeFilters: STORE.categories.map((c, i) => `<button type="button" class="store-filter" data-store-filter="${esc(c.id)}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(c.label)}</button>`).join(''),
    storeCards: `${STORE.products.map((p) => `<article class="product-card" data-product="${esc(p.id)}" data-category="${esc(p.category)}">
      <div class="product-card__media">
        <img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy" decoding="async" />
        <span class="product-card__pack">${esc(p.pack)}</span>
      </div>
      <div class="product-card__body">
        <p class="product-card__brand">${esc(p.brand)}</p>
        <h3>${esc(p.name)}</h3>
        <p class="product-card__desc">${esc(p.summary)}</p>
        <div class="product-card__variants" role="group" aria-label="Options for ${esc(p.name)}">
          ${p.variants.map((v, i) => `<button type="button" class="variant-chip" data-variant="${esc(v)}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(v)}</button>`).join('')}
        </div>
        <div class="product-card__foot">
          <button type="button" class="btn btn--gold product-card__add" data-add-product="${esc(p.id)}">+ Add to list</button>
          <a class="product-card__ask" data-ask-product="${esc(p.id)}" href="${productAskHref(p)}" target="_blank" rel="noopener noreferrer">Ask ${esc(storeOwnerName())} ↗</a>
        </div>
      </div>
    </article>`).join('')}<article class="product-card product-card--custom" data-category="all">
      <div class="product-card__body">
        <p class="kicker">More stock in studio</p>
        <h3>Looking for something else?</h3>
        <p class="product-card__desc">Need a specific needle configuration, machine, power supply, stencil paper, aftercare or bulk artist pricing? Send ${esc(storeOwnerName())} your restock list directly.</p>
        <div class="product-card__foot">
          <button type="button" class="btn btn--ghost" data-open-store-bag>Request custom stock</button>
          <a class="product-card__ask" href="${esc(waLink(`Hi ${storeOwnerName()}! I'd like to ask about tattoo supplies and bulk pricing.`, storeNumber()))}" target="_blank" rel="noopener noreferrer">WhatsApp ${esc(storeOwnerName())} ↗</a>
        </div>
      </div>
    </article>`,
    storeWa: esc(waLink(`Hi ${storeOwnerName()}! I'd like to enquire about studio supplies.`, storeNumber())),
    marquee: row + row,
    workTabs: ARTISTS.map((a) => `<button type="button" class="work-tab" id="work-tab-${a.id}" data-work-tab="${a.id}" aria-controls="work-${a.id}">
      <span>${a.station}</span><b>${esc(a.name)}</b><small>${esc(a.style)}</small></button>`).join(''),
    portfolios: ARTISTS.map((a) => `<article class="work-panel" id="work-${a.id}" aria-labelledby="work-title-${a.id}">
      <header class="work-panel__head">
        <div><p class="kicker">Station ${a.station} · ${esc(a.style)}</p><h3 id="work-title-${a.id}">${esc(a.name)}</h3></div>
        <p class="work-panel__links"><a href="${esc(profileURL(a))}" target="_blank" rel="noopener noreferrer">@${esc(a.instagram)} ↗</a>
          <a class="btn btn--gold" href="${bookHref(a)}" data-book="${a.id}">Book with ${esc(a.name)}</a></p>
      </header>
      ${workGallery(a)}
    </article>`).join(''),
    faq: FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''),
    location: `<div class="location__info">
        <p class="kicker">Visit the studio</p>
        <h2 id="locationTitle">${esc(building)}</h2>
        <address>${esc(street)}, ${esc(SHOP.city)}<br><strong>${esc(suite)}</strong></address>
        <a class="btn btn--gold" href="https://www.google.com/maps/dir/?api=1&amp;destination=${pin}" target="_blank" rel="noopener noreferrer">Get directions ↗</a>
      </div>
      <iframe class="location__map" title="Studio location at ${esc(building)}, ${esc(street)}, ${esc(SHOP.city)}" loading="lazy"
        src="https://www.google.com/maps?q=${pin}&amp;z=17&amp;output=embed"></iframe>`,
    footer: `<div class="footer__brand">${esc(SHOP.name)}</div>
      <div class="footer__grid">
        <div><h3>Studio</h3><p>${esc(building)}<br>${esc(street)}, ${esc(SHOP.city)}<br>${esc(suite)}<br><a href="${esc(SHOP.maps)}" target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a></p></div>
        <div><h3>Hours</h3><p>${esc(SHOP.hours).replace(/\n/g, '<br>')}</p></div>
        <div id="contact"><h3>Message an artist</h3><p>${ARTISTS.map((a) => `<a href="${bookHref(a)}" data-book="${a.id}">${esc(a.name)} · WhatsApp</a>`).join('<br>')}<br><a href="#private-stop">Private sessions · ${privateNames(' &amp; ')}</a><br><a href="#store">Studio supplies · Ask ${esc(storeOwnerName())}</a>${bookingConfigured() ? `<br><a href="${esc(waLink())}" target="_blank" rel="noopener noreferrer">Studio WhatsApp ↗</a>` : ''}${SHOP.instagram ? `<br><a href="${esc(SHOP.instagram)}" target="_blank" rel="noopener noreferrer">Studio Instagram ↗</a>` : ''}</p></div>
        <div><h3>Before you book</h3><p>18+ only. Valid ID required. An enquiry is not a confirmed appointment.</p></div>
      </div><p class="footer__small">© ${new Date().getFullYear()} ${esc(SHOP.name)}, ${esc(SHOP.city)}.</p>`,
    artistPick: [...ARTISTS.map((a) => ({ id: a.id, label: a.name, sub: a.style })),
      ...(bookingConfigured() ? [{ id: 'any', label: 'Any artist', sub: 'Help me choose' }] : [])].map((o) =>
      `<label class="pill"><input type="radio" name="artist" value="${o.id}" ${o.id === 'any' ? 'checked' : ''}><span><b>${esc(o.label)}</b><small>${esc(o.sub)}</small></span></label>`).join(''),
    wa: esc(waLink()),
  };
}
