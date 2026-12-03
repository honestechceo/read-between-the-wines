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
  var coverCache = store('covers') || {};
  function loadCovers() {
    var els = view.querySelectorAll('[data-cover]');
    Array.prototype.forEach.call(els, function (el) {
      var b = byId(el.getAttribute('data-cover')); if (!b) return;
      function put(url) { if (!url) return; var img = new Image(); img.alt = ''; img.onload = function () { el.innerHTML = ''; el.appendChild(img); }; img.src = url; }
      if (b.id in coverCache) { put(coverCache[b.id]); return; }
      var url = 'https://openlibrary.org/search.json?limit=1&fields=cover_i&title=' + encodeURIComponent(b.title) + '&author=' + encodeURIComponent(b.author);
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        var c = d.docs && d.docs[0] && d.docs[0].cover_i;
        coverCache[b.id] = c ? 'https://covers.openlibrary.org/b/id/' + c + '-M.jpg' : '';
        store('covers', coverCache); put(coverCache[b.id]);
      }).catch(function () {});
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

  /* ---------- the full library (Google Books, free, no key) ---------- */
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
    var url = 'https://www.googleapis.com/books/v1/volumes?printType=books&langRestrict=en&maxResults=20&q=' + encodeURIComponent(query);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('lookup failed'); return r.json(); }).then(function (d) {
      var seen = {}, local = {};
      BOOKS.forEach(function (b) { local[b.title.toLowerCase()] = 1; });
      return (d.items || []).map(gbBook).filter(function (b) {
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
            '<div class="actions"><a class="btn btn-gold" href="' + esc(buyLinks(b)[0].url) + '" target="_blank" rel="noopener sponsored">Buy</a><button class="btn btn-ghost" data-save="' + esc(b.id) + '">' + (saved.indexOf(b.id) >= 0 ? '✓ Saved' : '+ Shelf') + '</button></div></div></div>';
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
        '<div class="info"><span class="eyebrow gold">This month’s club pick</span><span class="title">' + esc(pick.title) + '</span><span class="small muted">' + esc(meetupText()) + '</span>' + themeHTML() + '<span class="small muted">Pairing: ' + esc(pick.wine.name) + '</span></div></a></div>' : '');
    function go(e) {
      if (e) e.preventDefault();
      location.hash = searchHref(document.getElementById('q').value.trim(), sel, spice);
    }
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
      '<p class="small muted" style="margin:12px 0">' + (libQuery ? 'Club-tagged · ' : '') + r.results.length + ' book' + (r.results.length === 1 ? '' : 's') + (r.scored ? ' · best match first' : '') + '</p>' +
      (r.results.length ? '<div class="list">' + r.results.map(function (x) {
        var b = x.b, isSaved = saved.indexOf(b.id) >= 0;
        return '<div class="card result">' + '<a href="#/book/' + b.id + '" tabindex="-1" aria-hidden="true">' + cover(b) + '</a>' +
          '<div class="info"><a class="title" href="#/book/' + b.id + '">' + esc(b.title) + '</a>' +
          '<span class="small muted">' + '<a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + ' · ' + esc(b.genre) + '</span>' +
          '<span>' + spiceDots(b.spice) + (r.scored ? ' <span class="small" style="color:var(--gold)">· ' + x.score + '% match</span>' : '') + '</span>' +
          '<span class="small muted">Pair with ' + esc(b.wine.name) + '</span>' +
          '<div class="actions"><a class="btn btn-gold" href="' + esc(buyLinks(b)[0].url) + '" target="_blank" rel="noopener sponsored">Buy</a>' +
          '<button class="btn btn-ghost" data-save="' + b.id + '">' + (isSaved ? '✓ Saved' : '+ Shelf') + '</button></div></div></div>';
      }).join('') + '</div>' : '<div class="empty" style="padding:20px 10px"><h2>No club-tagged matches… yet</h2><p>Try fewer tropes or a lower spice level' + (libQuery ? ', or see the full library below.' : '.') + '</p></div>') +
      (libQuery ? '<div id="more" class="section" style="margin-top:26px"></div>' : '') +
      '<p class="disclosure">As an affiliate we may earn a commission when you buy through links in this app, at no extra cost to you. Tropes and spice levels are club tags and may differ from your read.</p>';
    document.getElementById('f').addEventListener('submit', function (e) { e.preventDefault(); location.hash = searchHref(document.getElementById('q').value.trim(), picked, minSpice); });
    view.onclick = onSave;
    loadCovers();
    if (libQuery) moreFromLibrary(document.getElementById('more'), libQuery, text ? 'More from the full library' : 'Possible matches · not verified');
  };
  function onSave(e) {
    var b = e.target.closest('[data-save]'); if (!b) return;
    var on = toggleShelf(b.getAttribute('data-save'));
    b.textContent = on ? '✓ Saved' : '+ Shelf';
  }

  V.book = function (q, id) {
    var b = byId(id);
    if (!b) { view.innerHTML = '<div class="empty"><h2>Book not found</h2><a href="#/">Back to Discover</a></div>'; return; }
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div>' +
      '<div class="book-head">' + cover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:28px;line-height:1.05">' + esc(b.title) + '</h1><span class="small muted">' + '<a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + ' · ' + esc(b.series) + '</span>' + spiceDots(b.spice) + '</div></div>' +
      '<div class="chips" style="margin-top:16px">' + b.tropes.map(function (t) { return '<a class="tag" style="text-decoration:none;color:var(--cream)" href="' + searchHref('', [t], 0) + '">' + esc(t) + '</a>'; }).join('') + '</div>' +
      '<div style="margin-top:16px">' + statusRow(b.id) + '</div>' +
      '<details class="cw" style="margin-top:14px"><summary>Content warnings <span style="color:var(--gold)">Show</span></summary><p>' + esc(b.warnings) + '</p></details>' +
      '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Pour while you read</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(b.wine.name) + ' · ' + esc(b.wine.style) + '</div><div class="small muted">' + esc(b.wine.why) + '</div></div></div>' +
      '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
      '<a class="card card-red row between" style="margin-top:14px;text-decoration:none;color:var(--cream)" href="#/community">Discuss this book <span style="color:var(--gold)">→</span></a>' +
      '<p class="disclosure">As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
    bindStatus(b.id, function () { V.book(q, id); });
    loadCovers();
  };

  // Book page for any book in the full library (not yet tagged by the club).
  V.ext = function (q, gid) {
    view.innerHTML = '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div><p class="muted">Loading…</p>';
    var el = view;
    fetch('https://www.googleapis.com/books/v1/volumes/' + encodeURIComponent(gid)).then(function (r) { if (!r.ok) throw new Error('x'); return r.json(); }).then(function (v) {
      if (!el.isConnected) return;
      var b = gbBook(v); extSeen[b.id] = b;
      var wine = suggestWine(b);
      var desc = plainText(b.desc);
      el.innerHTML =
        '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div>' +
        '<div class="book-head">' + extCover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:26px;line-height:1.05">' + esc(b.title) + '</h1>' +
        '<span class="small muted"><a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + (b.year ? ' · ' + esc(b.year) : '') + (b.pages ? ' · ' + b.pages + ' pages' : '') + '</span>' +
        '<span class="small" style="color:var(--gold)">Spice: not rated yet</span></div></div>' +
        '<div style="margin-top:16px">' + statusRow(b.id) + '</div>' +
        (desc ? '<details class="cw" style="margin-top:14px"><summary>About this book <span style="color:var(--gold)">Read</span></summary><p style="white-space:pre-line">' + esc(desc.length > 1200 ? desc.slice(0, 1200) + '…' : desc) + '</p></details>' : '') +
        '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Suggested pairing</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(wine.name) + ' · ' + esc(wine.style) + '</div><div class="small muted">' + esc(wine.why) + '</div></div></div>' +
        '<div class="section"><span class="eyebrow">Help tag this book \u00b7 which tropes fit?</span><div class="chips" id="vote">' +
        TROPES.map(function (t) { return '<button type="button" class="chip" aria-pressed="false" data-t="' + esc(t) + '">' + esc(t) + '<span class="n" style="opacity:.75"></span></button>'; }).join('') + '</div>' +
        '<p class="small muted" style="margin:0" id="vnote">' + (signedIn() ? 'Tap every trope that fits. Numbers show how many readers agree.' : 'Numbers show how many readers agree. <a href="#/account">Sign in</a> to add your votes.') + '</p></div>' +
        '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
        '<p class="disclosure">Book details from Google Books. As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
      bindStatus(b.id, function () { V.ext(q, gid); });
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
    var rows = []; for (var i = 0; i < read.length; i += perRow) rows.push(read.slice(i, i + perRow));
    if (!rows.length) rows.push([]);
    function card(x) {
      var b = x.b;
      return '<a class="card result" href="' + bookHref(b) + '" style="text-decoration:none;color:inherit">' + (b.gid ? extCover(b, 'sm') : cover(b, 'sm')) +
        '<div class="info"><span class="title">' + esc(b.title) + '</span><span class="small muted">' + esc(b.author) + '</span>' +
        (b.gid ? '' : spiceDots(b.spice)) + '<span class="small muted">Pair with ' + esc(b.gid ? suggestWine(b).name : b.wine.name) + '</span></div></a>';
    }
    view.innerHTML =
      '<div class="row between"><h1 class="h-page">My bookcase</h1>' + (signedIn() ? '' : '<a class="small" href="#/account">Sign in to sync</a>') + '</div>' +
      '<p class="small muted" style="margin:4px 0 0">' + read.length + ' book' + (read.length === 1 ? '' : 's') + ' read' + (thisYear ? ' · ' + thisYear + ' this year' : '') + '</p>' +
      '<div class="bookcase" role="list" aria-label="Books you’ve read">' +
      rows.map(function (row, ri) {
        return '<div class="case-row"><div class="case-books">' + BOOKEND_L +
          (row.length ? row.map(function (x) { return '<span role="listitem">' + spine(x.b, x.id) + '</span>'; }).join('') :
            '<span class="case-empty">Books you mark as <b>Read</b> stand here.</span>') +
          BOOKEND_R + '</div><div class="plank"></div></div>';
      }).join('') + '</div>' +
      (reading.length ? '<div class="section"><span class="eyebrow">Reading now</span><div class="list">' + reading.map(card).join('') + '</div></div>' : '') +
      '<div class="section"><span class="eyebrow">Want to read</span>' + (want.length ? '<div class="list">' + want.map(card).join('') + '</div>' :
        '<p class="small muted" style="margin:0">Nothing here yet. <a href="#/search">Find your next read</a>.</p>') + '</div>' +
      (signedIn() ? '<p class="small muted" style="margin-top:20px">Synced to your account — it follows you to every device.</p>' : '<p class="note" style="margin-top:20px">Saved on this device. <a href="#/account">Sign in</a> to keep your bookcase on every device.</p>');
    loadCovers();
  };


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
        me.member = !!(row && row.is_member); me.admin = !!(row && row.is_admin); me.local = !!(row && row.is_local); me.name = (row && row.display_name) || '';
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
      '<div class="seg" role="tablist" style="margin-top:14px">' +
      '<button role="tab" aria-selected="' + (tab === 'club') + '" data-tab="club">' + ICON.lock + 'Club members</button>' +
      '<button role="tab" aria-selected="' + (tab === 'lounge') + '" data-tab="lounge">Open lounge</button></div>' +
      (tab === 'club' && pick ? '<div class="card card-red" style="margin-top:14px;display:flex;flex-direction:column;gap:6px"><span class="eyebrow gold" style="font-size:10px">Next meetup</span><span style="font-family:var(--serif);font-size:22px;font-weight:600">' + esc(pick.title) + '</span><span class="small muted">' + esc(meetupText()) + ' · Pairing: ' + esc(pick.wine.name) + '</span>' + themeHTML() + '<span class="small muted" id="rc"></span>' +
        '<div class="row" style="margin-top:6px">' + (me.member ? '<button class="btn btn-gold" style="flex:1" id="rsvp">RSVP</button>' : '') + '<a class="btn btn-ghost" style="flex:1" href="#/spin">Spin for next pick</a></div></div>' : '') +
      (!sb ? '<p class="note" style="margin-top:16px">The community needs an internet connection.</p>' :
        !canRead ? '<div class="section">' + (signedIn() ? '<div class="card" style="display:flex;flex-direction:column;gap:10px"><b>Members only</b><span class="small muted">This space is for Read Between the Wines book club members. Have the invite code?</span><a class="btn btn-gold" href="#/account">Enter invite code</a><a class="small" href="#/community?tab=lounge">Or join the open lounge →</a></div>' : needSignIn('The club room is for Read Between the Wines members. Sign in to enter.')) + '</div>' :
        (canPost ? '<form class="section" id="pf"><label class="sr-only" for="pt">Write a post</label><textarea class="field" id="pt" maxlength="1000" placeholder="' + (tab === 'club' ? 'Talk to the club…' : 'Say hi to fellow readers…') + '"></textarea>' +
          '<div class="row between"><label class="small muted row" style="gap:6px"><input type="checkbox" id="sp"> Contains spoilers</label><button class="btn btn-red">Post</button></div></form>' :
          '<div class="section">' + needSignIn('Sign in to post in the lounge.') + '</div>') +
        '<div class="section"><div class="row between"><span class="eyebrow">' + (tab === 'club' ? 'Club threads' : 'Lounge') + '</span><button class="btn btn-ghost" style="min-height:34px;font-size:12px" id="rf">Refresh</button></div><div id="feed"><p class="small muted">Loading…</p></div></div>');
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
    function load() {
      var feed = document.getElementById('feed'); if (!feed) return;
      var blocksP = signedIn() ? sb.from('blocks').select('blocked_id') : Promise.resolve({ data: [] });
      Promise.all([sb.from('posts').select('id, room, body, spoiler, hidden, created_at, author_id, profiles(display_name)').eq('room', tab).order('created_at', { ascending: false }).limit(60), blocksP]).then(function (res) {
        if (!feed.isConnected) return;
        var r = res[0]; if (r.error) { feed.innerHTML = '<p class="small muted">Couldn’t load posts. ' + esc(errText(r.error)) + '</p>'; return; }
        var blocked = (res[1].data || []).map(function (x) { return x.blocked_id; });
        var posts = r.data.filter(function (p) { return blocked.indexOf(p.author_id) < 0; });
        if (!posts.length) { feed.innerHTML = '<p class="small muted" style="padding:12px 0">No posts yet. Start the conversation!</p>'; return; }
        feed.innerHTML = posts.map(function (p) {
          var mine = me.user && p.author_id === me.user.id;
          var who = (p.profiles && p.profiles.display_name) || 'Reader';
          var body = p.spoiler ? '<details><summary class="small" style="cursor:pointer;color:var(--gold)">Spoiler — tap to reveal</summary><span style="font-size:14px;line-height:1.5;white-space:pre-line">' + esc(p.body) + '</span></details>' : '<span style="font-size:14px;line-height:1.5;white-space:pre-line">' + esc(p.body) + '</span>';
          return '<div class="thread"><b>' + esc(who) + (p.spoiler ? '<span class="badge">SPOILERS</span>' : '') + (p.hidden ? '<span class="badge">HIDDEN · UNDER REVIEW</span>' : '') + ' <span class="small muted" style="font-weight:400">· ' + timeAgo(p.created_at) + '</span></b>' + body +
            '<div class="post-actions">' + (mine || me.admin ? '<button data-del="' + p.id + '">Delete</button>' : '') +
            (signedIn() && !mine ? '<button data-report="' + p.id + '">Report</button><button data-block="' + esc(p.author_id) + '" data-name="' + esc(who) + '">Block user</button>' : '') + '</div></div>';
        }).join('');
      });
    }
    load();
    document.getElementById('rf').addEventListener('click', load);
    var pf = document.getElementById('pf');
    if (pf) pf.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = document.getElementById('pt').value.trim(); if (!t) return;
      var btn = pf.querySelector('.btn-red'); btn.disabled = true;
      sb.from('posts').insert({ room: tab, body: t, spoiler: document.getElementById('sp').checked }).then(function (r) {
        btn.disabled = false;
        if (r.error) { toast(errText(r.error)); return; }
        document.getElementById('pt').value = ''; document.getElementById('sp').checked = false; load();
      });
    });
    view.onclick = function (e) {
      var rep = e.target.closest('[data-report]'), blk = e.target.closest('[data-block]'), del = e.target.closest('[data-del]');
      if (rep) sb.from('reports').insert({ post_id: +rep.getAttribute('data-report') }).then(function (r) {
        toast(r.error && !/duplicate/i.test(r.error.message) ? errText(r.error) : 'Reported — thanks. A moderator will review it.'); rep.remove();
      });
      if (blk) {
        if (!confirmInline(blk, 'Tap again to block')) return;
        sb.from('blocks').insert({ blocked_id: blk.getAttribute('data-block') }).then(function (r) {
          toast(r.error && !/duplicate/i.test(r.error.message) ? errText(r.error) : 'You won’t see posts from ' + blk.getAttribute('data-name')); load();
        });
      }
      if (del) {
        if (!confirmInline(del, 'Tap again to delete')) return;
        sb.from('posts').delete().eq('id', +del.getAttribute('data-del')).then(function (r) { if (r.error) toast(errText(r.error)); else { toast('Deleted'); load(); } });
      }
    };
  };

  /* ---------- moderator tools ---------- */
  V.admin = function () {
    if (!me.admin) { view.innerHTML = '<div class="empty"><h2>Moderators only</h2><a href="#/account">Back to your account</a></div>'; return; }
    view.innerHTML =
      '<div class="row"><a class="icon-btn" href="#/account" aria-label="Back">' + ICON.back + '</a><h1 class="h-page">Moderator tools</h1></div>' +
      '<div class="section"><span class="eyebrow">Reported posts</span><div id="rq"><p class="small muted">Loading…</p></div></div>' +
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
      '<div class="section"><span class="eyebrow">Club invite code</span><div class="card" style="display:flex;flex-direction:column;gap:8px"><span class="small muted">Members type this to unlock the members-only area. Change it any time; existing members keep access.</span>' +
      '<form id="cf" class="row"><label class="sr-only" for="ic">Invite code</label><input class="field" id="ic" autocomplete="off"><button class="btn btn-gold">Save</button></form></div></div>' +
      '<div class="section"><span class="eyebrow">Readers</span><span class="small muted"><b>Online</b> members joined with the invite code. <b>Local</b> members are people you\u2019ve met in person \u2014 they also see private meetup addresses. <b>Mods</b> can do everything here.</span><div id="ml"><p class="small muted">Loading…</p></div></div>';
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
      sb.from('reports').select('id, post_id, reason, created_at, posts(id, body, room, hidden, author_id, profiles(display_name))').eq('resolved', false).order('created_at', { ascending: false }).then(function (r) {
        if (!el.isConnected) return;
        if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
        var byPost = {};
        r.data.forEach(function (x) { if (!x.posts) return; (byPost[x.post_id] = byPost[x.post_id] || { post: x.posts, n: 0 }).n++; });
        var items = Object.keys(byPost).map(function (k) { return byPost[k]; });
        if (!items.length) { el.innerHTML = '<p class="small muted">Nothing to review right now.</p>'; return; }
        el.innerHTML = items.map(function (it) {
          var p = it.post;
          return '<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:6px"><span class="small muted">' + esc((p.profiles && p.profiles.display_name) || 'Reader') + ' · ' + (p.room === 'club' ? 'Club' : 'Lounge') + ' · ' + it.n + ' report' + (it.n > 1 ? 's' : '') + (p.hidden ? ' · hidden' : '') + '</span>' +
            '<span style="font-size:14px;white-space:pre-line">' + esc(p.body) + '</span><div class="row"><button class="btn btn-ghost" style="flex:1" data-keep="' + p.id + '">Keep post</button><button class="btn btn-red" style="flex:1" data-remove="' + p.id + '">Remove post</button></div></div>';
        }).join('');
      });
    }
    function loadMembers() {
      var el = document.getElementById('ml'); if (!el) return;
      sb.from('profiles').select('id, display_name, is_member, is_admin, is_local, created_at').order('created_at', { ascending: false }).limit(200).then(function (r) {
        if (!el.isConnected) return;
        if (r.error) { el.innerHTML = '<p class="small muted">' + esc(errText(r.error)) + '</p>'; return; }
        el.innerHTML = '<ul class="shortlist">' + r.data.map(function (u) {
          var self = me.user && u.id === me.user.id;
          var sm = 'min-height:34px;font-size:12px;padding:0 10px';
          return '<li style="flex-wrap:wrap;gap:6px;padding:6px 0"><span>' + esc(u.display_name) + (u.is_admin ? ' <span class="badge" style="color:var(--gold)">MOD</span>' : u.is_local ? ' <span class="badge" style="color:#F0C768">LOCAL</span>' : (u.is_member ? ' <span class="badge" style="color:var(--muted)">ONLINE</span>' : '')) + (self ? ' <span class="small muted">(you)</span>' : '') + '</span>' +
            (self ? '' : '<span class="row" style="gap:6px">' +
              (u.is_admin ? '' : '<button class="btn btn-ghost" style="' + sm + '" data-mem="' + u.id + '" data-to="' + !u.is_member + '">' + (u.is_member ? 'Remove from club' : 'Make member') + '</button>') +
              (u.is_admin ? '' : '<button class="btn btn-ghost" style="' + sm + ';color:#F0C768" data-local="' + u.id + '" data-to="' + !u.is_local + '" data-name="' + esc(u.display_name) + '">' + (u.is_local ? 'Remove local' : 'Make local') + '</button>') +
              '<button class="btn ' + (u.is_admin ? 'btn-ghost' : 'btn-gold') + '" style="' + sm + '" data-mod="' + u.id + '" data-to="' + !u.is_admin + '" data-name="' + esc(u.display_name) + '">' + (u.is_admin ? 'Remove moderator' : 'Make moderator') + '</button></span>') + '</li>';
        }).join('') + '</ul>';
      });
    }
    loadReports(); loadMembers();
    view.onclick = function (e) {
      var keep = e.target.closest('[data-keep]'), rm = e.target.closest('[data-remove]'), mem = e.target.closest('[data-mem]'), mod = e.target.closest('[data-mod]'), loc = e.target.closest('[data-local]');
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
  V.spin = function () {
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
      '<h1 class="h-page">Spin the Bottle</h1><p class="small muted" style="margin:4px 0 0">Let fate pick the club’s next read.</p>' +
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

    view.querySelector('.seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]'); if (!b || s.spinning) return;
      s.mode = b.getAttribute('data-mode'); s.out = []; s.landed = null; V.spin();
    });
    document.getElementById('reset').addEventListener('click', function () { clearTimeout(s.timer); s.out = []; s.landed = null; s.spinning = false; V.spin(); });
    document.getElementById('spinb').addEventListener('click', function () {
      var idx = list.map(function (t, i) { return i; }).filter(function (i) { return s.out.indexOf(i) < 0; });
      if (s.spinning || idx.length < 2) return;
      var target = idx[Math.floor(Math.random() * idx.length)], ang = target * 360 / n, cur = ((s.rot % 360) + 360) % 360;
      s.rot += 360 * 4 + ((ang - cur + 360) % 360); s.spinning = true; s.landed = null;
      var bottle = document.getElementById('bottle'); bottle.style.setProperty('--rot', s.rot + 'deg');
      this.disabled = true; this.textContent = 'Spinning…';
      s.timer = setTimeout(function () { s.spinning = false; s.landed = target; if (s.mode === 'elim') s.out.push(target); if (location.hash.indexOf('#/spin') === 0) V.spin(); }, 3300);
    });
    view.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () { var l = shortlist(); l.splice(+b.getAttribute('data-rm'), 1); store('shortlist', l); s.out = []; s.landed = null; V.spin(); view.querySelector('details').open = true; });
    });
    var af = document.getElementById('addf');
    if (af) af.addEventListener('submit', function (e) {
      e.preventDefault(); var v = document.getElementById('addt').value.trim(); if (!v) return;
      var l = shortlist(); if (l.length >= 8) return; l.push(v); store('shortlist', l); s.out = []; s.landed = null; V.spin(); view.querySelector('details').open = true;
    });
  };

  /* ---------- router ---------- */
  function route() {
    var h = parseHash(), seg = h.path.split('/').filter(Boolean), name = seg[0] || 'discover';
    var fresh = view.cloneNode(false); view.parentNode.replaceChild(fresh, view); view = fresh; // drop old listeners
    (V[name] || V.discover)(h.q, seg[1]);
    var tab = { discover: 'discover', tropes: 'discover', search: 'search', book: 'search', ext: 'search', account: 'shelf', admin: 'community', spin: 'spin', community: 'community', shelf: 'shelf' }[name] || 'discover';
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
      style: col('wine style'), why: col('why this wine'), warn: col('content warnings'), status: col('status') };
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
