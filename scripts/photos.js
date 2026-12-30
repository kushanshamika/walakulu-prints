#!/usr/bin/env node
/**
 * Make the book photos small enough for phones on mobile data, and make each book's share picture.
 *
 *   npm run shrink-photos              all books (photos that are already done are skipped)
 *   npm run shrink-photos -- --force   do every photo again
 *
 * npm run add-book does this by itself. Run this one after you replace a photo in assets/books/ by hand.
 *
 * For a cover assets/books/x.jpg it writes:
 *   x.jpg         the photo itself, at most 1080 px wide (book page)
 *   x-small.jpg   at most 600 px wide (cards on the listing page)
 *   x-share.jpg   1200 x 630, the whole cover on brand yellow (WhatsApp and Facebook link preview)
 * Inside photos get the first two. data/photos.json remembers which photo each file was made from, so build.js
 * never shows an old small copy after a photo is replaced.
 *
 * The image tool (sharp) is downloaded the first time it is needed. It is not in package.json on purpose:
 * the website itself still builds with plain Node and nothing to install.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BOOKS = path.join(ROOT, 'data', 'books.json');
const PHOTOS = path.join(ROOT, 'data', 'photos.json');
const SHARP = 'sharp@0.35.6';
const LARGE = 1080, SMALL = 600;
const YELLOW = '#FFDE59', INK = '#111111';

const abs = (p) => path.join(ROOT, p.replace(/^\//, ''));
const sha1 = (p) => crypto.createHash('sha1').update(fs.readFileSync(abs(p))).digest('hex');
const kb = (n) => `${Math.round(n / 1024)} KB`;
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const writeJson = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n');

/* Returns sharp, downloading it into node_modules (ignored by git) the first time; null when that fails. */
const loadSharp = () => {
  try { return require('sharp'); } catch (e) { /* not downloaded yet */ }
  console.log('Getting the image tool (first time only)...');
  const opts = ['install', '--no-save', '--no-package-lock', '--no-audit', '--no-fund', '--ignore-scripts', SHARP];
  try {
    const npm = process.env.npm_execpath;
    if (npm && /\.c?js$/.test(npm)) execFileSync(process.execPath, [npm, ...opts], { cwd: ROOT, stdio: 'ignore' });
    else execFileSync('npm', opts, { cwd: ROOT, stdio: 'ignore', shell: process.platform === 'win32' });
    return require('sharp');
  } catch (e) { return null; }
};

const jpeg = (img, quality) => img.flatten({ background: '#ffffff' }).toColourspace('srgb').jpeg({ quality, mozjpeg: true }).toBuffer();

/* Some covers are saved in print colours (CMYK) with no colour profile. Convert them the way browsers show them,
   because sharp's own conversion makes them duller. Returns a function that opens the photo. */
const opener = async (sharp, input) => {
  const meta = await sharp(input).metadata();
  if (meta.space !== 'cmyk' || meta.hasProfile) return () => sharp(input).rotate();
  const { data, info } = await sharp(input).pipelineColourspace('cmyk').rotate().toColourspace('cmyk').raw().toBuffer({ resolveWithObject: true });
  const rgb = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    const white = 255 - data[i + 3];
    for (let c = 0; c < 3; c++) rgb[j++] = Math.round(((255 - data[i + c]) * white) / 255);
  }
  return () => sharp(rgb, { raw: { width: info.width, height: info.height, channels: 3 } });
};

/* The whole cover, never cropped, in the middle so WhatsApp's square crop still shows all of it. */
const sharePicture = async (sharp, open) => {
  const W = 1200, H = 630, border = 4, shadow = 12;
  const cover = await open().flatten({ background: '#ffffff' }).toColourspace('srgb')
    .resize({ width: 540, height: 550, fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  const w = cover.info.width, h = cover.info.height;
  const x = Math.round((W - w) / 2), y = Math.round((H - h) / 2) - 2;
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" fill="${YELLOW}"/>
    <rect x="${x - border + shadow}" y="${y - border + shadow}" width="${w + border * 2}" height="${h + border * 2}" fill="${INK}"/>
    <rect x="${x - border}" y="${y - border}" width="${w + border * 2}" height="${h + border * 2}" fill="${INK}"/>
  </svg>`);
  return jpeg(sharp(frame).composite([{ input: cover.data, left: x, top: y }]), 86);
};

/* Shrinks the photos of the given books (default: all). Changes books.json only when a PNG or WebP becomes a JPG. */
const shrink = async ({ slugs, force = false } = {}) => {
  const data = readJson(BOOKS, { books: [] });
  const done = readJson(PHOTOS, {});
  let sharp;
  let changed = 0;

  const one = async (src, isCover) => {
    if (/^https?:\/\//.test(src) || !fs.existsSync(abs(src))) return src;
    const old = done[src];
    const ready = old && old.sha1 === sha1(src) && fs.existsSync(abs(old.small)) && (!isCover || (old.share && fs.existsSync(abs(old.share))));
    if (ready && !force) return src;
    if (sharp === undefined) sharp = loadSharp();
    if (!sharp) return src;

    const input = fs.readFileSync(abs(src));
    const base = src.replace(/\.[^./]+$/, '');
    const isJpeg = /\.jpe?g$/i.test(src);
    const out = isJpeg ? src : `${base}.jpg`;
    const open = await opener(sharp, input);
    const resized = (width) => open().resize({ width, withoutEnlargement: true });
    const share = isCover ? await sharePicture(sharp, open) : null;
    const small = await jpeg(resized(SMALL), 80);
    const large = await jpeg(resized(LARGE), 84);
    /* Keep a JPG that is already as small as our copy, so running this again never wears the photo down. */
    const meta = await sharp(input).metadata();
    const keep = isJpeg && meta.width <= LARGE && meta.space === 'srgb' && !(meta.orientation > 1) && input.length <= large.length * 1.15;
    if (!keep) fs.writeFileSync(abs(out), large);
    fs.writeFileSync(abs(`${base}-small.jpg`), small);
    if (share) fs.writeFileSync(abs(`${base}-share.jpg`), share);
    if (out !== src) { fs.unlinkSync(abs(src)); delete done[src]; }
    done[out] = { sha1: sha1(out), small: `${base}-small.jpg`, ...(share ? { share: `${base}-share.jpg` } : {}) };
    changed++;
    console.log(`  ${path.basename(out)}: ${kb(input.length)} → ${kb(fs.statSync(abs(out)).size)}, card ${kb(small.length)}${share ? `, share picture ${kb(share.length)}` : ''}`);
    return out;
  };

  for (const b of data.books) {
    if (slugs && !slugs.includes(b.slug)) continue;
    if (b.cover) b.cover = await one(b.cover, true);
    for (let i = 0; i < (b.images || []).length; i++) b.images[i] = await one(b.images[i], false);
  }

  if (sharp === null) {
    console.warn('  ! Could not get the image tool, so photos stay at full size and links share the logo.\n    It needs the internet and Node 20.9 or newer. Try again later with: npm run shrink-photos');
  }
  /* Forget photos no book uses any more. */
  const used = new Set(data.books.flatMap((b) => [b.cover, ...(b.images || [])]));
  const kept = Object.fromEntries(Object.entries(done).filter(([k]) => used.has(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeJson(PHOTOS, kept);
  if (changed) writeJson(BOOKS, data);
  return { changed, ok: sharp !== null };
};

module.exports = { shrink };

if (require.main === module) {
  shrink({ force: process.argv.includes('--force') }).then(({ changed, ok }) => {
    console.log(changed ? `${changed} photo${changed > 1 ? 's' : ''} done.` : ok ? 'All photos are already done.' : 'No photos changed.');
    execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit' });
    if (!ok) process.exitCode = 1;
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
