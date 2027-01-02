#!/usr/bin/env node
/**
 * Walakulu Prints — static site builder.
 *
 * Reads site.json (the single source of truth) and data/books.json, and writes:
 *   index.html, one <slug>/index.html per local page (site.json → pages.items),
 *   teachers-guides/index.html and one teachers-guides/<slug>/index.html per book,
 *   return-policy/index.html (site.json → returnPolicy),
 *   404.html, sitemap.xml, robots.txt, site.webmanifest and the IndexNow key file <key>.txt
 *
 * Usage:  node build.js        (no dependencies needed, Node 16+)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const B = S.business, C = S.contact, P = S.pricing;

const esc = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/* A WhatsApp message kept in a data attribute (newlines kept). */
const escMsg = (m) => esc(m).replace(/\n/g, '&#10;');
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

/* ---------- Local landing pages (site.json → pages.items) ---------- */
const PAGES = (S.pages && S.pages.items) || [];
const pageUrl = (p) => url(`${p.slug}/`);
const pagePath = (p) => `/${p.slug}/`;
/* Fill {phone}, {bw}, {color}, {bwNum}, {colorNum}, {address} and {total:20bw+1color} from site.json values. */
const fill = (t) => String(t)
  .replace(/\{total:([^}]+)\}/g, (_, expr) => fmt(expr.split('+').reduce((sum, part) => {
    const m = part.trim().match(/^(\d+)\s*(bw|color)$/);
    if (!m) throw new Error(`Bad {total:...} token: ${expr}`);
    return sum + Number(m[1]) * price(m[2]).price;
  }, 0)))
  .replace(/\{phone\}/g, C.phoneDisplay)
  .replace(/\{bw\}/g, fmt(price('bw').price))
  .replace(/\{color\}/g, fmt(price('color').price))
  .replace(/\{bwNum\}/g, price('bw').price)
  .replace(/\{colorNum\}/g, price('color').price)
  .replace(/\{address\}/g, `${B.street}, ${B.area}, ${B.city}`);

/* A link to a local page, or just the text if that page was removed from site.json. */
const pageLink = (slug, text) => (PAGES.some((p) => p.slug === slug) ? `<a href="/${esc(slug)}/">${esc(text)}</a>` : esc(text));

/* ---------- Return policy (site.json → returnPolicy) ---------- */
const RP = S.returnPolicy || null;

/* ---------- Teachers' Guide catalogue (data/books.json) ---------- */
const BOOKS_FILE = path.join(ROOT, 'data', 'books.json');
const CAT = fs.existsSync(BOOKS_FILE) ? JSON.parse(fs.readFileSync(BOOKS_FILE, 'utf8')) : null;
const BOOKS = CAT ? (CAT.books || []).filter((b) => !b.draft) : [];
const MEDIUM = {
  sinhala: { name: 'Sinhala', lang: 'si' },
  tamil: { name: 'Tamil', lang: 'ta' },
  english: { name: 'English', lang: 'en' },
};
const medium = (b) => MEDIUM[String(b.medium).toLowerCase()] || { name: b.medium, lang: 'en' };
const listPath = CAT ? `/${CAT.listing.slug}/` : '';
const bookPath = (b) => `${listPath}${b.slug}/`;
const bookName = (b) => `Grade ${b.grade} ${b.subject} Teachers’ Guide (${medium(b).name} Medium)`;
const money = (n) => `${P.currency} ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
const hasPrice = (b) => typeof b.price === 'number' && b.price > 0;
const bookPrice = (b) => (hasPrice(b) ? money(b.price) : 'Price: ask on WhatsApp');
const bookMsg = (b) => `Hi ${B.name}! I'd like to order this book:\n• ${bookName(b)}\n• Copies: 1\n• Delivery (Fardar Express, SL Post, pickup or PickMe): \n• My town: `;
/* SEO patterns from the SEO Specialist's spec (week ending 20 Dec 2026). books.json title/description override them. */
const bookTitle = (b) => {
  if (b.title) return b.title;
  const t = `Grade ${b.grade} ${b.subject} Teachers’ Guide, ${medium(b).name} Medium`;
  return `${t} | ${B.name}`.length <= 60 ? `${t} | ${B.name}` : t;
};
const syllabus = (CAT && CAT.listing.syllabus) || 'new NIE syllabus';
const bookDescription = (b) => {
  if (b.metaDescription) return b.metaDescription;
  const base = `Printed Grade ${b.grade} ${b.subject} teachers’ guide, ${medium(b).name} medium, ${syllabus}. ${hasPrice(b) ? money(b.price) + '.' : 'Ask the price on WhatsApp.'}`;
  const long = `${base} Courier island-wide or pickup in ${B.area}.`;
  if (long.length <= 155) return long;
  const short = `${base} Island-wide delivery.`;
  if (short.length > 155) console.warn(`  ! meta description for ${b.slug} is ${short.length} characters (max 155): set metaDescription in books.json`);
  return short;
};
const bookText = (b) => b.description || `A printed copy of the National Institute of Education (NIE) teachers’ guide for Grade ${b.grade} ${b.subject}, ${medium(b).name} medium, for the new Grade ${b.grade} syllabus. Printed in ${B.area}, ${B.city}, and sent anywhere in ${B.countryName} by Fardar Express or SL Post, or ready to collect.`;
const coverAlt = (b) => `Cover of the printed Grade ${b.grade} ${b.subject} teachers’ guide, ${medium(b).name} medium`;
const pageAlt = (b, n) => `Inside page ${n} of the Grade ${b.grade} ${b.subject} teachers’ guide`;
const bookImages = (b) => [b.cover, ...(b.images || [])].filter(Boolean);
/* Small copies and share pictures made by scripts/photos.js. Ignored when the photo was replaced since, so an old cover never shows. */
const PHOTOS_FILE = path.join(ROOT, 'data', 'photos.json');
const PHOTOS = fs.existsSync(PHOTOS_FILE) ? JSON.parse(fs.readFileSync(PHOTOS_FILE, 'utf8')) : {};
const onDisk = (p) => path.join(ROOT, p.replace(/^\//, ''));
const photoCache = {};
const photoInfo = (p) => {
  if (!(p in photoCache)) {
    const i = PHOTOS[p];
    const fresh = i && fs.existsSync(onDisk(p)) && [i.small, i.share].filter(Boolean).every((f) => fs.existsSync(onDisk(f)))
      && crypto.createHash('sha1').update(fs.readFileSync(onDisk(p))).digest('hex') === i.sha1;
    if (!fresh && !/^https?:\/\//.test(p) && fs.existsSync(onDisk(p))) console.warn(`  ! ${p} is new or was replaced: run "npm run shrink-photos" to make its small copy and share picture`);
    photoCache[p] = fresh ? i : {};
  }
  return photoCache[p];
};
const smallPhoto = (p) => photoInfo(p).small || p;
const absAsset = (p) => (/^https?:\/\//.test(p) ? p : url(p));

/* ---------- Structured data (schema.org JSON-LD) ---------- */
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['LocalBusiness', 'Store'],
      '@id': url('#business'),
      name: B.name,
      description: fill(B.description || S.seo.description),
      url: url(),
      logo: url('assets/logo-square.png'),
      image: [url('assets/og-image.jpg'), url('assets/logo-square.png')],
      telephone: C.phoneIntl,
      priceRange,
      currenciesAccepted: P.currency,
      paymentAccepted: B.paymentAccepted || 'Bank transfer',
      ...(B.walkIn ? { publicAccess: true } : {}),
      ...(RP ? { hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', '@id': url(`${RP.slug}/#policy`), merchantReturnLink: pageUrl(RP) } } : {}),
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
  tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.6 2h-3.4v13.4a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.1a6.3 6.3 0 1 0 5.4 6.3V8.6a7.6 7.6 0 0 0 4.4 1.4V6.6A4.4 4.4 0 0 1 16.6 2Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 5h18v14H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m3 6 9 7 9-7"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20M8 7h8"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg>',
};
const deliveryIcons = [icon.store, icon.bike, icon.truck];

/* ---------- Shared header, footer and links (base '' = home page, '/' = other pages) ---------- */
const header = (base) => `<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="${base ? base : '#top'}" aria-label="${esc(B.name)} home">
      <img src="${base}assets/logo-horizontal.png" alt="${esc(B.name)} logo" width="320" height="128">
    </a>
    <nav aria-label="Main">
      <ul>
        <li><a href="${base}#prices">Prices</a></li>
        <li><a href="${base}#how-it-works">How it works</a></li>
        <li><a href="${base}#delivery">Delivery</a></li>
        <li><a href="${base}#location">Location</a></li>
        <li><a href="${base}#faq">FAQ</a></li>
        ${CAT ? `<li><a href="${esc(listPath)}">${esc(CAT.listing.nav)}</a></li>` : ''}
      </ul>
    </nav>
    <a class="btn btn-dark btn-sm" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>WhatsApp us</span></a>
  </div>
</header>`;
const footer = (base) => `<footer class="site-footer">
  <div class="wrap foot-grid">
    <div>
      <img src="${base}assets/logo-horizontal.png" alt="${esc(B.name)}" width="200" height="80" class="foot-logo" loading="lazy">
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
      <a href="${esc(C.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ''}${C.tiktok ? `<br>
      <a href="${esc(C.tiktok)}" target="_blank" rel="noopener">TikTok</a>` : ''}</p>
    </div>
    <div>
      <h2 class="foot-h">Hours</h2>
      <p>Open 24 hours<br>Monday – Sunday, 365 days</p>
    </div>
  </div>
  ${PAGES.length ? `<div class="wrap foot-areas">
    <h2 class="foot-h">Printing near you</h2>
    <p>${PAGES.map((p) => `<a href="${esc(pagePath(p))}">${esc(p.nav)}</a>`).join(' · ')}</p>
  </div>` : ''}
  ${CAT ? `<div class="wrap foot-areas">
    <h2 class="foot-h">Books</h2>
    <p><a href="${esc(listPath)}">Grade 6 ${esc(CAT.listing.nav)}</a></p>
  </div>` : ''}
  <div class="wrap foot-base">
    <p>© <span id="year">${new Date().getFullYear()}</span> ${esc(B.name)}, ${esc(B.city)}.${RP ? ` <a class="foot-policy" href="${esc(pagePath(RP))}">${esc(RP.nav)}</a>` : ''}</p>
  </div>
</footer>`;
/* "Printing near you" links to the local pages; current = slug of the page being built. */
const areaLinks = (current) => PAGES.length ? `<p class="area-links"><strong>Printing near you:</strong> ${PAGES
  .filter((p) => p.slug !== current)
  .map((p) => `<a href="${esc(pagePath(p))}">${esc(p.nav)}</a>`).join(' · ')}</p>` : '';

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

${header('')}

<main id="main">
  <!-- HERO -->
  <section class="hero" id="top">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow"><span class="live-dot" aria-hidden="true"></span> Open now · ${esc(S.availability.headline)}</p>
        <h1>24/7 printing in ${esc(B.area)}, <span class="mark">${esc(B.city)}</span>, delivered your way.</h1>
        <p class="lede">WhatsApp your documents, or walk in to our shop in ${esc(B.area)} and pay cash. Pick up free, or get them delivered anywhere in ${esc(B.countryName)}. ${esc(S.availability.emergency)}</p>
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
        <p>${esc(P.note)} Same price at 3 pm or 3 am. ${pageLink('low-cost-printouts-colombo', 'See what 10, 40 and 100 pages cost')}.</p>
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
          <p>Deadline tonight? Exam tomorrow morning? Send it now — ${esc(S.availability.emergency.charAt(0).toLowerCase() + S.availability.emergency.slice(1))} ${pageLink('emergency-printing', 'How emergency printing works')}.</p>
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
          ${C.tiktok ? `<li>${icon.tiktok}<a href="${esc(C.tiktok)}" target="_blank" rel="noopener">TikTok: ${esc(C.tiktokDisplay || 'our profile')}</a></li>` : ''}
          <li>${icon.clock}<span>Open 24 hours · 7 days · 365 days</span></li>
          ${B.walkIn ? `<li>${icon.store}<span>${esc(B.walkIn)}</span></li>` : ''}
        </ul>
        ${areaLinks('')}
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

${footer('')}

<a class="fab" href="${esc(orderLink)}" target="_blank" rel="noopener" data-wa-order>${icon.wa}<span class="fab-label">Order prints on WhatsApp</span></a>

<script>window.SITE=${JSON.stringify({ currency: P.currency, prices: Object.fromEntries(P.items.map((i) => [i.id, i.price])), whatsapp: C.whatsapp, waMessage: C.whatsappMessage, orderMessage: C.orderMessage || C.whatsappMessage, name: B.name, srcParam: (S.tracking && S.tracking.param) || 'src', sources: (S.tracking && S.tracking.sources) || {} }).replace(/</g, '\\u003c')};</script>
<script src="assets/app.js" defer></script>
</body>
</html>
`;

/* ---------- Local landing pages ---------- */
const businessNode = jsonLd['@graph'][0];
const websiteNode = jsonLd['@graph'][1];

/* Shared <head> for every page other than the home page (absolute asset paths).
   share: optional { src, alt } of a 1200x630 link preview picture; without it the page shares the logo. */
const subHead = ({ title, description, canonical, robots = 'index, follow, max-image-preview:large', ld, share }) => `<!DOCTYPE html>
<html lang="${esc(S.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${esc(robots)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">\n` : ''}<meta name="theme-color" content="#FFDE59">
<meta name="geo.region" content="LK-11">
<meta name="geo.placename" content="${esc(B.city)}">

<meta property="og:type" content="website">
<meta property="og:locale" content="en_LK">
<meta property="og:site_name" content="${esc(B.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">\n` : ''}<meta property="og:image" content="${esc(url(share ? share.src : 'assets/og-image.jpg'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(share ? share.alt : `${B.name} logo`)}">
<meta name="twitter:card" content="summary_large_image">

<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/icon-32.png">
<link rel="apple-touch-icon" href="/assets/icon-180.png">
<link rel="manifest" href="/site.webmanifest">

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap">
<link rel="stylesheet" href="/assets/styles.css">
${ld ? `\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

${header('/')}
`;

/* fab: optional { msg, label } for a page-specific sticky WhatsApp button (e.g. a book order). */
const subTail = (fab) => `
${footer('/')}

${fab
    ? `<a class="fab" href="${esc(waLink(fab.msg))}" target="_blank" rel="noopener" data-wa-msg="${escMsg(fab.msg)}">${icon.wa}<span class="fab-label">${esc(fab.label)}</span></a>`
    : `<a class="fab" href="${esc(orderLink)}" target="_blank" rel="noopener" data-wa-order>${icon.wa}<span class="fab-label">Order prints on WhatsApp</span></a>`}

<script>window.SITE=${JSON.stringify({ currency: P.currency, prices: Object.fromEntries(P.items.map((i) => [i.id, i.price])), whatsapp: C.whatsapp, waMessage: C.whatsappMessage, orderMessage: C.orderMessage || C.whatsappMessage, name: B.name, srcParam: (S.tracking && S.tracking.param) || 'src', sources: (S.tracking && S.tracking.sources) || {} }).replace(/</g, '\\u003c')};</script>
<script src="/assets/app.js" defer></script>
</body>
</html>
`;

const sectionTable = (t) => `<div class="table-wrap"><table class="price-table">
        <caption>${esc(fill(t.caption))}</caption>
        <thead><tr>${t.head.map((h) => `<th scope="col">${esc(fill(h))}</th>`).join('')}</tr></thead>
        <tbody>
          ${t.rows.map((r) => `<tr>${r.map((c, n) => (n ? `<td>${esc(fill(c))}</td>` : `<th scope="row">${esc(fill(c))}</th>`)).join('')}</tr>`).join('\n          ')}
        </tbody>
      </table></div>`;
const paras = (list, attr = '') => (list || []).map((t) => `<p${attr}>${esc(fill(t))}</p>`).join('\n      ');
/* One text section: h2, p, ul, ol, table, after. Optional lang, e.g. "si". */
const sectionHtml = (sec) => {
  const attr = sec.lang ? ` lang="${esc(sec.lang)}"` : '';
  const list = (tag, items) => (items ? `<${tag}${attr}>${items.map((t) => `<li>${esc(fill(t))}</li>`).join('')}</${tag}>` : '');
  return `
      <h2${attr}>${esc(fill(sec.h2))}</h2>
      ${[paras(sec.p, attr), list('ul', sec.ul), list('ol', sec.ol), sec.table ? sectionTable(sec.table) : '', paras(sec.after, attr)].filter(Boolean).join('\n      ')}`;
};

const renderPage = (page) => {
  const p = { ...page, title: fill(page.title), description: fill(page.description), h1: fill(page.h1) };
  const canonical = pageUrl(p);
  const faq = (p.faq || []).map((f) => ({ q: fill(f.q), a: fill(f.a), lang: f.lang }));
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      businessNode,
      websiteNode,
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: p.title,
        description: p.description,
        inLanguage: S.language,
        isPartOf: { '@id': url('#website') },
        about: { '@id': url('#business') },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        dateModified: p.updated || today,
      },
      {
        '@type': 'Service',
        '@id': `${canonical}#service`,
        name: p.serviceName || p.nav,
        serviceType: 'Document printing',
        url: canonical,
        provider: { '@id': url('#business') },
        areaServed: (p.areaServed || S.seo.areaServed).map((n) => ({ '@type': 'Place', name: n })),
        hoursAvailable: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '00:00', closes: '23:59' },
        offers: P.items.map((i) => ({
          '@type': 'Offer',
          name: `${i.name} ${i.size} printing`,
          priceSpecification: { '@type': 'UnitPriceSpecification', price: i.price, priceCurrency: P.currency, unitText: i.unit },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: url() },
          { '@type': 'ListItem', position: 2, name: p.nav, item: canonical },
        ],
      },
      ...(faq.length ? [{
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, ...(f.lang ? { inLanguage: f.lang } : {}), acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }] : []),
    ],
  };

  return subHead({ title: p.title, description: p.description, canonical, ld }) + `
<main id="main">
  <section class="hero page-hero" id="top">
    <div class="wrap narrow">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(p.nav)}</span></nav>
      <p class="eyebrow"><span class="live-dot" aria-hidden="true"></span> Open now · ${esc(S.availability.headline)}</p>
      <h1>${esc(p.h1)}</h1>
      <p class="lede">${esc(fill(p.lede))}</p>
      ${p.localLine ? `<p class="local-line" lang="si">${esc(fill(p.localLine))}</p>` : ''}
      <div class="cta-row">
        <a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>Send documents on WhatsApp</span></a>
        <a class="btn btn-line btn-lg" href="tel:${esc(C.phoneIntl)}" data-tel>${icon.phone}<span>${esc(C.phoneDisplay)}</span></a>
      </div>
    </div>
  </section>

  <section class="section page-copy">
    <div class="wrap narrow">
      ${(p.sections || []).map(sectionHtml).join('\n')}
    </div>
  </section>

  <section class="section alt" id="prices" aria-labelledby="prices-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Prices</p>
        <h2 id="prices-h">A4 printing prices</h2>
        <p>${esc(P.note)} Same price at 3 pm or 3 am.</p>
      </div>
      <div class="price-grid">
        ${P.items.map((i) => `
        <article class="price-card price-${esc(i.id)}">
          <div class="swatch" aria-hidden="true"></div>
          <h3>${esc(i.name)} <span>${esc(i.size)}</span></h3>
          <p class="amount"><small>${esc(P.currency)}</small> <strong>${esc(i.price)}</strong> <em>${esc(i.unit)}</em></p>
          <p>${esc(i.description)}</p>
        </article>`).join('')}
        <article class="card">
          <div class="card-icon">${icon.bolt}</div>
          <h3>No emergency fee</h3>
          <p>${esc(S.availability.emergency)} Open ${esc(S.availability.headline)}.</p>
        </article>
      </div>
    </div>
  </section>

  <section class="section" id="how-it-works" aria-labelledby="how-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">How to order</p>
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
    </div>
  </section>

  <section class="section alt" id="delivery" aria-labelledby="delivery-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Pickup and delivery</p>
        <h2 id="delivery-h">Pick up in ${esc(B.area)}, or we send it to you</h2>
        <p>${esc(B.name)}, ${esc(B.street)}, ${esc(B.area)}, ${esc(B.city)}. The customer pays the delivery fee.</p>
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
      <div class="center"><a class="btn btn-line" href="${esc(B.mapUrl)}" target="_blank" rel="noopener">${icon.pin}<span>Get directions</span></a></div>
    </div>
  </section>

  ${faq.length ? `<section class="section" id="faq" aria-labelledby="faq-h">
    <div class="wrap narrow">
      <div class="section-head">
        <p class="kicker">FAQ</p>
        <h2 id="faq-h">${esc(p.nav)}: questions, answered</h2>
      </div>
      <div class="faq">
        ${faq.map((f, n) => `
        <details${n === 0 ? ' open' : ''}${f.lang ? ` lang="${esc(f.lang)}"` : ''}>
          <summary><h3>${esc(f.q)}</h3></summary>
          <p>${esc(f.a)}</p>
        </details>`).join('')}
      </div>
      <p class="area-links"><strong>More:</strong> ${[`<a href="/">Home page and price calculator</a>`, ...PAGES.filter((o) => o.slug !== p.slug).map((o) => `<a href="${esc(pagePath(o))}">${esc(o.nav)}</a>`)].join(' · ')}</p>
    </div>
  </section>` : ''}

  <section class="final-cta">
    <div class="wrap">
      <h2>Got something to print? Send it now.</h2>
      <p>We reply around the clock — ${esc(S.availability.headline)}.</p>
      <a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>WhatsApp ${esc(C.phoneDisplay)}</span></a>
    </div>
  </section>
</main>
` + subTail();
};

/* /return-policy/: one policy for everything the shop sells. */
const renderReturnPolicy = () => {
  const canonical = pageUrl(RP);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      businessNode,
      websiteNode,
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: RP.title,
        description: RP.description,
        inLanguage: S.language,
        isPartOf: { '@id': url('#website') },
        about: { '@id': `${canonical}#policy` },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        dateModified: RP.updated || today,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: url() },
          { '@type': 'ListItem', position: 2, name: RP.nav, item: canonical },
        ],
      },
    ],
  };
  return subHead({ title: RP.title, description: RP.description, canonical, ld }) + `
<main id="main">
  <section class="hero page-hero" id="top">
    <div class="wrap narrow">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(RP.nav)}</span></nav>
      <h1>${esc(RP.h1)}</h1>
      <p class="lede">${esc(fill(RP.lede))}</p>
      <div class="cta-row">
        <a class="btn btn-dark btn-lg" href="${esc(waLink(RP.reportMessage))}" target="_blank" rel="noopener" data-wa-msg="${escMsg(RP.reportMessage)}">${icon.wa}<span>${esc(RP.reportLabel)}</span></a>
        <a class="btn btn-line btn-lg" href="tel:${esc(C.phoneIntl)}" data-tel>${icon.phone}<span data-bind="contact.phoneDisplay">${esc(C.phoneDisplay)}</span></a>
      </div>
    </div>
  </section>

  <section class="section page-copy">
    <div class="wrap narrow">
      ${RP.sections.map(sectionHtml).join('\n')}
    </div>
  </section>
</main>
` + subTail();
};

/* Not-found page: real 404 status on Cloudflare Pages instead of a copy of the home page. */
const notFound = subHead({ title: `Page not found | ${B.name}`, description: S.seo.description, robots: 'noindex, follow' }) + `
<main id="main">
  <section class="hero page-hero" id="top">
    <div class="wrap narrow">
      <h1>Sorry, that page is not here.</h1>
      <p class="lede">You can still print anything, any time: WhatsApp your file and we reply around the clock.</p>
      <div class="cta-row">
        <a class="btn btn-dark btn-lg" href="${esc(waLink())}" target="_blank" rel="noopener" data-wa>${icon.wa}<span>Send documents on WhatsApp</span></a>
        <a class="btn btn-line btn-lg" href="/">${icon.arrow}<span>Go to the home page</span></a>
      </div>
      ${areaLinks('')}
    </div>
  </section>
</main>
` + subTail();

/* ---------- Teachers' Guide pages ---------- */
/* Portrait cover, or a Brand-style placeholder until Ruchini adds a photo. */
const coverHtml = (b, { big = false, lazy = true } = {}) => b.cover
  ? `<img src="/${esc(smallPhoto(b.cover).replace(/^\//, ''))}" alt="${esc(coverAlt(b))}" width="600" height="848"${lazy ? ' loading="lazy"' : ''}${big ? ' id="g-main"' : ''}>`
  : `<div class="cover-ph${big ? ' cover-ph-lg' : ''}" role="img" aria-label="${esc(coverAlt(b))} (photo coming soon)">
            <span class="ph-grade">Grade ${esc(b.grade)}</span>
            <span class="ph-subject">${esc(b.subject)}</span>
            <span class="ph-medium">${esc(medium(b).name)} medium</span>
            <span class="ph-note">Teachers’ Guide · photo coming soon</span>
          </div>`;

const bookCard = (b) => `
        <li class="book-card">
          <a href="${esc(bookPath(b))}">
            <div class="book-cover">${coverHtml(b)}</div>
            <h3>Grade ${esc(b.grade)} ${esc(b.subject)}</h3>
            ${b.localTitle ? `<p class="book-local" lang="${esc(medium(b).lang)}">${esc(b.localTitle)}</p>` : ''}
            <p class="book-meta">${esc(medium(b).name)} medium · Teachers’ Guide</p>
            <p class="book-price${hasPrice(b) ? '' : ' ask'}">${esc(bookPrice(b))}</p>
          </a>
        </li>`;

const deliveryCards = () => `
      <div class="cards-3 cards-4">
        ${CAT.delivery.options.map((d) => `
        <article class="card">
          <div class="card-icon">${icon[d.icon] || icon.truck}</div>
          <h3>${esc(d.name)}</h3>
          ${d.rates ? `<ul class="rates">${d.rates.map((r) => `<li><span>${esc(r.area)}</span><b>${esc(money(r.price))}</b></li>`).join('')}</ul>` : ''}
          ${d.text ? `<p>${esc(d.text)}</p>` : ''}
        </article>`).join('')}
      </div>`;

const bookSteps = () => `
      <ol class="steps">
        ${CAT.steps.map((s, n) => `
        <li class="step">
          <span class="step-no" aria-hidden="true">${String(n + 1).padStart(2, '0')}</span>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.text)}</p>
        </li>`).join('')}
      </ol>`;

const notNie = `<p class="fine-print">${esc(B.name)} is a print shop in ${esc(B.area)}, ${esc(B.city)}. We sell printed copies of the NIE teachers’ guides; we are not the National Institute of Education.</p>`;

const renderListing = () => {
  const L = CAT.listing;
  const canonical = url(listPath);
  const groups = [];
  BOOKS.forEach((b) => {
    const key = `Grade ${b.grade} · ${medium(b).name} medium`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push(g = { key, lang: medium(b).lang, books: [] });
    g.books.push(b);
  });
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      businessNode,
      websiteNode,
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: L.title,
        description: L.description,
        inLanguage: S.language,
        isPartOf: { '@id': url('#website') },
        about: { '@id': url('#business') },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        dateModified: [L.updated, ...BOOKS.map((b) => b.updated)].filter(Boolean).sort().pop() || today,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: BOOKS.length,
          itemListElement: BOOKS.map((b, n) => ({ '@type': 'ListItem', position: n + 1, url: url(bookPath(b)), name: bookName(b) })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: url() },
          { '@type': 'ListItem', position: 2, name: L.nav, item: canonical },
        ],
      },
    ],
  };
  /* With no books yet the page stays out of Google and the sitemap, so it is never thin content. */
  const robots = BOOKS.length ? undefined : 'noindex, follow';
  const askMsg = `Hi ${B.name}! I'd like to ask about the Grade 6 teachers’ guides.`;
  return subHead({ title: L.title, description: L.description, canonical, robots, ld }) + `
<main id="main">
  <section class="hero page-hero" id="top">
    <div class="wrap narrow">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(L.nav)}</span></nav>
      <p class="eyebrow">${icon.book} Printed books · Island-wide delivery</p>
      <h1>${esc(L.h1)}</h1>
      <p class="lede">${esc(L.lede)}</p>
      ${(L.localLines || []).map((l) => `<p class="local-line" lang="${esc(l.lang)}">${esc(l.text)}</p>`).join('\n      ')}
    </div>
  </section>

  <section class="section" id="books" aria-labelledby="books-h">
    <div class="wrap">
      <h2 id="books-h" class="sr-only">All teachers’ guides</h2>
      ${groups.length ? groups.map((g) => `
      <h3 class="book-group">${esc(g.key)}</h3>
      <ul class="book-grid">${g.books.map(bookCard).join('')}
      </ul>`).join('\n') : `
      <div class="card empty-books">
        <p>${esc(L.emptyText)}</p>
        <a class="btn btn-dark" href="${esc(waLink(askMsg))}" target="_blank" rel="noopener" data-wa-msg="${escMsg(askMsg)}">${icon.wa}<span>Ask on WhatsApp</span></a>
      </div>`}
    </div>
  </section>

  <section class="section alt" id="delivery" aria-labelledby="delivery-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Delivery for books</p>
        <h2 id="delivery-h">Delivery anywhere in Sri Lanka</h2>
        <p>Delivery is added to the price of the book. Choose the one that suits you when you order.</p>
      </div>
      ${deliveryCards()}
    </div>
  </section>

  <section class="section" id="how-it-works" aria-labelledby="how-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">How to order</p>
        <h2 id="how-h">Order a guide in ${CAT.steps.length} steps</h2>
      </div>
      ${bookSteps()}
      ${notNie}
    </div>
  </section>
</main>
` + subTail({ msg: askMsg, label: 'Ask about a guide on WhatsApp' });
};

const renderBook = (b) => {
  const canonical = url(bookPath(b));
  const m = medium(b);
  const imgs = bookImages(b);
  const name = bookName(b);
  const msg = bookMsg(b);
  const related = BOOKS.filter((o) => o.slug !== b.slug && o.medium === b.medium && o.grade === b.grade).slice(0, 3);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      businessNode,
      websiteNode,
      {
        '@type': 'ItemPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: bookTitle(b),
        description: bookDescription(b),
        inLanguage: S.language,
        isPartOf: { '@id': url('#website') },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        mainEntity: { '@id': `${canonical}#product` },
        dateModified: b.updated || today,
      },
      {
        '@type': 'Product',
        '@id': `${canonical}#product`,
        name,
        ...(b.localTitle ? { alternateName: b.localTitle } : {}),
        description: bookText(b),
        category: 'Teachers’ guide',
        inLanguage: m.lang,
        url: canonical,
        ...(imgs.length ? { image: imgs.map(absAsset) } : {}),
        ...(hasPrice(b) ? {
          offers: {
            '@type': 'Offer',
            url: canonical,
            price: b.price,
            priceCurrency: P.currency,
            availability: 'https://schema.org/InStock',
            seller: { '@id': url('#business') },
          },
        } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: url() },
          { '@type': 'ListItem', position: 2, name: CAT.listing.nav, item: url(listPath) },
          { '@type': 'ListItem', position: 3, name, item: canonical },
        ],
      },
    ],
  };
  return subHead({ title: bookTitle(b), description: bookDescription(b), canonical, ld, share: b.cover && photoInfo(b.cover).share ? { src: photoInfo(b.cover).share, alt: coverAlt(b) } : null }) + `
<main id="main">
  <section class="hero page-hero book-hero" id="top">
    <div class="wrap">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <a href="${esc(listPath)}">${esc(CAT.listing.nav)}</a> <span aria-hidden="true">›</span> <span aria-current="page">Grade ${esc(b.grade)} ${esc(b.subject)} (${esc(m.name)})</span></nav>
      <div class="book-layout">
        <div class="gallery">
          <div class="gallery-main">${imgs.length ? `<img id="g-main" src="/${esc(imgs[0].replace(/^\//, ''))}" alt="${esc(b.cover ? coverAlt(b) : pageAlt(b, 1))}" width="600" height="848">` : coverHtml(b, { big: true, lazy: false })}</div>
          ${imgs.length > 1 ? `<ul class="gallery-thumbs" aria-label="More photos of this book">${imgs.map((src, n) => `
            <li><button type="button" class="thumb${n === 0 ? ' is-on' : ''}" data-full="/${esc(src.replace(/^\//, ''))}" data-alt="${esc(b.cover ? (n === 0 ? coverAlt(b) : pageAlt(b, n)) : pageAlt(b, n + 1))}" aria-label="Show photo ${n + 1} of ${imgs.length}"><img src="/${esc(smallPhoto(src).replace(/^\//, ''))}" alt="" width="120" height="170" loading="lazy"></button></li>`).join('')}
          </ul>` : ''}
        </div>
        <div class="book-info">
          <p class="kicker">Teachers’ Guide · Grade ${esc(b.grade)}</p>
          <h1>${esc(name)}</h1>
          ${b.localTitle ? `<p class="local-line" lang="${esc(m.lang)}">${esc(b.localTitle)}</p>` : ''}
          <p class="book-price-lg${hasPrice(b) ? '' : ' ask'}">${hasPrice(b) ? `<small>${esc(P.currency)}</small> <strong>${esc(money(b.price).replace(P.currency + ' ', ''))}</strong>` : 'Price: ask on WhatsApp'}</p>
          <div class="cta-row">
            <a class="btn btn-dark btn-lg" href="${esc(waLink(msg))}" target="_blank" rel="noopener" data-wa-msg="${escMsg(msg)}">${icon.wa}<span>Order via WhatsApp</span></a>
          </div>
          <ul class="book-facts">
            <li><span>Grade</span><b>${esc(b.grade)}</b></li>
            <li><span>Subject</span><b>${esc(b.subject)}</b></li>
            <li><span>Medium</span><b>${esc(m.name)}</b></li>
            <li><span>Syllabus</span><b>${esc(syllabus.charAt(0).toUpperCase() + syllabus.slice(1))} (NIE)</b></li>
            <li><span>Delivery</span><b>From ${esc(money(Math.min(...CAT.delivery.options.flatMap((d) => (d.rates || []).map((r) => r.price)))))}, island-wide</b></li>
            ${RP ? `<li><span>Returns</span><b><a href="${esc(pagePath(RP))}">Return and exchange policy</a></b></li>` : ''}
          </ul>
        </div>
      </div>
    </div>
  </section>

  <section class="section page-copy">
    <div class="wrap narrow">
      <h2>About this guide</h2>
      ${String(bookText(b)).split(/\n\n+/).map((t) => `<p>${esc(t)}</p>`).join('\n      ')}
      ${b.localText ? `<p lang="${esc(m.lang)}">${esc(b.localText)}</p>` : ''}
      ${notNie}
    </div>
  </section>

  <section class="section alt" id="delivery" aria-labelledby="delivery-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Delivery methods</p>
        <h2 id="delivery-h">Get this guide anywhere in Sri Lanka</h2>
        <p>Delivery is added to the price of the book. Tell us which one you want when you order.</p>
      </div>
      ${deliveryCards()}
    </div>
  </section>

  <section class="section" id="how-it-works" aria-labelledby="how-h">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">How to order</p>
        <h2 id="how-h">Order this guide in ${CAT.steps.length} steps</h2>
      </div>
      ${bookSteps()}
      <div class="center"><a class="btn btn-dark btn-lg" href="${esc(waLink(msg))}" target="_blank" rel="noopener" data-wa-msg="${escMsg(msg)}">${icon.wa}<span>Order via WhatsApp</span></a></div>
    </div>
  </section>

  <section class="section alt" aria-labelledby="more-h">
    <div class="wrap">
      <h2 id="more-h">${related.length ? `More Grade ${esc(b.grade)} guides in ${esc(m.name)} medium` : 'All teachers’ guides'}</h2>
      ${related.length ? `<ul class="book-grid">${related.map(bookCard).join('')}
      </ul>` : ''}
      <p class="area-links"><a href="${esc(listPath)}">See all ${esc(CAT.listing.nav)}</a> · <a href="/">Printing prices and calculator</a></p>
    </div>
  </section>
</main>
` + subTail({ msg, label: 'Order this guide on WhatsApp' });
};

/* ---------- Write files ---------- */
const write = (f, c) => { fs.writeFileSync(path.join(ROOT, f), c); console.log('  wrote', f); };

console.log(`Building ${B.name} → ${S.siteUrl}`);
write('index.html', html);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${url('sitemap.xml')}\n`);
PAGES.forEach((p) => {
  fs.mkdirSync(path.join(ROOT, p.slug), { recursive: true });
  write(`${p.slug}/index.html`, renderPage(p));
});
if (RP) {
  fs.mkdirSync(path.join(ROOT, RP.slug), { recursive: true });
  write(`${RP.slug}/index.html`, renderReturnPolicy());
}
write('404.html', notFound);
/* IndexNow key file: Bing reads it to check that npm run indexnow comes from this site. */
if (S.indexNow && S.indexNow.key) {
  if (!/^[A-Za-z0-9-]{8,128}$/.test(S.indexNow.key)) throw new Error('indexNow.key must be 8 to 128 letters, numbers or dashes');
  write(`${S.indexNow.key}.txt`, S.indexNow.key);
}
if (CAT) {
  /* Rebuild the catalogue folder from scratch, so a removed book's page disappears too. */
  const dir = path.join(ROOT, CAT.listing.slug);
  const seen = new Set();
  BOOKS.forEach((b) => {
    if (!/^[a-z0-9-]+$/.test(b.slug || '')) throw new Error(`Book slug must be lowercase letters, numbers and hyphens: ${b.slug}`);
    if (seen.has(b.slug)) throw new Error(`Two books have the same slug: ${b.slug}`);
    seen.add(b.slug);
    if (!b.subject || !b.medium || !b.grade) throw new Error(`Book ${b.slug} needs grade, subject and medium`);
    bookImages(b).forEach((img) => {
      if (!/^https?:\/\//.test(img) && !fs.existsSync(path.join(ROOT, img.replace(/^\//, '')))) console.warn(`  ! image not found for ${b.slug}: ${img}`);
    });
  });
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  write(`${CAT.listing.slug}/index.html`, renderListing());
  BOOKS.forEach((b) => {
    fs.mkdirSync(path.join(dir, b.slug), { recursive: true });
    write(`${CAT.listing.slug}/${b.slug}/index.html`, renderBook(b));
  });
}
const bookUrls = CAT && BOOKS.length ? [
  `  <url><loc>${esc(url(listPath))}</loc><lastmod>${[CAT.listing.updated, ...BOOKS.map((b) => b.updated)].filter(Boolean).sort().pop() || today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
  ...BOOKS.map((b) => `  <url><loc>${esc(url(bookPath(b)))}</loc><lastmod>${b.updated || today}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`),
] : [];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(url())}</loc><lastmod>${S.seo.lastmod || today}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>
${[...PAGES.map((p) => `  <url><loc>${esc(pageUrl(p))}</loc><lastmod>${p.updated || today}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`), ...bookUrls,
  ...(RP ? [`  <url><loc>${esc(pageUrl(RP))}</loc><lastmod>${RP.updated || today}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>`] : [])].join('\n')}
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
