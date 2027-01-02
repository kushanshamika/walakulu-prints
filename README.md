# Walakulu Prints website

A one-page, SEO-focused static website. No framework and nothing to install.

## Update prices, phone, WhatsApp, delivery or FAQ

1. Open `site.json` and change the values you need.
2. Run `node build.js`.
3. Upload the whole folder to your host.

`index.html` is created by `build.js`, so don't edit it by hand. Edit `site.json` instead.

If you only upload a changed `site.json` without rebuilding, the live page still picks up the new prices,
phone number and WhatsApp link when it loads. Run the build anyway, so Google sees the same values.

## Local pages (Maharagama, Nugegoda, assignment, low-cost and emergency printing)

Each item under `pages.items` in `site.json` becomes its own page at `/<slug>/` (for example
`/printouts-maharagama/`), with its own title, description, FAQ and schema, and is added to `sitemap.xml`
and the "Printing near you" links. To add one, copy an item, change the slug and the text, and run
`node build.js`. In the text, `{phone}`, `{bw}`, `{color}` and `{address}` are filled in from the
values above, and `{total:20bw+1color}` becomes the price of 20 B/W sides plus 1 colour side.
A section can also hold a list (`ul`) or a table (`table`), and a Sinhala FAQ needs `"lang": "si"`; copy them from
the low-cost and emergency pages.

`404.html` is shown for addresses that don't exist, so Google doesn't see copies of the home page.

## Teachers' Guides (book catalogue)

Every book in `data/books.json` gets its own page at `/teachers-guides/<slug>/` and a card on the
listing page `/teachers-guides/`, and both are added to `sitemap.xml`. While there are no books, the listing
page says the guides are being added and is kept out of Google (`noindex`, not in the sitemap).

**Add a book with one command** (you need Node.js 20.9 or newer; the first photo needs the internet once, to download the image tool):

```
npm run add-book -- --subject "Mathematics" --medium sinhala --local-title "ගණිතය ගුරු මාර්ගෝපදේශ සංග්‍රහය"
```

That adds the book, creates its page and rebuilds the site. Run it again for the same subject and medium to
add the rest when you have them, for example:

```
npm run add-book -- --subject "Mathematics" --medium sinhala --price 1500 --cover ~/Pictures/maths-cover.jpg --images ~/Pictures/maths-p1.jpg,~/Pictures/maths-p2.jpg
```

- `--medium` is `sinhala`, `tamil` or `english`; `--grade` defaults to 6.
- Without `--price` the page shows "Price: ask on WhatsApp". Without `--cover` it shows a yellow placeholder.
- Photos (JPG, PNG or WebP; convert iPhone HEIC photos first) are copied into `assets/books/<slug>/`.
  Use portrait photos: covers are shown at A4 shape.
- The command also makes each photo small enough for mobile data and makes the picture that WhatsApp and
  Facebook show when someone shares the book's link. You can give it a photo straight from the phone.
- `--description "..."` replaces the standard text. `--draft` hides a book, `--publish` shows it again.
- `npm run add-book -- --list` shows all books; `npm run add-book -- --remove <slug>` deletes one.
- Don't forget the `--` after `add-book`. Then commit and push the changed files as usual.

Optional fields you can add to a book in `data/books.json`: `title` (a shorter Google title for long subject names)
and `localText` (one or two lines in Sinhala or Tamil under the description). `listing.syllabus` is the syllabus
wording used on every book page.

**Replaced a photo in `assets/books/` by hand?** Run `npm run shrink-photos`. It redoes only the photos that
changed. Until you do, the page shows your full-size photo and its link shares the logo (`node build.js` reminds you).

**Or edit the JSON yourself:** copy a book in `data/books.json`, change `slug`, `subject`, `medium` and the
rest, then run `npm run shrink-photos` (it rebuilds the site too). The delivery options and rates for books, the order steps and the listing page
text are in the same file.

Each book's WhatsApp button opens a message that names the book, and it keeps the "(Found you on ...)" tag
when the visitor came from a `?src=` link. The page title, description, Product schema (with an Offer only
when a price is set) and breadcrumbs follow the SEO Specialist's spec of 19 Dec 2026.

## Return policy

The page `/return-policy/` comes from `returnPolicy` in `site.json` and covers prints and books. Every footer and
every book page links to it, and it is in `sitemap.xml` and in the business details Google reads. If the policy
changes, edit the English sections and the Sinhala section together, set `updated` to today's date and run
`node build.js`.

## Tell Bing about new pages (IndexNow)

IndexNow is a free way to tell Bing about new pages instead of waiting for it to find them. AI assistants may use
Bing's results. After a pull request is merged and the website has updated (wait a few minutes), run this in the
project folder:

```
npm run indexnow
```

It reads the live `sitemap.xml` and sends its addresses to IndexNow, which passes them to Bing and some other
search engines. Google is not one of them, so keep using Search Console for Google. You need Node.js 18 or newer.

- **First time:** run it as above, to send every page.
- **After that:** send only what changed, because IndexNow asks sites not to resend unchanged pages:
  `npm run indexnow -- --since 2027-01-09` sends the pages whose sitemap date is that day or later.
- `npm run indexnow -- --dry-run` shows the list from your own copy and sends nothing. It also works with `--since`.
- "Sent" means the addresses were received. Bing still decides if and when to show a page.

Bing checks that the request is ours by reading a small key file, `<key>.txt`, which `node build.js` writes from
`indexNow.key` in `site.json`. The key is meant to be public. Don't delete the file.

## Before going live

- Set `siteUrl` in `site.json` to your real domain, then rebuild. It is used for the canonical URL,
  the sitemap and the social share image.
- Add the site to Google Search Console and submit `sitemap.xml`.
- Add the website link to your Google Business Profile (the Maps listing).

## Files

| File | Purpose |
|---|---|
| `site.json` | All business data (the only file you normally edit) |
| `build.js` | Generates `index.html`, the local pages, the Teachers' Guide pages, `return-policy/`, `404.html`, `sitemap.xml`, `robots.txt`, `site.webmanifest`, the IndexNow key file |
| `data/books.json` | Teachers' Guide catalogue: books, book delivery rates, order steps |
| `scripts/add-book.js` | The `npm run add-book` command |
| `scripts/photos.js` | The `npm run shrink-photos` command: small photos and share pictures |
| `scripts/indexnow.js` | The `npm run indexnow` command: tells Bing about new pages |
| `data/photos.json` | Written by `scripts/photos.js`: which small copy belongs to which photo (don't edit) |
| `assets/styles.css` | Design |
| `assets/app.js` | Price calculator, and live sync with `site.json` |
| `assets/*.png, og-image.jpg, favicon.ico` | Logo, icons and social share image made from your logo |

## Hosting

Any static host works: Netlify, Cloudflare Pages, GitHub Pages, Vercel or regular cPanel hosting.
