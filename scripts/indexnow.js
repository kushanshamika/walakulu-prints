#!/usr/bin/env node
/**
 * Tell Bing (and the other IndexNow search engines) about our pages. Run it after a merge is live.
 *
 *   npm run indexnow                          send every address in the live sitemap.xml
 *   npm run indexnow -- --since 2027-01-09    send only pages changed on or after that date
 *   npm run indexnow -- --dry-run             show the list from your own copy, send nothing
 *
 * No dependencies: Node 18+. Protocol: https://www.indexnow.org/documentation
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow';
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const site = (process.env.INDEXNOW_SITE || S.siteUrl).replace(/\/$/, '');

const stop = (msg) => { console.error(msg); process.exit(1); };
const argv = process.argv.slice(2);
let dryRun = false, since = '';
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--dry-run') dryRun = true;
  else if (argv[i] === '--since') since = argv[++i] || '';
  else if (argv[i].startsWith('--since=')) since = argv[i].slice(8);
  else stop(`Unknown option "${argv[i]}". Use --since YYYY-MM-DD or --dry-run.`);
}
if (argv.some((a) => a.startsWith('--since')) && !/^\d{4}-\d{2}-\d{2}$/.test(since)) stop('--since needs a date like 2027-01-09.');

const key = S.indexNow && S.indexNow.key;
if (!key) stop('There is no indexNow.key in site.json.');

const pagesIn = (xml) => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, u]) => ({
  loc: ((u.match(/<loc>(.*?)<\/loc>/) || [])[1] || '').replace(/&amp;/g, '&'),
  date: (u.match(/<lastmod>(.*?)<\/lastmod>/) || [])[1] || '',
})).filter((p) => p.loc && (!since || p.date >= since));

const get = async (url) => {
  const r = await fetch(url, { cache: 'no-store' });
  return { status: r.status, text: r.ok ? await r.text() : '' };
};

const MEANING = {
  400: 'the request was not valid.',
  403: 'the key was not accepted. Check that the key file opens in your browser.',
  422: 'some addresses do not belong to this website, or the key does not match.',
  429: 'too many requests. Wait a while before you try again.',
};

(async () => {
  let pages;
  if (dryRun) {
    pages = pagesIn(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'));
  } else {
    if (typeof fetch !== 'function') stop('This command needs Node.js 18 or newer.');
    /* Only go on when the merge is live: Bing reads this key file to check that the request is ours. */
    const keyUrl = `${site}/${key}.txt`;
    const k = await get(keyUrl);
    if (k.text.trim() !== key) stop(`The key file is not live yet: ${keyUrl}\nMerge the pull request, wait a few minutes for the website to update, then run this again. Nothing was sent.`);
    const map = await get(`${site}/sitemap.xml`);
    if (!map.text) stop(`Could not read ${site}/sitemap.xml (status ${map.status}). Nothing was sent.`);
    pages = pagesIn(map.text);
  }

  if (!pages.length) { console.log(since ? `No pages changed since ${since}. Nothing was sent.` : 'The sitemap has no pages. Nothing was sent.'); return; }
  pages.forEach((p) => console.log(`  ${p.loc}${p.date ? `  (${p.date})` : ''}`));
  if (dryRun) { console.log(`${pages.length} pages. Dry run: nothing was sent.`); return; }

  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList: pages.map((p) => p.loc) }),
  });
  if (r.status === 200 || r.status === 202) console.log(`Sent ${pages.length} pages (status ${r.status}${r.status === 202 ? ', the key is still being checked' : ''}). Bing decides if and when to show them.`);
  else stop(`Not accepted (status ${r.status}): ${MEANING[r.status] || 'try again later.'}`);
})().catch((e) => stop(`Could not connect: ${(e.cause && e.cause.message) || e.message}. Check your internet connection and try again.`));
