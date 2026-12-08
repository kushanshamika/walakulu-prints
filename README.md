# Walakulu Prints website

A one-page, SEO-focused static website. No framework and nothing to install.

## Update prices, phone, WhatsApp, delivery or FAQ

1. Open `site.json` and change the values you need.
2. Run `node build.js`.
3. Upload the whole folder to your host.

`index.html` is created by `build.js`, so don't edit it by hand. Edit `site.json` instead.

If you only upload a changed `site.json` without rebuilding, the live page still picks up the new prices,
phone number and WhatsApp link when it loads. Run the build anyway, so Google sees the same values.

## Before going live

- Set `siteUrl` in `site.json` to your real domain, then rebuild. It is used for the canonical URL,
  the sitemap and the social share image.
- Add the site to Google Search Console and submit `sitemap.xml`.
- Add the website link to your Google Business Profile (the Maps listing).

## Files

| File | Purpose |
|---|---|
| `site.json` | All business data (the only file you normally edit) |
| `build.js` | Generates `index.html`, `sitemap.xml`, `robots.txt`, `site.webmanifest` |
| `assets/styles.css` | Design |
| `assets/app.js` | Price calculator, and live sync with `site.json` |
| `assets/*.png, og-image.jpg, favicon.ico` | Logo, icons and social share image made from your logo |

## Hosting

Any static host works: Netlify, Cloudflare Pages, GitHub Pages, Vercel or regular cPanel hosting.
