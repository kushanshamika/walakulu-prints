# Walakulu Prints website

A one-page, SEO-focused static website. No framework and nothing to install.

## Update prices, phone, WhatsApp, delivery or FAQ

1. Open `site.json` and change the values you need.
2. Run `node build.js`.
3. Upload the whole folder to your host.

`index.html` is created by `build.js`, so don't edit it by hand. Edit `site.json` instead.

If you only upload a changed `site.json` without rebuilding, the live page still picks up the new prices,
phone number and WhatsApp link when it loads. Run the build anyway, so Google sees the same values.

## Local pages (Maharagama, Nugegoda, assignment printing)

Each item under `pages.items` in `site.json` becomes its own page at `/<slug>/` (for example
`/printouts-maharagama/`), with its own title, description, FAQ and schema, and is added to `sitemap.xml`
and the "Printing near you" links. To add one, copy an item, change the slug and the text, and run
`node build.js`. In the text, `{phone}`, `{bw}`, `{color}` and `{address}` are filled in from the
values above, and `{total:20bw+1color}` becomes the price of 20 B/W sides plus 1 colour side.

`404.html` is shown for addresses that don't exist, so Google doesn't see copies of the home page.

## Before going live

- Set `siteUrl` in `site.json` to your real domain, then rebuild. It is used for the canonical URL,
  the sitemap and the social share image.
- Add the site to Google Search Console and submit `sitemap.xml`.
- Add the website link to your Google Business Profile (the Maps listing).

## Files

| File | Purpose |
|---|---|
| `site.json` | All business data (the only file you normally edit) |
| `build.js` | Generates `index.html`, the local pages, `404.html`, `sitemap.xml`, `robots.txt`, `site.webmanifest` |
| `assets/styles.css` | Design |
| `assets/app.js` | Price calculator, and live sync with `site.json` |
| `assets/*.png, og-image.jpg, favicon.ico` | Logo, icons and social share image made from your logo |

## Hosting

Any static host works: Netlify, Cloudflare Pages, GitHub Pages, Vercel or regular cPanel hosting.
