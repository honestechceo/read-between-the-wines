# Read Between the Wines — book app

The book app for the **Read Between the Wines** book club, open to members and non-members alike.
It runs in any phone or computer browser and can be added to the home screen like a regular app (Android and iPhone).

## What it does (v0.1)

- **Discover & search by trope, spice and mood.** Tap trope chips, set a minimum spice level, or type what you want ("grumpy hero, small town"). Results are ranked by match.
- **Book pages.** Tropes, spice level, content warnings, a **wine pairing** for every book, and buy links (Amazon paperback, Kindle, Audible, Bookshop.org).
- **The full library.** Any author or title search also searches Google Books (millions of books, free, no key). Those books get a page with a suggested wine pairing, buy links, and trope voting.
- **Real covers.** Pulled from Open Library when available, with original gold-line art as a fallback.
- **Spin the Bottle.** Spin a wine bottle to pick the club's next read: either one spin wins, or **Roulette: last one standing**. The club can edit the shortlist (up to 8 titles).
- **Community (preview).** Club-members and open-lounge tabs with posting, spoiler tags, report and block. Posts stay on the device for now.
- **My shelf.** Save books for later.
- **21+ age gate.**

## The club tagging sheet

Books, tropes, spice and pairings are managed in the Google Sheet **Read Between the Wines - Book Tags** (ID in `js/config.js`).
Rows marked **Live** on the Books tab appear in the app automatically; **Draft** rows stay hidden. The sheet must be shared as
"Anyone with the link: Viewer" for the app to read it. Give club taggers Editor access.

## Change things without coding

| What | Where |
|---|---|
| App name, affiliate IDs, minimum age | `js/config.js` |
| Books, tropes, spice, warnings, wine pairings | `js/data.js` |
| Current club pick, meetup info, Spin the Bottle shortlist | `RBTW_CLUB` at the bottom of `js/data.js` |
| Colors and fonts | top of `css/styles.css` |

Affiliate links work as soon as you put your Amazon Associates tag and Bookshop.org ID in `js/config.js`.

## Run it locally

Any static server works, for example: `python3 -m http.server 8000`, then open http://localhost:8000.

## Hosting

The site is published with GitHub Pages from the `main` branch. After changing files, bump `VERSION` in `sw.js` so installed phones pick up the update.

## Roadmap

1. ✅ Trope/spice search, book pages, wine pairings, buy links, Spin the Bottle
2. Accounts (Supabase): sign-up with age check, shelves synced across devices
3. Live community: members-only area, open lounge, moderation queue, report/block
4. Club tools: RSVPs, polls, reading schedules, live spins at meetups
5. Shared reader trope/spice voting (needs accounts), club tagging sheet import; App Store build via Capacitor

Book tags in `js/data.js` are starter tags for the club to review.
