# The Spice Hut — brought to you by Read Between the Wines Book Club

The book app for the **Read Between the Wines** book club, open to members and non-members alike.
It runs in any phone or computer browser and can be added to the home screen like a regular app (Android and iPhone).

## What it does (v0.1)

- **Discover & search by trope, spice and mood.** Tap trope chips, set a minimum spice level, or type what you want ("grumpy hero, small town"). Results are ranked by match.
- **Book pages.** Tropes, spice level, content warnings, a **wine pairing** for every book, and buy links (Amazon paperback, Kindle, Audible, Bookshop.org).
- **The full library.** Any author or title search also searches Google Books (millions of books, free, no key). Those books get a page with a suggested wine pairing, buy links, and trope voting.
- **Book pages: The story + If you liked this.** Every book shows a synopsis (the sheet's optional **Synopsis** column, else Google Books / Open Library), then "If you liked this, you'll like…": books on your Read shelf it resembles, club books with the same tropes or similar authors, more by the same author, and books by read-alike authors. Read-alike author groups live in `js/data.js` (`RBTW_READALIKES`) for the club to edit.
- **Picked for you.** On My shelf and Discover: suggestions from the books you've marked Read (favorite tropes, genres, authors and spice level). Club books first, then the full library, each with Read / Want to read buttons.
- **Full library lookups.** Google Books first; when Google's limit is reached (429/403) the app switches to Open Library for 15 minutes. Add a free Google Books API key as `googleBooksKey` in `js/config.js` for your own daily quota (restrict it to `https://readbtwines.com/*` and the Books API).
- **Real covers.** From the club sheet's optional **Cover** column (an ISBN or an https image link) first, then Google Books, then Open Library, with original gold-line art while loading or if none is found. Found covers are remembered on the device; misses are retried after 3 days.
- **Spin the Bottle, taking turns.** Moderators set a rotation of local members. Whoever's turn it is builds the club shortlist (up to 8), picks directly or spins (one spin wins, or roulette until one is left — the database draws the result), locks in the pick and passes the turn. Past picks are kept. Anyone can do practice spins that don't count.
- **Accounts (Supabase).** Sign up with a 21+ birthdate check (birthdate not stored), sign in, password reset, delete account.
- **Community.** Two rooms: the open lounge (anyone can read; signed-in readers post) and the members-only club room. Each room has **forums** that moderators create, rename, order and close; members start **threads** (title, post, optional book, spoiler flag) and reply. Members can **ask for a new forum**; moderators approve (creates it) or decline with a note. Everyone must agree to the **community rules** (`#/rules`, editable by moderators) before posting or asking. Moderators can pin, lock, move or hide threads and hide replies. Report (with a reason), block and delete as before; 3 reports hide a thread or reply until a moderator reviews it. Book pages list their discussions. Database: `supabase/forums.sql`.
- **Moderator tools.** Report queue (keep/remove), invite code, member list.
- **My bookcase.** Tap Read or Want to read on any book, in search results or on its page (club books and the full Google Books library). Two bookcases, Read and Want to read, show spines between bookends; Reading now sits above them. "+ Add books" on the shelf opens search. **Import books** (`#/import`) brings in a Goodreads library export (keeps Read / Currently reading / Want to read and read dates), a Kindle library CSV from an exporter extension, or pasted titles ("Title by Author", one per line). Matches club books first, then Google Books; shows a tick list to confirm; skips books already shelved; up to 400 per run. Synced across devices when signed in.
- **Trope voting.** Readers vote on which tropes fit any book; totals are public.
- **RSVPs** for the club meetup.
- **Calendar.** Moderators add in-person meetups, Zoom meetups and other events, visible to everyone, members, or local members. Zoom links only for signed-in readers; private addresses only for local members. RSVP, add to Apple/Google/Outlook calendar.
- **The Dirty Bird Blog.** Posts and book reviews (stars, spice, book link, buy links) by moderators and writers. Drafts stay private until published. Every book page shows its blog review, if there is one. Moderators and writers get "Write a review" and "Add to my review list" on any book; the review list (on the Blog page, visible only to them) is how the blog's owner picks which books to review next. Publishing a review takes the book off the list. Database: `supabase/review-list.sql`.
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

## Database

`supabase/setup.sql`, then `supabase/calendar-blog.sql` and `supabase/pick-turns.sql`, create every table and security rule (safe to re-run). `supabase/make-me-admin.sql` makes the club owner a moderator.

## Roadmap

1. ✅ Trope/spice search, book pages, wine pairings, buy links, Spin the Bottle
2. ✅ Accounts, live community, moderation, synced shelves, trope voting
3. Live chat updates, notifications for new club posts
4. Club tools: RSVPs, polls, reading schedules, live spins at meetups
5. Shared reader trope/spice voting (needs accounts), club tagging sheet import; App Store build via Capacitor

Book tags in `js/data.js` are starter tags for the club to review.
