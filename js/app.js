(function () {
  'use strict';
  var CFG = window.RBTW_CONFIG, BOOKS = window.RBTW_BOOKS, TROPES = window.RBTW_TROPES,
      SYN = window.RBTW_SYNONYMS, CLUB = window.RBTW_CLUB;
  var view = document.getElementById('view');

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(key, val) {
    try {
      if (val === undefined) { var v = localStorage.getItem('rbtw_' + key); return v ? JSON.parse(v) : null; }
      localStorage.setItem('rbtw_' + key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function byId(id) { for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].id === id) return BOOKS[i]; return null; }
  function byTitle(t) { for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].title.toLowerCase() === String(t).toLowerCase()) return BOOKS[i]; return null; }
  function toast(msg) {
    var prev = document.querySelector('.toast'); if (prev) prev.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1800);
  }
  function parseHash() {
    var h = location.hash.replace(/^#/, '') || '/';
    var parts = h.split('?'), path = parts[0], q = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    return { path: path, q: q };
  }
  function searchHref(q, tropes, spice) {
    var p = [];
    if (q) p.push('q=' + encodeURIComponent(q));
    if (tropes && tropes.length) p.push('t=' + encodeURIComponent(tropes.join('|')));
    if (spice) p.push('s=' + spice);
    return '#/search' + (p.length ? '?' + p.join('&') : '');
  }
  // Reading status per book: 'want' | 'reading' | 'read'. Older versions stored a plain list (all 'want').
  function shelfMap() {
    var m = store('shelfMap');
    if (!m) { m = {}; (store('shelf') || []).forEach(function (id) { m[id] = 'want'; }); store('shelfMap', m); }
    return m;
  }
  function shelf() { return Object.keys(shelfMap()); }
  function statusOf(id) { return shelfMap()[id] || null; }
  var extSeen = {}; // books from the full library seen this visit, by id
  var STATUS_LABEL = { want: 'Want to read', reading: 'Reading', read: 'Read' };
  function setStatus(id, status) {
    var m = shelfMap();
    if (status && extSeen[id]) { var meta = store('extMeta') || {}; meta[id] = extSeen[id]; store('extMeta', meta); }
    if (status) { m[id] = status; if (status === 'read') { var f = store('finished') || {}; f[id] = f[id] || new Date().toISOString(); store('finished', f); } }
    else delete m[id];
    store('shelfMap', m);
    if (typeof cloudShelf === 'function') cloudShelf(id, status);
  }
  function toggleShelf(id) {
    var on = !statusOf(id);
    setStatus(id, on ? 'want' : null);
    toast(on ? 'Added to Want to read' : 'Removed from your shelf');
    return on;
  }
  // Want to read / Reading / Read buttons for a book page.
  function statusRow(id) {
    var cur = statusOf(id);
    return '<div class="status-row" role="group" aria-label="Reading status">' + ['want', 'reading', 'read'].map(function (k) {
      return '<button type="button" data-status="' + k + '" aria-pressed="' + (cur === k) + '">' + (cur === k ? '\u2713 ' : '') + STATUS_LABEL[k] + '</button>';
    }).join('') + '</div>' + (cur ? '<button type="button" class="link-btn" data-status="">Remove from my shelf</button>' : '');
  }
  function bindStatus(id, rerender) {
    Array.prototype.forEach.call(view.querySelectorAll('[data-status]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-status') || null;
        if (k && statusOf(id) === k) return;
        setStatus(id, k);
        toast(k === 'read' ? 'Added to your bookcase' : k ? 'Marked as ' + STATUS_LABEL[k] : 'Removed from your shelf');
        rerender();
      });
    });
  }
  // Theme badge for the pick card.
  function themeHTML() {
    if (!CLUB.theme) return '';
    return '<span class="theme-line"><span class="theme-tag">Theme</span> ' + esc(CLUB.theme) + (CLUB.themeNote ? '<span class="small muted" style="display:block;margin-top:2px">' + esc(CLUB.themeNote) + '</span>' : '') + '</span>';
  }
  // Meetup line: date/time for everyone, location for members only.
  function meetupText() {
    var when = 'Date to be announced';
    if (CLUB.meetsAt) {
      var d = new Date(CLUB.meetsAt);
      if (!isNaN(d)) when = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' \u00b7 ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }
    var where = CLUB.location || (CLUB.meetsAt ? (CLUB.locationPrivate ? 'Address shared with local members' : 'Location shared with members') : '');
    return when + (where ? ' \u00b7 ' + where : '');
  }
  function spiceDots(n) {
    var out = ''; for (var i = 1; i <= 5; i++) out += i <= n ? '●' : '○';
    return '<span class="peppers" aria-label="Spice ' + n + ' of 5">Spice ' + out + '</span>';
  }
  var ICON = {
    back: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    save: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h14v17l-7-4-7 4z"/></svg>',
    saved: '<svg aria-hidden="true" viewBox="0 0 24 24" style="fill:currentColor"><path d="M5 4h14v17l-7-4-7 4z"/></svg>',
    search: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    lock: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };
  var FLOURISH = '<svg class="flourish" aria-hidden="true" viewBox="0 0 350 14" preserveAspectRatio="xMidYMid meet"><path d="M0 7H150M200 7H350" stroke="#E0B04A" stroke-width=".8" opacity=".6"/><path d="M150 7c6-6 12 6 18 0M200 7c-6-6-12 6-18 0" stroke="#E0B04A" fill="none"/><path d="M175 12c-6-4-8-6-8-8a3 3 0 0 1 8-1a3 3 0 0 1 8 1c0 2-2 4-8 8z" fill="#C41E3A" stroke="#E0B04A" stroke-width=".8"/></svg>';
  var GLASS = '<svg aria-hidden="true" viewBox="0 0 44 44"><circle cx="22" cy="22" r="21.5" fill="#2A0D14" stroke="#E0B04A" stroke-width=".8"/><path d="M14 9h16c0 10-3 15-8 15s-8-5-8-15z" fill="none" stroke="#E0B04A" stroke-width="1.3"/><path d="M14.4 15h15.2c-.6 6-3.4 9-7.6 9s-7-3-7.6-9z" fill="#C41E3A"/><path d="M22 24v10M17 35h10" stroke="#E0B04A" stroke-width="1.3" stroke-linecap="round"/></svg>';

  /* ---------- covers: original art, then the real cover from Open Library if found ---------- */
  var G = '#E0B04A', uid = 0;
  var MOTIF = {
    rose: ['#7A0E1E', '#140608', '<path d="M14 92C22 78 16 64 28 54S48 38 44 22" stroke="' + G + '" stroke-width="1.2" fill="none"/><path d="M20 76l-5-1M27 55l-4-4M36 45l5 0M44 33l-5-2" stroke="' + G + '"/><circle cx="44" cy="20" r="10" fill="#C41E3A"/><path d="M37 20a7 7 0 0 1 14 0a5 5 0 0 1-10 0a2.5 2.5 0 0 1 5 0" stroke="#5A0814" stroke-width="1.1" fill="none"/>'],
    wing: ['#2B2324', '#0E0A0B', '<circle cx="50" cy="24" r="9" fill="none" stroke="' + G + '" stroke-width=".8"/><path d="M12 84C22 56 42 38 62 32C54 42 52 48 56 52C46 52 42 58 44 64C36 62 32 68 32 74C24 72 18 78 12 84Z" fill="#C41E3A" stroke="' + G + '"/>'],
    crown: ['#13251F', '#0B0809', '<path d="M18 62L21 38L29 50L36 30L43 50L51 38L54 62Z" fill="none" stroke="' + G + '" stroke-width="1.3" stroke-linejoin="round"/><circle cx="36" cy="30" r="1.8" fill="#C41E3A"/><path d="M14 70C26 64 46 64 58 70M36 66v22M32 72h8" stroke="' + G + '"/>'],
    glass: ['#7A0E1E', '#0E0A0B', '<path d="M24 26h24c0 18-5 28-12 28s-12-10-12-28z" fill="none" stroke="' + G + '" stroke-width="1.2"/><path d="M25 38h22c-1 10-5 16-11 16s-10-6-11-16z" fill="#C41E3A"/><path d="M36 54v22M27 78h18" stroke="' + G + '" stroke-width="1.2"/>']
  };
  function coverArt(book) {
    var m = MOTIF[book.motif] || MOTIF.glass, id = 'cg' + (uid++);
    return '<svg viewBox="0 0 72 108" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="' + m[0] + '"/><stop offset="1" stop-color="' + m[1] + '"/></linearGradient></defs><rect width="72" height="108" fill="url(#' + id + ')"/><rect x="4" y="4" width="64" height="100" rx="2" fill="none" stroke="' + G + '" stroke-width=".6" opacity=".8"/>' + m[2] + '<path d="M24 96h24M30 99h12" stroke="' + G + '" stroke-width=".8"/></svg>';
  }
  function cover(book, size) {
    return '<span class="cover ' + (size || '') + '" data-cover="' + esc(book.id) + '" role="img" aria-label="Cover of ' + esc(book.title) + '">' + coverArt(book) + '</span>';
  }
  // Real covers: a cover set in the club sheet, then Google Books, then Open Library. Misses are retried after a few days.
  var coverCache = store('covers2') || {};
  var COVER_RETRY = 3 * 24 * 3600 * 1000;
  function sheetCover(b) {
    var c = String(b.coverOverride || '').trim();
    if (/^https:\/\//i.test(c)) return c;
    var isbn = c.replace(/[^0-9Xx]/g, '');
    return isbn.length === 10 || isbn.length === 13 ? 'https://covers.openlibrary.org/b/isbn/' + isbn + '-L.jpg?default=false' : '';
  }
  function gbCover(b) {
    var q = 'intitle:' + b.title.split(':')[0] + ' inauthor:' + String(b.author).split(/[,&]/)[0].trim().split(' ').slice(-1)[0];
    return gbFetch('volumes?printType=books&maxResults=5&q=' + encodeURIComponent(q)).then(function (d) {
      var hit = (d.items || []).filter(function (v) { return v.volumeInfo && v.volumeInfo.imageLinks; })[0];
      if (!hit) return '';
      var l = hit.volumeInfo.imageLinks;
      return (l.thumbnail || l.smallThumbnail || '').replace('http://', 'https://').replace('&edge=curl', '');
    });
  }
  function olCover(b) {
    var url = 'https://openlibrary.org/search.json?limit=1&fields=cover_i&title=' + encodeURIComponent(b.title) + '&author=' + encodeURIComponent(b.author);
    return fetch(url).then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) {
      var c = d.docs && d.docs[0] && d.docs[0].cover_i; return c ? 'https://covers.openlibrary.org/b/id/' + c + '-L.jpg' : '';
    });
  }
  function findCover(b) {
    var own = sheetCover(b);
    if (own) return Promise.resolve(own);
    return gbCover(b).catch(function () { return ''; }).then(function (u) { return u || olCover(b).catch(function () { return ''; }); });
  }
  var coverWait = {};
  function loadCovers() {
    var els = view.querySelectorAll('[data-cover]');
    Array.prototype.forEach.call(els, function (el) {
      var b = byId(el.getAttribute('data-cover')); if (!b) return;
      function put(url) {
        if (!url) return; var img = new Image(); img.alt = '';
        img.onload = function () { if (img.naturalWidth > 20) { el.innerHTML = ''; el.appendChild(img); } };
        img.onerror = function () { delete coverCache[b.id]; store('covers2', coverCache); };
        img.src = url;
      }
      var own = sheetCover(b), c = coverCache[b.id];
      if (own) { put(own); return; }
      if (c && c.url) { put(c.url); return; }
      if (c && Date.now() - c.miss < COVER_RETRY) return;
      (coverWait[b.id] = coverWait[b.id] || findCover(b)).then(function (u) {
        coverCache[b.id] = u ? { url: u } : { miss: Date.now() }; store('covers2', coverCache);
        if (el.isConnected) put(u);
      });
    });
  }

  /* ---------- buy links ---------- */
  function buyLinks(b) {
    var q = encodeURIComponent(b.title + ' ' + b.author);
    var tag = CFG.amazonTag ? '&tag=' + encodeURIComponent(CFG.amazonTag) : '';
    var bs = CFG.bookshopId ? '&a_aid=' + encodeURIComponent(CFG.bookshopId) : '';
    return [
      { label: 'Amazon · Paperback', note: 'Shop', url: 'https://www.amazon.com/s?k=' + q + '&i=stripbooks' + tag, primary: true },
      { label: 'Kindle eBook', note: 'Shop', url: 'https://www.amazon.com/s?k=' + q + '&i=digital-text' + tag },
      { label: 'Audiobook (Audible)', note: 'Listen', url: 'https://www.audible.com/search?keywords=' + q },
      { label: 'Bookshop.org · Support indie stores', note: 'Shop', url: 'https://bookshop.org/search?keywords=' + q + bs }
    ];
  }

  /* ---------- the full library: Google Books, with Open Library as the backup ---------- */
  var gbDownUntil = 0; // after Google says "limit reached", skip it for a while
  function gbFetch(path) {
    if (Date.now() < gbDownUntil) return Promise.reject(new Error('google limit'));
    var url = 'https://www.googleapis.com/books/v1/' + path + (CFG.googleBooksKey ? (path.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(CFG.googleBooksKey) : '');
    return fetch(url).then(function (r) {
      if (r.status === 429 || r.status === 403) { gbDownUntil = Date.now() + 15 * 60 * 1000; throw new Error('google limit'); }
      if (!r.ok) throw new Error('lookup failed'); return r.json();
    });
  }
  function olBook(d) {
    var key = String(d.key || '').replace('/works/', '');
    return { id: 'gb:' + key, gid: key, src: 'ol', title: d.title || 'Untitled', author: (d.author_name || ['Unknown author']).slice(0, 2).join(', '),
      year: d.first_publish_year ? String(d.first_publish_year) : '', pages: d.number_of_pages_median || null,
      cats: (d.subject || []).slice(0, 8).join(', '), desc: '', img: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : '' };
  }
  // Google-style query → Open Library query ("intitle:" → "title:", "inauthor:" → "author:").
  function olSearch(query, limit) {
    var q = String(query).replace(/intitle:/g, 'title:').replace(/inauthor:/g, 'author:');
    return fetch('https://openlibrary.org/search.json?language=eng&limit=' + (limit || 20) + '&fields=key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw new Error('lookup failed'); return r.json(); })
      .then(function (d) { return (d.docs || []).filter(function (x) { return x.key; }).map(olBook); });
  }
  function isOL(gid) { return /^OL\d+W$/.test(gid); }
  function gbBook(v) {
    var i = v.volumeInfo || {}, links = i.imageLinks || {};
    var img = (links.thumbnail || links.smallThumbnail || '').replace('http://', 'https://').replace('&edge=curl', '');
    return { id: 'gb:' + v.id, gid: v.id, title: i.title || 'Untitled', author: (i.authors || ['Unknown author']).join(', '),
      year: (i.publishedDate || '').slice(0, 4), pages: i.pageCount || null, cats: (i.categories || []).join(', '),
      desc: i.description || '', img: img };
  }
  function plainText(html) { var d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<(script|style|img|iframe)[^>]*>.*?<\/\1>|<(img|iframe)[^>]*>/gi, ''); return d.textContent || ''; }
  // A suggested pairing for books the club hasn't paired yet.
  function suggestWine(b) {
    var t = (b.title + ' ' + b.cats + ' ' + plainText(b.desc)).toLowerCase();
    var rules = [
      [/dark|stalker|obsess|horror|psycholog|thriller|mafia|villain/, { name: 'Syrah', style: 'Dark red', why: 'Smoky, peppery and not for the faint of heart.' }],
      [/dragon|fae|faerie|fantasy|magic|kingdom|witch|vampire/, { name: 'Cabernet Sauvignon', style: 'Bold red', why: 'Big and brooding — built for epic stakes.' }],
      [/hockey|football|sport|college|campus|university/, { name: 'Prosecco', style: 'Sparkling', why: 'Bubbly, cold and celebratory.' }],
      [/duke|regency|historical|victorian|earl|lady/, { name: 'Tawny Port', style: 'Dessert wine', why: 'Rich, old-fashioned and decadent.' }],
      [/billionaire|ceo|boss|office|lawyer/, { name: 'Champagne', style: 'Sparkling', why: 'Expensive taste, naturally.' }],
      [/small town|ranch|cowboy|beach|summer|lake/, { name: 'Rosé', style: 'Dry pink', why: 'Easy, breezy porch sipping.' }]
    ];
    for (var k = 0; k < rules.length; k++) if (rules[k][0].test(t)) return rules[k][1];
    return { name: 'Pinot Noir', style: 'Light red', why: 'Silky and romantic — our house pour.' };
  }
  function extCover(b, size) {
    var art = coverArt({ motif: 'glass' });
    return '<span class="cover ' + (size || '') + '" role="img" aria-label="Cover of ' + esc(b.title) + '">' + art + (b.img ? '<img src="' + esc(b.img) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  function gbSearch(query) {
    return gbFetch('volumes?printType=books&langRestrict=en&maxResults=20&q=' + encodeURIComponent(query))
      .then(function (d) { return (d.items || []).map(gbBook); }, function () { return olSearch(query); })
      .then(function (list) {
      var seen = {}, local = {};
      BOOKS.forEach(function (b) { local[b.title.toLowerCase()] = 1; });
      return list.filter(function (b) {
        var key = (b.title + '|' + b.author).toLowerCase();
        if (seen[key] || local[b.title.toLowerCase()]) return false;
        seen[key] = 1; return true;
      });
    });
  }
  function moreFromLibrary(el, query, label) {
    el.innerHTML = '<p class="small muted">Searching the full library…</p>';
    gbSearch(query).then(function (list) {
      if (!el.isConnected) return;
      if (!list.length) { el.innerHTML = '<p class="small muted">No other matches in the full library.</p>'; return; }
      var saved = shelf();
      el.innerHTML = '<div class="row between" style="margin-bottom:10px"><span class="eyebrow">' + esc(label) + '</span><span class="small muted">' + list.length + ' found</span></div><div class="list">' +
        list.map(function (b) {
          extSeen[b.id] = b;
          return '<div class="card result"><a href="#/ext/' + esc(b.gid) + '" tabindex="-1" aria-hidden="true">' + extCover(b) + '</a><div class="info">' +
            '<a class="title" href="#/ext/' + esc(b.gid) + '">' + esc(b.title) + '</a><span class="small muted">' + esc(b.author) + (b.year ? ' · ' + esc(b.year) : '') + '</span>' +
            '<span class="small" style="color:var(--gold)">Not tagged by the club yet</span>' +
            '<div class="actions"><a class="btn btn-gold" href="' + esc(buyLinks(b)[0].url) + '" target="_blank" rel="noopener sponsored">Buy</a>' + shelfButtons(b.id) + '</div></div></div>';
        }).join('') + '</div>';
    }).catch(function () { if (el.isConnected) el.innerHTML = '<p class="small muted">Couldn’t reach the full library right now. Try again in a moment.</p>'; });
  }

  /* ---------- search ---------- */
  function tropesFromText(text) {
    var found = [], lower = text.toLowerCase();
    TROPES.forEach(function (t) { if (lower.indexOf(t.toLowerCase()) >= 0) found.push(t); });
    lower.split(/[^a-z’']+/).forEach(function (w) { if (SYN[w] && found.indexOf(SYN[w]) < 0) found.push(SYN[w]); });
    return found;
  }
  function runSearch(q, picked, minSpice) {
    var wanted = picked.slice();
    tropesFromText(q || '').forEach(function (t) { if (wanted.indexOf(t) < 0) wanted.push(t); });
    var STOP = { the: 1, and: 1, with: 1, for: 1, book: 1, books: 1, by: 1, any: 1, something: 1, want: 1, like: 1 };
    var words = (q || '').toLowerCase().replace(/[.,]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2 && !STOP[w]; });
    var res = BOOKS.filter(function (b) { return b.spice >= (minSpice || 0); }).map(function (b) {
      // Trope match: share of the wanted tropes this book has.
      var hits = wanted.filter(function (t) { return b.tropes.indexOf(t) >= 0; }).length;
      var tropeScore = wanted.length ? hits / wanted.length : 0;
      // Text match: title, author, series, genre and wine — so authors and titles always work.
      var hay = (b.title + ' ' + b.author + ' ' + b.series + ' ' + b.genre + ' ' + b.wine.name).toLowerCase();
      var textHits = words.filter(function (w) { return new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay); }).length;
      var textScore = words.length ? textHits / words.length : 0;
      var phrase = (q || '').toLowerCase().trim();
      var exact = phrase.length > 2 && (b.title.toLowerCase().indexOf(phrase) >= 0 || b.author.toLowerCase().indexOf(phrase) >= 0);
      var score = Math.round(Math.max(tropeScore, textScore) * 100);
      return { b: b, score: score, rank: score + (exact ? 50 : 0) + textHits };
    });
    var any = wanted.length || words.length;
    if (any) res = res.filter(function (r) { return r.score > 0; }).sort(function (a, z) { return z.rank - a.rank; });
    else res.sort(function (a, z) { return a.b.title.localeCompare(z.b.title); });
    return { results: res, wanted: wanted, scored: !!any };
  }

  /* ---------- views ---------- */
  var V = {};

  V.discover = function () {
    var pick = byId(CLUB.currentPickId);
    var sel = store('draftTropes') || [], spice = store('draftSpice') || 0;
    var featured = TROPES.slice(0, 10);
    view.innerHTML =
      '<div class="row between"><div class="brand"><img src="icons/logo.png" alt="Read Between the Wines Book Club logo"><div><div class="name">' + esc(CFG.appName) + '</div><div class="club" style="letter-spacing:1.5px;text-transform:none;font-size:11px">' + esc(CFG.appByline || '') + '</div></div></div>' +
      '<a class="icon-btn" href="#/account" aria-label="Your account" style="color:var(--gold);border:1px solid var(--line);flex-shrink:0"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg></a></div>' +
      FLOURISH +
      '<h1 class="h-display">What are you in the <em>mood</em> for tonight?</h1>' +
      '<form class="section" id="f"><label class="sr-only" for="q">Describe the book you want</label>' +
      '<div class="search">' + ICON.search + '<input id="q" name="q" type="search" autocomplete="off" placeholder="grumpy hero, small town, slow burn…"></div></form>' +
      '<div class="section"><span class="eyebrow">Tropes</span><div class="chips" id="chips">' +
      featured.map(function (t) { return '<button type="button" class="chip" aria-pressed="' + (sel.indexOf(t) >= 0) + '" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') +
      '<a class="chip more" href="#/tropes" style="display:inline-flex;align-items:center;text-decoration:none">+ All tropes</a></div></div>' +
      '<div class="section"><div class="row between"><span class="eyebrow">Spice level (at least)</span><span class="small" style="color:var(--gold)" id="sl">' + (spice ? spice + '+' : 'Any') + '</span></div>' +
      '<div class="spice" id="spice">' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-s="' + n + '" class="' + (n && n <= spice ? 'on' : '') + '" aria-pressed="' + (n === spice) + '">' + (n ? n : 'Any') + '</button>'; }).join('') + '</div></div>' +
      '<div class="section"><button class="btn btn-red btn-block" id="go">Find my next read</button></div>' +
      (pick ? '<div class="section"><a class="card result" href="#/book/' + pick.id + '" style="text-decoration:none;color:inherit">' + cover(pick, 'sm') +
        '<div class="info"><span class="eyebrow gold">This month’s club pick</span><span class="title">' + esc(pick.title) + '</span><span class="small muted">' + esc(meetupText()) + '</span>' + themeHTML() + '<span class="small muted">Pairing: ' + esc(pick.wine.name) + '</span></div></a></div>' : '') +
      '<div id="fyd"></div><div class="section" id="blogt"></div>';
    function go(e) {
      if (e) e.preventDefault();
      location.hash = searchHref(document.getElementById('q').value.trim(), sel, spice);
    }
    blogTeaser(document.getElementById('blogt'));
    forYou(document.getElementById('fyd'), true);
    document.getElementById('f').addEventListener('submit', go);
    document.getElementById('go').addEventListener('click', go);
    document.getElementById('chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      var t = b.getAttribute('data-t'), i = sel.indexOf(t);
      if (i >= 0) sel.splice(i, 1); else sel.push(t);
      b.setAttribute('aria-pressed', i < 0); store('draftTropes', sel);
    });
    document.getElementById('spice').addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      spice = +b.getAttribute('data-s'); store('draftSpice', spice);
      Array.prototype.forEach.call(this.children, function (c) { var n = +c.getAttribute('data-s'); c.className = n && n <= spice ? 'on' : ''; c.setAttribute('aria-pressed', n === spice); });
      document.getElementById('sl').textContent = spice ? spice + '+' : 'Any';
    });
  };

  V.tropes = function () {
    var sel = store('draftTropes') || [];
    view.innerHTML = '<div class="row"><a class="icon-btn" href="#/" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">All tropes</h1></div>' +
      '<div class="section"><div class="chips" id="chips">' + TROPES.map(function (t) { return '<button type="button" class="chip" aria-pressed="' + (sel.indexOf(t) >= 0) + '" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>' +
      '<div class="section"><a class="btn btn-red btn-block" id="go" href="#">Search these</a></div>';
    document.getElementById('chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      var t = b.getAttribute('data-t'), i = sel.indexOf(t);
      if (i >= 0) sel.splice(i, 1); else sel.push(t);
      b.setAttribute('aria-pressed', i < 0); store('draftTropes', sel);
    });
    document.getElementById('go').addEventListener('click', function (e) { e.preventDefault(); location.hash = searchHref('', sel, store('draftSpice') || 0); });
  };

  V.search = function (q) {
    var text = q.q || '', picked = q.t ? q.t.split('|') : [], minSpice = +(q.s || 0);
    var r = runSearch(text, picked, minSpice), saved = shelf();
    var libQuery = text || (r.wanted.length ? r.wanted.map(function (t) { return t.replace(' × ', ' '); }).join(' ') + ' romance' : '');
    var pills = r.wanted.map(function (t) { return '<a class="pill" style="text-decoration:none" href="' + searchHref(text, picked.filter(function (p) { return p !== t; }), minSpice) + '" aria-label="Remove ' + esc(t) + '">' + esc(t) + ' ×</a>'; });
    if (minSpice) pills.push('<a class="pill" style="text-decoration:none" href="' + searchHref(text, picked, 0) + '">Spice ' + minSpice + '+ ×</a>');
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="#/" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">' + (r.scored || minSpice ? 'Your matches' : 'Browse all') + '</h1></div>' +
      '<form id="f" style="margin-top:8px"><label class="sr-only" for="q">Search</label><div class="search">' + ICON.search + '<input id="q" type="search" value="' + esc(text) + '" placeholder="Search authors, titles, tropes, wine…"></div></form>' +
      (pills.length ? '<div class="chips" style="margin-top:10px">' + pills.join('') + '</div>' : '') +
      (q.add ? '<p class="note" style="margin-top:10px">Search a title or author, then tap <b>Read</b> or <b>Want to read</b> to put it on your shelves. <a href="#/shelf">Done</a></p>' : '') +
      '<p class="small muted" style="margin:12px 0">' + (libQuery ? 'Club-tagged · ' : '') + r.results.length + ' book' + (r.results.length === 1 ? '' : 's') + (r.scored ? ' · best match first' : '') + '</p>' +
      (r.results.length ? '<div class="list">' + r.results.map(function (x) {
        var b = x.b;
        return '<div class="card result">' + '<a href="#/book/' + b.id + '" tabindex="-1" aria-hidden="true">' + cover(b) + '</a>' +
          '<div class="info"><a class="title" href="#/book/' + b.id + '">' + esc(b.title) + '</a>' +
          '<span class="small muted">' + '<a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + ' · ' + esc(b.genre) + '</span>' +
          '<span>' + spiceDots(b.spice) + (r.scored ? ' <span class="small" style="color:var(--gold)">· ' + x.score + '% match</span>' : '') + '</span>' +
          '<span class="small muted">Pair with ' + esc(b.wine.name) + '</span>' +
          '<div class="actions"><a class="btn btn-gold" href="' + esc(buyLinks(b)[0].url) + '" target="_blank" rel="noopener sponsored">Buy</a>' +
          shelfButtons(b.id) + '</div></div></div>';
      }).join('') + '</div>' : '<div class="empty" style="padding:20px 10px"><h2>No club-tagged matches… yet</h2><p>Try fewer tropes or a lower spice level' + (libQuery ? ', or see the full library below.' : '.') + '</p></div>') +
      (libQuery ? '<div id="more" class="section" style="margin-top:26px"></div>' : '') +
      '<p class="disclosure">As an affiliate we may earn a commission when you buy through links in this app, at no extra cost to you. Tropes and spice levels are club tags and may differ from your read.</p>';
    document.getElementById('f').addEventListener('submit', function (e) { e.preventDefault(); location.hash = searchHref(document.getElementById('q').value.trim(), picked, minSpice); });
    view.onclick = onSave;
    loadCovers();
    if (libQuery) moreFromLibrary(document.getElementById('more'), libQuery, text ? 'More from the full library' : 'Possible matches · not verified');
  };
  // Quick shelving buttons for result cards: Read and Want to read.
  function shelfButtons(id) {
    var st = statusOf(id);
    return '<button class="btn ' + (st === 'read' ? 'btn-gold' : 'btn-ghost') + '" data-shelf="' + esc(id) + '" data-st="read" aria-pressed="' + (st === 'read') + '">' + (st === 'read' ? '\u2713 Read' : 'Read') + '</button>' +
      '<button class="btn ' + (st === 'want' ? 'btn-gold' : 'btn-ghost') + '" data-shelf="' + esc(id) + '" data-st="want" aria-pressed="' + (st === 'want') + '">' + (st === 'want' ? '\u2713 Want' : 'Want to read') + '</button>';
  }
  function onSave(e) {
    var b = e.target.closest('[data-shelf]'); if (!b) return;
    var id = b.getAttribute('data-shelf'), st = b.getAttribute('data-st'), off = statusOf(id) === st;
    setStatus(id, off ? null : st);
    toast(off ? 'Removed from your shelf' : st === 'read' ? 'Added to your bookcase' : 'Added to Want to read');
    var box = b.parentNode, buy = box.querySelector('a.btn');
    box.innerHTML = (buy ? buy.outerHTML : '') + shelfButtons(id);
  }

  V.book = function (q, id) {
    var b = byId(id);
    if (!b) { view.innerHTML = '<div class="empty"><h2>Book not found</h2><a href="#/">Back to Discover</a></div>'; return; }
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div>' +
      '<div class="book-head">' + cover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:28px;line-height:1.05">' + esc(b.title) + '</h1><span class="small muted">' + '<a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + ' · ' + esc(b.series) + '</span>' + spiceDots(b.spice) + '</div></div>' +
      '<div class="chips" style="margin-top:16px">' + b.tropes.map(function (t) { return '<a class="tag" style="text-decoration:none;color:var(--cream)" href="' + searchHref('', [t], 0) + '">' + esc(t) + '</a>'; }).join('') + '</div>' +
      '<div id="syn"></div>' +
      '<div style="margin-top:16px">' + statusRow(b.id) + '</div>' +
      '<div id="rv"></div><div id="sim"></div><div id="disc"></div>' +
      '<details class="cw" style="margin-top:14px"><summary>Content warnings <span style="color:var(--gold)">Show</span></summary><p>' + esc(b.warnings) + '</p></details>' +
      '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Pour while you read</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(b.wine.name) + ' · ' + esc(b.wine.style) + '</div><div class="small muted">' + esc(b.wine.why) + '</div></div></div>' +
      '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
      '<a class="card card-red row between" style="margin-top:14px;text-decoration:none;color:var(--cream)" href="#/community">Discuss this book <span style="color:var(--gold)">→</span></a>' +
      '<p class="disclosure">As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
    bindStatus(b.id, function () { V.book(q, id); });
    reviewSection(document.getElementById('rv'), b.id, b.title, b.author); discussSection(document.getElementById('disc'), b.id, b.title);
    synopsisSection(document.getElementById('syn'), b); similarSection(document.getElementById('sim'), b);
    loadCovers();
  };

  // An Open Library book page: use what search already found, then fill in the description.
  function olWork(gid) {
    var known = extSeen['gb:' + gid] || (store('extMeta') || {})['gb:' + gid];
    return fetch('https://openlibrary.org/works/' + gid + '.json').then(function (r) { if (!r.ok) throw new Error('x'); return r.json(); }).then(function (w) {
      var b = known ? Object.assign({}, known) : { id: 'gb:' + gid, gid: gid, src: 'ol', title: w.title || 'Untitled', author: '', year: '', pages: null,
        cats: (w.subjects || []).slice(0, 8).join(', '), img: w.covers && w.covers[0] > 0 ? 'https://covers.openlibrary.org/b/id/' + w.covers[0] + '-M.jpg' : '' };
      var d = w.description; b.desc = typeof d === 'string' ? d : (d && d.value) || b.desc || '';
      if (b.author || !(w.authors && w.authors[0])) return b;
      return fetch('https://openlibrary.org' + w.authors[0].author.key + '.json').then(function (r) { return r.json(); }).then(function (a) { b.author = a.name || 'Unknown author'; return b; }, function () { b.author = 'Unknown author'; return b; });
    }, function (err) { if (known) return known; throw err; });
  }
  // Book page for any book in the full library (not yet tagged by the club).
  V.ext = function (q, gid) {
    view.innerHTML = '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div><p class="muted">Loading…</p>';
    var el = view;
    var load = isOL(gid) ? olWork(gid) : gbFetch('volumes/' + encodeURIComponent(gid)).then(gbBook, function (err) {
      var known = extSeen['gb:' + gid] || (store('extMeta') || {})['gb:' + gid]; if (known) return known; throw err;
    });
    load.then(function (b) {
      if (!el.isConnected) return;
      extSeen[b.id] = b;
      var wine = suggestWine(b);
      var desc = plainText(b.desc);
      el.innerHTML =
        '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div>' +
        '<div class="book-head">' + extCover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:26px;line-height:1.05">' + esc(b.title) + '</h1>' +
        '<span class="small muted"><a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + (b.year ? ' · ' + esc(b.year) : '') + (b.pages ? ' · ' + b.pages + ' pages' : '') + '</span>' +
        '<span class="small" style="color:var(--gold)">Spice: not rated yet</span></div></div>' +
        '<div id="syn"></div>' +
        '<div style="margin-top:16px">' + statusRow(b.id) + '</div>' +
        '<div id="rv"></div><div id="sim"></div><div id="disc"></div>' +
        '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Suggested pairing</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(wine.name) + ' · ' + esc(wine.style) + '</div><div class="small muted">' + esc(wine.why) + '</div></div></div>' +
        '<div class="section"><span class="eyebrow">Help tag this book \u00b7 which tropes fit?</span><div class="chips" id="vote">' +
        TROPES.map(function (t) { return '<button type="button" class="chip" aria-pressed="false" data-t="' + esc(t) + '">' + esc(t) + '<span class="n" style="opacity:.75"></span></button>'; }).join('') + '</div>' +
        '<p class="small muted" style="margin:0" id="vnote">' + (signedIn() ? 'Tap every trope that fits. Numbers show how many readers agree.' : 'Numbers show how many readers agree. <a href="#/account">Sign in</a> to add your votes.') + '</p></div>' +
        '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
        '<p class="disclosure">Book details from ' + (b.src === 'ol' ? 'Open Library' : 'Google Books') + '. As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
      bindStatus(b.id, function () { V.ext(q, gid); });
      reviewSection(document.getElementById('rv'), b.id, b.title, b.author); discussSection(document.getElementById('disc'), b.id, b.title);
      synopsisSection(document.getElementById('syn'), b); similarSection(document.getElementById('sim'), b);
      var voteBox = document.getElementById('vote'), mine = [];
      function paintVotes(tally) {
        Array.prototype.forEach.call(voteBox.querySelectorAll('[data-t]'), function (c) {
          var t = c.getAttribute('data-t'), n = tally[t] || 0;
          c.querySelector('.n').textContent = n ? ' \u00b7 ' + n : '';
          c.setAttribute('aria-pressed', mine.indexOf(t) >= 0);
        });
      }
      function loadVotes() {
        if (!sb) return;
        var mineP = signedIn() ? sb.from('trope_votes').select('trope').eq('book_key', b.id) : Promise.resolve({ data: [] });
        Promise.all([sb.rpc('trope_tally', { key: b.id }), mineP]).then(function (res) {
          if (!voteBox.isConnected) return;
          var tally = {}; (res[0].data || []).forEach(function (x) { tally[x.trope] = x.votes; });
          mine = (res[1].data || []).map(function (x) { return x.trope; });
          paintVotes(tally);
        });
      }
      loadVotes();
      voteBox.addEventListener('click', function (e) {
        var c = e.target.closest('[data-t]'); if (!c) return;
        if (!signedIn()) { toast('Sign in to vote on tropes'); location.hash = '#/account'; return; }
        var t = c.getAttribute('data-t'), on = mine.indexOf(t) >= 0;
        (on ? sb.from('trope_votes').delete().eq('book_key', b.id).eq('trope', t) : sb.from('trope_votes').insert({ book_key: b.id, trope: t })).then(function (r) {
          if (r.error && !/duplicate/i.test(r.error.message)) { toast(errText(r.error)); return; }
          loadVotes();
        });
      });
    }).catch(function () { if (el.isConnected) el.innerHTML = '<div class="empty"><h2>Couldn’t load this book</h2><p>Check your connection and try again.</p><a href="#/search">Back to search</a></div>'; });
  };

  /* ---------- My shelf: the bookcase ---------- */
  var SPINE_COLORS = ['#7A0E1E', '#4A0A14', '#2B2324', '#13251F', '#5C1F3A', '#6E4A16', '#1F2A44', '#3B1020', '#C41E3A'];
  function hash(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); }
  function bookFor(id, meta) { return id.indexOf('gb:') === 0 ? meta[id] : byId(id); }
  function bookHref(b) { return b.gid ? '#/ext/' + esc(b.gid) : '#/book/' + b.id; }
  var BOOKEND_L = '<svg class="bookend" viewBox="0 0 30 124" aria-hidden="true"><defs><linearGradient id="beg" x1="0" x2="1"><stop offset="0" stop-color="#2A040B"/><stop offset=".45" stop-color="#A3122E"/><stop offset="1" stop-color="#2A040B"/></linearGradient><linearGradient id="bef" x1="0" x2="1"><stop offset="0" stop-color="#8C6420"/><stop offset=".5" stop-color="#F3D27A"/><stop offset="1" stop-color="#8C6420"/></linearGradient></defs><path d="M11 6h8v28c0 5 10 9 10 20v64a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V54c0-11 10-15 10-20z" fill="url(#beg)" stroke="#E0B04A"/><path d="M10 0h10v18H10z" fill="url(#bef)"/><rect x="4" y="66" width="22" height="26" rx="2" fill="#F6EAD3" stroke="#E0B04A"/><path d="M15 85c-2.5-1.6-3.4-2.5-3.4-3.4a1.4 1.4 0 0 1 3.4-.5a1.4 1.4 0 0 1 3.4.5c0 .9-.9 1.8-3.4 3.4z" fill="#C41E3A"/><path d="M7 58c0-6 4-9 6-12v66H9a2 2 0 0 1-2-2z" fill="#fff" opacity=".12"/></svg>';
  var BOOKEND_R = '<svg class="bookend" viewBox="0 0 34 124" aria-hidden="true"><defs><linearGradient id="ber" x1="0" x2="1"><stop offset="0" stop-color="#8C6420"/><stop offset=".55" stop-color="#F3D27A"/><stop offset="1" stop-color="#6E4A16"/></linearGradient></defs><path d="M2 124V30C2 14 14 4 30 4h2v120z" fill="url(#ber)" stroke="#5A3E12"/><path d="M8 124V34C8 20 18 11 30 10" fill="none" stroke="#5A3E12" stroke-width=".8" opacity=".6"/><path d="M19 52c-6-4-8-6-8-8.5a3.5 3.5 0 0 1 8-1.2a3.5 3.5 0 0 1 8 1.2c0 2.5-2 4.5-8 8.5z" fill="#7A0E1E" stroke="#5A3E12" stroke-width=".6"/><text x="19" y="78" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="7" font-weight="700" fill="#4A2E0A" transform="rotate(-90 19 78)">RBTW</text></svg>';
  function spine(b, id) {
    var h = hash(id), color = SPINE_COLORS[h % SPINE_COLORS.length];
    var height = 104 + (h % 5) * 7, width = 26 + (h >> 3) % 4 * 4;
    var light = color === '#C41E3A' || color === '#6E4A16';
    return '<a class="spine" href="' + bookHref(b) + '" title="' + esc(b.title) + '" style="height:' + height + 'px;width:' + width + 'px;background:' + color + ';color:' + (light ? '#F6EAD3' : '#E0B04A') + '"><span>' + esc(b.title) + '</span></a>';
  }
  /* ---------- picked for you (from the books you've read) ---------- */
  var GENRE_WORDS = ['romantasy', 'fantasy', 'romance', 'contemporary', 'dark romance', 'thriller', 'historical', 'paranormal', 'sports', 'mystery', 'horror', 'sci-fi'];
  function tasteProfile() {
    var m = shelfMap(), meta = store('extMeta') || {}, t = { tropes: {}, genres: {}, authors: {}, spice: [], titles: {}, count: 0 };
    Object.keys(m).forEach(function (k) {
      if (m[k] !== 'read' && m[k] !== 'reading') return;
      var b = bookFor(k, meta); if (!b) return;
      t.count++; t.titles[String(b.title).toLowerCase()] = 1;
      var au = String(b.author || '').split(',')[0].trim(); if (au && !/unknown/i.test(au)) t.authors[au] = (t.authors[au] || 0) + 1;
      if (b.gid) {
        tropesFromText([b.title, b.cats, plainText(b.desc).slice(0, 600)].join(' ')).forEach(function (x) { t.tropes[x] = (t.tropes[x] || 0) + 1; });
        var c = String(b.cats || '').toLowerCase(); GENRE_WORDS.forEach(function (g) { if (c.indexOf(g) >= 0) t.genres[g] = (t.genres[g] || 0) + 1; });
      } else {
        (b.tropes || []).forEach(function (x) { t.tropes[x] = (t.tropes[x] || 0) + 2; });
        if (b.genre) t.genres[b.genre.toLowerCase()] = (t.genres[b.genre.toLowerCase()] || 0) + 2;
        if (b.spice != null) t.spice.push(b.spice);
      }
    });
    function top(o, n) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n); }
    t.topTropes = top(t.tropes, 3); t.topGenres = top(t.genres, 2); t.topAuthors = top(t.authors, 2);
    t.avgSpice = t.spice.length ? t.spice.reduce(function (a, b) { return a + b; }, 0) / t.spice.length : null;
    return t;
  }
  function clubPicks(t) {
    var m = shelfMap();
    return BOOKS.filter(function (b) { return !m[b.id]; }).map(function (b) {
      var shared = (b.tropes || []).filter(function (x) { return t.tropes[x]; });
      var s = shared.reduce(function (a, x) { return a + t.tropes[x]; }, 0);
      if (b.genre && t.genres[b.genre.toLowerCase()]) s += 2;
      var au = b.author.split(',')[0].trim(); if (t.authors[au]) s += 4;
      if (t.avgSpice != null && b.spice != null) s -= Math.abs(b.spice - t.avgSpice) * 0.6;
      var why = t.authors[au] ? 'More from ' + au : shared.length ? shared.slice(0, 2).join(' · ') : '';
      return { b: b, s: s, why: why };
    }).filter(function (x) { return x.s > 0.9 && x.why; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 5);
  }
  var picksMem = {};
  function libraryPicks(t) {
    var sig = [t.topAuthors.join('|'), t.topTropes.join('|'), t.topGenres.join('|')].join('#');
    if (picksMem[sig]) return picksMem[sig];
    var saved = store('picks'); if (saved && saved.sig === sig && Date.now() - saved.at < 12 * 3600 * 1000) return (picksMem[sig] = Promise.resolve(saved.list));
    var genre = t.topGenres[0] && t.topGenres[0] !== 'romance' ? t.topGenres[0] + ' romance' : 'romance';
    var qs = [];
    t.topAuthors.slice(0, 1).forEach(function (a) { qs.push({ q: 'inauthor:"' + a + '"', why: 'More from ' + a }); var ra = readalikesOf(a).authors[0]; if (ra) qs.push({ q: 'inauthor:"' + ra + '"', why: 'If you like ' + a + ', try ' + ra }); });
    t.topTropes.slice(0, 2).forEach(function (x) { qs.push({ q: x.replace('×', '') + ' ' + genre, why: x }); });
    if (!qs.length) qs.push({ q: genre, why: 'Because you read ' + genre });
    var out = [], seen = {};
    picksMem[sig] = qs.reduce(function (p, item) {
      return p.then(function () {
        return gbSearch(item.q).then(function (list) {
          list.slice(0, 6).forEach(function (b) {
            var k = normKey(b.title, b.author);
            if (seen[k] || t.titles[String(b.title).toLowerCase()] || statusOf(b.id)) return;
            seen[k] = 1; out.push({ b: b, why: item.why });
          });
        }, function () {});
      });
    }, Promise.resolve()).then(function () {
      var list = out.slice(0, 10); if (list.length) store('picks', { sig: sig, at: Date.now(), list: list }); return list;
    });
    return picksMem[sig];
  }
  function pickCard(x) {
    var b = x.b, href = b.gid ? '#/ext/' + esc(b.gid) : '#/book/' + esc(b.id);
    if (b.gid) extSeen[b.id] = b;
    return '<div class="card result"><a href="' + href + '" tabindex="-1" aria-hidden="true">' + (b.gid ? extCover(b) : cover(b)) + '</a><div class="info">' +
      '<a class="title" href="' + href + '">' + esc(b.title) + '</a><span class="small muted">' + esc(b.author) + '</span>' +
      (x.why ? '<span class="small" style="color:var(--gold)">' + esc(x.why) + '</span>' : '') +
      '<div class="actions">' + shelfButtons(b.id) + '</div></div></div>';
  }
  // Fills `el` with picks. `compact` shows fewer (for Discover).
  function forYou(el, compact) {
    if (!el) return;
    var t = tasteProfile();
    if (!t.count) { el.innerHTML = compact ? '' : '<div class="section"><span class="eyebrow">Picked for you</span><p class="small muted" style="margin:6px 0 0">Mark a few books as <b>Read</b> and we’ll suggest more you’ll love.</p></div>'; return; }
    var club = clubPicks(t).slice(0, compact ? 2 : 5);
    var like = t.topTropes.length ? t.topTropes.join(', ') : t.topGenres.length ? t.topGenres.join(', ') : t.topAuthors.join(', ');
    el.innerHTML = '<div class="section"><div class="row between"><span class="eyebrow">Picked for you</span>' + (compact ? '<a class="small" href="#/shelf">See all</a>' : '') + '</div>' +
      (like ? '<p class="small muted" style="margin:4px 0 10px">From the ' + t.count + ' book' + (t.count === 1 ? '' : 's') + ' you’ve read — you like ' + esc(like) + '.</p>' : '') +
      '<div class="list" id="fyl">' + club.map(pickCard).join('') + '</div><div id="fym"><p class="small muted">Finding more in the full library…</p></div></div>';
    loadCovers();
    el.onclick = onSave;
    libraryPicks(t).then(function (list) {
      var more = el.querySelector('#fym'); if (!more || !more.isConnected) return;
      list = list.filter(function (x) { return !statusOf(x.b.id); }).slice(0, compact ? 3 : 8);
      more.innerHTML = list.length ? '<div class="list" style="margin-top:10px">' + list.map(pickCard).join('') + '</div>' :
        (club.length ? '' : '<p class="small muted">No suggestions right now — try again later, or mark a few more books as Read.</p>');
    });
  }

  /* ---------- the story (synopsis) and "if you liked this" ---------- */
  var READALIKES = window.RBTW_READALIKES || [];
  function normAuthor(a) { return String(a || '').split(',')[0].trim().toLowerCase().replace(/[^a-z]/g, ''); }
  // Other authors grouped with this one, plus the group label.
  function readalikesOf(author) {
    var me = normAuthor(author), out = [], label = '';
    READALIKES.forEach(function (g) {
      if (!g.authors.some(function (a) { return normAuthor(a) === me; })) return;
      if (!label) label = g.label;
      g.authors.forEach(function (a) { if (normAuthor(a) !== me && out.indexOf(a) < 0) out.push(a); });
    });
    return { authors: out, label: label };
  }
  function sameGroup(a1, a2) {
    var x = normAuthor(a1), y = normAuthor(a2);
    return READALIKES.some(function (g) { var n = g.authors.map(normAuthor); return n.indexOf(x) >= 0 && n.indexOf(y) >= 0; });
  }
  function bookTropes(b) { return b.gid ? tropesFromText([b.title, b.cats, plainText(b.desc).slice(0, 800)].join(' ')) : (b.tropes || []); }

  // A short synopsis: the club sheet's Synopsis column, else Google Books / Open Library, remembered on the device.
  var synCache = store('syn') || {};
  function findSynopsis(b) {
    if (b.gid) return Promise.resolve(plainText(b.desc));
    if (b.synopsis) return Promise.resolve(b.synopsis);
    if (synCache[b.id]) return Promise.resolve(synCache[b.id]);
    var q = 'intitle:' + b.title.split(':')[0] + ' inauthor:' + normAuthorLast(b.author);
    return gbFetch('volumes?printType=books&maxResults=5&q=' + encodeURIComponent(q)).then(function (d) {
      var hit = (d.items || []).map(function (v) { return v.volumeInfo || {}; }).filter(function (i) { return i.description && i.description.length > 80; })[0];
      return hit ? plainText(hit.description) : '';
    }, function () {
      return olSearch(q, 1).then(function (l) { return l[0] ? olWork(l[0].gid).then(function (w) { return plainText(w.desc); }) : ''; });
    }).then(function (t) { if (t) { synCache[b.id] = t; store('syn', synCache); } return t; }, function () { return ''; });
  }
  function normAuthorLast(a) { return String(a || '').split(/[,&]/)[0].trim().split(' ').slice(-1)[0]; }
  function synopsisSection(el, b) {
    if (!el) return;
    el.innerHTML = '<div class="section"><span class="eyebrow">The story</span><p class="small muted" style="margin:6px 0 0">Loading the synopsis…</p></div>';
    findSynopsis(b).then(function (text) {
      if (!el.isConnected) return;
      text = String(text || '').trim();
      if (!text) { el.innerHTML = ''; return; }
      var long = text.length > 420;
      el.innerHTML = '<div class="section"><span class="eyebrow">The story</span><p class="synopsis' + (long ? ' clamp' : '') + '" style="white-space:pre-line">' + esc(text.length > 2500 ? text.slice(0, 2500) + '…' : text) + '</p>' +
        (long ? '<button class="link-btn" type="button" id="synmore">Read more</button>' : '') + '</div>';
      var m = el.querySelector('#synmore');
      if (m) m.addEventListener('click', function () { var p = el.querySelector('.synopsis'); var open = p.classList.toggle('clamp'); m.textContent = open ? 'Read more' : 'Show less'; });
    });
  }

  var simMem = {};
  function similarSection(el, b) {
    if (!el) return;
    var meta = store('extMeta') || {}, m = shelfMap(), myTropes = bookTropes(b), ra = readalikesOf(b.author), au = String(b.author || '').split(',')[0].trim();
    // 1. Books on your Read shelf that this one is like.
    var yours = Object.keys(m).filter(function (k) { return (m[k] === 'read' || m[k] === 'reading') && k !== b.id; }).map(function (k) { return bookFor(k, meta); }).filter(Boolean).map(function (r) {
      var shared = bookTropes(r).filter(function (x) { return myTropes.indexOf(x) >= 0; });
      var why = normAuthor(r.author) === normAuthor(b.author) ? 'same author' : sameGroup(r.author, b.author) ? 'readers of ' + String(r.author).split(',')[0] + ' love ' + au : shared.length >= 2 ? shared.slice(0, 2).join(' · ') : '';
      return { r: r, why: why, s: (why === 'same author' ? 5 : 0) + (sameGroup(r.author, b.author) ? 3 : 0) + shared.length };
    }).filter(function (x) { return x.why; }).sort(function (a, c) { return c.s - a.s; }).slice(0, 2);
    // 2. Club books like this one.
    var club = BOOKS.filter(function (c) { return c.id !== b.id && c.title !== b.title && statusOf(c.id) !== 'read'; }).map(function (c) {
      var shared = (c.tropes || []).filter(function (x) { return myTropes.indexOf(x) >= 0; });
      var s = shared.length * 2 + (normAuthor(c.author) === normAuthor(b.author) ? 5 : 0) + (sameGroup(c.author, b.author) ? 3 : 0) + (b.genre && c.genre === b.genre ? 1 : 0);
      var why = normAuthor(c.author) === normAuthor(b.author) ? 'More from ' + au : sameGroup(c.author, b.author) ? 'If you like ' + au : shared.slice(0, 2).join(' · ');
      return { b: c, s: s, why: why };
    }).filter(function (x) { return x.s >= 3 && x.why; }).sort(function (a, c) { return c.s - a.s; }).slice(0, 3);
    el.innerHTML = '<div class="section"><span class="eyebrow">If you liked this, you’ll like…</span>' +
      (yours.length ? '<div class="card like-yours">' + yours.map(function (x) {
        return '<p class="small" style="margin:0">Like <a href="' + (x.r.gid ? '#/ext/' + esc(x.r.gid) : '#/book/' + esc(x.r.id)) + '"><b>' + esc(x.r.title) + '</b></a>, which you’ve read <span class="muted">(' + esc(x.why) + ')</span></p>';
      }).join('') + '</div>' : '') +
      (ra.label ? '<p class="small muted" style="margin:6px 0 8px">Readers of ' + esc(au) + ' also love ' + esc(ra.authors.slice(0, 3).join(', ')) + ' — ' + esc(ra.label) + '.</p>' : '') +
      '<div class="list" style="margin-top:8px">' + club.map(pickCard).join('') + '</div><div id="simlib"><p class="small muted">Finding similar books…</p></div></div>';
    el.onclick = onSave;
    loadCovers();
    // 3. The full library: more by this author, then read-alike authors (or matching tropes).
    var key = b.id;
    if (!simMem[key]) {
      var seed = 0; for (var i = 0; i < b.title.length; i++) seed += b.title.charCodeAt(i);
      var close = ra.authors.slice(0, 5); // the closest group comes first
      var others = close.slice(seed % Math.max(1, close.length)).concat(close).slice(0, 2);
      var qs = [{ q: 'inauthor:"' + au + '"', why: 'More from ' + au }].concat(others.map(function (a) { return { q: 'inauthor:"' + a + '"', why: 'If you like ' + au + ', try ' + a }; }));
      if (!others.length && myTropes.length) qs.push({ q: myTropes.slice(0, 2).join(' ').replace('×', '') + ' romance', why: myTropes.slice(0, 2).join(' · ') });
      var out = [], seen = {}; seen[normKey(b.title, b.author)] = 1;
      club.forEach(function (x) { seen[normKey(x.b.title, x.b.author)] = 1; });
      simMem[key] = qs.reduce(function (p, it) {
        return p.then(function () {
          return gbSearch(it.q).then(function (list) {
            var n = 0;
            list.forEach(function (x) {
              var k = normKey(x.title, x.author);
              if (n >= 3 || seen[k] || x.id === b.id || normAuthor(x.author) !== normAuthor(it.q.replace(/^inauthor:"|"$/g, '')) && it.q.indexOf('inauthor:') === 0) return;
              seen[k] = 1; n++; out.push({ b: x, why: it.why });
            });
          }, function () {});
        });
      }, Promise.resolve()).then(function () { return out; });
    }
    simMem[key].then(function (list) {
      var box = el.querySelector('#simlib'); if (!box || !box.isConnected) return;
      list = list.filter(function (x) { return x.b.id !== b.id && statusOf(x.b.id) !== 'read'; }).slice(0, 8);
      box.innerHTML = list.length ? '<div class="list" style="margin-top:10px">' + list.map(pickCard).join('') + '</div>' :
        (club.length ? '' : '<p class="small muted">No similar books found right now.</p>');
      loadCovers();
    });
  }

  V.shelf = function () {
    var meta = store('extMeta') || {}, m = shelfMap(), fin = store('finished') || {};
    function list(status) {
      return Object.keys(m).filter(function (k) { return m[k] === status; }).map(function (k) { return { id: k, b: bookFor(k, meta) }; }).filter(function (x) { return x.b; });
    }
    var read = list('read').sort(function (x, y) { return String(fin[x.id] || '').localeCompare(String(fin[y.id] || '')); });
    var reading = list('reading'), want = list('want');
    var year = String(new Date().getFullYear());
    var thisYear = read.filter(function (x) { return String(fin[x.id] || '').indexOf(year) === 0; }).length;
    // Fit spines per shelf to the screen width.
    var inner = Math.min(560, window.innerWidth) - 40 - 24 - 72;
    var perRow = Math.max(4, Math.floor(inner / 36));
    function bookcase(items, label, empty) {
      var rows = []; for (var i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
      if (!rows.length) rows.push([]);
      return '<div class="bookcase" role="list" aria-label="' + esc(label) + '">' + rows.map(function (row) {
        return '<div class="case-row"><div class="case-books">' + BOOKEND_L +
          (row.length ? row.map(function (x) { return '<span role="listitem">' + spine(x.b, x.id) + '</span>'; }).join('') : '<span class="case-empty">' + empty + '</span>') +
          BOOKEND_R + '</div><div class="plank"></div></div>';
      }).join('') + '</div>';
    }
    function card(x) {
      var b = x.b;
      return '<a class="card result" href="' + bookHref(b) + '" style="text-decoration:none;color:inherit">' + (b.gid ? extCover(b, 'sm') : cover(b, 'sm')) +
        '<div class="info"><span class="title">' + esc(b.title) + '</span><span class="small muted">' + esc(b.author) + '</span>' +
        (b.gid ? '' : spiceDots(b.spice)) + '<span class="small muted">Pair with ' + esc(b.gid ? suggestWine(b).name : b.wine.name) + '</span></div></a>';
    }
    view.innerHTML =
      '<div class="row between"><h1 class="h-page">My bookcase</h1><a class="btn btn-gold" style="min-height:40px;font-size:13px" href="#/search?add=1">+ Add books</a></div>' +
      '<p class="small" style="margin:4px 0 0"><a href="#/import">Import from Goodreads, Kindle or a list</a></p>' +
      (signedIn() ? '' : '<p class="small" style="margin:6px 0 0"><a href="#/account">Sign in</a> to keep your shelves on every device.</p>') +
      '<p class="small muted" style="margin:4px 0 0">' + read.length + ' book' + (read.length === 1 ? '' : 's') + ' read' + (thisYear ? ' · ' + thisYear + ' this year' : '') + '</p>' +
      bookcase(read, 'Books you\u2019ve read', 'Books you mark as <b>Read</b> stand here.') +
      (reading.length ? '<div class="section"><span class="eyebrow">Reading now</span><div class="list">' + reading.map(card).join('') + '</div></div>' : '') +
      '<div class="section"><div class="row between"><span class="eyebrow">Want to read</span><span class="small muted">' + want.length + ' book' + (want.length === 1 ? '' : 's') + '</span></div>' +
      bookcase(want, 'Books you want to read', 'Books you mark as <b>Want to read</b> wait here.') + '</div>' +
      '<div id="foryou"></div>' +
      (signedIn() ? '<p class="small muted" style="margin-top:20px">Synced to your account — it follows you to every device.</p>' : '<p class="note" style="margin-top:20px">Saved on this device. <a href="#/account">Sign in</a> to keep your bookcase on every device.</p>');
    forYou(document.getElementById('foryou'));
    loadCovers();
  };


  /* ---------- import books (Goodreads / Kindle file, or pasted titles) ---------- */
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, i, c;
    text = String(text).replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  function cleanTitle(t) { return String(t || '').replace(/\s*[\(\[][^\)\]]*[\)\]]\s*$/g, '').replace(/\s*[\(\[][^\)\]]*[\)\]]\s*$/g, '').trim(); }
  // Turn a file into [{title, author, isbn, status|null, date}]; status comes from Goodreads shelves.
  function importRows(text) {
    var rows = parseCSV(text); if (rows.length < 2) return { kind: 'none', items: [] };
    var h = rows[0].map(function (x) { return String(x).trim().toLowerCase(); });
    function col(re) { for (var k = 0; k < h.length; k++) if (re.test(h[k])) return k; return -1; }
    var ti = col(/^title$/); if (ti < 0) ti = col(/title/);
    var ai = col(/^author$/); if (ai < 0) ai = col(/author/);
    var shelfI = col(/^exclusive shelf$/), isbnI = col(/^isbn13$/), dateI = col(/^date read$/);
    if (ti < 0) return { kind: 'none', items: [] };
    var kind = shelfI >= 0 ? 'goodreads' : 'kindle';
    var map = { 'read': 'read', 'currently-reading': 'reading', 'to-read': 'want' };
    var items = rows.slice(1).map(function (r) {
      var d = dateI >= 0 ? String(r[dateI] || '').trim().replace(/\//g, '-') : '';
      return { title: String(r[ti] || '').trim(), author: ai >= 0 ? String(r[ai] || '').split(/[,;&]| and /)[0].trim() : '',
        isbn: isbnI >= 0 ? String(r[isbnI] || '').replace(/\D/g, '') : '',
        status: kind === 'goodreads' ? (map[String(r[shelfI] || '').trim().toLowerCase()] || 'want') : null,
        date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00.000Z' : null };
    }).filter(function (x) { return x.title; });
    return { kind: kind, items: items };
  }
  function pastedRows(text) {
    return String(text).split(/\n/).map(function (l) {
      l = l.replace(/^\s*(\d+[\.\)]|[-*•])\s*/, '').trim(); if (!l) return null;
      var m = l.match(/^(.*?)\s+(?:by|-|–|—)\s+([^-–—]+)$/i);
      return m ? { title: m[1].trim(), author: m[2].trim(), isbn: '', status: null, date: null } : { title: l, author: '', isbn: '', status: null, date: null };
    }).filter(Boolean);
  }
  function normKey(t, a) { return (cleanTitle(t) + '|' + String(a || '').split(',')[0]).toLowerCase().replace(/[^a-z0-9|]/g, ''); }
  function gbFirst(q) {
    return gbFetch('volumes?printType=books&maxResults=1&q=' + encodeURIComponent(q))
      .then(function (d) { return d.items && d.items[0] ? gbBook(d.items[0]) : null; }, function () { return olSearch(q, 1).then(function (l) { return l[0] || null; }); });
  }
  // Club books first, then the full library (ISBN, then title + author, then a loose search).
  function matchBook(x) {
    var t = cleanTitle(x.title), club = byTitle(t) || byTitle(x.title);
    if (club) return Promise.resolve({ id: club.id, b: club });
    var tries = [];
    if (x.isbn.length >= 10) tries.push('isbn:' + x.isbn);
    tries.push('intitle:' + t.split(':')[0] + (x.author ? ' inauthor:' + x.author.split(' ').slice(-1)[0] : ''));
    tries.push(t + ' ' + x.author);
    function next(i) {
      if (i >= tries.length) return Promise.resolve(null);
      return gbFirst(tries[i]).then(function (b) { return b ? { id: b.id, b: b } : next(i + 1); }, function () { return next(i + 1); });
    }
    return next(0);
  }
  var IMPORT_MAX = 400;
  V.import = function (q) {
    var mode = q.from === 'paste' ? 'paste' : 'file', pending = null;
    function draw() {
      view.innerHTML =
        '<a class="small" href="#/shelf">‹ My bookcase</a><h1 class="h-page" style="margin-top:6px">Import books</h1>' +
        '<p class="small muted" style="margin:4px 0 14px">Bring in the books you’ve already got, from Goodreads, Kindle or a list.</p>' +
        '<div class="seg" role="tablist"><button data-m="file" aria-selected="' + (mode === 'file') + '">Upload a file</button><button data-m="paste" aria-selected="' + (mode === 'paste') + '">Paste titles</button></div>' +
        (mode === 'file' ?
          '<details class="cw" style="margin-top:14px"><summary>From Goodreads <span class="small muted">(easiest)</span></summary><p class="small muted">On a computer, open Goodreads → <b>My Books</b> → <b>Import and export</b> (under Tools) → <b>Export Library</b>. Download the file and choose it below. Your Read and Want to read shelves come across as they are.</p></details>' +
          '<details class="cw"><summary>From Kindle</summary><p class="small muted">On a computer in Chrome, add a free Kindle library exporter extension (search the Chrome Web Store for “Kindle library export CSV”), open your Kindle library at read.amazon.com, export the CSV and choose it below. Kindle lists what you own, so you pick which shelf the books go on.</p></details>' +
          '<label class="small muted" for="imf" style="display:block;margin-top:12px">Your file (.csv)</label><input class="field" id="imf" type="file" accept=".csv,text/csv">'
          :
          '<label class="small muted" for="imt" style="display:block;margin-top:14px">One book per line. Adding the author helps: <i>Fourth Wing by Rebecca Yarros</i></label>' +
          '<textarea class="field" id="imt" rows="8" placeholder="Fourth Wing by Rebecca Yarros&#10;Icebreaker&#10;Credence - Penelope Douglas"></textarea>') +
        '<div id="imshelf" style="margin-top:12px"' + (mode === 'file' ? ' hidden' : '') + '><span class="small muted">Put these books on</span>' +
          '<div class="seg" style="margin-top:6px"><button data-to="read" aria-selected="false">Read</button><button data-to="want" aria-selected="true">Want to read</button></div></div>' +
        '<button class="btn btn-gold" id="imgo" style="width:100%;margin-top:16px">Find my books</button>' +
        '<div id="imout" style="margin-top:16px" aria-live="polite"></div>';
      bind();
    }
    function target() { var s = view.querySelector('[data-to][aria-selected="true"]'); return s ? s.getAttribute('data-to') : 'want'; }
    function bind() {
      view.querySelector('[data-m]').parentNode.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b && b.getAttribute('data-m') !== mode) { mode = b.getAttribute('data-m'); draw(); } });
      view.querySelector('#imshelf').addEventListener('click', function (e) { var b = e.target.closest('[data-to]'); if (!b) return; view.querySelectorAll('[data-to]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); });
      var f = view.querySelector('#imf');
      if (f) f.addEventListener('change', function () {
        var file = f.files && f.files[0]; if (!file) return;
        var rd = new FileReader();
        rd.onload = function () {
          pending = importRows(rd.result);
          var out = view.querySelector('#imout');
          if (!pending.items.length) { out.innerHTML = '<p class="note">That file doesn’t look like a book list. Choose the CSV from Goodreads or your Kindle exporter.</p>'; return; }
          view.querySelector('#imshelf').hidden = pending.kind === 'goodreads';
          out.innerHTML = '<p class="small muted">' + (pending.kind === 'goodreads' ? 'Goodreads file' : 'Book list') + ' with ' + pending.items.length + ' book' + (pending.items.length === 1 ? '' : 's') + '. Tap <b>Find my books</b>.</p>';
        };
        rd.readAsText(file);
      });
      view.querySelector('#imgo').addEventListener('click', function () {
        var items;
        if (mode === 'paste') items = pastedRows(view.querySelector('#imt').value);
        else items = pending ? pending.items : [];
        if (!items.length) { toast(mode === 'paste' ? 'Paste at least one title' : 'Choose your file first'); return; }
        find(items.slice(0, IMPORT_MAX), items.length > IMPORT_MAX);
      });
    }
    function find(items, capped) {
      var btn = view.querySelector('#imgo'), out = view.querySelector('#imout');
      btn.disabled = true;
      var meta = store('extMeta') || {}, have = {}, m = shelfMap();
      Object.keys(m).forEach(function (k) { var b = bookFor(k, meta); have[k] = 1; if (b) have[normKey(b.title, b.author)] = 1; });
      var to = target(), results = new Array(items.length), done = 0, idx = 0, seen = {};
      function step() {
        if (idx >= items.length) return Promise.resolve();
        var i = idx++, x = items[i];
        return matchBook(x).then(function (r) { results[i] = r; }, function () { results[i] = null; }).then(function () {
          done++; if (out.isConnected) out.innerHTML = '<p class="small muted">Finding your books… ' + done + ' of ' + items.length + '</p>';
          return step();
        });
      }
      out.innerHTML = '<p class="small muted">Finding your books… 0 of ' + items.length + '</p>';
      Promise.all([step(), step(), step(), step()]).then(function () {
        if (!out.isConnected) return;
        var found = [], missing = [], already = 0;
        items.forEach(function (x, i) {
          var r = results[i]; if (!r) { missing.push(x); return; }
          var k = normKey(r.b.title, r.b.author);
          if (have[r.id] || have[k] || have[normKey(x.title, x.author)]) { already++; return; }
          if (seen[r.id] || seen[k]) return; seen[r.id] = seen[k] = 1;
          found.push({ id: r.id, b: r.b, status: x.status || to, date: x.date });
        });
        btn.disabled = false;
        if (!found.length) {
          out.innerHTML = '<p class="note">' + (already ? already + ' already on your shelves. ' : '') + (missing.length ? 'Couldn’t find ' + missing.length + '.' : 'Nothing new to add.') + '</p>' + missingList(missing);
          return;
        }
        out.innerHTML =
          '<div class="row between"><span class="eyebrow">Found ' + found.length + '</span><button class="link-btn" id="imall">Untick all</button></div>' +
          '<p class="small muted" style="margin:2px 0 8px">Untick anything that isn’t right.' + (already ? ' ' + already + ' already on your shelves.' : '') + (capped ? ' Only the first ' + IMPORT_MAX + ' were checked; import again for the rest.' : '') + '</p>' +
          '<div class="list">' + found.map(function (f, i) {
            return '<label class="card result" style="cursor:pointer"><input type="checkbox" checked data-i="' + i + '" style="width:22px;height:22px;flex:none;align-self:center">' +
              (f.b.gid ? extCover(f.b, 'sm') : cover(f.b, 'sm')) +
              '<span class="info"><span class="title">' + esc(f.b.title) + '</span><span class="small muted">' + esc(f.b.author) + '</span>' +
              '<span class="small" style="color:var(--gold)">' + STATUS_LABEL[f.status] + '</span></span></label>';
          }).join('') + '</div>' + missingList(missing) +
          '<button class="btn btn-gold" id="imadd" style="width:100%;margin-top:14px">Add ' + found.length + ' book' + (found.length === 1 ? '' : 's') + '</button>';
        loadCovers();
        var add = out.querySelector('#imadd');
        function count() { var n = out.querySelectorAll('[data-i]:checked').length; add.textContent = 'Add ' + n + ' book' + (n === 1 ? '' : 's'); add.disabled = !n; }
        out.addEventListener('change', count);
        out.querySelector('#imall').addEventListener('click', function () {
          var on = this.textContent === 'Tick all'; out.querySelectorAll('[data-i]').forEach(function (c) { c.checked = on; });
          this.textContent = on ? 'Untick all' : 'Tick all'; count();
        });
        add.addEventListener('click', function () {
          var picked = [].map.call(out.querySelectorAll('[data-i]:checked'), function (c) { return found[+c.getAttribute('data-i')]; });
          addMany(picked);
          toast(picked.length + ' book' + (picked.length === 1 ? '' : 's') + ' added');
          location.hash = '#/shelf';
        });
      });
    }
    function missingList(list) {
      if (!list.length) return '';
      return '<details class="cw" style="margin-top:12px"><summary>Couldn’t find ' + list.length + '</summary><p class="small muted">Try adding these from Search.</p><ul class="small" style="padding-left:18px">' +
        list.slice(0, 60).map(function (x) { return '<li>' + esc(x.title) + (x.author ? ' · ' + esc(x.author) : '') + '</li>'; }).join('') + '</ul></details>';
    }
    draw();
  };
  // Shelve many books at once: one local write and one upload.
  function addMany(list) {
    var m = shelfMap(), meta = store('extMeta') || {}, fin = store('finished') || {};
    list.forEach(function (f) {
      m[f.id] = f.status;
      if (f.b.gid) meta[f.id] = f.b;
      if (f.status === 'read' && f.date && !fin[f.id]) fin[f.id] = f.date;
    });
    store('shelfMap', m); store('extMeta', meta); store('finished', fin);
    if (signedIn() && list.length) {
      var rows = list.map(function (f) { return { book_key: f.id, meta: f.b.gid ? f.b : null, status: f.status, finished_at: f.status === 'read' ? (fin[f.id] || null) : null }; });
      for (var i = 0; i < rows.length; i += 200) sb.from('shelves').upsert(rows.slice(i, i + 200)).then(function () {});
    }
  }

  /* ---------- accounts + live data (Supabase) ---------- */
  var sb = (window.supabase && CFG.supabaseUrl && CFG.supabaseKey) ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } }) : null;
  var me = { user: null, member: false, admin: false, name: '' };
  var recovering = false;
  function errText(e) {
    var m = (e && (e.message || e.error_description)) || 'Something went wrong. Please try again.';
    if (/database error saving new user|21 or older/i.test(m)) return 'You must be 21 or older to join.';
    if (/invalid login/i.test(m)) return 'That email and password don’t match.';
    if (/email not confirmed/i.test(m)) return 'Please confirm your email first — check your inbox for the link.';
    if (/already registered/i.test(m)) return 'That email already has an account. Try signing in.';
    return m;
  }
  function signedIn() { return !!(sb && me.user); }
  function loadMeetup() {
    if (!sb) return Promise.resolve();
    return sb.rpc('get_meetup').then(function (r) {
      var m = r.data && r.data[0]; if (!m) return;
      if (m.book_key && byId(m.book_key)) CLUB.currentPickId = m.book_key;
      CLUB.meetsAt = m.meets_at || null; CLUB.location = m.location || null; CLUB.theme = m.theme || null; CLUB.themeNote = m.theme_note || null; CLUB.locationPrivate = m.location_private !== false;
    }).catch(function () {});
  }
  // On sign-out, forget this person's data on the device so the next person doesn't inherit it.
  function clearPersonal() { me = { user: null, member: false, admin: false, name: '' }; store('shelf', []); store('shelfMap', {}); store('finished', {}); store('extMeta', {}); }
  function needSignIn(msg) {
    return '<div class="card" style="text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center"><span>' + esc(msg) + '</span>' +
      '<a class="btn btn-gold" href="#/account">Sign in or create an account</a></div>';
  }
  function refreshMe() {
    if (!sb) return Promise.resolve();
    return sb.auth.getSession().then(function (r) {
      var u = r.data && r.data.session && r.data.session.user;
      if (!u) { me = { user: null, member: false, admin: false, name: '' }; return; }
      me.user = u;
      return sb.rpc('my_status').then(function (s) {
        var row = s.data && s.data[0];
        me.member = !!(row && row.is_member); me.admin = !!(row && row.is_admin); me.local = !!(row && row.is_local); me.writer = !!(row && row.is_writer); me.name = (row && row.display_name) || '';
        return sb.from('profiles').select('rules_accepted_at').eq('id', u.id).then(function (p) { me.rulesOk = !!(p.data && p.data[0] && p.data[0].rules_accepted_at); });
      });
    }).catch(function () {});
  }
  // Shelf sync: local copy for speed/offline, Supabase as the source of truth when signed in.
  function syncShelf() {
    if (!signedIn()) return Promise.resolve();
    var local = shelfMap(), meta = store('extMeta') || {}, fin = store('finished') || {};
    return sb.from('shelves').select('book_key, meta, status, finished_at').then(function (r) {
      if (r.error) return;
      var merged = {}, remoteKeys = {};
      r.data.forEach(function (x) { merged[x.book_key] = x.status || 'want'; remoteKeys[x.book_key] = 1; if (x.meta) meta[x.book_key] = x.meta; if (x.finished_at) fin[x.book_key] = x.finished_at; });
      var missing = Object.keys(local).filter(function (k) { return !remoteKeys[k]; });
      missing.forEach(function (k) { merged[k] = local[k]; });
      store('shelfMap', merged); store('extMeta', meta); store('finished', fin);
      if (missing.length) return sb.from('shelves').upsert(missing.map(function (k) { return { book_key: k, meta: meta[k] || null, status: local[k], finished_at: local[k] === 'read' ? (fin[k] || new Date().toISOString()) : null }; }));
    });
  }
  function cloudShelf(id, status) {
    if (!signedIn()) return;
    var meta = (store('extMeta') || {})[id] || null, fin = (store('finished') || {})[id] || null;
    (status ? sb.from('shelves').upsert({ book_key: id, meta: meta, status: status, finished_at: status === 'read' ? fin : null }) : sb.from('shelves').delete().eq('book_key', id)).then(function () {});
  }

  // Password box with a Show/Hide button.
  function pwField(id, label, autocomplete) {
    return '<label class="small muted" for="' + id + '">' + label + '</label>' +
      '<div class="pw-wrap"><input class="field" id="' + id + '" type="password" minlength="8" required autocomplete="' + autocomplete + '">' +
      '<button type="button" class="pw-toggle" data-pw="' + id + '" aria-label="Show password" aria-pressed="false">Show</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-pw]'); if (!b) return;
    var inp = document.getElementById(b.getAttribute('data-pw')); if (!inp) return;
    var show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  V.account = function () {
    if (!sb) { view.innerHTML = '<h1 class="h-page">Account</h1><p class="note" style="margin-top:14px">Accounts need an internet connection. Try again when you’re online.</p>'; return; }
    if (recovering) {
      view.innerHTML = '<h1 class="h-page">Set a new password</h1><form class="section" id="np">' + pwField('pw', 'New password (8+ characters)', 'new-password') + '<button class="btn btn-gold">Save password</button><p class="small" id="msg" role="alert"></p></form>';
      document.getElementById('np').addEventListener('submit', function (e) {
        e.preventDefault();
        if (document.getElementById('pw').value.length < 8) { document.getElementById('msg').textContent = 'Password needs at least 8 characters.'; return; }
        sb.auth.updateUser({ password: document.getElementById('pw').value }).then(function (r) {
          if (r.error) { document.getElementById('msg').textContent = errText(r.error); return; }
          recovering = false; toast('Password updated'); V.account();
        });
      });
      return;
    }
    if (!me.user) {
      var mode = parseHash().q.mode === 'signup' ? 'signup' : 'signin';
      if (parseHash().q.mode === 'forgot') {
        view.innerHTML =
          '<div class="row"><a class="icon-btn" href="#/account" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">Forgot password</h1></div>' +
          '<form class="section" id="ff" novalidate><p class="small muted" style="margin:0">Enter the email you signed up with and we\u2019ll send you a link to set a new password.</p>' +
          '<label class="small muted" for="em">Email</label><input class="field" id="em" type="email" required autocomplete="email">' +
          '<button class="btn btn-gold btn-block">Send reset link</button><p class="small" id="msg" role="alert" style="margin:0;color:var(--gold)"></p>' +
          '<a class="small" href="#/account">Back to sign in</a></form>';
        document.getElementById('ff').addEventListener('submit', function (e) {
          e.preventDefault();
          var em = document.getElementById('em').value.trim(), m = document.getElementById('msg');
          if (!/^\S+@\S+\.\S+$/.test(em)) { m.textContent = 'Enter a valid email.'; return; }
          var btn = this.querySelector('.btn-gold'); btn.disabled = true;
          sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }).then(function (r) {
            btn.disabled = false;
            m.textContent = r.error ? errText(r.error) : 'If that email has an account, a reset link is on its way. Check your inbox (and spam).';
          });
        });
        return;
      }
      view.innerHTML =
        '<div class="brand"><img src="icons/logo.png" alt="Read Between the Wines Book Club logo"><div><div class="club">Your account</div><div class="name">' + (mode === 'signup' ? 'Join us' : 'Welcome back') + '</div></div></div>' +
        '<div class="seg" style="margin-top:18px"><button data-mode="signin" aria-selected="' + (mode === 'signin') + '">Sign in</button><button data-mode="signup" aria-selected="' + (mode === 'signup') + '">Create account</button></div>' +
        '<form class="section" id="af" novalidate>' +
        (mode === 'signup' ? '<label class="small muted" for="dn">Display name (shown on your posts)</label><input class="field" id="dn" maxlength="40" required autocomplete="nickname">' : '') +
        '<label class="small muted" for="em">Email</label><input class="field" id="em" type="email" required autocomplete="email">' +
        pwField('pw', 'Password' + (mode === 'signup' ? ' (8+ characters)' : ''), mode === 'signup' ? 'new-password' : 'current-password') +
        (mode === 'signin' ? '<a class="small" href="#/account?mode=forgot" style="align-self:flex-end;margin:-8px 0 -4px;padding:12px 0 12px 16px">Forgot password?</a>' : '') +
        (mode === 'signup' ? '<label class="small muted" for="bd">Date of birth (you must be ' + CFG.minAge + '+; we don’t store it)</label><input class="field" id="bd" type="date" required>' +
          '<label class="small muted row" style="gap:8px;align-items:flex-start"><input type="checkbox" id="ok" style="margin-top:3px"> <span>I agree to keep it kind: no harassment, hate or spam, mark spoilers, and respect the members-only space.</span></label>' : '') +
        '<button class="btn btn-gold btn-block">' + (mode === 'signup' ? 'Create account' : 'Sign in') + '</button>' +
        '<p class="small" id="msg" role="alert" style="margin:0;color:var(--gold)"></p>' +
        '</form>';
      view.querySelector('.seg').addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) location.hash = '#/account?mode=' + b.getAttribute('data-mode'); });
      var msg = document.getElementById('msg');
      document.getElementById('af').addEventListener('submit', function (e) {
        e.preventDefault();
        var em = document.getElementById('em').value.trim(), pw = document.getElementById('pw').value;
        if (!/^\S+@\S+\.\S+$/.test(em)) { msg.textContent = 'Enter a valid email.'; return; }
        if (pw.length < 8) { msg.textContent = 'Password needs at least 8 characters.'; return; }
        var btn = this.querySelector('.btn-gold'); btn.disabled = true;
        if (mode === 'signin') {
          sb.auth.signInWithPassword({ email: em, password: pw }).then(function (r) {
            btn.disabled = false;
            if (r.error) { msg.textContent = errText(r.error); return; }
            refreshMe().then(syncShelf).then(function () { toast('Welcome back' + (me.name ? ', ' + me.name : '') + '!'); location.hash = '#/community'; });
          });
          return;
        }
        var dn = document.getElementById('dn').value.trim(), bd = document.getElementById('bd').value;
        if (dn.length < 2) { msg.textContent = 'Pick a display name (2+ characters).'; btn.disabled = false; return; }
        var birth = bd ? new Date(bd + 'T00:00:00') : null, cutoff = new Date(); cutoff.setFullYear(cutoff.getFullYear() - CFG.minAge);
        if (!birth || isNaN(birth) || birth > cutoff) { msg.textContent = 'You must be ' + CFG.minAge + ' or older to join.'; btn.disabled = false; return; }
        if (!document.getElementById('ok').checked) { msg.textContent = 'Please agree to the community guidelines.'; btn.disabled = false; return; }
        sb.auth.signUp({ email: em, password: pw, options: { data: { display_name: dn, birthdate: bd }, emailRedirectTo: location.origin + location.pathname } }).then(function (r) {
          btn.disabled = false;
          if (r.error) { msg.textContent = errText(r.error); return; }
          if (r.data && r.data.session) { refreshMe().then(syncShelf).then(function () { V.account(); }); return; }
          view.innerHTML = '<div class="empty"><h2>Check your email</h2><p>We sent a confirmation link to ' + esc(em) + '. Tap it to finish creating your account.</p><a class="btn btn-gold" href="#/account">Back to sign in</a></div>';
        });
      });
      return;
    }
    view.innerHTML =
      '<h1 class="h-page">Your account</h1>' +
      '<div class="card" style="margin-top:14px;display:flex;flex-direction:column;gap:8px"><span class="eyebrow">Signed in as</span><b>' + esc(me.user.email) + '</b>' +
      '<form id="nf" class="row"><label class="sr-only" for="dn">Display name</label><input class="field" id="dn" maxlength="40" value="' + esc(me.name) + '"><button class="btn btn-ghost">Save</button></form></div>' +
      '<div class="card ' + (me.member ? 'card-gold' : 'card-red') + '" style="margin-top:12px;display:flex;flex-direction:column;gap:8px">' +
      (me.member ? '<span class="eyebrow gold">' + (me.admin ? 'Moderator' : me.local ? 'Local member' : 'Online member') + '</span><span class="small muted">' +
        (me.admin ? 'You have the members-only area, meetup addresses and the moderator tools.' : me.local ? 'You have the members-only area and see meetup addresses.' : 'You have the members-only area. Meetup addresses at private homes are shared with local members \u2014 a club host can add you once you\u2019ve met in person.') + '</span>' :
        '<span class="eyebrow gold">Are you in the book club?</span><span class="small muted">Enter the club’s invite code to unlock the members-only area.</span>' +
        '<form id="jf" class="row"><label class="sr-only" for="code">Invite code</label><input class="field" id="code" autocomplete="off" placeholder="Invite code"><button class="btn btn-gold">Join</button></form><p class="small" id="jmsg" role="alert" style="margin:0"></p>') + '</div>' +
      '<div class="card" id="upc" style="margin-top:12px;display:flex;flex-direction:column;gap:8px"><span class="small muted">Loading events\u2026</span></div>' +
      (me.writer ? '<a class="btn btn-ghost btn-block" style="margin-top:12px" href="#/write">Write for The Dirty Bird Blog</a>' : '') +
      (me.admin ? '<a class="btn btn-red btn-block" style="margin-top:12px" href="#/admin">Moderator tools</a>' : '') +
      '<div class="section"><a class="btn btn-ghost btn-block" href="#/shelf">My shelf (synced)</a><button class="btn btn-ghost btn-block" id="so">Sign out</button></div>' +
      '<details class="cw" style="margin-top:18px"><summary>Delete my account <span style="color:var(--gold)">Show</span></summary><p>This permanently deletes your account, posts, shelf and votes. It can’t be undone.</p><button class="btn btn-ghost" id="del" style="margin-bottom:12px;color:#ff8a9b;border-color:#ff8a9b">Delete my account forever</button></details>';
    document.getElementById('nf').addEventListener('submit', function (e) {
      e.preventDefault(); var v = document.getElementById('dn').value.trim();
      if (v.length < 2) { toast('Use at least 2 characters'); return; }
      sb.from('profiles').update({ display_name: v }).eq('id', me.user.id).then(function (r) { if (r.error) toast(errText(r.error)); else { me.name = v; toast('Saved'); } });
    });
    var jf = document.getElementById('jf');
    if (jf) jf.addEventListener('submit', function (e) {
      e.preventDefault();
      sb.rpc('join_club', { code: document.getElementById('code').value }).then(function (r) {
        if (r.error || !r.data) { document.getElementById('jmsg').textContent = r.error ? errText(r.error) : 'That code didn’t work. Ask a club host for the current code.'; return; }
        refreshMe().then(function () { toast('Welcome to the club!'); V.account(); });
      });
    });
    upcomingCard(document.getElementById('upc'));
    document.getElementById('so').addEventListener('click', function () { sb.auth.signOut().then(function () { clearPersonal(); toast('Signed out'); location.hash = '#/'; }); });
    document.getElementById('del').addEventListener('click', function () {
      if (!confirmInline(this, 'Tap again to permanently delete')) return;
      sb.rpc('delete_my_account').then(function (r) {
        if (r.error) { toast(errText(r.error)); return; }
        sb.auth.signOut().then(function () { clearPersonal(); toast('Your account was deleted'); location.hash = '#/'; });
      });
    });
  };
  // Two-tap confirm without browser dialogs.
  function confirmInline(btn, text) {
    if (btn.getAttribute('data-armed')) return true;
    btn.setAttribute('data-armed', '1'); var old = btn.textContent; btn.textContent = text;
    setTimeout(function () { if (btn.isConnected) { btn.removeAttribute('data-armed'); btn.textContent = old; } }, 4000);
    return false;
  }

  /* ---------- community (live) ---------- */
  function timeAgo(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  V.community = function (q) {
    var tab = q.tab === 'lounge' ? 'lounge' : 'club';
    var pick = byId(CLUB.currentPickId);
    var canRead = tab === 'lounge' || me.member, canPost = signedIn() && canRead;
    view.innerHTML =
      '<div class="row between"><h1 class="h-page">Community</h1>' + (signedIn() ? '<a class="small" href="#/account">' + esc(me.name || 'Account') + '</a>' : '<a class="small" href="#/account">Sign in</a>') + '</div>' +
      '<div class="row" style="gap:8px;margin-top:10px"><a class="btn btn-ghost" style="flex:1;min-height:42px;font-size:13px" href="#/calendar">Calendar</a><a class="btn btn-ghost" style="flex:1;min-height:42px;font-size:13px" href="#/spin">Spin the Bottle</a></div>' +
      '<div class="seg" role="tablist" style="margin-top:14px">' +
      '<button role="tab" aria-selected="' + (tab === 'club') + '" data-tab="club">' + ICON.lock + 'Club members</button>' +
      '<button role="tab" aria-selected="' + (tab === 'lounge') + '" data-tab="lounge">Open lounge</button></div>' +
      (tab === 'club' && pick ? '<div class="card card-red" style="margin-top:14px;display:flex;flex-direction:column;gap:6px"><span class="eyebrow gold" style="font-size:10px">Next meetup</span><span style="font-family:var(--serif);font-size:22px;font-weight:600">' + esc(pick.title) + '</span><span class="small muted">' + esc(meetupText()) + ' · Pairing: ' + esc(pick.wine.name) + '</span>' + themeHTML() + '<span class="small muted" id="rc"></span>' +
        '<div class="row" style="margin-top:6px">' + (me.member ? '<button class="btn btn-gold" style="flex:1" id="rsvp">RSVP</button>' : '') + '<a class="btn btn-ghost" style="flex:1" href="#/spin">Spin for next pick</a></div></div>' : '') +
      (!sb ? '<p class="note" style="margin-top:16px">The community needs an internet connection.</p>' :
        !canRead ? '<div class="section">' + (signedIn() ? '<div class="card" style="display:flex;flex-direction:column;gap:10px"><b>Members only</b><span class="small muted">This space is for Read Between the Wines book club members. Have the invite code?</span><a class="btn btn-gold" href="#/account">Enter invite code</a><a class="small" href="#/community?tab=lounge">Or join the open lounge →</a></div>' : needSignIn('The club room is for Read Between the Wines members. Sign in to enter.')) + '</div>' :
        '<div class="card rules-strip" style="margin-top:14px"><span class="small">Every forum and thread follows the <b>community rules</b>.</span><a class="small" href="#/rules">Read the rules</a></div>' +
        '<div class="section"><div class="row between"><span class="eyebrow">' + (tab === 'club' ? 'Club forums' : 'Lounge forums') + '</span>' + (me.admin ? '<a class="small" href="#/forumedit?room=' + tab + '">+ New forum</a>' : '') + '</div>' +
        '<div id="modreq"></div><div id="forums" style="margin-top:8px"><p class="small muted">Loading…</p></div>' +
        (signedIn() ? '<a class="btn btn-ghost" style="width:100%;margin-top:12px" href="#/askforum?room=' + tab + '">Ask for a new forum</a>' : '<div style="margin-top:12px">' + needSignIn('Sign in to start threads and reply.') + '</div>') +
        '<div id="myreq" class="section"></div></div>');
    view.querySelector('.seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (b) location.hash = '#/community?tab=' + b.getAttribute('data-tab');
    });
    if (!sb) return;
    var ek = ('meetup:' + CLUB.currentPickId + ':' + (CLUB.meetsAt || '')).slice(0, 80);
    var rc = document.getElementById('rc');
    if (rc) sb.rpc('rsvp_count', { key: ek }).then(function (r) { if (!r.error && rc.isConnected) rc.textContent = r.data + ' going'; });
    var rb = document.getElementById('rsvp');
    if (rb) {
      sb.from('rsvps').select('event_key').eq('event_key', ek).then(function (r) { if (r.data && r.data.length && rb.isConnected) { rb.textContent = '✓ Going'; rb.setAttribute('data-on', '1'); } });
      rb.addEventListener('click', function () {
        var on = rb.getAttribute('data-on');
        (on ? sb.from('rsvps').delete().eq('event_key', ek) : sb.from('rsvps').insert({ event_key: ek })).then(function (r) {
          if (r.error) { toast(errText(r.error)); return; }
          if (on) { rb.removeAttribute('data-on'); rb.textContent = 'RSVP'; } else { rb.setAttribute('data-on', '1'); rb.textContent = '✓ Going'; toast('See you there!'); }
          sb.rpc('rsvp_count', { key: ek }).then(function (c) { if (!c.error && rc) rc.textContent = c.data + ' going'; });
        });
      });
    }
    if (!canRead) return;
    forumList(document.getElementById('forums'), tab);
    myRequests(document.getElementById('myreq'));
    if (me.admin) sb.from('forum_requests').select('id').eq('status', 'pending').then(function (r) {
      var el = document.getElementById('modreq'); if (!el || r.error || !r.data.length) return;
      el.innerHTML = '<a class="note" style="display:block;margin-top:8px;text-decoration:none" href="#/admin">' + r.data.length + ' forum request' + (r.data.length === 1 ? '' : 's') + ' waiting for a moderator →</a>';
    });
  };

  /* ---------- forums & threads ---------- */
  var REPORT_REASONS = ['Unkind or harassing', 'Spoiler not marked', 'Shares private info', 'Spam or selling', 'Piracy link', 'Explicit image', 'Off topic', 'Other'];
  function rulesFirst(next) {
    if (signedIn() && !me.rulesOk) { location.hash = '#/rules?next=' + encodeURIComponent(next); return true; }
    return false;
  }
  function roomName(room) { return room === 'club' ? 'Club members' : 'Open lounge'; }
  function threadBadges(t) {
    return (t.pinned ? '<span class="badge" style="color:var(--gold)">PINNED</span>' : '') + (t.locked ? '<span class="badge">LOCKED</span>' : '') +
      (t.spoiler ? '<span class="badge">SPOILERS</span>' : '') + (t.hidden ? '<span class="badge">HIDDEN · UNDER REVIEW</span>' : '');
  }
  function bookKeyHref(key) { return !key ? null : key.indexOf('gb:') === 0 ? '#/ext/' + esc(key.slice(3)) : '#/book/' + esc(key); }
  function bodyHTML(text, spoiler) {
    var inner = '<span style="font-size:14px;line-height:1.55;white-space:pre-line">' + esc(text) + '</span>';
    return spoiler ? '<details><summary class="small" style="cursor:pointer;color:var(--gold)">Spoiler — tap to reveal</summary>' + inner + '</details>' : inner;
  }
  function reportPicker(btn, field, id, done) {
    var box = document.createElement('span'); box.className = 'row'; box.style.cssText = 'gap:6px;flex-wrap:wrap';
    box.innerHTML = '<label class="sr-only" for="rr' + id + '">Reason</label><select class="field" id="rr' + id + '" style="min-height:36px;font-size:13px;width:auto">' +
      REPORT_REASONS.map(function (r) { return '<option>' + r + '</option>'; }).join('') + '</select><button class="btn btn-red" style="min-height:36px;font-size:12px">Send report</button>';
    btn.replaceWith(box);
    box.querySelector('button').addEventListener('click', function () {
      var row = { reason: box.querySelector('select').value }; row[field] = id;
      sb.from('reports').insert(row).then(function (r) {
        toast(r.error && !/duplicate/i.test(r.error.message) ? errText(r.error) : 'Reported — thanks. A moderator will review it.');
        box.remove(); if (done) done();
      });
    });
  }
  function forumList(el, room) {
    sb.from('forums').select('id, room, name, description, sort, archived').eq('room', room).order('sort').then(function (r) {
      if (!el.isConnected) return;
      if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
      var list = r.data.slice().sort(function (a, b) { return (a.sort - b.sort) || a.name.localeCompare(b.name); });
      if (!list.length) { el.innerHTML = '<p class="small muted">No forums here yet.</p>'; return; }
      el.innerHTML = '<div class="list">' + list.map(function (f) {
        return '<a class="card forum-card" href="#/forum/' + f.id + '"><span class="forum-name">' + esc(f.name) + (f.archived ? ' <span class="badge">CLOSED</span>' : '') + '</span>' +
          (f.description ? '<span class="small muted">' + esc(f.description) + '</span>' : '') + '</a>';
      }).join('') + '</div>';
    });
  }
  function myRequests(el) {
    if (!signedIn()) return;
    sb.from('forum_requests').select('id, room, name, status, mod_note, forum_id, requester_id, created_at').eq('requester_id', me.user.id).order('created_at', { ascending: false }).then(function (r) {
      if (!el.isConnected || r.error || !r.data.length) return;
      el.innerHTML = '<span class="eyebrow">Your forum requests</span><ul class="shortlist">' + r.data.slice(0, 6).map(function (q) {
        var st = q.status === 'pending' ? '<span class="small muted">Waiting for a moderator</span>' : q.status === 'approved' ? '<a class="small" href="#/forum/' + q.forum_id + '">Approved — open it</a>' : '<span class="small" style="color:#E88">Declined</span>';
        return '<li style="flex-wrap:wrap;gap:4px"><span>' + esc(q.name) + ' <span class="small muted">· ' + roomName(q.room) + '</span></span>' + st +
          (q.mod_note ? '<span class="small muted" style="flex-basis:100%">Moderator: ' + esc(q.mod_note) + '</span>' : '') + '</li>';
      }).join('') + '</ul>';
    });
  }

  V.forum = function (q, id) {
    view.innerHTML = '<p class="small muted">Loading…</p>';
    if (!sb) { view.innerHTML = '<p class="note">The community needs an internet connection.</p>'; return; }
    sb.from('forums').select('id, room, name, description, archived').eq('id', +id).then(function (r) {
      var f = r.data && r.data[0];
      if (!f) { view.innerHTML = '<div class="empty"><h2>Forum not available</h2><p class="small muted">' + (signedIn() ? 'It may be members-only or closed.' : 'Sign in — it may be members-only.') + '</p><a href="#/community">Back to Community</a></div>'; return; }
      var canStart = signedIn() && !f.archived;
      view.innerHTML =
        '<a class="small" href="#/community?tab=' + f.room + '">‹ ' + roomName(f.room) + '</a>' +
        '<div class="row between" style="margin-top:6px;align-items:flex-start"><h1 class="h-page">' + esc(f.name) + '</h1>' + (me.admin ? '<a class="btn btn-ghost" style="min-height:36px;font-size:12px" href="#/forumedit?id=' + f.id + '">Edit forum</a>' : '') + '</div>' +
        (f.description ? '<p class="small muted" style="margin:4px 0 0">' + esc(f.description) + '</p>' : '') +
        (f.archived ? '<p class="note" style="margin-top:10px">This forum is closed. Threads stay readable, but no new posts.</p>' : '') +
        (canStart ? '<a class="btn btn-gold" style="width:100%;margin-top:14px" href="#/newthread?forum=' + f.id + '">Start a thread</a>' :
          (!signedIn() ? '<div style="margin-top:14px">' + needSignIn('Sign in to start threads and reply.') + '</div>' : '')) +
        '<p class="small muted" style="margin:10px 0 0">Every thread follows the <a href="#/rules">community rules</a>.</p>' +
        '<div class="section"><div id="tl"><p class="small muted">Loading threads…</p></div></div>';
      sb.rpc('forum_threads', { p_forum: f.id }).then(function (t) {
        var el = document.getElementById('tl'); if (!el) return;
        if (t.error) { el.innerHTML = '<p class="small muted">' + esc(errText(t.error)) + '</p>'; return; }
        if (!t.data.length) { el.innerHTML = '<p class="small muted" style="padding:12px 0">No threads yet. ' + (canStart ? 'Start the first one!' : '') + '</p>'; return; }
        el.innerHTML = '<div class="list">' + t.data.map(function (x) {
          return '<a class="card thread-row" href="#/thread/' + x.id + '"><span class="thread-title">' + esc(x.title) + '</span>' +
            '<span class="small muted">' + esc(x.author_name || 'Reader') + ' · ' + x.reply_count + ' repl' + (x.reply_count === 1 ? 'y' : 'ies') + ' · ' + timeAgo(x.last_activity_at) + '</span>' +
            (x.book_title ? '<span class="small" style="color:var(--gold)">📖 ' + esc(x.book_title) + '</span>' : '') +
            (threadBadges(x) ? '<span>' + threadBadges(x) + '</span>' : '') + '</a>';
        }).join('') + '</div>';
      });
    });
  };

  V.newthread = function (q) {
    var next = '#/newthread?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
    if (!signedIn()) { view.innerHTML = '<h1 class="h-page">Start a thread</h1><div style="margin-top:14px">' + needSignIn('Sign in to start a thread.') + '</div>'; return; }
    if (rulesFirst(next)) return;
    view.innerHTML = '<p class="small muted">Loading…</p>';
    sb.from('forums').select('id, room, name, archived, sort').order('sort').then(function (r) {
      var forums = (r.data || []).filter(function (f) { return !f.archived; }).sort(function (a, b) { return a.room === b.room ? a.sort - b.sort : (a.room === 'club' ? -1 : 1); });
      if (!forums.length) { view.innerHTML = '<p class="note">No forums are open to you right now.</p>'; return; }
      var pre = +q.forum || null, bookKey = q.book || '', bookTitle = q.bt || '';
      if (!pre && bookKey) { var cur = forums.filter(function (f) { return f.room === 'club' && /current/i.test(f.name); })[0]; pre = cur ? cur.id : null; }
      var back = pre ? '#/forum/' + pre : '#/community';
      view.innerHTML =
        '<a class="small" href="' + back + '">‹ Back</a><h1 class="h-page" style="margin-top:6px">Start a thread</h1>' +
        '<form id="ntf" style="display:flex;flex-direction:column;gap:8px;margin-top:12px">' +
        '<label class="small muted" for="nf">Forum</label><select class="field" id="nf">' + ['club', 'lounge'].map(function (room) {
          var fs = forums.filter(function (f) { return f.room === room; }); if (!fs.length) return '';
          return '<optgroup label="' + roomName(room) + '">' + fs.map(function (f) { return '<option value="' + f.id + '"' + (f.id === pre ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</optgroup>';
        }).join('') + '</select>' +
        '<label class="small muted" for="ntt">Title</label><input class="field" id="ntt" maxlength="120" required placeholder="e.g. That ending though…">' +
        '<span class="small muted" style="margin-top:-4px">Keep spoilers out of the title.</span>' +
        '<label class="small muted" for="ntb">Your post</label><textarea class="field" id="ntb" maxlength="4000" rows="6" required></textarea>' +
        '<label class="small muted" for="nbk">Book (optional)</label><input class="field" id="nbk" maxlength="200" list="nbl" value="' + esc(bookTitle) + '" placeholder="Link a book to this thread">' +
        '<datalist id="nbl">' + BOOKS.map(function (b) { return '<option value="' + esc(b.title) + '">'; }).join('') + '</datalist>' +
        '<label class="small row" style="gap:8px"><input type="checkbox" id="nts"> Contains spoilers</label>' +
        '<p class="small muted" style="margin:2px 0">By posting you agree to follow the <a href="#/rules">community rules</a>.</p>' +
        '<button class="btn btn-gold">Post thread</button></form>';
      view.querySelector('#ntf').addEventListener('submit', function (e) {
        e.preventDefault();
        var btn = this.querySelector('.btn-gold'), bt = view.querySelector('#nbk').value.trim(), key = null;
        if (bt) { var club = byTitle(bt); if (club) { key = club.id; bt = club.title; } else if (bookTitle && bt === bookTitle) key = bookKey || null; }
        btn.disabled = true;
        sb.rpc('create_thread', { p_forum: +view.querySelector('#nf').value, p_title: view.querySelector('#ntt').value, p_body: view.querySelector('#ntb').value,
          p_spoiler: view.querySelector('#nts').checked, p_book_key: key, p_book_title: bt || null }).then(function (r) {
          btn.disabled = false;
          if (r.error) { toast(errText(r.error)); return; }
          location.hash = '#/thread/' + r.data;
        });
      });
    });
  };

  V.thread = function (q, id) {
    view.innerHTML = '<p class="small muted">Loading…</p>';
    if (!sb) { view.innerHTML = '<p class="note">The community needs an internet connection.</p>'; return; }
    var tid = +id;
    function load() {
      Promise.all([sb.rpc('thread_detail', { p_thread: tid }), sb.rpc('thread_reply_list', { p_thread: tid })]).then(function (res) {
        var t = res[0].data && res[0].data[0];
        if (!t) { view.innerHTML = '<div class="empty"><h2>Thread not available</h2><p class="small muted">It may have been removed, or it’s in a members-only forum.</p><a href="#/community">Back to Community</a></div>'; return; }
        var replies = res[1].data || [], mineT = me.user && t.author_id === me.user.id;
        var canReply = signedIn() && !t.hidden && (!t.locked || me.admin);
        var bh = bookKeyHref(t.book_key);
        view.innerHTML =
          '<a class="small" href="#/forum/' + t.forum_id + '">‹ ' + esc(t.forum_name) + '</a>' +
          '<h1 class="h-page" style="margin-top:6px;font-size:26px">' + esc(t.title) + '</h1>' +
          (threadBadges(t) ? '<div style="margin-top:4px">' + threadBadges(t) + '</div>' : '') +
          '<div class="thread" style="margin-top:12px"><b>' + esc(t.author_name || 'Reader') + ' <span class="small muted" style="font-weight:400">· ' + timeAgo(t.created_at) + '</span></b>' +
          (t.book_title ? (bh ? '<a class="small" href="' + bh + '">📖 ' + esc(t.book_title) + '</a>' : '<span class="small" style="color:var(--gold)">📖 ' + esc(t.book_title) + '</span>') : '') +
          bodyHTML(t.body, t.spoiler) +
          '<div class="post-actions">' + (mineT || me.admin ? '<button data-tdel="' + t.id + '">Delete thread</button>' : '') +
          (signedIn() && !mineT ? '<button data-trep="' + t.id + '">Report</button><button data-block="' + esc(t.author_id) + '" data-name="' + esc(t.author_name || 'Reader') + '">Block user</button>' : '') + '</div></div>' +
          (me.admin ? '<div class="card mod-bar"><span class="eyebrow" style="font-size:10px">Moderator</span><div class="row" style="gap:6px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost rb" data-flag="pinned" data-to="' + !t.pinned + '">' + (t.pinned ? 'Unpin' : 'Pin') + '</button>' +
            '<button class="btn btn-ghost rb" data-flag="locked" data-to="' + !t.locked + '">' + (t.locked ? 'Unlock' : 'Lock') + '</button>' +
            '<button class="btn btn-ghost rb" data-flag="hidden" data-to="' + !t.hidden + '">' + (t.hidden ? 'Unhide' : 'Hide') + '</button>' +
            '<button class="btn btn-ghost rb" id="mvb">Move…</button></div><div id="mvbox"></div></div>' : '') +
          '<div class="section"><span class="eyebrow">' + replies.length + ' repl' + (replies.length === 1 ? 'y' : 'ies') + '</span><div id="rl">' + replies.map(function (x) {
            var mine = me.user && x.author_id === me.user.id;
            return '<div class="thread"><b>' + esc(x.author_name || 'Reader') + (x.spoiler ? '<span class="badge">SPOILERS</span>' : '') + (x.hidden ? '<span class="badge">HIDDEN · UNDER REVIEW</span>' : '') +
              ' <span class="small muted" style="font-weight:400">· ' + timeAgo(x.created_at) + '</span></b>' + bodyHTML(x.body, x.spoiler) +
              '<div class="post-actions">' + (mine || me.admin ? '<button data-rdel="' + x.id + '">Delete</button>' : '') +
              (me.admin ? '<button data-rhide="' + x.id + '" data-to="' + !x.hidden + '">' + (x.hidden ? 'Unhide' : 'Hide') + '</button>' : '') +
              (signedIn() && !mine ? '<button data-rrep="' + x.id + '">Report</button><button data-block="' + esc(x.author_id) + '" data-name="' + esc(x.author_name || 'Reader') + '">Block user</button>' : '') + '</div></div>';
          }).join('') + '</div></div>' +
          (!signedIn() ? '<div class="section">' + needSignIn('Sign in to reply.') + '</div>' :
            t.hidden && !me.admin ? '<p class="note">This thread is under review by a moderator.</p>' :
            t.locked && !me.admin ? '<p class="note">🔒 This thread is locked. No new replies.</p>' :
            !me.rulesOk ? '<div class="card" style="display:flex;flex-direction:column;gap:8px;margin-top:12px"><span class="small">Read and agree to the community rules to join the conversation.</span><a class="btn btn-gold" href="#/rules?next=' + encodeURIComponent('#/thread/' + tid) + '">Read the rules</a></div>' :
            '<form class="section" id="rpf"><label class="sr-only" for="rpt">Write a reply</label><textarea class="field" id="rpt" maxlength="2000" placeholder="Write a reply…"></textarea>' +
              '<div class="row between"><label class="small muted row" style="gap:6px"><input type="checkbox" id="rps"> Contains spoilers</label><button class="btn btn-red">Reply</button></div></form>');
        var rpf = document.getElementById('rpf');
        if (rpf && canReply) rpf.addEventListener('submit', function (e) {
          e.preventDefault();
          var txt = document.getElementById('rpt').value.trim(); if (!txt) return;
          var btn = rpf.querySelector('.btn-red'); btn.disabled = true;
          sb.rpc('reply_thread', { p_thread: tid, p_body: txt, p_spoiler: document.getElementById('rps').checked }).then(function (r) {
            btn.disabled = false; if (r.error) { toast(errText(r.error)); return; } load();
          });
        });
        var mvb = document.getElementById('mvb');
        if (mvb) mvb.addEventListener('click', function () {
          sb.from('forums').select('id, room, name, archived').then(function (fr) {
            var box = document.getElementById('mvbox'); if (!box) return;
            box.innerHTML = '<div class="row" style="gap:6px;margin-top:8px"><label class="sr-only" for="mvs">Move to</label><select class="field" id="mvs">' +
              (fr.data || []).filter(function (f) { return !f.archived; }).map(function (f) { return '<option value="' + f.id + '"' + (f.id === t.forum_id ? ' selected' : '') + '>' + roomName(f.room) + ' · ' + esc(f.name) + '</option>'; }).join('') +
              '</select><button class="btn btn-gold" id="mvgo">Move</button></div>';
            box.querySelector('#mvgo').addEventListener('click', function () {
              sb.rpc('admin_thread_flags', { p_thread: tid, p_forum: +box.querySelector('#mvs').value }).then(function (r) { toast(r.error ? errText(r.error) : 'Thread moved'); load(); });
            });
          });
        });
      });
    }
    load();
    view.onclick = function (e) {
      var g = function (a) { return e.target.closest('[' + a + ']'); };
      var tdel = g('data-tdel'), trep = g('data-trep'), rrep = g('data-rrep'), rdel = g('data-rdel'), rhide = g('data-rhide'), blk = g('data-block'), flag = g('data-flag');
      if (trep) reportPicker(trep, 'thread_id', tid);
      if (rrep) reportPicker(rrep, 'reply_id', +rrep.getAttribute('data-rrep'));
      if (tdel) {
        if (!confirmInline(tdel, 'Tap again to delete the thread')) return;
        sb.from('threads').delete().eq('id', tid).then(function (r) { if (r.error) toast(errText(r.error)); else { toast('Thread deleted'); history.back(); } });
      }
      if (rdel) { if (!confirmInline(rdel, 'Tap again to delete')) return; sb.from('thread_replies').delete().eq('id', +rdel.getAttribute('data-rdel')).then(function (r) { if (r.error) toast(errText(r.error)); else { toast('Deleted'); load(); } }); }
      if (rhide) sb.rpc('admin_hide_reply', { p_reply: +rhide.getAttribute('data-rhide'), p_hidden: rhide.getAttribute('data-to') === 'true' }).then(function (r) { toast(r.error ? errText(r.error) : 'Updated'); load(); });
      if (flag) {
        var args = { p_thread: tid }; args['p_' + flag.getAttribute('data-flag')] = flag.getAttribute('data-to') === 'true';
        sb.rpc('admin_thread_flags', args).then(function (r) { toast(r.error ? errText(r.error) : 'Updated'); load(); });
      }
      if (blk) {
        if (!confirmInline(blk, 'Tap again to block')) return;
        sb.from('blocks').insert({ blocked_id: blk.getAttribute('data-block') }).then(function (r) {
          toast(r.error && !/duplicate/i.test(r.error.message) ? errText(r.error) : 'You won’t see posts from ' + blk.getAttribute('data-name')); load();
        });
      }
    };
  };

  V.rules = function (q) {
    var next = q.next && q.next.indexOf('#/') === 0 ? q.next : '';
    view.innerHTML = '<a class="small" href="' + (next || '#/community') + '">‹ Back</a><h1 class="h-page" style="margin-top:6px">Community rules</h1>' +
      '<p class="small muted" style="margin:4px 0 12px">These apply to every forum, thread and reply, in the club room and the open lounge.</p><div id="rtx"><p class="small muted">Loading…</p></div><div id="rta"></div>';
    if (!sb) return;
    sb.rpc('get_rules').then(function (r) {
      var el = document.getElementById('rtx'); if (!el) return;
      var text = r.data || '';
      el.innerHTML = '<div class="card rules-card">' + text.split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
        (me.admin ? '<details class="cw" style="margin-top:12px"><summary>Edit the rules</summary><textarea class="field" id="rte" rows="12" maxlength="5000">' + esc(text) + '</textarea><button class="btn btn-gold" id="rts" style="width:100%;margin-top:8px">Save rules</button></details>' : '');
      var a = document.getElementById('rta');
      if (!signedIn()) a.innerHTML = '<div style="margin-top:14px">' + needSignIn('Sign in to join the conversation.') + '</div>';
      else if (me.rulesOk) a.innerHTML = '<p class="small" style="margin-top:14px;color:var(--gold)">✓ You’ve agreed to follow these rules.</p>' + (next ? '<a class="btn btn-gold" style="width:100%" href="' + esc(next) + '">Continue</a>' : '');
      else {
        a.innerHTML = '<button class="btn btn-gold" id="rag" style="width:100%;margin-top:14px">I agree to follow the rules</button>';
        a.querySelector('#rag').addEventListener('click', function () {
          sb.rpc('accept_rules').then(function (x) {
            if (x.error) { toast(errText(x.error)); return; }
            me.rulesOk = true; toast('Thanks! Welcome in.'); location.hash = next || '#/community';
          });
        });
      }
      var rts = document.getElementById('rts');
      if (rts) rts.addEventListener('click', function () {
        sb.rpc('admin_set_rules', { p_rules: document.getElementById('rte').value }).then(function (x) { toast(x.error ? errText(x.error) : 'Rules saved'); if (!x.error) V.rules(q); });
      });
    });
  };

  V.askforum = function (q) {
    var room = q.room === 'club' && me.member ? 'club' : (q.room === 'club' ? 'club' : 'lounge');
    if (!signedIn()) { view.innerHTML = '<h1 class="h-page">Ask for a forum</h1><div style="margin-top:14px">' + needSignIn('Sign in to ask for a new forum.') + '</div>'; return; }
    if (rulesFirst('#/askforum?room=' + room)) return;
    if (room === 'club' && !me.member) room = 'lounge';
    view.innerHTML = '<a class="small" href="#/community?tab=' + room + '">‹ Community</a><h1 class="h-page" style="margin-top:6px">Ask for a new forum</h1>' +
      '<p class="small muted" style="margin:4px 0 12px">Moderators review every request. New forums follow the same <a href="#/rules">community rules</a> as the rest.</p>' +
      '<form id="aff" style="display:flex;flex-direction:column;gap:8px">' +
      '<span class="small muted">Where</span><div class="seg" id="afr">' + (me.member ? '<button type="button" data-r="club" aria-selected="' + (room === 'club') + '">' + ICON.lock + 'Club members</button>' : '') +
      '<button type="button" data-r="lounge" aria-selected="' + (room === 'lounge') + '">Open lounge</button></div>' +
      '<label class="small muted" for="afn">Forum name</label><input class="field" id="afn" maxlength="60" required placeholder="e.g. Audiobook Corner">' +
      '<label class="small muted" for="afd">What it’s for</label><input class="field" id="afd" maxlength="200" placeholder="One line that tells people what goes here">' +
      '<label class="small muted" for="afw">Why the club needs it</label><textarea class="field" id="afw" maxlength="500" rows="3"></textarea>' +
      '<button class="btn btn-gold">Send request</button></form>';
    view.querySelector('#afr').addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (!b) return; room = b.getAttribute('data-r'); this.querySelectorAll('[data-r]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); });
    view.querySelector('#aff').addEventListener('submit', function (e) {
      e.preventDefault();
      sb.rpc('request_forum', { p_room: room, p_name: view.querySelector('#afn').value, p_description: view.querySelector('#afd').value, p_reason: view.querySelector('#afw').value }).then(function (r) {
        if (r.error) { toast(errText(r.error)); return; }
        toast('Request sent to the moderators'); location.hash = '#/community?tab=' + room;
      });
    });
  };

  V.forumedit = function (q) {
    if (!me.admin) { view.innerHTML = '<div class="empty"><h2>Moderators only</h2><a href="#/community">Back to Community</a></div>'; return; }
    var id = +q.id || null;
    function draw(f) {
      view.innerHTML = '<a class="small" href="' + (id ? '#/forum/' + id : '#/community?tab=' + f.room) + '">‹ Back</a><h1 class="h-page" style="margin-top:6px">' + (id ? 'Edit forum' : 'New forum') + '</h1>' +
        '<form id="fef" style="display:flex;flex-direction:column;gap:8px;margin-top:12px">' +
        '<label class="small muted" for="fer">Room</label><select class="field" id="fer"><option value="club"' + (f.room === 'club' ? ' selected' : '') + '>Club members</option><option value="lounge"' + (f.room === 'lounge' ? ' selected' : '') + '>Open lounge</option></select>' +
        '<label class="small muted" for="fen">Name</label><input class="field" id="fen" maxlength="60" required value="' + esc(f.name || '') + '">' +
        '<label class="small muted" for="fed">Description</label><input class="field" id="fed" maxlength="200" value="' + esc(f.description || '') + '">' +
        '<label class="small muted" for="fes">Order (lower shows first)</label><input class="field" id="fes" type="number" value="' + (f.sort == null ? 50 : f.sort) + '">' +
        '<button class="btn btn-gold">Save forum</button></form>' +
        (id ? '<button class="btn ' + (f.archived ? 'btn-gold' : 'btn-red') + '" id="fea" style="width:100%;margin-top:12px">' + (f.archived ? 'Reopen forum' : 'Close forum') + '</button><p class="small muted">Closing keeps the threads readable for moderators but stops new posts and hides it from members.</p>' : '');
      view.querySelector('#fef').addEventListener('submit', function (e) {
        e.preventDefault();
        sb.rpc('admin_save_forum', { p_id: id, p_room: view.querySelector('#fer').value, p_name: view.querySelector('#fen').value, p_description: view.querySelector('#fed').value, p_sort: +view.querySelector('#fes').value || 50 }).then(function (r) {
          if (r.error) { toast(errText(r.error)); return; } toast('Forum saved'); location.hash = '#/forum/' + r.data;
        });
      });
      var fea = view.querySelector('#fea');
      if (fea) fea.addEventListener('click', function () {
        if (!f.archived && !confirmInline(fea, 'Tap again to close')) return;
        sb.rpc('admin_archive_forum', { p_id: id, p_archived: !f.archived }).then(function (r) { toast(r.error ? errText(r.error) : (f.archived ? 'Forum reopened' : 'Forum closed')); location.hash = '#/community?tab=' + f.room; });
      });
    }
    if (!id) { draw({ room: q.room === 'lounge' ? 'lounge' : 'club', sort: 50 }); return; }
    sb.from('forums').select('id, room, name, description, sort, archived').eq('id', id).then(function (r) { var f = r.data && r.data[0]; if (f) draw(f); else view.innerHTML = '<p class="note">Forum not found.</p>'; });
  };

  // "Discussions" on a book page.
  function discussSection(el, key, title) {
    if (!el || !sb) return;
    sb.rpc('book_threads', { p_key: key, p_title: title }).then(function (r) {
      if (!el.isConnected) return;
      var list = (r.data || []);
      el.innerHTML = '<div class="section"><div class="row between"><span class="eyebrow">Discussions</span>' +
        (signedIn() ? '<a class="small" href="#/newthread?book=' + encodeURIComponent(key) + '&bt=' + encodeURIComponent(title) + '">+ Start one</a>' : '') + '</div>' +
        (list.length ? '<div class="list" style="margin-top:8px">' + list.map(function (t) {
          return '<a class="card thread-row" href="#/thread/' + t.id + '"><span class="thread-title">' + esc(t.title) + '</span><span class="small muted">' + esc(t.forum_name) + ' · ' + t.reply_count + ' repl' + (t.reply_count === 1 ? 'y' : 'ies') + ' · ' + timeAgo(t.last_activity_at) + '</span></a>';
        }).join('') + '</div>' : '<p class="small muted" style="margin:6px 0 0">No threads about this book yet.' + (signedIn() ? '' : ' <a href="#/account">Sign in</a> to start one.') + '</p>') + '</div>';
    });
  }

  /* ---------- moderator tools ---------- */
  V.admin = function () {
    if (!me.admin) { view.innerHTML = '<div class="empty"><h2>Moderators only</h2><a href="#/account">Back to your account</a></div>'; return; }
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="#/account" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">Moderator tools</h1></div>' +
      '<div class="section"><span class="eyebrow">Reported threads &amp; replies</span><div id="rq"><p class="small muted">Loading…</p></div></div>' +
      '<div class="section"><span class="eyebrow">Forum requests</span><div id="frq"><p class="small muted">Loading…</p></div></div>' +
      '<div class="section"><span class="eyebrow">Community</span><div class="row" style="gap:8px"><a class="btn btn-ghost" style="flex:1" href="#/rules">Edit the rules</a><a class="btn btn-ghost" style="flex:1" href="#/forumedit">+ New forum</a></div></div>' +
      '<div class="section"><span class="eyebrow">This month\u2019s pick, meetup &amp; theme</span><form id="mf" class="card" style="display:flex;flex-direction:column;gap:8px">' +
      '<label class="small muted" for="mb">Book</label><select class="field" id="mb">' + BOOKS.slice().sort(function (x, y) { return x.title.localeCompare(y.title); }).map(function (bk) { return '<option value="' + esc(bk.id) + '"' + (bk.id === CLUB.currentPickId ? ' selected' : '') + '>' + esc(bk.title) + ' \u2014 ' + esc(bk.author) + '</option>'; }).join('') + '</select>' +
      '<label class="small muted" for="mt">Date &amp; time</label><input class="field" id="mt" type="datetime-local">' +
      '<label class="small muted" for="ml2">Location</label><input class="field" id="ml2" maxlength="200" placeholder="e.g. Maria\u2019s house, 12 Oak St">' +
      '<label class="small row" style="gap:8px;align-items:flex-start"><input type="checkbox" id="mpv" checked style="margin-top:3px"> <span>Private home \u2014 only <b>local members</b> see the address. Uncheck for a public venue (bar, winery, bookstore) that all members can see.</span></label>' +
      '<label class="small muted" for="mth">Theme (optional)</label><input class="field" id="mth" maxlength="80" list="themes" placeholder="Pick a suggestion or type your own">' +
      '<datalist id="themes">' + ['Masquerade Night', 'Villain Era \u2014 dress as your favorite morally grey', 'Book Boyfriend Night', 'Red &amp; Black', 'Fae Court', 'Pajamas &amp; Pinot', 'Dress Like the Cover', 'Enemies-to-Lovers Debate Night', 'Spicy Scene Swap', 'Blind Date with a Book', 'Rom-Com Movie Night', 'Galentine\u2019s Brunch', 'Halloween: Dark Romance', 'Holiday Sweater &amp; Mulled Wine', 'Wine Tasting: Match the Pairing'].map(function (t) { return '<option value="' + t + '">'; }).join('') + '</datalist>' +
      '<label class="small muted" for="mtn">Theme details (optional)</label><input class="field" id="mtn" maxlength="300" placeholder="e.g. Wear a mask, bring a red wine">' +
      '<span class="small muted">Books come from the club tagging sheet. Add a book there first if it\u2019s not listed.</span>' +
      '<button class="btn btn-gold">Save meetup</button></form></div>' +
      '<div class="section"><span class="eyebrow">Picking turns</span><div class="card" id="rot" style="display:flex;flex-direction:column;gap:8px"><span class="small muted">Loading\u2026</span></div></div>' +
      '<div class="section"><span class="eyebrow">Club invite code</span><div class="card" style="display:flex;flex-direction:column;gap:8px"><span class="small muted">Members type this to unlock the members-only area. Change it any time; existing members keep access.</span>' +
      '<form id="cf" class="row"><label class="sr-only" for="ic">Invite code</label><input class="field" id="ic" autocomplete="off"><button class="btn btn-gold">Save</button></form></div></div>' +
      '<div class="section"><span class="eyebrow">Readers</span><span class="small muted"><b>Online</b> members joined with the invite code. <b>Local</b> members are people you\u2019ve met in person \u2014 they also see private meetup addresses. <b>Writers</b> can post on The Dirty Bird Blog. <b>Mods</b> can do everything here, including writing.</span><div id="ml"><p class="small muted">Loading…</p></div></div>';
    sb.rpc('admin_get_invite_code').then(function (r) { var i = document.getElementById('ic'); if (i && !r.error) i.value = r.data; });
    (function () {
      var mt = document.getElementById('mt'), ml = document.getElementById('ml2');
      if (CLUB.meetsAt) { var d = new Date(CLUB.meetsAt); if (!isNaN(d)) mt.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
      if (CLUB.location) ml.value = CLUB.location;
      if (CLUB.theme) document.getElementById('mth').value = CLUB.theme;
      document.getElementById('mpv').checked = CLUB.locationPrivate !== false;
      if (CLUB.themeNote) document.getElementById('mtn').value = CLUB.themeNote;
    })();
    document.getElementById('mf').addEventListener('submit', function (e) {
      e.preventDefault();
      var book = document.getElementById('mb').value, t = document.getElementById('mt').value, place = document.getElementById('ml2').value;
      var th = document.getElementById('mth').value, thn = document.getElementById('mtn').value, pv = document.getElementById('mpv').checked;
      var at = t ? new Date(t).toISOString() : null;
      sb.rpc('admin_set_meetup', { book: book, at: at, place: place, theme_name: th, theme_details: thn, place_private: pv }).then(function (r) {
        if (r.error) { toast(errText(r.error)); return; }
        CLUB.currentPickId = book; CLUB.meetsAt = at; CLUB.location = place.trim() || null; CLUB.theme = th.trim() || null; CLUB.themeNote = thn.trim() || null; CLUB.locationPrivate = pv;
        toast('Meetup saved');
      });
    });
    document.getElementById('cf').addEventListener('submit', function (e) {
      e.preventDefault();
      sb.rpc('admin_set_invite_code', { code: document.getElementById('ic').value }).then(function (r) { toast(r.error ? errText(r.error) : 'Invite code saved'); });
    });
    function loadReports() {
      var el = document.getElementById('rq'); if (!el) return;
      Promise.all([sb.rpc('admin_report_queue'), sb.from('reports').select('id, post_id, reason, created_at, posts(id, body, room, hidden, author_id, profiles(display_name))').eq('resolved', false)]).then(function (res) {
        if (!el.isConnected) return;
        var q = res[0].data || [], old = res[1].data || [];
        if (res[0].error) { el.innerHTML = '<p class="small muted">' + esc(errText(res[0].error)) + '</p>'; return; }
        var byPost = {};
        old.forEach(function (x) { if (!x.posts) return; (byPost[x.post_id] = byPost[x.post_id] || { post: x.posts, n: 0 }).n++; });
        var oldItems = Object.keys(byPost).map(function (k) { return byPost[k]; });
        if (!q.length && !oldItems.length) { el.innerHTML = '<p class="small muted">Nothing to review right now.</p>'; return; }
        el.innerHTML = q.map(function (it) {
          var k = it.kind === 'thread' ? 't' : 'r';
          return '<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:6px"><span class="small muted">' + (it.kind === 'thread' ? 'Thread' : 'Reply') + ' by ' + esc(it.author_name || 'Reader') + ' · ' + roomName(it.room) + ' › ' + esc(it.forum_name) + ' · ' + it.reports + ' report' + (it.reports > 1 ? 's' : '') + (it.hidden ? ' · hidden' : '') + '</span>' +
            (it.reasons ? '<span class="small" style="color:#E88">' + esc(it.reasons) + '</span>' : '') +
            '<a href="#/thread/' + it.thread_id + '" style="font-weight:600">' + esc(it.title) + '</a><span style="font-size:14px;white-space:pre-line">' + esc(String(it.body).slice(0, 400)) + '</span>' +
            '<div class="row"><button class="btn btn-ghost" style="flex:1" data-' + k + 'keep="' + it.target_id + '">Keep</button><button class="btn btn-red" style="flex:1" data-' + k + 'remove="' + it.target_id + '">Remove</button></div></div>';
        }).join('') + oldItems.map(function (it) {
          var p = it.post;
          return '<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:6px"><span class="small muted">' + esc((p.profiles && p.profiles.display_name) || 'Reader') + ' · ' + (p.room === 'club' ? 'Club' : 'Lounge') + ' · ' + it.n + ' report' + (it.n > 1 ? 's' : '') + (p.hidden ? ' · hidden' : '') + '</span>' +
            '<span style="font-size:14px;white-space:pre-line">' + esc(p.body) + '</span><div class="row"><button class="btn btn-ghost" style="flex:1" data-keep="' + p.id + '">Keep post</button><button class="btn btn-red" style="flex:1" data-remove="' + p.id + '">Remove post</button></div></div>';
        }).join('');
      });
    }
    function loadRequests() {
      var el = document.getElementById('frq'); if (!el) return;
      sb.from('forum_requests').select('id, room, name, description, reason, status, created_at, requester:profiles!forum_requests_requester_id_fkey(display_name)').eq('status', 'pending').order('created_at').then(function (r) {
        if (!el.isConnected) return;
        if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
        if (!r.data.length) { el.innerHTML = '<p class="small muted">No requests waiting.</p>'; return; }
        el.innerHTML = r.data.map(function (x) {
          return '<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:6px"><span class="small muted">' + esc((x.requester && x.requester.display_name) || 'Reader') + ' asks for a forum in ' + roomName(x.room) + '</span>' +
            '<b>' + esc(x.name) + '</b>' + (x.description ? '<span class="small">' + esc(x.description) + '</span>' : '') + (x.reason ? '<span class="small muted">Why: ' + esc(x.reason) + '</span>' : '') +
            '<label class="sr-only" for="frn' + x.id + '">Note to the member</label><input class="field" id="frn' + x.id + '" maxlength="300" placeholder="Note to the member (optional)">' +
            '<div class="row"><button class="btn btn-ghost" style="flex:1" data-frno="' + x.id + '">Decline</button><button class="btn btn-gold" style="flex:1" data-fryes="' + x.id + '">Approve &amp; create</button></div></div>';
        }).join('');
      });
    }
    function loadMembers() {
      var el = document.getElementById('ml'); if (!el) return;
      sb.from('profiles').select('id, display_name, is_member, is_admin, is_local, is_writer, created_at').order('created_at', { ascending: false }).limit(200).then(function (r) {
        if (!el.isConnected) return;
        if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
        el.innerHTML = '<ul class="shortlist">' + r.data.map(function (u) {
          var self = me.user && u.id === me.user.id;
          var sm = 'min-height:34px;font-size:12px;padding:0 10px';
          return '<li style="flex-wrap:wrap;gap:6px;padding:6px 0"><span>' + esc(u.display_name) + (u.is_admin ? ' <span class="badge" style="color:var(--gold)">MOD</span>' : u.is_local ? ' <span class="badge" style="color:#F0C768">LOCAL</span>' : (u.is_member ? ' <span class="badge" style="color:var(--muted)">ONLINE</span>' : '')) + (u.is_writer && !u.is_admin ? ' <span class="badge" style="color:#C9A0FF">WRITER</span>' : '') + (self ? ' <span class="small muted">(you)</span>' : '') + '</span>' +
            (self ? '' : '<span class="row" style="gap:6px">' +
              (u.is_admin ? '' : '<button class="btn btn-ghost" style="' + sm + '" data-mem="' + u.id + '" data-to="' + !u.is_member + '">' + (u.is_member ? 'Remove from club' : 'Make member') + '</button>') +
              (u.is_admin ? '' : '<button class="btn btn-ghost" style="' + sm + ';color:#C9A0FF" data-writer="' + u.id + '" data-to="' + !u.is_writer + '" data-name="' + esc(u.display_name) + '">' + (u.is_writer ? 'Remove writer' : 'Make writer') + '</button>') +
              (u.is_admin ? '' : '<button class="btn btn-ghost" style="' + sm + ';color:#F0C768" data-local="' + u.id + '" data-to="' + !u.is_local + '" data-name="' + esc(u.display_name) + '">' + (u.is_local ? 'Remove local' : 'Make local') + '</button>') +
              '<button class="btn ' + (u.is_admin ? 'btn-ghost' : 'btn-gold') + '" style="' + sm + '" data-mod="' + u.id + '" data-to="' + !u.is_admin + '" data-name="' + esc(u.display_name) + '">' + (u.is_admin ? 'Remove moderator' : 'Make moderator') + '</button></span>') + '</li>';
        }).join('') + '</ul>';
      });
    }
    loadReports(); loadRequests(); loadMembers(); rotationEditor(document.getElementById('rot'));
    view.onclick = function (e) {
      var g = function (a) { return e.target.closest('[' + a + ']'); };
      var tk = g('data-tkeep'), tr = g('data-tremove'), rk = g('data-rkeep'), rr = g('data-rremove'), fy = g('data-fryes'), fn = g('data-frno');
      if (tk) sb.rpc('admin_thread_flags', { p_thread: +tk.getAttribute('data-tkeep'), p_hidden: false }).then(function (r) { toast(r.error ? errText(r.error) : 'Thread kept'); loadReports(); });
      if (rk) sb.rpc('admin_hide_reply', { p_reply: +rk.getAttribute('data-rkeep'), p_hidden: false }).then(function (r) { toast(r.error ? errText(r.error) : 'Reply kept'); loadReports(); });
      if (tr) { if (!confirmInline(tr, 'Tap again to remove')) return; sb.from('threads').delete().eq('id', +tr.getAttribute('data-tremove')).then(function (r) { toast(r.error ? errText(r.error) : 'Thread removed'); loadReports(); }); }
      if (rr) { if (!confirmInline(rr, 'Tap again to remove')) return; sb.from('thread_replies').delete().eq('id', +rr.getAttribute('data-rremove')).then(function (r) { toast(r.error ? errText(r.error) : 'Reply removed'); loadReports(); }); }
      if (fy || fn) {
        var rid = +(fy || fn).getAttribute(fy ? 'data-fryes' : 'data-frno'), note = (document.getElementById('frn' + rid) || {}).value || '';
        sb.rpc('admin_decide_forum_request', { p_id: rid, p_approve: !!fy, p_note: note }).then(function (r) { toast(r.error ? errText(r.error) : (fy ? 'Forum created' : 'Request declined')); loadRequests(); });
      }
      var keep = e.target.closest('[data-keep]'), rm = e.target.closest('[data-remove]'), mem = e.target.closest('[data-mem]'), mod = e.target.closest('[data-mod]'), loc = e.target.closest('[data-local]'), wr = e.target.closest('[data-writer]');
      if (wr) {
        var wup = wr.getAttribute('data-to') === 'true';
        sb.rpc('admin_set_writer', { target: wr.getAttribute('data-writer'), writer: wup }).then(function (r) {
          toast(r.error ? errText(r.error) : (wr.getAttribute('data-name') + (wup ? ' can now write on the blog' : ' can no longer write on the blog'))); loadMembers();
        });
      }
      if (loc) {
        var lup = loc.getAttribute('data-to') === 'true';
        if (lup && !confirmInline(loc, 'Met in person? Tap again')) return;
        sb.rpc('admin_set_local', { target: loc.getAttribute('data-local'), local: lup }).then(function (r) {
          toast(r.error ? errText(r.error) : (loc.getAttribute('data-name') + (lup ? ' can now see meetup addresses' : ' can no longer see private addresses'))); loadMembers();
        });
      }
      if (mod) {
        var up = mod.getAttribute('data-to') === 'true';
        if (!confirmInline(mod, up ? 'Tap again to confirm' : 'Tap again to remove')) return;
        sb.rpc('admin_set_moderator', { target: mod.getAttribute('data-mod'), moderator: up }).then(function (r) {
          toast(r.error ? errText(r.error) : (mod.getAttribute('data-name') + (up ? ' is now a moderator' : ' is no longer a moderator'))); loadMembers();
        });
      }
      if (keep) { var id = +keep.getAttribute('data-keep'); sb.from('posts').update({ hidden: false }).eq('id', id).then(function () { return sb.from('reports').update({ resolved: true }).eq('post_id', id); }).then(function () { toast('Post kept'); loadReports(); }); }
      if (rm) { if (!confirmInline(rm, 'Tap again to remove')) return; sb.from('posts').delete().eq('id', +rm.getAttribute('data-remove')).then(function (r) { toast(r.error ? errText(r.error) : 'Post removed'); loadReports(); }); }
      if (mem) sb.rpc('admin_set_member', { target: mem.getAttribute('data-mem'), member: mem.getAttribute('data-to') === 'true' }).then(function (r) { toast(r.error ? errText(r.error) : 'Updated'); loadMembers(); });
    };
  };

  /* ---------- Spin the Bottle ---------- */
  var spinState = { rot: 0, spinning: false, landed: null, out: [], mode: 'pick', timer: null };
  var BOTTLE = '<svg viewBox="0 0 40 130" role="img" aria-label="Wine bottle"><defs><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#2A040B"/><stop offset=".45" stop-color="#A3122E"/><stop offset="1" stop-color="#2A040B"/></linearGradient><linearGradient id="foil" x1="0" x2="1"><stop offset="0" stop-color="#8C6420"/><stop offset=".5" stop-color="#F3D27A"/><stop offset="1" stop-color="#8C6420"/></linearGradient></defs><path d="M15 6h10v32c0 6 13 12 13 26v58a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V64c0-14 13-20 13-26z" fill="url(#gl)" stroke="#E0B04A"/><path d="M14 0h12v22H14z" fill="url(#foil)"/><path d="M9 66c0-8 6-12 8-16v74H11a3 3 0 0 1-3-3z" fill="#fff" opacity=".12"/><rect x="5" y="76" width="30" height="32" rx="3" fill="#F6EAD3" stroke="#E0B04A" stroke-width="1.2"/><text x="20" y="90" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="9" font-weight="600" fill="#7A0E1E">RBTW</text><path d="M20 102c-3-2-4-3-4-4a1.6 1.6 0 0 1 4-.6a1.6 1.6 0 0 1 4 .6c0 1-1 2-4 4z" fill="#C41E3A"/></svg>';
  function ring() {
    var dots = '';
    for (var i = 0; i < 24; i++) {
      var a = i * Math.PI / 12, big = i % 4 === 0;
      dots += '<circle cx="' + (155 + 146 * Math.sin(a)).toFixed(1) + '" cy="' + (155 - 146 * Math.cos(a)).toFixed(1) + '" r="' + (big ? 2.2 : 1.2) + '" fill="' + (big ? '#C41E3A' : G) + '"/>';
    }
    return '<svg class="ring" viewBox="0 0 310 310" aria-hidden="true"><defs><radialGradient id="tbl"><stop offset="0" stop-color="#3A0A14"/><stop offset="1" stop-color="#120A0C"/></radialGradient></defs><circle cx="155" cy="155" r="154" fill="url(#tbl)" stroke="' + G + '"/><circle cx="155" cy="155" r="140" fill="none" stroke="' + G + '" stroke-width=".6" opacity=".5"/><circle cx="155" cy="155" r="70" fill="none" stroke="' + G + '" stroke-width=".6" stroke-dasharray="2 5" opacity=".7"/>' + dots + '</svg>';
  }
  function shortlist() { return store('shortlist') || CLUB.shortlist.slice(); }
  function practiceSpin() {
    var s = spinState, list = shortlist(), n = list.length, elim = s.mode === 'elim';
    var alive = list.filter(function (t, i) { return s.out.indexOf(i) < 0; });
    var label = 'Ready', text = elim ? 'Each spin knocks one title out' : 'Spin to choose the next read';
    if (s.spinning) { label = 'Spinning'; text = 'The bottle is deciding…'; }
    else if (n < 2) { label = 'Add titles'; text = 'Put at least 2 books on the shortlist'; }
    else if (!elim && s.landed !== null) { label = 'The bottle chose'; text = list[s.landed]; }
    else if (elim && alive.length === 1) { label = 'Last one standing'; text = alive[0]; }
    else if (elim && s.landed !== null) { label = 'Eliminated'; text = list[s.landed] + ' · ' + alive.length + ' left'; }
    var winner = (!elim && s.landed !== null && !s.spinning) ? list[s.landed] : (elim && alive.length === 1 ? alive[0] : null);
    var wb = winner && byTitle(winner);
    view.innerHTML =
      spinHeader('practice') +
      '<div class="seg" style="margin-top:14px"><button data-mode="pick" aria-selected="' + !elim + '">One spin wins</button><button data-mode="elim" aria-selected="' + elim + '">Roulette: last one standing</button></div>' +
      '<div class="table">' + ring() +
      list.map(function (t, i) {
        var a = i * 2 * Math.PI / n, x = 50 + 38 * Math.sin(a), y = 50 - 38 * Math.cos(a);
        var cls = 'seat' + (s.out.indexOf(i) >= 0 ? ' out' : '') + ((!s.spinning && (s.landed === i && !elim || (elim && alive.length === 1 && alive[0] === t))) ? ' hit' : '');
        return '<div class="' + cls + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%">' + esc(t) + '</div>';
      }).join('') +
      '<div class="bottle" id="bottle" style="--rot:' + s.rot + 'deg">' + BOTTLE + '</div></div>' +
      '<div class="card card-red" style="margin-top:18px" aria-live="polite"><div class="eyebrow gold" style="font-size:10px">' + esc(label) + '</div><div style="font-family:var(--serif);font-size:22px;font-weight:600">' + esc(text) + '</div>' +
      (wb ? '<a href="#/book/' + wb.id + '" class="small">See the book + its pairing (' + esc(wb.wine.name) + ') →</a>' : '') + '</div>' +
      '<div class="row" style="margin-top:14px"><button class="btn btn-red" style="flex:2;min-height:54px;font-size:16px" id="spinb"' + (s.spinning || alive.length < 2 ? ' disabled' : '') + '>' + (s.spinning ? 'Spinning…' : (elim && alive.length === 1 ? 'We have a winner' : 'Spin')) + '</button><button class="btn btn-ghost" style="flex:1;min-height:54px" id="reset">Reset</button></div>' +
      '<details class="cw" style="margin-top:18px"><summary>Edit the shortlist (' + n + '/8) <span style="color:var(--gold)">Edit</span></summary>' +
      '<ul class="shortlist">' + list.map(function (t, i) { return '<li>' + esc(t) + '<button class="btn btn-ghost" style="min-height:36px;font-size:12px" data-rm="' + i + '">Remove</button></li>'; }).join('') + '</ul>' +
      (n < 8 ? '<form id="addf" class="row" style="margin:12px 0"><label class="sr-only" for="addt">Book title</label><input class="field" id="addt" list="titles" placeholder="Add a title…" maxlength="60"><datalist id="titles">' + BOOKS.map(function (b) { return '<option value="' + esc(b.title) + '">'; }).join('') + '</datalist><button class="btn btn-gold">Add</button></form>' : '') + '</details>';

    view.querySelector('[data-mode]').parentNode.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]'); if (!b || s.spinning) return;
      s.mode = b.getAttribute('data-mode'); s.out = []; s.landed = null; practiceSpin();
    });
    document.getElementById('reset').addEventListener('click', function () { clearTimeout(s.timer); s.out = []; s.landed = null; s.spinning = false; practiceSpin(); });
    document.getElementById('spinb').addEventListener('click', function () {
      var idx = list.map(function (t, i) { return i; }).filter(function (i) { return s.out.indexOf(i) < 0; });
      if (s.spinning || idx.length < 2) return;
      var target = idx[Math.floor(Math.random() * idx.length)], ang = target * 360 / n, cur = ((s.rot % 360) + 360) % 360;
      s.rot += 360 * 4 + ((ang - cur + 360) % 360); s.spinning = true; s.landed = null;
      var bottle = document.getElementById('bottle'); bottle.style.setProperty('--rot', s.rot + 'deg');
      this.disabled = true; this.textContent = 'Spinning…';
      s.timer = setTimeout(function () { s.spinning = false; s.landed = target; if (s.mode === 'elim') s.out.push(target); if (location.hash.indexOf('#/spin') === 0) practiceSpin(); }, 3300);
    });
    view.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () { var l = shortlist(); l.splice(+b.getAttribute('data-rm'), 1); store('shortlist', l); s.out = []; s.landed = null; practiceSpin(); view.querySelector('details').open = true; });
    });
    var af = document.getElementById('addf');
    if (af) af.addEventListener('submit', function (e) {
      e.preventDefault(); var v = document.getElementById('addt').value.trim(); if (!v) return;
      var l = shortlist(); if (l.length >= 8) return; l.push(v); store('shortlist', l); s.out = []; s.landed = null; practiceSpin(); view.querySelector('details').open = true;
    });
  }

  /* ---------- Spin the Bottle: whose turn it is to pick ---------- */
  var pickRound = null, officialRot = 0, officialMode = 'pick', officialSpinning = false;
  function spinHeader(active) {
    var tabs = me.member ? '<div class="seg" style="margin-top:12px"><a class="seg-a" href="#/spin" aria-current="' + (active === 'club' ? 'page' : 'false') + '">Club pick</a><a class="seg-a" href="#/spin?mode=practice" aria-current="' + (active === 'practice' ? 'page' : 'false') + '">Practice spin</a></div>' : '';
    return '<div class="row between"><h1 class="h-page">Spin the Bottle</h1><a class="small" href="#/community">Community</a></div>' +
      '<p class="small muted" style="margin:4px 0 0">' + (active === 'club' ? 'Club members take turns choosing the next read.' : 'Just for fun — practice spins don’t count.') + '</p>' + tabs +
      (active === 'practice' && !me.member ? '<p class="note" style="margin-top:12px">' + (signedIn() ? 'Club members can see whose turn it is to pick the next read.' : '<a href="#/account">Sign in</a> as a club member to see whose turn it is to pick the next read.') + '</p>' : '');
  }
  function bookFromItem(it) { return (it && it.book_key && byId(it.book_key)) || (it && byTitle(it.title)) || null; }
  function officialSpin() {
    var r = pickRound, list = r.shortlist || [], n = list.length, out = r.eliminated || [];
    var alive = []; list.forEach(function (it, i) { if (out.indexOf(i) < 0) alive.push(i); });
    var locked = !!r.locked_at, can = r.can_pick && !locked;
    var winIdx = r.result_index != null ? r.result_index : null;
    var turnLine = !r.picker_id ? 'No turn order yet.' + (me.admin ? ' Set it up in <a href="#/admin">Moderator tools</a>.' : ' A moderator will set it up soon.') :
      (r.is_me ? '<b>It’s your turn to choose!</b>' : 'It’s <b>' + esc(r.picker_name) + '</b>’s turn to choose.');
    var label = 'Ready', text = n < 2 ? (can ? 'Add at least 2 books, or pick one directly' : 'Waiting for the shortlist') : (can ? 'Pick one directly, or spin' : 'Waiting for ' + esc(r.picker_name || 'the picker'));
    if (officialSpinning) { label = 'Spinning'; text = 'The bottle is deciding…'; }
    else if (winIdx != null && list[winIdx]) { label = out.length ? 'Last one standing' : 'The bottle chose'; text = esc(list[winIdx].title); }
    else if (out.length) { label = 'Knocked out'; text = esc(list[out[out.length - 1]].title) + ' · ' + alive.length + ' left'; }
    var spunLine = r.spun_at && !officialSpinning ? '<span class="small muted">Spun by ' + esc(r.spun_by_name || 'the picker') + ' · ' + new Date(r.spun_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</span>' : '';
    var lockedBook = locked ? bookFromItem({ title: r.locked_title, book_key: r.locked_book_key }) : null;
    var elimMode = officialMode === 'elim' || out.length > 0;
    view.innerHTML = spinHeader('club') +
      '<div class="card" style="margin-top:14px;display:flex;flex-direction:column;gap:4px"><span style="font-size:15px">' + turnLine + '</span>' +
      (r.next_name && r.picker_id ? '<span class="small muted">Up next: ' + esc(r.next_name) + '</span>' : '') + '</div>' +
      (locked ? '<div class="card card-gold" style="margin-top:12px;display:flex;flex-direction:column;gap:6px"><span class="eyebrow gold" style="font-size:10px">Our next read</span>' +
        '<span style="font-family:var(--serif);font-size:24px;font-weight:600;line-height:1.1">' + esc(r.locked_title) + '</span>' +
        (r.locked_author ? '<span class="small muted">' + esc(r.locked_author) + '</span>' : '') +
        '<span class="small muted">Chosen by ' + esc(r.picker_name || 'the picker') + '</span>' +
        (lockedBook ? '<a class="small" href="#/book/' + lockedBook.id + '">See the book + its pairing (' + esc(lockedBook.wine.name) + ') →</a>' : '') +
        (r.can_pick ? '<div class="row" style="margin-top:6px;gap:8px"><button class="btn btn-red" style="flex:2" id="pass">Pass the turn' + (r.next_name ? ' to ' + esc(r.next_name) : '') + '</button><button class="btn btn-ghost" style="flex:1" id="unlock">Unlock</button></div>' : '') + '</div>' : '') +
      (n ? '<div class="table">' + ring() + list.map(function (it, i) {
        var a = i * 2 * Math.PI / n, x = 50 + 38 * Math.sin(a), y = 50 - 38 * Math.cos(a);
        var cls = 'seat' + (out.indexOf(i) >= 0 ? ' out' : '') + (!officialSpinning && (winIdx === i || (locked && it.title === r.locked_title)) ? ' hit' : '');
        return '<div class="' + cls + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%">' + esc(it.title) + '</div>';
      }).join('') + '<div class="bottle" id="bottle" style="--rot:' + officialRot + 'deg">' + BOTTLE + '</div></div>' : '') +
      (!locked ? '<div class="card card-red" style="margin-top:16px" aria-live="polite"><div class="eyebrow gold" style="font-size:10px">' + esc(label) + '</div><div style="font-family:var(--serif);font-size:22px;font-weight:600">' + text + '</div>' + spunLine + '</div>' : '') +
      (can && n >= 2 ? '<div class="seg" style="margin-top:14px"><button data-om="pick" aria-selected="' + !elimMode + '"' + (out.length ? ' disabled' : '') + '>One spin wins</button><button data-om="elim" aria-selected="' + elimMode + '">Roulette: last one standing</button></div>' +
        '<div class="row" style="margin-top:12px"><button class="btn btn-red" style="flex:2;min-height:54px;font-size:16px" id="ospin"' + (officialSpinning || (elimMode && alive.length < 2) ? ' disabled' : '') + '>' + (officialSpinning ? 'Spinning…' : 'Spin for the club') + '</button>' +
        '<button class="btn btn-ghost" style="flex:1;min-height:54px" id="oreset"' + (r.spun_at ? '' : ' disabled') + '>Reset</button></div>' +
        (winIdx != null && !officialSpinning ? '<button class="btn btn-gold btn-block" style="margin-top:10px" data-lock="' + winIdx + '">Lock in “' + esc(list[winIdx].title) + '”</button>' : '') : '') +
      (!can && !locked && r.picker_id && !r.is_me ? '<p class="small muted" style="margin-top:12px">Only ' + esc(r.picker_name) + ' can spin for the club. <a href="#/spin?mode=practice">Try a practice spin →</a></p>' : '') +
      (can ? '<details class="cw" style="margin-top:16px"' + (n < 2 ? ' open' : '') + '><summary>' + (r.is_me ? 'Your' : esc(r.picker_name || 'The') + '’s') + ' shortlist (' + n + '/8) <span style="color:var(--gold)">Edit</span></summary>' +
        '<ul class="shortlist">' + list.map(function (it, i) {
          return '<li><span>' + esc(it.title) + (it.author ? ' <span class="small muted">· ' + esc(it.author) + '</span>' : '') + '</span><span class="row" style="gap:6px"><button class="btn btn-gold" style="min-height:34px;font-size:12px;padding:0 10px" data-lock="' + i + '">Pick this one</button><button class="btn btn-ghost" style="min-height:34px;font-size:12px;padding:0 10px" data-orm="' + i + '">Remove</button></span></li>';
        }).join('') + '</ul>' +
        (n < 8 ? '<form id="oadd" style="display:flex;flex-direction:column;gap:8px;margin:12px 0"><label class="sr-only" for="oat">Book title</label><input class="field" id="oat" list="otitles" maxlength="120" placeholder="Add a book title…"><datalist id="otitles">' + BOOKS.map(function (b) { return '<option value="' + esc(b.title) + '">'; }).join('') + '</datalist>' +
          '<label class="sr-only" for="oaa">Author (optional)</label><input class="field" id="oaa" maxlength="80" placeholder="Author (optional)"><button class="btn btn-gold">Add to shortlist</button></form>' : '') + '</details>' : '') +
      (r.history && r.history.length ? '<div class="section"><span class="eyebrow">Past picks</span><ul class="shortlist">' + r.history.map(function (h) {
        var hb = bookFromItem(h);
        return '<li><span>' + (hb ? '<a href="#/book/' + hb.id + '" style="color:var(--cream)">' + esc(h.title) + '</a>' : esc(h.title)) + '</span><span class="small muted">' + esc(h.picker_name || '') + ' · ' + new Date(h.picked_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) + '</span></li>';
      }).join('') + '</ul></div>' : '');

    function refresh() { return sb.rpc('get_pick_round').then(function (x) { if (x.data) pickRound = x.data; if (location.hash.indexOf('#/spin') === 0 && !/mode=practice/.test(location.hash)) officialSpin(); }); }
    function save(items) { return sb.rpc('picker_set_shortlist', { items: items }).then(function (x) { if (x.error) toast(errText(x.error)); return refresh(); }); }
    var seg = view.querySelector('[data-om]');
    if (seg) seg.parentNode.addEventListener('click', function (e) { var b = e.target.closest('[data-om]'); if (b && !b.disabled) { officialMode = b.getAttribute('data-om'); officialSpin(); } });
    var sp = document.getElementById('ospin');
    if (sp) sp.addEventListener('click', function () {
      if (officialSpinning) return;
      var mode = elimMode ? 'elim' : 'pick';
      sp.disabled = true;
      sb.rpc('picker_spin', { spin_mode: mode }).then(function (x) {
        if (x.error) { toast(errText(x.error)); sp.disabled = false; return; }
        var idx = x.data.index, ang = idx * 360 / n, cur = ((officialRot % 360) + 360) % 360;
        officialRot += 360 * 4 + ((ang - cur + 360) % 360); officialSpinning = true;
        var bottle = document.getElementById('bottle'); if (bottle) bottle.style.setProperty('--rot', officialRot + 'deg');
        sp.textContent = 'Spinning…';
        setTimeout(function () { officialSpinning = false; refresh(); }, 3300);
      });
    });
    var rs = document.getElementById('oreset');
    if (rs) rs.addEventListener('click', function () { sb.rpc('picker_reset_spins').then(function (x) { if (x.error) toast(errText(x.error)); officialMode = 'pick'; refresh(); }); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-lock]'), function (b) {
      b.addEventListener('click', function () {
        if (!confirmInline(b, 'Tap again to lock in')) return;
        sb.rpc('picker_lock', { idx: +b.getAttribute('data-lock') }).then(function (x) { if (x.error) toast(errText(x.error)); else toast('Locked in!'); refresh(); });
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-orm]'), function (b) {
      b.addEventListener('click', function () { var items = list.slice(); items.splice(+b.getAttribute('data-orm'), 1); save(items).then(function () { var d = view.querySelector('details'); if (d) d.open = true; }); });
    });
    var add = document.getElementById('oadd');
    if (add) add.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = document.getElementById('oat').value.trim(), au = document.getElementById('oaa').value.trim(); if (!t) return;
      var bk = byTitle(t);
      save(list.concat([{ title: bk ? bk.title : t, author: au || (bk ? bk.author : null), book_key: bk ? bk.id : null }])).then(function () { var d = view.querySelector('details'); if (d) d.open = true; });
    });
    var ps = document.getElementById('pass');
    if (ps) ps.addEventListener('click', function () {
      if (!confirmInline(ps, 'Tap again to pass the turn')) return;
      sb.rpc('pass_turn').then(function (x) { if (x.error) toast(errText(x.error)); else toast('Turn passed' + (r.next_name ? ' to ' + r.next_name : '')); officialRot = 0; refresh(); });
    });
    var ul = document.getElementById('unlock');
    if (ul) ul.addEventListener('click', function () { sb.rpc('picker_unlock').then(function (x) { if (x.error) toast(errText(x.error)); refresh(); }); });
  }
  V.spin = function (q) {
    if (q.mode === 'practice' || !sb || !me.member) { practiceSpin(); return; }
    view.innerHTML = spinHeader('club') + '<p class="small muted" style="margin-top:14px">Loading…</p>';
    sb.rpc('get_pick_round').then(function (x) {
      if (location.hash.indexOf('#/spin') !== 0 || /mode=practice/.test(location.hash)) return;
      if (x.error || !x.data) { practiceSpin(); return; }
      pickRound = x.data;
      if (pickRound.result_index != null && pickRound.shortlist.length) officialRot = pickRound.result_index * 360 / pickRound.shortlist.length;
      officialSpin();
    });
  };

  /* ---------- moderator tools: picking turns ---------- */
  function rotationEditor(el) {
    Promise.all([sb.rpc('get_pick_round'), sb.from('profiles').select('id, display_name, is_local, is_admin').order('display_name')]).then(function (res) {
      if (!el.isConnected) return;
      var round = res[0].data || { rotation: [] }, people = (res[1].data || []).filter(function (p) { return p.is_local || p.is_admin; });
      var order = (round.rotation || []).map(function (x) { return x.user_id; });
      var mb = document.getElementById('mb'), latest = round.locked_title ? { title: round.locked_title, book_key: round.locked_book_key, picker_name: round.picker_name } : (round.history && round.history[0]);
      if (mb && latest && !document.getElementById('lph')) {
        var lb = bookFromItem(latest), hint = document.createElement('div'); hint.id = 'lph'; hint.className = 'small muted';
        hint.innerHTML = 'Latest club pick: <b style="color:var(--cream)">' + esc(latest.title) + '</b>' + (latest.picker_name ? ' (chosen by ' + esc(latest.picker_name) + ')' : '') +
          (lb ? ' <button type="button" class="link-btn" style="color:var(--gold);padding:4px 0;min-height:0" id="uselp">Use it</button>' : ' \u2014 add it to the tagging sheet to select it here.');
        mb.parentNode.insertBefore(hint, mb.nextSibling);
        var u = document.getElementById('uselp'); if (u) u.addEventListener('click', function () { mb.value = lb.id; toast('Book selected \u2014 tap Save meetup'); });
      }
      function name(id) { var p = people.filter(function (x) { return x.id === id; })[0]; return p ? p.display_name : 'Reader'; }
      function draw() {
        var avail = people.filter(function (p) { return order.indexOf(p.id) < 0; });
        el.innerHTML = '<span class="small muted">Who takes turns choosing the next read, in order. Only <b>local members</b> and mods can be in the rotation.' +
          (round.picker_name ? ' Right now it’s <b>' + esc(round.picker_name) + '</b>’s turn.' : '') + '</span>' +
          (order.length ? '<ol class="rot-list">' + order.map(function (id, i) {
            var cur = round.picker_id === id;
            return '<li' + (cur ? ' class="cur"' : '') + '><span>' + esc(name(id)) + (cur ? ' <span class="badge" style="color:var(--gold)">THEIR TURN</span>' : '') + '</span><span class="row" style="gap:4px">' +
              '<button class="btn btn-ghost rb" data-up="' + i + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button class="btn btn-ghost rb" data-down="' + i + '" aria-label="Move down"' + (i < order.length - 1 ? '' : ' disabled') + '>↓</button>' +
              (cur ? '' : '<button class="btn btn-ghost rb" data-turn="' + esc(id) + '">Give turn</button>') + '<button class="btn btn-ghost rb" data-rmr="' + i + '" aria-label="Remove">✕</button></span></li>';
          }).join('') + '</ol>' : '<p class="small muted" style="margin:6px 0">Nobody in the rotation yet.</p>') +
          (avail.length ? '<div class="row" style="gap:8px"><label class="sr-only" for="radd">Add to rotation</label><select class="field" id="radd">' + avail.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.display_name) + '</option>'; }).join('') + '</select><button class="btn btn-gold" id="raddb">Add</button></div>' :
            (people.length ? '' : '<p class="small muted" style="margin:0">Mark people as <b>Local</b> in the Readers list first.</p>')) +
          '<button class="btn btn-red btn-block" id="rsave" style="margin-top:8px">Save turn order</button>';
      }
      draw();
      el.onclick = function (e) {
        var t = e.target, i;
        if (t.closest('[data-up]')) { i = +t.closest('[data-up]').getAttribute('data-up'); order.splice(i - 1, 0, order.splice(i, 1)[0]); draw(); }
        else if (t.closest('[data-down]')) { i = +t.closest('[data-down]').getAttribute('data-down'); order.splice(i + 1, 0, order.splice(i, 1)[0]); draw(); }
        else if (t.closest('[data-rmr]')) { order.splice(+t.closest('[data-rmr]').getAttribute('data-rmr'), 1); draw(); }
        else if (t.id === 'raddb') { var v = document.getElementById('radd').value; if (v && order.indexOf(v) < 0) order.push(v); draw(); }
        else if (t.id === 'rsave') sb.rpc('admin_set_rotation', { ids: order }).then(function (x) { toast(x.error ? errText(x.error) : 'Turn order saved'); rotationEditor(el); });
        else if (t.closest('[data-turn]')) {
          var b = t.closest('[data-turn]'); if (!confirmInline(b, 'Tap again')) return;
          sb.rpc('admin_set_rotation', { ids: order }).then(function () { return sb.rpc('admin_set_picker', { target: b.getAttribute('data-turn') }); }).then(function (x) { toast(x.error ? errText(x.error) : 'It’s now ' + name(b.getAttribute('data-turn')) + '’s turn'); rotationEditor(el); });
        }
      };
    });
  }

  /* ---------- calendar ---------- */
  var KIND = { meetup: 'Meetup', zoom: 'Zoom', other: 'Event' };
  var AUD = { 'public': 'Everyone', members: 'Members', local: 'Local members' };
  var eventCache = {};
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtWhen(iso, endIso) {
    var d = new Date(iso), s = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' \u00b7 ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    if (endIso) s += ' \u2013 ' + new Date(endIso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return s;
  }
  // The monthly club meetup shows on the calendar too.
  function meetupAsEvent() {
    if (!CLUB.meetsAt) return null;
    var pick = byId(CLUB.currentPickId);
    return { id: 'meetup', title: 'Club meetup' + (pick ? ': ' + pick.title : ''), kind: 'meetup', starts_at: CLUB.meetsAt, ends_at: null,
      details: (CLUB.theme ? 'Theme: ' + CLUB.theme + (CLUB.themeNote ? ' \u2014 ' + CLUB.themeNote : '') + '\n' : '') + (pick ? 'Pairing: ' + pick.wine.name : ''),
      location: CLUB.location, location_private: CLUB.locationPrivate !== false, can_see_location: !!CLUB.location, link: null, audience: 'members', club: true };
  }
  function loadEvents(from, to) {
    var extra = meetupAsEvent(), list = [];
    if (extra && new Date(extra.starts_at) >= from && new Date(extra.starts_at) < to) list.push(extra);
    if (!sb) return Promise.resolve(list);
    return sb.rpc('list_events', { from_ts: from.toISOString(), to_ts: to.toISOString() }).then(function (r) {
      (r.data || []).forEach(function (e) { eventCache[e.id] = e; list.push(e); });
      return list.sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at); });
    });
  }
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
  function icsDate(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function eventEnd(e) { return e.ends_at ? new Date(e.ends_at) : new Date(new Date(e.starts_at).getTime() + 2 * 3600 * 1000); }
  function downloadIcs(e) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Spice Hut//EN', 'BEGIN:VEVENT',
      'UID:' + e.id + '-' + icsDate(new Date(e.starts_at)) + '@readbtwines.com', 'DTSTAMP:' + icsDate(new Date()),
      'DTSTART:' + icsDate(new Date(e.starts_at)), 'DTEND:' + icsDate(eventEnd(e)), 'SUMMARY:' + icsEscape(e.title),
      'DESCRIPTION:' + icsEscape((e.details || '') + (e.link ? '\nJoin: ' + e.link : '')),
      'LOCATION:' + icsEscape(e.link && e.kind === 'zoom' ? e.link : (e.location || ''))];
    if (e.link) lines.push('URL:' + e.link);
    lines.push('END:VEVENT', 'END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = e.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) + '.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function googleCalUrl(e) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) +
      '&dates=' + icsDate(new Date(e.starts_at)) + '/' + icsDate(eventEnd(e)) +
      '&details=' + encodeURIComponent((e.details || '') + (e.link ? '\nJoin: ' + e.link : '')) +
      '&location=' + encodeURIComponent(e.link && e.kind === 'zoom' ? e.link : (e.location || ''));
  }
  function eventCard(e) {
    var where = e.kind === 'zoom' ? (e.link ? '' : (signedIn() ? '' : 'Sign in to see the Zoom link')) :
      (e.location ? esc(e.location) : (e.location_private ? 'Address shared with local members' : ''));
    return '<div class="card event-card" data-ev="' + esc(e.id) + '">' +
      '<div class="row between"><span class="kind-badge kind-' + esc(e.kind) + '">' + esc(KIND[e.kind] || 'Event') + '</span><span class="small muted">' + esc(AUD[e.audience] || '') + '</span></div>' +
      '<b class="event-title">' + esc(e.title) + '</b>' +
      '<span class="small" style="color:var(--gold)">' + esc(fmtWhen(e.starts_at, e.ends_at)) + '</span>' +
      (where ? '<span class="small muted">' + where + '</span>' : '') +
      (e.details ? '<span class="small" style="white-space:pre-line;line-height:1.5">' + esc(e.details) + '</span>' : '') +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:4px">' +
      (e.link ? '<a class="btn btn-gold" style="min-height:40px;font-size:13px" href="' + esc(e.link) + '" target="_blank" rel="noopener">' + (e.kind === 'zoom' ? 'Join Zoom' : 'Open link') + '</a>' : '') +
      (e.club ? '<a class="btn btn-ghost" style="min-height:40px;font-size:13px" href="#/community">RSVP in the club room</a>' :
        (signedIn() ? '<button class="btn ' + (e.i_am_going ? 'btn-gold' : 'btn-ghost') + '" style="min-height:40px;font-size:13px" data-rsvp="' + e.id + '" data-on="' + (e.i_am_going ? 1 : '') + '">' + (e.i_am_going ? '\u2713 Going' : 'RSVP') + '</button>' : '')) +
      (e.going ? '<span class="small muted">' + e.going + ' going</span>' : '') +
      '</div><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<button class="link-btn" data-ics="' + esc(e.id) + '">Add to my calendar</button><a class="link-btn" href="' + esc(googleCalUrl(e)) + '" target="_blank" rel="noopener">Google Calendar</a>' +
      (me.admin && !e.club ? '<a class="link-btn" href="#/event/' + e.id + '" style="color:var(--gold)">Edit</a>' : '') + '</div></div>';
  }
  function bindEventCards(list, reload) {
    var byKey = {}; list.forEach(function (e) { byKey[String(e.id)] = e; });
    view.onclick = function (ev) {
      var ics = ev.target.closest('[data-ics]'), rs = ev.target.closest('[data-rsvp]');
      if (ics) { var e = byKey[ics.getAttribute('data-ics')]; if (e) downloadIcs(e); }
      if (rs) {
        var id = +rs.getAttribute('data-rsvp'), on = rs.getAttribute('data-on');
        (on ? sb.from('event_rsvps').delete().eq('event_id', id) : sb.from('event_rsvps').insert({ event_id: id })).then(function (r) {
          if (r.error && !/duplicate/i.test(r.error.message)) { toast(errText(r.error)); return; }
          if (!on) toast('See you there!');
          reload();
        });
      }
    };
  }
  V.calendar = function (q) {
    var now = new Date(), parts = (q.m || '').split('-');
    var y = +parts[0] || now.getFullYear(), m = parts[1] ? +parts[1] - 1 : now.getMonth();
    var first = new Date(y, m, 1), next = new Date(y, m + 1, 1), prev = new Date(y, m - 1, 1);
    var monthKey = function (d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); };
    var sel = q.d || '';
    view.innerHTML =
      '<div class="row between"><div class="row"><a class="icon-btn" href="#/account" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">Calendar</h1></div>' +
      (me.admin ? '<a class="btn btn-gold" style="min-height:40px;font-size:13px" href="#/event/new">+ Add event</a>' : '') + '</div>' +
      '<div class="row between" style="margin-top:12px"><a class="icon-btn" href="#/calendar?m=' + monthKey(prev) + '" aria-label="Previous month">' + ICON.back + '</a>' +
      '<b style="font-family:var(--serif);font-size:22px">' + first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) + '</b>' +
      '<a class="icon-btn" href="#/calendar?m=' + monthKey(next) + '" aria-label="Next month" style="transform:scaleX(-1)">' + ICON.back + '</a></div>' +
      '<div class="cal-grid" id="cal"></div>' +
      '<div class="section"><div class="row between"><span class="eyebrow" id="lt">' + (sel ? 'Events on ' + new Date(sel + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }) : 'This month') + '</span>' + (sel ? '<a class="small" href="#/calendar?m=' + monthKey(first) + '">Show all</a>' : '') + '</div><div id="evl" class="list"><p class="small muted">Loading\u2026</p></div></div>' +
      (signedIn() ? '' : '<p class="note" style="margin-top:16px"><a href="#/account">Sign in</a> to see member events, Zoom links and to RSVP.</p>');
    function draw() {
      loadEvents(first, next).then(function (list) {
        var cal = document.getElementById('cal'); if (!cal) return;
        var days = {}; list.forEach(function (e) { var k = ymd(new Date(e.starts_at)); (days[k] = days[k] || []).push(e.kind); });
        var html = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (d) { return '<span class="cal-head" aria-hidden="true">' + d + '</span>'; }).join('');
        for (var i = 0; i < first.getDay(); i++) html += '<span></span>';
        for (var d = 1; d < new Date(y, m + 1, 0).getDate() + 1; d++) {
          var k = y + '-' + pad2(m + 1) + '-' + pad2(d), ev = days[k] || [];
          var cls = 'cal-day' + (k === ymd(now) ? ' today' : '') + (k === sel ? ' sel' : '') + (ev.length ? ' has' : '');
          html += '<a class="' + cls + '" href="#/calendar?m=' + y + '-' + pad2(m + 1) + '&d=' + k + '" aria-label="' + d + (ev.length ? ', ' + ev.length + ' event' + (ev.length > 1 ? 's' : '') : '') + '">' + d +
            (ev.length ? '<span class="dots">' + ev.slice(0, 3).map(function (kind) { return '<i class="dot kind-' + kind + '"></i>'; }).join('') + '</span>' : '') + '</a>';
        }
        cal.innerHTML = html;
        var shown = sel ? list.filter(function (e) { return ymd(new Date(e.starts_at)) === sel; }) : list;
        document.getElementById('evl').innerHTML = shown.length ? shown.map(eventCard).join('') : '<p class="small muted">' + (sel ? 'Nothing on this day.' : 'No events this month yet.') + '</p>';
        bindEventCards(shown, draw);
      });
    }
    draw();
  };
  // Upcoming events card for the account page.
  function upcomingCard(el) {
    var from = new Date(), to = new Date(); to.setDate(to.getDate() + 60);
    loadEvents(from, to).then(function (list) {
      if (!el.isConnected) return;
      var top = list.slice(0, 3);
      el.innerHTML = '<div class="row between"><span class="eyebrow">Upcoming events</span><a class="small" href="#/calendar">Open calendar</a></div>' +
        (top.length ? top.map(function (e) {
          return '<a href="#/calendar?m=' + ymd(new Date(e.starts_at)).slice(0, 7) + '&d=' + ymd(new Date(e.starts_at)) + '" class="up-row"><span class="kind-badge kind-' + esc(e.kind) + '">' + esc(KIND[e.kind]) + '</span><span><b>' + esc(e.title) + '</b><span class="small muted" style="display:block">' + esc(fmtWhen(e.starts_at)) + '</span></span></a>';
        }).join('') : '<p class="small muted" style="margin:0">Nothing scheduled yet.</p>');
    });
  }
  V.event = function (q, id) {
    if (!me.admin) { view.innerHTML = '<div class="empty"><h2>Moderators only</h2><a href="#/calendar">Back to calendar</a></div>'; return; }
    var e = id && id !== 'new' ? eventCache[id] : null;
    if (id && id !== 'new' && !e) { location.hash = '#/calendar'; return; }
    function local(iso) { if (!iso) return ''; var d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
    var kind = e ? e.kind : 'meetup', aud = e ? e.audience : 'members';
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="#/calendar" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">' + (e ? 'Edit event' : 'New event') + '</h1></div>' +
      '<form id="ef" class="section" novalidate>' +
      '<label class="small muted" for="et">Title</label><input class="field" id="et" maxlength="120" value="' + esc(e ? e.title : '') + '" placeholder="e.g. Zoom chat: chapters 1\u201312">' +
      '<label class="small muted" for="ek">Type</label><select class="field" id="ek">' + ['meetup', 'zoom', 'other'].map(function (k) { return '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + { meetup: 'In-person meetup', zoom: 'Zoom meetup', other: 'Other event' }[k] + '</option>'; }).join('') + '</select>' +
      '<label class="small muted" for="es">Starts</label><input class="field" id="es" type="datetime-local" value="' + local(e && e.starts_at) + '">' +
      '<label class="small muted" for="ee">Ends (optional)</label><input class="field" id="ee" type="datetime-local" value="' + local(e && e.ends_at) + '">' +
      '<div id="zoomf"><label class="small muted" for="el">Zoom link (starts with https://) \u2014 only signed-in readers see it</label><input class="field" id="el" maxlength="500" inputmode="url" value="' + esc(e && e.link || '') + '" placeholder="https://zoom.us/j/\u2026"></div>' +
      '<div id="placef"><label class="small muted" for="ep">Location</label><input class="field" id="ep" maxlength="200" value="' + esc(e && e.location || '') + '">' +
      '<label class="small row" style="gap:8px;align-items:flex-start;margin-top:6px"><input type="checkbox" id="epv"' + (!e || e.location_private ? ' checked' : '') + ' style="margin-top:3px"> <span>Private home \u2014 only <b>local members</b> see the address</span></label></div>' +
      '<label class="small muted" for="ea">Who can see this event?</label><select class="field" id="ea">' + ['public', 'members', 'local'].map(function (k) { return '<option value="' + k + '"' + (k === aud ? ' selected' : '') + '>' + { 'public': 'Everyone (public)', members: 'Club members', local: 'Local members only' }[k] + '</option>'; }).join('') + '</select>' +
      '<label class="small muted" for="ed">Details (optional)</label><textarea class="field" id="ed" maxlength="2000" placeholder="What to read, what to bring, theme\u2026">' + esc(e && e.details || '') + '</textarea>' +
      '<p class="small" id="msg" role="alert" style="margin:0;color:var(--gold)"></p>' +
      '<button class="btn btn-gold btn-block">' + (e ? 'Save changes' : 'Add to calendar') + '</button>' +
      (e ? '<button type="button" class="btn btn-ghost btn-block" id="edel" style="color:#ff8a9b;border-color:#ff8a9b">Delete event</button>' : '') + '</form>';
    function toggle() { var z = document.getElementById('ek').value === 'zoom'; document.getElementById('placef').style.display = z ? 'none' : ''; }
    document.getElementById('ek').addEventListener('change', toggle); toggle();
    document.getElementById('ef').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var g = function (x) { return document.getElementById(x).value; }, msg = document.getElementById('msg');
      if (g('et').trim().length < 2) { msg.textContent = 'Add a title.'; return; }
      if (!g('es')) { msg.textContent = 'Pick a start date and time.'; return; }
      var link = g('el').trim();
      if (link && !/^https:\/\//i.test(link)) { msg.textContent = 'The link must start with https://'; return; }
      var zoom = g('ek') === 'zoom';
      sb.rpc('admin_save_event', { p_id: e ? e.id : null, p_title: g('et'), p_kind: g('ek'), p_starts: new Date(g('es')).toISOString(), p_ends: g('ee') ? new Date(g('ee')).toISOString() : null,
        p_details: g('ed'), p_location: zoom ? '' : g('ep'), p_location_private: document.getElementById('epv').checked, p_link: link, p_audience: g('ea') }).then(function (r) {
        if (r.error) { msg.textContent = errText(r.error); return; }
        toast(e ? 'Event updated' : 'Event added');
        var d = new Date(g('es')); location.hash = '#/calendar?m=' + ymd(d).slice(0, 7) + '&d=' + ymd(d);
      });
    });
    var del = document.getElementById('edel');
    if (del) del.addEventListener('click', function () {
      if (!confirmInline(del, 'Tap again to delete')) return;
      sb.rpc('admin_delete_event', { p_id: e.id }).then(function (r) { if (r.error) toast(errText(r.error)); else { toast('Event deleted'); location.hash = '#/calendar'; } });
    });
  };

  // Blog reviews of this book, plus Write a review / review list buttons for writers.
  function writeHref(key, title, author) {
    return '#/write?kind=review&book=' + encodeURIComponent(key) + '&t=' + encodeURIComponent(title || '') + '&a=' + encodeURIComponent(author || '');
  }
  function reviewSection(el, key, title, author) {
    if (!el || !sb) return;
    var listP = me.writer ? sb.from('blog_review_queue').select('id').eq('book_key', key) : Promise.resolve({ data: [] });
    Promise.all([sb.rpc('book_reviews', { p_key: key, p_title: title }), listP]).then(function (res) {
      if (!el.isConnected) return;
      var revs = res[0].data || [], queued = (res[1].data || []).length > 0;
      if (!revs.length && !me.writer) { el.innerHTML = ''; return; }
      el.innerHTML = '<div class="card review-strip">' +
        '<a href="#/blog" aria-label="The Dirty Bird Blog"><img src="icons/dirty-bird-blog.png" alt="The Dirty Bird Blog" style="height:40px;width:auto;display:block"></a>' +
        (revs.length ? revs.map(function (r) {
          return '<a class="rev-link" href="#/post/' + r.id + '"><span>' + (r.rating ? stars(r.rating) + ' ' : '') + '<b>' + esc(r.title) + '</b></span><span class="small muted">' + esc(r.author_name || '') + ' \u00b7 Read the review \u2192</span></a>';
        }).join('') : '<span class="small muted">Not reviewed on the blog yet.</span>') +
        (me.writer ? '<div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn btn-red" style="flex:1;min-height:42px;font-size:13px" href="' + writeHref(key, title, author) + '">Write a review</a>' +
          '<button class="btn ' + (queued ? 'btn-gold' : 'btn-ghost') + '" style="flex:1;min-height:42px;font-size:13px" id="rq-toggle">' + (queued ? '\u2713 On my review list' : 'Add to my review list') + '</button></div>' : '') +
        '</div>';
      var t = document.getElementById('rq-toggle');
      if (t) t.addEventListener('click', function () {
        (queued ? sb.from('blog_review_queue').delete().eq('book_key', key) : sb.from('blog_review_queue').insert({ book_key: key, title: title, author: author || null, added_by: me.user.id })).then(function (r) {
          if (r.error && !/duplicate/i.test(r.error.message)) { toast(errText(r.error)); return; }
          toast(queued ? 'Removed from your review list' : 'Added to your review list');
          reviewSection(el, key, title, author);
        });
      });
    });
  }

  /* ---------- The Dirty Bird Blog ---------- */
  var QUILL = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 4c-7 0-12 5-13 12l-2 4"/><path d="M20 4c0 7-5 11-11 12"/><path d="M9 11h5"/></svg>';
  // Safe formatting: text is escaped first, then **bold**, *italic*, paragraphs and line breaks.
  function formatBody(text) {
    return esc(text).split(/\n{2,}/).map(function (p) {
      return '<p>' + p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return '<span class="stars" aria-label="' + n + ' out of 5 stars">' + s + '</span>'; }
  function postBook(p) { return p.book_key ? byId(p.book_key) : null; }
  function postDate(p) { return new Date(p.published_at || p.updated_at || p.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
  function excerpt(t, n) { t = String(t || '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t; }
  var blogCache = {};
  function postCard(p) {
    var b = postBook(p);
    return '<a class="card blog-card" href="#/post/' + p.id + '">' +
      (b ? cover(b, 'sm') : '') + '<div class="info">' +
      '<span class="row" style="gap:6px"><span class="kind-badge ' + (p.kind === 'review' ? 'kind-meetup' : 'kind-other') + '">' + (p.kind === 'review' ? 'Review' : 'Post') + '</span>' + (p.published ? '' : '<span class="badge" style="margin:0">DRAFT</span>') + '</span>' +
      '<span class="title">' + esc(p.title) + '</span>' +
      (p.kind === 'review' && (p.rating || p.spice != null) ? '<span>' + (p.rating ? stars(p.rating) : '') + (p.spice != null ? ' ' + spiceDots(p.spice) : '') + '</span>' : '') +
      '<span class="small muted">' + esc(p.author_name || 'The Dirty Bird') + ' · ' + postDate(p) + '</span>' +
      '<span class="small" style="line-height:1.45">' + esc(excerpt(p.body, 130)) + '</span></div></a>';
  }
  V.blog = function (q) {
    var filter = q.f === 'review' ? 'review' : q.f === 'post' ? 'post' : 'all';
    view.innerHTML =
      '<div class="blog-head"><h1 class="sr-only">The Dirty Bird Blog</h1><img class="blog-logo" src="icons/dirty-bird-blog.png" alt="The Dirty Bird Blog" width="1000" height="332"><span class="small muted" style="text-align:center">Reviews, hot takes and bookish musings from Read Between the Wines.</span></div>' +
      (me.writer ? '<a class="btn btn-red btn-block" style="margin-top:14px" href="#/write">' + QUILL.replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2"') + ' Write a post</a>' : '') +
      '<div class="seg seg3" style="margin-top:14px"><button data-f="all" aria-selected="' + (filter === 'all') + '">All</button><button data-f="review" aria-selected="' + (filter === 'review') + '">Reviews</button><button data-f="post" aria-selected="' + (filter === 'post') + '">Posts</button></div>' +
      (me.writer ? '<div id="rql" class="card" style="margin-top:14px;display:flex;flex-direction:column;gap:6px"><span class="small muted">Loading your review list\u2026</span></div>' : '') +
      '<div id="bl" class="list" style="margin-top:14px"><p class="small muted">Loading…</p></div>';
    view.querySelector('.seg').addEventListener('click', function (e) { var b = e.target.closest('[data-f]'); if (b) location.hash = '#/blog' + (b.getAttribute('data-f') === 'all' ? '' : '?f=' + b.getAttribute('data-f')); });
    var el = document.getElementById('bl');
    if (!sb) { el.innerHTML = '<p class="note">The blog needs an internet connection.</p>'; return; }
    var qy = sb.from('blog_posts').select('id, kind, title, body, book_key, book_title, book_author, rating, spice, published, published_at, created_at, updated_at, author_id, author_name').order('published_at', { ascending: false, nullsFirst: true }).limit(60);
    if (filter !== 'all') qy = qy.eq('kind', filter);
    if (me.writer) reviewList(document.getElementById('rql'));
    qy.then(function (r) {
      if (!el.isConnected) return;
      if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
      r.data.forEach(function (p) { blogCache[p.id] = p; });
      var drafts = r.data.filter(function (p) { return !p.published; }), live = r.data.filter(function (p) { return p.published; });
      el.innerHTML = (drafts.length ? '<span class="eyebrow">Drafts</span>' + drafts.map(postCard).join('') + '<span class="eyebrow" style="margin-top:8px">Published</span>' : '') +
        (live.length ? live.map(postCard).join('') : '<div class="empty" style="padding:24px 8px"><h2>Fresh off the press soon</h2><p>The first posts are on their way.</p></div>');
      loadCovers();
    });
  };
  function reviewList(el) {
    sb.from('blog_review_queue').select('id, book_key, title, author, created_at').order('created_at', { ascending: true }).then(function (r) {
      if (!el || !el.isConnected) return;
      var items = r.data || [];
      el.innerHTML = '<div class="row between"><span class="eyebrow gold">Your review list</span><span class="small muted">' + items.length + ' book' + (items.length === 1 ? '' : 's') + '</span></div>' +
        (items.length ? '<ul class="shortlist">' + items.map(function (it) {
          var bk = byId(it.book_key), href = bk ? '#/book/' + bk.id : (it.book_key.indexOf('gb:') === 0 ? '#/ext/' + encodeURIComponent(it.book_key.slice(3)) : searchHref(it.title));
          return '<li><a href="' + href + '" style="color:var(--cream);text-decoration:none">' + esc(it.title) + (it.author ? ' <span class="small muted">\u00b7 ' + esc(it.author) + '</span>' : '') + '</a>' +
            '<span class="row" style="gap:6px"><a class="btn btn-red" style="min-height:34px;font-size:12px;padding:0 10px" href="' + writeHref(it.book_key, it.title, it.author) + '">Write it</a>' +
            '<button class="btn btn-ghost" style="min-height:34px;font-size:12px;padding:0 10px" data-rql="' + it.id + '">Remove</button></span></li>';
        }).join('') + '</ul>' : '<span class="small muted">Tap <b>Add to my review list</b> on any book page to plan your next reviews.</span>');
      el.onclick = function (e) {
        var b = e.target.closest('[data-rql]'); if (!b) return;
        sb.from('blog_review_queue').delete().eq('id', +b.getAttribute('data-rql')).then(function () { toast('Removed from your review list'); reviewList(el); });
      };
    });
  }
  V.post = function (q, id) {
    view.innerHTML = '<div class="row"><a class="icon-btn" href="#/blog" aria-label="Back">' + ICON.back + '</a></div><p class="small muted">Loading…</p>';
    var el = view;
    if (!sb) { el.innerHTML += '<p class="note">The blog needs an internet connection.</p>'; return; }
    sb.from('blog_posts').select('*').eq('id', +id).then(function (r) {
      if (!el.isConnected) return;
      var p = r.data && r.data[0];
      if (!p) { el.innerHTML = '<div class="empty"><h2>Post not found</h2><a href="#/blog">Back to the blog</a></div>'; return; }
      blogCache[p.id] = p;
      var b = postBook(p), canEdit = me.admin || (me.writer && me.user && p.author_id === me.user.id);
      var bookTitle = b ? b.title : p.book_title, bookAuthor = b ? b.author : p.book_author;
      el.innerHTML =
        '<div class="row between"><a class="icon-btn" href="#/blog" aria-label="Back">' + ICON.back + '</a>' + (canEdit ? '<a class="btn btn-ghost" style="min-height:38px;font-size:13px" href="#/write/' + p.id + '">Edit</a>' : '') + '</div>' +
        '<article class="post">' +
        '<span class="row" style="gap:6px"><span class="kind-badge ' + (p.kind === 'review' ? 'kind-meetup' : 'kind-other') + '">' + (p.kind === 'review' ? 'Review' : 'Post') + '</span>' + (p.published ? '' : '<span class="badge" style="margin:0">DRAFT — only you and mods can see this</span>') + '</span>' +
        '<h1 class="post-title">' + esc(p.title) + '</h1>' +
        '<span class="small muted">By ' + esc(p.author_name || 'The Dirty Bird') + ' · ' + postDate(p) + '</span>' +
        (p.kind === 'review' && (bookTitle || p.rating) ? '<div class="card card-gold review-box">' + (b ? '<a href="#/book/' + b.id + '" aria-hidden="true" tabindex="-1">' + cover(b, 'sm') + '</a>' : '') +
          '<div class="info">' + (bookTitle ? (b ? '<a class="title" href="#/book/' + b.id + '">' + esc(bookTitle) + '</a>' : '<span class="title">' + esc(bookTitle) + '</span>') : '') +
          (bookAuthor ? '<span class="small muted">' + esc(bookAuthor) + '</span>' : '') +
          (p.rating ? '<span>' + stars(p.rating) + '</span>' : '') + (p.spice != null ? spiceDots(p.spice) : '') +
          (b ? '<span class="small muted">Pair with ' + esc(b.wine.name) + '</span>' : '') + '</div></div>' : '') +
        '<div class="post-body">' + formatBody(p.body) + '</div>' +
        (bookTitle ? '<div class="section"><span class="eyebrow">Get the book</span>' + buyLinks({ title: bookTitle, author: bookAuthor || '' }).slice(0, 2).map(function (l) {
          return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') +
          (b ? '' : '<a class="small" href="' + searchHref(bookTitle) + '">Find tropes &amp; pairing for this book →</a>') + '</div>' : '') +
        '</article>' +
        (bookTitle ? '<p class="disclosure">As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>' : '');
      loadCovers();
    });
  };
  V.write = function (q, id) {
    if (!me.writer) { view.innerHTML = '<div class="empty"><h2>Writers only</h2><p>Ask a moderator for writer access.</p><a href="#/blog">Back to the blog</a></div>'; return; }
    var p = id ? blogCache[id] : null;
    if (id && !p) {
      sb.from('blog_posts').select('*').eq('id', +id).then(function (r) { if (r.data && r.data[0]) { blogCache[id] = r.data[0]; V.write(q, id); } else location.hash = '#/blog'; });
      view.innerHTML = '<p class="small muted">Loading…</p>'; return;
    }
    var kind = p ? p.kind : (q.kind === 'review' ? 'review' : 'post');
    var preKey = !p && q.book ? q.book : null, preBook = preKey ? byId(preKey) : null;
    var bookOpts = BOOKS.slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
    var curKey = p && p.book_key && byId(p.book_key) ? p.book_key : (p && (p.book_title || p.book_key) ? '__other' : (preBook ? preBook.id : (preKey ? '__other' : '')));
    var otherKey = p ? (p.book_key && !byId(p.book_key) ? p.book_key : '') : (preKey && !preBook ? preKey : '');
    var preTitle = p ? (p.book_title || '') : (preKey && !preBook ? (q.t || '') : ''), preAuthor = p ? (p.book_author || '') : (preKey && !preBook ? (q.a || '') : '');
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="' + (p ? '#/post/' + p.id : '#/blog') + '" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">' + (p ? 'Edit post' : 'New post') + '</h1></div>' +
      '<form id="wf" class="section" novalidate>' +
      '<div class="seg"><button type="button" data-k="post" aria-selected="' + (kind === 'post') + '">Blog post</button><button type="button" data-k="review" aria-selected="' + (kind === 'review') + '">Book review</button></div>' +
      '<label class="small muted" for="wt">Title</label><input class="field" id="wt" maxlength="160" value="' + esc(p ? p.title : (preKey && (q.t || preBook) ? 'Review: ' + (preBook ? preBook.title : q.t) : '')) + '" placeholder="' + (kind === 'review' ? 'e.g. Review: worth the hype?' : 'e.g. Our December picks') + '">' +
      '<div id="revf">' +
      '<label class="small muted" for="wb">Book</label><select class="field" id="wb"><option value="">— Choose a book —</option>' + bookOpts.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === curKey ? ' selected' : '') + '>' + esc(b.title) + ' — ' + esc(b.author) + '</option>'; }).join('') + '<option value="__other"' + (curKey === '__other' ? ' selected' : '') + '>Another book (type it in)</option></select>' +
      '<div id="otherf"><label class="small muted" for="wbt">Book title</label><input class="field" id="wbt" maxlength="200" value="' + esc(preTitle) + '"><label class="small muted" for="wba">Author</label><input class="field" id="wba" maxlength="120" value="' + esc(preAuthor) + '"></div>' +
      '<div class="row" style="gap:10px"><div style="flex:1"><label class="small muted" for="wr">Rating</label><select class="field" id="wr"><option value="">—</option>' + [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '"' + (p && p.rating === n ? ' selected' : '') + '>' + '★★★★★'.slice(0, n) + ' (' + n + ')</option>'; }).join('') + '</select></div>' +
      '<div style="flex:1"><label class="small muted" for="wsp">Spice</label><select class="field" id="wsp"><option value="">—</option>' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (p && p.spice === n ? ' selected' : '') + '>' + n + ' / 5</option>'; }).join('') + '</select></div></div></div>' +
      '<label class="small muted" for="wbody">Write it</label><textarea class="field" id="wbody" maxlength="20000" style="min-height:260px" placeholder="Blank line = new paragraph. **bold** and *italic* work.">' + esc(p ? p.body : '') + '</textarea>' +
      '<p class="small" id="msg" role="alert" style="margin:0;color:var(--gold)"></p>' +
      '<button type="button" class="btn btn-red btn-block" data-save="pub">' + (p && p.published ? 'Update post' : 'Publish') + '</button>' +
      '<button type="button" class="btn btn-ghost btn-block" data-save="draft">' + (p && p.published ? 'Unpublish (back to draft)' : 'Save draft') + '</button>' +
      (p ? '<button type="button" class="btn btn-ghost btn-block" id="wdel" style="color:#ff8a9b;border-color:#ff8a9b">Delete post</button>' : '') + '</form>';
    function show() {
      var k = view.querySelector('.seg [aria-selected="true"]').getAttribute('data-k');
      document.getElementById('revf').style.display = k === 'review' ? '' : 'none';
      document.getElementById('otherf').style.display = document.getElementById('wb').value === '__other' ? '' : 'none';
    }
    view.querySelector('.seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      Array.prototype.forEach.call(this.children, function (c) { c.setAttribute('aria-selected', c === b); }); show();
    });
    document.getElementById('wb').addEventListener('change', show); show();
    Array.prototype.forEach.call(view.querySelectorAll('[data-save]'), function (btn) {
      btn.addEventListener('click', function () {
        var msg = document.getElementById('msg'), g = function (x) { return document.getElementById(x).value; };
        var k = view.querySelector('.seg [aria-selected="true"]').getAttribute('data-k');
        if (g('wt').trim().length < 2) { msg.textContent = 'Add a title.'; return; }
        if (!g('wbody').trim()) { msg.textContent = 'Write something first.'; return; }
        var publish = btn.getAttribute('data-save') === 'pub';
        var bk = g('wb'), other = bk === '__other';
        var row = { kind: k, title: g('wt').trim(), body: g('wbody').trim(), published: publish,
          book_key: k === 'review' ? (bk && !other ? bk : (other && otherKey ? otherKey : null)) : null,
          book_title: k === 'review' ? (other ? g('wbt').trim() || null : (byId(bk) ? byId(bk).title : null)) : null,
          book_author: k === 'review' ? (other ? g('wba').trim() || null : (byId(bk) ? byId(bk).author : null)) : null,
          rating: k === 'review' && g('wr') ? +g('wr') : null, spice: k === 'review' && g('wsp') !== '' ? +g('wsp') : null };
        btn.disabled = true;
        var call = p ? sb.from('blog_posts').update(row).eq('id', p.id).select('id') : sb.from('blog_posts').insert(row).select('id');
        call.then(function (r) {
          btn.disabled = false;
          if (r.error) { msg.textContent = errText(r.error); return; }
          var newId = p ? p.id : (r.data && r.data[0] && r.data[0].id);
          delete blogCache[newId];
          if (publish && row.book_key) sb.from('blog_review_queue').delete().eq('book_key', row.book_key).then(function () {});
          toast(publish ? 'Published!' : 'Saved as draft');
          location.hash = newId ? '#/post/' + newId : '#/blog';
        });
      });
    });
    var del = document.getElementById('wdel');
    if (del) del.addEventListener('click', function () {
      if (!confirmInline(del, 'Tap again to delete forever')) return;
      sb.from('blog_posts').delete().eq('id', p.id).then(function (r) { if (r.error) toast(errText(r.error)); else { delete blogCache[p.id]; toast('Post deleted'); location.hash = '#/blog'; } });
    });
  };
  // Latest post teaser for Discover.
  function blogTeaser(el) {
    if (!sb) return;
    sb.from('blog_posts').select('id, kind, title, body, book_key, rating, spice, published, published_at, created_at, updated_at, author_name').eq('published', true).order('published_at', { ascending: false }).limit(1).then(function (r) {
      var p = r.data && r.data[0]; if (!p || !el.isConnected) return;
      el.innerHTML = '<div class="row between"><a href="#/blog" aria-label="The Dirty Bird Blog"><img src="icons/dirty-bird-blog.png" alt="The Dirty Bird Blog" style="height:52px;width:auto;display:block"></a><a class="small" href="#/blog">All posts</a></div>' + postCard(p);
      loadCovers();
    });
  }

  /* ---------- router ---------- */
  function route() {
    var h = parseHash(), seg = h.path.split('/').filter(Boolean), name = seg[0] || 'discover';
    var fresh = view.cloneNode(false); view.parentNode.replaceChild(fresh, view); view = fresh; // drop old listeners
    (V[name] || V.discover)(h.q, seg[1]);
    loadCovers(); // any covers drawn straight away
    var tab = { discover: 'discover', tropes: 'discover', search: 'search', book: 'search', ext: 'search', account: 'shelf', admin: 'community', calendar: 'shelf', event: 'shelf', import: 'shelf', blog: 'blog', post: 'blog', write: 'blog', spin: 'community', community: 'community', forum: 'community', thread: 'community', newthread: 'community', rules: 'community', askforum: 'community', forumedit: 'community', shelf: 'shelf' }[name] || 'discover';
    document.querySelectorAll('.tabbar a').forEach(function (a) { var on = a.getAttribute('data-tab') === tab; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ---------- age gate ---------- */
  var gate = document.getElementById('agegate');
  gate.querySelector('p').textContent = 'This app talks about spicy books and wine, so it’s for adults only. Are you ' + CFG.minAge + ' or older?';
  document.getElementById('ag-yes').textContent = 'Yes, I’m ' + CFG.minAge + '+';
  if (!store('ageOk')) gate.hidden = false;
  document.getElementById('ag-yes').addEventListener('click', function () { store('ageOk', true); gate.hidden = true; });

  document.title = CFG.appName;

  /* ---------- club tagging sheet (Google Sheets → app) ---------- */
  function parseCSV(text) {
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function slug(t) { return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
  function motifFor(genre, tropes) {
    var g = (genre + ' ' + tropes.join(' ')).toLowerCase();
    if (/dark|stalker|thriller/.test(g)) return 'rose';
    if (/dragon/.test(g)) return 'wing';
    if (/fantasy|fae|royal/.test(g)) return 'crown';
    return 'glass';
  }
  function applySheet(text) {
    var rows = parseCSV(text); if (rows.length < 2) return false;
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(name) { return head.findIndex(function (h) { return h.indexOf(name) === 0; }); }
    var C = { title: col('title'), author: col('author'), genre: col('genre'), tropes: col('tropes'), spice: col('spice'), wine: col('wine'),
      style: col('wine style'), why: col('why this wine'), warn: col('content warnings'), status: col('status'), cover: col('cover'), synopsis: col('synopsis') };
    if (C.title < 0 || C.author < 0) return false;
    var changed = false;
    rows.slice(1).forEach(function (r) {
      function v(k) { return C[k] >= 0 ? String(r[C[k]] || '').trim() : ''; }
      var title = v('title'); if (!title || !v('author')) return;
      var existing = byTitle(title);
      if (/^draft$/i.test(v('status'))) {
        if (existing) { BOOKS.splice(BOOKS.indexOf(existing), 1); changed = true; }
        return;
      }
      var tropes = v('tropes').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
      tropes.forEach(function (t) { if (TROPES.indexOf(t) < 0) TROPES.push(t); });
      var spice = Math.max(0, Math.min(5, parseInt(v('spice'), 10) || 0));
      var b = existing || { id: slug(title), series: '' };
      b.title = title; b.author = v('author'); b.genre = v('genre') || b.genre || 'Romance';
      b.tropes = tropes.length ? tropes : (b.tropes || []); b.spice = spice;
      b.warnings = v('warn') || b.warnings || 'Not listed yet.';
      b.wine = v('wine') ? { name: v('wine'), style: v('style'), why: v('why') } : (b.wine || suggestWine({ title: title, cats: b.genre, desc: '' }));
      if (v('cover')) b.coverOverride = v('cover');
      if (v('synopsis')) b.synopsis = v('synopsis');
      b.motif = b.motif || motifFor(b.genre, b.tropes);
      if (!b.series) b.series = b.genre;
      if (!existing) BOOKS.push(b);
      changed = true;
    });
    return changed;
  }
  var cachedSheet = store('sheetCSV');
  if (cachedSheet) applySheet(cachedSheet);
  if (CFG.tagSheetId) {
    fetch('https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CFG.tagSheetId) + '/gviz/tq?tqx=out:csv&headers=1&sheet=Books')
      .then(function (r) { if (!r.ok) throw new Error('sheet'); return r.text(); })
      .then(function (text) {
        if (text === cachedSheet || text.indexOf('<') === 0) return;
        store('sheetCSV', text);
        if (applySheet(text)) route();
      }).catch(function () {});
  }

  route();

  if (sb) {
    sb.auth.onAuthStateChange(function (event) {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; location.hash = '#/account'; }
      if (event === 'SIGNED_OUT') clearPersonal();
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + (location.hash || '#/account'));
        setTimeout(function () {
          refreshMe().then(syncShelf).then(loadMeetup).then(function () {
            var n = parseHash().path.split('/')[1] || '';
            if (['community', 'account', 'admin', 'shelf'].indexOf(n) >= 0) route();
          });
        }, 0);
      }
    });
    refreshMe().then(syncShelf).then(loadMeetup).then(function () { route(); });
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
