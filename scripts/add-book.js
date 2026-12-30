#!/usr/bin/env node
/**
 * Add or update a Teachers' Guide, then rebuild the site.
 *
 *   npm run add-book -- --subject "Mathematics" --medium sinhala
 *   npm run add-book -- --subject "Mathematics" --medium sinhala --price 1500 --cover ~/Pictures/maths.jpg --images ~/Pictures/p1.jpg,~/Pictures/p2.jpg
 *   npm run add-book -- --list
 *   npm run add-book -- --remove grade-6-mathematics-sinhala-medium
 *
 * Running it again for the same grade, subject and medium updates that book (only the options you give change).
 * Photos are copied into assets/books/<slug>/ and made small for phones, with a share picture for WhatsApp and
 * Facebook (scripts/photos.js, which downloads its image tool the first time).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { shrink } = require('./photos');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'books.json');
const MEDIUMS = ['sinhala', 'tamil', 'english'];

const HELP = `Add or update a Teachers' Guide:

  npm run add-book -- --subject "Mathematics" --medium sinhala [options]

Options
  --subject "Science"       subject in English (required for a new book)
  --medium sinhala          sinhala, tamil or english (required for a new book)
  --grade 6                 grade (default 6)
  --local-title "..."       the book's title in Sinhala or Tamil, as printed on the cover
  --price 1500              price in LKR (leave out, or use --price none, to show "Price: ask on WhatsApp")
  --cover path/to/cover.jpg portrait cover photo (copied into assets/books/<slug>/)
  --images a.jpg,b.jpg      inside pages, comma-separated (replaces earlier inside photos)
  --description "..."       a few sentences about the book (a blank line starts a new paragraph)
  --slug my-book-url        set the web address yourself (default grade-6-<subject>-<medium>-medium)
  --draft / --publish       hide or show the book on the website
  --no-build                only update data/books.json and the photos

Other commands
  --list                    show all books
  --remove <slug>           delete a book (its photos stay in assets/books/)
`;

/* Very small argument parser: --key value, --key=value, --flag */
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) { console.error(`Unexpected "${a}". Put option values in quotes, e.g. --subject "Health and Physical Education".\n`); process.exit(1); }
  const eq = a.indexOf('=');
  const key = (eq > -1 ? a.slice(2, eq) : a.slice(2)).toLowerCase();
  if (eq > -1) args[key] = a.slice(eq + 1);
  else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) args[key] = argv[++i];
  else args[key] = true;
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
data.books = data.books || [];
const save = () => fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
const build = () => { if (!args['no-build']) execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit' }); };
const slugify = (t) => String(t).toLowerCase().normalize('NFKD').replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const today = new Date().toISOString().slice(0, 10);
const home = (p) => p.replace(/^~(?=$|\/|\\)/, process.env.HOME || process.env.USERPROFILE || '~');

if (args.help || !argv.length) { console.log(HELP); process.exit(0); }

if (args.list) {
  if (!data.books.length) console.log('No books yet.');
  data.books.forEach((b) => console.log(`${b.draft ? '[draft] ' : ''}${b.slug}  ·  Grade ${b.grade} ${b.subject} (${b.medium})  ·  ${b.price ? 'LKR ' + b.price : 'no price'}  ·  ${b.cover ? 'cover' : 'no cover'}, ${(b.images || []).length} inside photos`));
  process.exit(0);
}

if (args.remove) {
  const n = data.books.length;
  data.books = data.books.filter((b) => b.slug !== args.remove);
  if (data.books.length === n) { console.error(`No book with slug "${args.remove}". Run: npm run add-book -- --list`); process.exit(1); }
  save();
  console.log(`Removed ${args.remove}.`);
  build();
  process.exit(0);
}

const grade = args.grade ? Number(args.grade) : 6;
if (!Number.isInteger(grade) || grade < 1 || grade > 13) { console.error('--grade must be a number from 1 to 13'); process.exit(1); }
const medium = args.medium ? String(args.medium).toLowerCase() : undefined;
if (medium && !MEDIUMS.includes(medium)) { console.error(`--medium must be one of: ${MEDIUMS.join(', ')}`); process.exit(1); }

/* Find the book: by --slug, or by grade + subject + medium. */
let book = args.slug ? data.books.find((b) => b.slug === args.slug) : null;
if (!book && args.subject && medium) {
  book = data.books.find((b) => Number(b.grade) === grade && b.medium === medium && b.subject.toLowerCase() === String(args.subject).toLowerCase());
}
const isNew = !book;
if (isNew) {
  if (!args.subject || args.subject === true || !medium) { console.error('A new book needs --subject "..." and --medium sinhala|tamil|english.\n\n' + HELP); process.exit(1); }
  const slug = args.slug && args.slug !== true ? slugify(args.slug) : slugify(`grade ${grade} ${args.subject} ${medium} medium`);
  if (data.books.some((b) => b.slug === slug)) { console.error(`A book with slug "${slug}" already exists.`); process.exit(1); }
  book = { slug, grade, subject: String(args.subject).trim(), medium, localTitle: '', price: null, cover: null, images: [], description: '', updated: today };
  data.books.push(book);
} else {
  if (args.subject && args.subject !== true) book.subject = String(args.subject).trim();
  if (medium) book.medium = medium;
  if (args.grade) book.grade = grade;
}

/* Copy a photo into assets/books/<slug>/ and return its site path. Paths already inside the site are kept. */
const photo = (src, name) => {
  const s = String(src).trim();
  if (/^https?:\/\//.test(s)) return s;
  const abs = path.resolve(home(s));
  if (!fs.existsSync(abs)) { console.error(`Photo not found: ${s}`); process.exit(1); }
  const rel = path.relative(ROOT, abs);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  const ext = path.extname(abs).toLowerCase() || '.jpg';
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) { console.error(`Use a JPG, PNG or WebP photo (got ${ext}). Phones' HEIC photos must be converted first.`); process.exit(1); }
  const dir = path.join(ROOT, 'assets', 'books', book.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(abs, path.join(dir, name + ext));
  return `assets/books/${book.slug}/${name}${ext}`;
};

if (args['local-title'] !== undefined && args['local-title'] !== true) book.localTitle = String(args['local-title']).trim();
if (args.description !== undefined && args.description !== true) book.description = String(args.description).replace(/\\n/g, '\n').trim();
if (args.price !== undefined) {
  if (args.price === true || /^(none|null|ask)$/i.test(args.price)) book.price = null;
  else {
    const p = Number(String(args.price).replace(/[, ]|LKR|Rs\.?/gi, ''));
    if (!(p > 0)) { console.error('--price must be a number in LKR, e.g. --price 1500'); process.exit(1); }
    book.price = p;
  }
}
if (args.cover && args.cover !== true) book.cover = photo(args.cover, 'cover');
if (args.images && args.images !== true) book.images = String(args.images).split(',').filter((s) => s.trim()).map((s, n) => photo(s, `page-${n + 1}`));
if (args.draft) book.draft = true;
if (args.publish) delete book.draft;
book.updated = today;

save();
console.log(`${isNew ? 'Added' : 'Updated'} ${book.slug} → /${data.listing.slug}/${book.slug}/`);
if (!book.price) console.log('  (no price yet: the page shows "Price: ask on WhatsApp")');
if (!book.cover) console.log('  (no cover yet: the page shows a yellow placeholder)');
/* Skips photos that are already done, so changing only a price or text is instant. */
shrink({ slugs: [book.slug] }).catch((e) => console.warn(`  ! Could not shrink the photos (${e.message}). They stay at full size.`)).then(build);
