#!/usr/bin/env node
/**
 * Walakulu Prints — static site builder.
 *
 * Reads site.json (the single source of truth) and writes:
 *   index.html, sitemap.xml, robots.txt, site.webmanifest
 *
 * Usage:  node build.js        (no dependencies needed, Node 16+)
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const B = S.business, C = S.contact, P = S.pricing;

const esc = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const url = (p = '') => S.siteUrl.replace(/\/$/, '') + '/' + p.replace(/^\//, '');
const today = new Date().toISOString().slice(0, 10);

const waLink = (msg = C.whatsappMessage) =>
  `${C.whatsapp}${C.whatsapp.includes('?') ? '&' : '?'}text=${encodeURIComponent(msg)}`;
const orderLink = waLink(C.orderMessage || C.whatsappMessage);
const fullAddress = `${B.street}, ${B.area}, ${B.city}`;
const mapEmbed = `https://maps.google.com/maps?q=${encodeURIComponent(B.mapEmbedQuery)}&z=16&output=embed`;
const price = (id) => P.items.find((i) => i.id === id);
const fmt = (n) => `${P.currency} ${n}`;
const priceRange = `${fmt(Math.min(...P.items.map((i) => i.price)))} – ${fmt(Math.max(...P.items.map((i) => i.price)))}`;

/* ---------- Structured data (schema.org JSON-LD) ---------- */
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['LocalBusiness', 'Store'],
      '@id': url('#business'),
      name: B.name,
      description: S.seo.description,
      url: url(),
      logo: url('assets/logo-square.png'),
      image: [url('assets/og-image.jpg'), url('assets/logo-square.png')],
      telephone: C.phoneIntl,
      priceRange,
      currenciesAccepted: P.currency,
      paymentAccepted: 'Bank transfer',
      address: {
        '@type': 'PostalAddress',
        streetAddress: `${B.street}, ${B.area}`,
        addressLocality: B.city,
        addressRegion: B.region,
        postalCode: B.postalCode,
        addressCountry: B.country,
      },
      hasMap: B.mapUrl,
      sameAs: [B.mapUrl, ...(S.seo.sameAs || [])],
      ...(S.seo.geo ? { geo: { '@type': 'GeoCoordinates', latitude: S.seo.geo.latitude, longitude: S.seo.geo.longitude } } : {}),
      areaServed: S.seo.areaServed.map((n) => ({ '@type': 'Place', name: n })),
      openingHoursSpecification: [{
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '00:00',
        closes: '23:59',
      }],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: C.phoneIntl,
        contactType: 'customer service',
        availableLanguage: ['English', 'Sinhala'],
        hoursAvailable: { '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '23:59' },
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Printing services',
        itemListElement: P.items.map((i) => ({
          '@type': 'Offer',
          itemOffered: { '@type': 'Service', name: `${i.name} ${i.size} printing`, description: i.description },
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: i.price,
            priceCurrency: P.currency,
            unitText: i.unit,
          },
        })),
      },
    },
    {
      '@type': 'WebSite',
      '@id': url('#website'),
      url: url(),
      name: B.name,
      inLanguage: S.language,
      publisher: { '@id': url('#business') },
    },
    {
      '@type': 'FAQPage',
      '@id': url('#faq'),
      mainEntity: S.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ],
};

/* ---------- Icons (inline SVG, no requests) ---------- */
const icon = {
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.24 8.24 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.28Z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 6v6l4 2"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>',
  paper: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M14 2v6h6M8 13h8M8 17h8"/></svg>',
  printer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6 14h12v8H6z"/></svg>',
  store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/></svg>',
  bike: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18.5" cy="17.5" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 6h2l3 11.5M5.5 17.5 9 10h7l-4 7.5h-6.5M12 6h3"/></svg>',
  truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M1 4h14v12H1zM15 9h4l4 4v3h-8z"/><circle cx="5.5" cy="18.5" r="2.5" fill="#fff" stroke="currentColor" stroke-width="2"/><circle cx="18.5" cy="18.5" r="2.5" fill="#fff" stroke="currentColor" stroke-width="2"/></svg>',
  fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg>',
};
const deliveryIcons = [icon.store, icon.bike, icon.truck];

/* ---------- Page ---------- */
const bw = price('bw'), col = price('color');

const html = `<!DOCTYPE html>
<html lang="${esc(S.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(S.seo.title)}</title>
<meta name="description" content="${esc(S.seo.description)}">
<meta name="keywords" content="${esc(S.seo.keywords)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(url())}">
<meta name="theme-color" content="#FFDE59">
<meta name="geo.region" content="LK-11">
<meta name="geo.placename" content="${esc(B.city)}">

<meta property="og:type" content="website">
<meta property="og:locale" content="en_LK">
<meta property="og:site_name" content="${esc(B.name)}">
<meta property="og:title" content="${esc(S.seo.title)}">
<meta property="og:description" content="${esc(S.seo.description)}">
<meta property="og:url" content="${esc(url())}">
<meta property="og:image" content="${esc(url('assets/og-image.jpg'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(B.name)} logo">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(S.seo.title)}">
<meta name="twitter:description" content="${esc(S.seo.description)}">
<meta name="twitter:image" content="${esc(url('assets/og-image.jpg'))}">

<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/icon-32.png">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="manifest" href="site.webmanifest">

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap">
<link rel="stylesheet" href="assets/styles.css">

<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="#top" aria-label="${esc(B.name)} home">
      <img src="assets/logo-horizontal.png" alt="${esc(B.name)} logo" width="320" height="128">
    </a>
    <nav aria-label="Main">
      <ul>
        <li><a href="#prices">Prices</a></li>
        <li><a href="#how-it-works">How it works</a></li>
        <li><a href="#delivery">Delivery</a></li>
        <li><a href="#location">Location</a></li>
        <li><a href="#faq">FAQ</a></li>
      </ul>
    </nav>
    <a class="btn btn-dark btn-sm" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>WhatsApp us</span></a>
  </div>
</header>

<main id="main">
  <!-- HERO -->
  <section class="hero" id="top">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow"><span class="live-dot" aria-hidden="true"></span> Open now · ${esc(S.availability.headline)}</p>
        <h1>24/7 printing in ${esc(B.area)}, <span class="mark">${esc(B.city)}</span>, delivered your way.</h1>
        <p class="lede">WhatsApp your documents, pay by bank transfer and pick up in ${esc(B.area)} — or get them delivered anywhere in ${esc(B.countryName)}. ${esc(S.availability.emergency)}</p>
        <div class="cta-row">
          <a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>Send documents on WhatsApp</span></a>
          <a class="btn btn-line btn-lg" href="tel:${esc(C.phoneIntl)}" data-tel>${icon.phone}<span data-bind="contact.phoneDisplay">${esc(C.phoneDisplay)}</span></a>
        </div>
        <ul class="hero-facts">
          <li>${icon.paper}<span>${esc(S.quality.paper)} A4 paper</span></li>
          <li>${icon.printer}<span>${esc(S.quality.printer)}</span></li>
          <li>${icon.bolt}<span>No rush fee</span></li>
        </ul>
      </div>

      <div class="hero-art" aria-hidden="true">
        <div class="printer">
          <div class="printer-slot"></div>
          <div class="receipt">
            <p class="r-title">${esc(B.name).toUpperCase()}</p>
            <p class="r-sub">PRICE LIST · A4</p>
            <div class="r-line"><span>B/W ${esc(bw.unit)}</span><b>${esc(fmt(bw.price))}</b></div>
            <div class="r-line"><span>Colour ${esc(col.unit)}</span><b>${esc(fmt(col.price))}</b></div>
            <div class="r-line"><span>Emergency fee</span><b>${esc(fmt(0))}</b></div>
            <div class="r-rule"></div>
            <div class="r-line"><span>Open</span><b>24 × 7 × 365</b></div>
            <p class="r-thanks">THANK YOU · COME AGAIN</p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- TICKER -->
  <div class="ticker" aria-hidden="true">
    <div class="ticker-track">
      ${Array(2).fill(`<span>Open 365 days</span><span>24 × 7</span><span>Emergency prints · no extra fee</span><span>B/W ${esc(fmt(bw.price))} / side</span><span>Colour ${esc(fmt(col.price))} / side</span><span>${esc(S.quality.paper)} paper</span><span>Island-wide delivery</span>`).join('')}
    </div>
  </div>

  <!-- PRICES -->
  <section class="section" id="prices" aria-labelledby="prices-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Prices</p>
        <h2 id="prices-h">A4 printing prices in ${esc(B.city)}</h2>
        <p>${esc(P.note)} Same price at 3 pm or 3 am.</p>
      </div>
      <div class="price-grid">
        ${P.items.map((i) => `
        <article class="price-card price-${esc(i.id)}">
          <div class="swatch" aria-hidden="true"></div>
          <h3>${esc(i.name)} <span>${esc(i.size)}</span></h3>
          <p class="amount"><small>${esc(P.currency)}</small> <strong data-bind="price.${esc(i.id)}">${esc(i.price)}</strong> <em>${esc(i.unit)}</em></p>
          <p>${esc(i.description)}</p>
        </article>`).join('')}

        <form class="calc" id="calc" aria-labelledby="calc-h" onsubmit="return false">
          <h3 id="calc-h">Quick estimate</h3>
          <div class="calc-row">
            <label for="c-bw">B/W sides</label>
            <div class="stepper"><button type="button" data-step="c-bw:-1" aria-label="Fewer B/W sides">−</button><input id="c-bw" type="number" inputmode="numeric" min="0" value="20"><button type="button" data-step="c-bw:1" aria-label="More B/W sides">+</button></div>
          </div>
          <div class="calc-row">
            <label for="c-col">Colour sides</label>
            <div class="stepper"><button type="button" data-step="c-col:-1" aria-label="Fewer colour sides">−</button><input id="c-col" type="number" inputmode="numeric" min="0" value="0"><button type="button" data-step="c-col:1" aria-label="More colour sides">+</button></div>
          </div>
          <div class="calc-row">
            <label for="c-copies">Copies</label>
            <div class="stepper"><button type="button" data-step="c-copies:-1" aria-label="Fewer copies">−</button><input id="c-copies" type="number" inputmode="numeric" min="1" value="1"><button type="button" data-step="c-copies:1" aria-label="More copies">+</button></div>
          </div>
          <p class="calc-total"><span>Estimated total</span><output id="c-total" for="c-bw c-col c-copies">${esc(P.currency)} ${20 * bw.price}</output></p>
          <a class="btn btn-dark" id="c-send" href="${esc(waLink())}" target="_blank" rel="noopener">${icon.wa}<span>Send this order on WhatsApp</span></a>
          <p class="fine">Estimate only — we confirm the final bill on WhatsApp.</p>
        </form>
      </div>
    </div>
  </section>

  <!-- HOW IT WORKS -->
  <section class="section alt" id="how-it-works" aria-labelledby="how-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">How to start</p>
        <h2 id="how-h">Print in ${S.steps.length} easy steps</h2>
        <p>No account, no upload portal. Everything happens on WhatsApp.</p>
      </div>
      <ol class="steps">
        ${S.steps.map((s, n) => `
        <li class="step">
          <span class="step-no" aria-hidden="true">${String(n + 1).padStart(2, '0')}</span>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.text)}</p>
        </li>`).join('')}
      </ol>
      <div class="center"><a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>Start step 1 now</span></a></div>
    </div>
  </section>

  <!-- DELIVERY -->
  <section class="section" id="delivery" aria-labelledby="delivery-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Delivery options</p>
        <h2 id="delivery-h">Pick up, or we send it to you</h2>
        <p>From ${esc(B.area)}, ${esc(B.city)} to anywhere in ${esc(B.countryName)}.</p>
      </div>
      <div class="cards-3">
        ${S.delivery.map((d, n) => `
        <article class="card">
          <div class="card-icon">${deliveryIcons[n] || icon.truck}</div>
          <span class="badge">${esc(d.badge)}</span>
          <h3>${esc(d.name)}</h3>
          <p>${esc(d.text)}</p>
        </article>`).join('')}
      </div>
    </div>
  </section>

  <!-- QUALITY + AVAILABILITY -->
  <section class="section dark" id="quality" aria-labelledby="quality-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Why ${esc(B.name)}</p>
        <h2 id="quality-h">Quality prints, whenever you need them</h2>
      </div>
      <div class="cards-3">
        <article class="card">
          <div class="card-icon">${icon.clock}</div>
          <h3>${esc(S.availability.headline)}</h3>
          <p>${esc(S.availability.detail)}</p>
        </article>
        <article class="card">
          <div class="card-icon">${icon.bolt}</div>
          <h3>Emergency prints welcome</h3>
          <p>Deadline tonight? Exam tomorrow morning? Send it now — ${esc(S.availability.emergency.charAt(0).toLowerCase() + S.availability.emergency.slice(1))}</p>
        </article>
        <article class="card">
          <div class="card-icon">${icon.printer}</div>
          <h3>${esc(S.quality.paper)} paper · ${esc(S.quality.printer)}</h3>
          <p>${esc(S.quality.paperDetail)} ${esc(S.quality.printerDetail)}</p>
        </article>
      </div>
    </div>
  </section>

  <!-- LOCATION -->
  <section class="section" id="location" aria-labelledby="loc-h">
    <div class="wrap loc-grid">
      <div>
        <p class="kicker">Location</p>
        <h2 id="loc-h">Print shop in ${esc(B.area)}, ${esc(B.city)}</h2>
        <address class="nap">
          <strong>${esc(B.name)}</strong><br>
          ${esc(B.street)},<br>${esc(B.area)}, ${esc(B.city)}<br>${esc(B.countryName)}
        </address>
        <ul class="contact-list">
          <li>${icon.phone}<a href="tel:${esc(C.phoneIntl)}" data-tel><span data-bind="contact.phoneDisplay">${esc(C.phoneDisplay)}</span></a></li>
          <li>${icon.wa}<a href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>Chat on WhatsApp</a></li>
          ${C.facebook ? `<li>${icon.fb}<a href="${esc(C.facebook)}" target="_blank" rel="noopener">Facebook: ${esc(C.facebookDisplay || 'our Page')}</a></li>` : ''}
          <li>${icon.clock}<span>Open 24 hours · 7 days · 365 days</span></li>
        </ul>
        <a class="btn btn-dark" href="${esc(B.mapUrl)}" target="_blank" rel="noopener">${icon.pin}<span>Get directions</span></a>
      </div>
      <div class="map">
        <iframe title="Map showing ${esc(B.name)} at ${esc(fullAddress)}" src="${esc(mapEmbed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      </div>
    </div>
  </section>

  <!-- FAQ -->
  <section class="section alt" id="faq" aria-labelledby="faq-h">
    <div class="wrap narrow">
      <div class="section-head">
        <p class="kicker">FAQ</p>
        <h2 id="faq-h">Printing questions, answered</h2>
      </div>
      <div class="faq">
        ${S.faq.map((f, n) => `
        <details${n === 0 ? ' open' : ''}>
          <summary><h3>${esc(f.q)}</h3></summary>
          <p>${esc(f.a)}</p>
        </details>`).join('')}
      </div>
    </div>
  </section>

  <!-- FINAL CTA -->
  <section class="final-cta">
    <div class="wrap">
      <h2>Got something to print? Send it now.</h2>
      <p>We reply around the clock — ${esc(S.availability.headline)}.</p>
      <a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>WhatsApp <span data-bind="contact.phoneDisplay">${esc(C.phoneDisplay)}</span></span></a>
    </div>
  </section>
</main>

<footer class="site-footer">
  <div class="wrap foot-grid">
    <div>
      <img src="assets/logo-horizontal.png" alt="${esc(B.name)}" width="200" height="80" class="foot-logo" loading="lazy">
      <p>${esc(B.tagline)}. B/W and colour A4 printing with pickup and island-wide delivery.</p>
    </div>
    <div>
      <h2 class="foot-h">Visit</h2>
      <p>${esc(B.street)}, ${esc(B.area)},<br>${esc(B.city)}, ${esc(B.countryName)}</p>
    </div>
    <div>
      <h2 class="foot-h">Contact</h2>
      <p><a href="tel:${esc(C.phoneIntl)}" data-tel><span data-bind="contact.phoneDisplay">${esc(C.phoneDisplay)}</span></a><br>
      <a href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>WhatsApp</a>${C.facebook ? `<br>
      <a href="${esc(C.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ''}</p>
    </div>
    <div>
      <h2 class="foot-h">Hours</h2>
      <p>Open 24 hours<br>Monday – Sunday, 365 days</p>
    </div>
  </div>
  <div class="wrap foot-base">
    <p>© <span id="year">${new Date().getFullYear()}</span> ${esc(B.name)}, ${esc(B.city)}.</p>
  </div>
</footer>

<a class="fab" href="${esc(orderLink)}" target="_blank" rel="noopener" data-wa-order>${icon.wa}<span class="fab-label">Order prints on WhatsApp</span></a>

<script>window.SITE=${JSON.stringify({ currency: P.currency, prices: Object.fromEntries(P.items.map((i) => [i.id, i.price])), whatsapp: C.whatsapp, waMessage: C.whatsappMessage, orderMessage: C.orderMessage || C.whatsappMessage, name: B.name, srcParam: (S.tracking && S.tracking.param) || 'src', sources: (S.tracking && S.tracking.sources) || {} }).replace(/</g, '\\u003c')};</script>
<script src="assets/app.js" defer></script>
</body>
</html>
`;

/* ---------- Write files ---------- */
const write = (f, c) => { fs.writeFileSync(path.join(ROOT, f), c); console.log('  wrote', f); };

console.log(`Building ${B.name} → ${S.siteUrl}`);
write('index.html', html);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${url('sitemap.xml')}\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(url())}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>
</urlset>
`);
write('site.webmanifest', JSON.stringify({
  name: B.name,
  short_name: B.name,
  description: S.seo.description,
  start_url: '/',
  display: 'standalone',
  background_color: '#FFDE59',
  theme_color: '#FFDE59',
  icons: [
    { src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
}, null, 2) + '\n');
console.log('Done.');
