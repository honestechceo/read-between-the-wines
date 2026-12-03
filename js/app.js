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
  function shelf() { return store('shelf') || []; }
  var extSeen = {}; // books from the full library seen this visit, by id
  function toggleShelf(id) {
    var s = shelf(), i = s.indexOf(id);
    if (i < 0 && extSeen[id]) { var meta = store('extMeta') || {}; meta[id] = extSeen[id]; store('extMeta', meta); }
    if (i >= 0) { s.splice(i, 1); toast('Removed from your shelf'); } else { s.push(id); toast('Saved to your shelf'); }
    store('shelf', s); return i < 0;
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
      '<div class="brand"><img src="icons/logo.png" alt="Read Between the Wines Book Club logo"><div><div class="club">Find your next read</div><div class="name">' + esc(CFG.appName) + '</div></div></div>' +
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
        '<div class="info"><span class="eyebrow gold">This month’s club pick</span><span class="title">' + esc(pick.title) + '</span><span class="small muted">' + esc(CLUB.meetup) + '</span><span class="small muted">Pairing: ' + esc(pick.wine.name) + '</span></div></a></div>' : '');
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
    var isSaved = shelf().indexOf(b.id) >= 0;
    view.innerHTML =
      '<div class="row between"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a>' +
      '<button class="icon-btn" id="sv" aria-label="' + (isSaved ? 'Remove from shelf' : 'Save to shelf') + '" style="color:var(--gold)">' + (isSaved ? ICON.saved : ICON.save) + '</button></div>' +
      '<div class="book-head">' + cover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:28px;line-height:1.05">' + esc(b.title) + '</h1><span class="small muted">' + '<a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + ' · ' + esc(b.series) + '</span>' + spiceDots(b.spice) + '</div></div>' +
      '<div class="chips" style="margin-top:16px">' + b.tropes.map(function (t) { return '<a class="tag" style="text-decoration:none;color:var(--cream)" href="' + searchHref('', [t], 0) + '">' + esc(t) + '</a>'; }).join('') + '</div>' +
      '<details class="cw" style="margin-top:14px"><summary>Content warnings <span style="color:var(--gold)">Show</span></summary><p>' + esc(b.warnings) + '</p></details>' +
      '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Pour while you read</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(b.wine.name) + ' · ' + esc(b.wine.style) + '</div><div class="small muted">' + esc(b.wine.why) + '</div></div></div>' +
      '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
      '<a class="card card-red row between" style="margin-top:14px;text-decoration:none;color:var(--cream)" href="#/community">Discuss this book <span style="color:var(--gold)">→</span></a>' +
      '<p class="disclosure">As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
    document.getElementById('sv').addEventListener('click', function () { toggleShelf(b.id); V.book(q, id); });
    loadCovers();
  };

  // Book page for any book in the full library (not yet tagged by the club).
  V.ext = function (q, gid) {
    view.innerHTML = '<div class="row"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a></div><p class="muted">Loading…</p>';
    var el = view;
    fetch('https://www.googleapis.com/books/v1/volumes/' + encodeURIComponent(gid)).then(function (r) { if (!r.ok) throw new Error('x'); return r.json(); }).then(function (v) {
      if (!el.isConnected) return;
      var b = gbBook(v); extSeen[b.id] = b;
      var wine = suggestWine(b), isSaved = shelf().indexOf(b.id) >= 0;
      var votes = store('votes_' + b.id) || [];
      var desc = plainText(b.desc);
      el.innerHTML =
        '<div class="row between"><a class="icon-btn" href="javascript:history.back()" aria-label="Back">' + ICON.back + '</a>' +
        '<button class="icon-btn" id="sv" aria-label="' + (isSaved ? 'Remove from shelf' : 'Save to shelf') + '" style="color:var(--gold)">' + (isSaved ? ICON.saved : ICON.save) + '</button></div>' +
        '<div class="book-head">' + extCover(b, 'lg') + '<div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:26px;line-height:1.05">' + esc(b.title) + '</h1>' +
        '<span class="small muted"><a href="' + searchHref(b.author) + '" style="color:var(--muted)">' + esc(b.author) + '</a>' + (b.year ? ' · ' + esc(b.year) : '') + (b.pages ? ' · ' + b.pages + ' pages' : '') + '</span>' +
        '<span class="small" style="color:var(--gold)">Spice: not rated yet</span></div></div>' +
        (desc ? '<details class="cw" style="margin-top:14px"><summary>About this book <span style="color:var(--gold)">Read</span></summary><p style="white-space:pre-line">' + esc(desc.length > 1200 ? desc.slice(0, 1200) + '…' : desc) + '</p></details>' : '') +
        '<div class="card card-gold pairing" style="margin-top:12px">' + GLASS + '<div><div class="eyebrow gold" style="font-size:10px">Suggested pairing</div><div style="font-family:var(--serif);font-size:20px;font-weight:600">' + esc(wine.name) + ' · ' + esc(wine.style) + '</div><div class="small muted">' + esc(wine.why) + '</div></div></div>' +
        '<div class="section"><span class="eyebrow">Help tag this book · which tropes fit?</span><div class="chips" id="vote">' +
        TROPES.map(function (t) { return '<button type="button" class="chip" aria-pressed="' + (votes.indexOf(t) >= 0) + '" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
        '<p class="small muted" style="margin:0">Reader votes will tag books for everyone once accounts are live. For now your picks are saved on this device.</p></div>' +
        '<div class="section"><span class="eyebrow">Where to buy</span>' + buyLinks(b).map(function (l) { return '<a class="buy' + (l.primary ? ' primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener sponsored">' + esc(l.label) + '<span>' + esc(l.note) + ' →</span></a>'; }).join('') + '</div>' +
        '<p class="disclosure">Book details from Google Books. As an affiliate we may earn a commission when you buy through these links, at no extra cost to you.</p>';
      document.getElementById('sv').addEventListener('click', function () { toggleShelf(b.id); V.ext(q, gid); });
      document.getElementById('vote').addEventListener('click', function (e) {
        var c = e.target.closest('[data-t]'); if (!c) return;
        var t = c.getAttribute('data-t'), i = votes.indexOf(t);
        if (i >= 0) votes.splice(i, 1); else votes.push(t);
        c.setAttribute('aria-pressed', i < 0); store('votes_' + b.id, votes);
      });
    }).catch(function () { if (el.isConnected) el.innerHTML = '<div class="empty"><h2>Couldn’t load this book</h2><p>Check your connection and try again.</p><a href="#/search">Back to search</a></div>'; });
  };

  V.shelf = function () {
    var meta = store('extMeta') || {};
    var ids = shelf(), books = ids.map(function (id) { return id.indexOf('gb:') === 0 ? meta[id] : byId(id); }).filter(Boolean);
    view.innerHTML = '<h1 class="h-page">My shelf</h1>' +
      (books.length ? '<div class="list" style="margin-top:16px">' + books.map(function (b) {
        if (b.gid) return '<a class="card result" href="#/ext/' + esc(b.gid) + '" style="text-decoration:none;color:inherit">' + extCover(b, 'sm') + '<div class="info"><span class="title">' + esc(b.title) + '</span><span class="small muted">' + esc(b.author) + '</span><span class="small" style="color:var(--gold)">Not tagged yet</span><span class="small muted">Pair with ' + esc(suggestWine(b).name) + '</span></div></a>';
        return '<a class="card result" href="#/book/' + b.id + '" style="text-decoration:none;color:inherit">' + cover(b, 'sm') + '<div class="info"><span class="title">' + esc(b.title) + '</span><span class="small muted">' + esc(b.author) + '</span>' + spiceDots(b.spice) + '<span class="small muted">Pair with ' + esc(b.wine.name) + '</span></div></a>';
      }).join('') + '</div>' : '<div class="empty"><h2>Your shelf is empty</h2><p>Tap “+ Shelf” on any book to save it for later.</p><a class="btn btn-gold" href="#/search">Browse books</a></div>') +
      '<p class="note" style="margin-top:20px">Your shelf is saved on this device for now. Once accounts are added it will follow you to every device.</p>';
    loadCovers();
  };

  /* ---------- community (on-device demo until the backend is connected) ---------- */
  var SEED = {
    club: [
      { id: 's1', who: 'Club host', text: 'Ch. 1–12 discussion is open. Mark spoilers!', spoiler: true },
      { id: 's2', who: 'Club host', text: 'Wine pairings for this read — drop your favorite bottle below.' }
    ],
    lounge: [
      { id: 'l1', who: 'Guest reader', text: 'Need a grumpy × sunshine with a small-town setting. Go!' },
      { id: 'l2', who: 'Guest reader', text: 'Hot take: the slow burn is worth it every time.' }
    ]
  };
  V.community = function (q) {
    var tab = q.tab === 'lounge' ? 'lounge' : 'club';
    var blocked = store('blocked') || [], hidden = store('hidden') || [];
    var posts = (store('posts_' + tab) || []).concat(SEED[tab]).filter(function (p) { return blocked.indexOf(p.who) < 0 && hidden.indexOf(p.id) < 0; });
    var pick = byId(CLUB.currentPickId);
    view.innerHTML =
      '<h1 class="h-page">Community</h1>' +
      '<div class="seg" role="tablist" style="margin-top:14px">' +
      '<button role="tab" aria-selected="' + (tab === 'club') + '" data-tab="club">' + ICON.lock + 'Club members</button>' +
      '<button role="tab" aria-selected="' + (tab === 'lounge') + '" data-tab="lounge">Open lounge</button></div>' +
      (tab === 'club' && pick ? '<div class="card card-red" style="margin-top:14px;display:flex;flex-direction:column;gap:6px"><span class="eyebrow gold" style="font-size:10px">Next meetup</span><span style="font-family:var(--serif);font-size:22px;font-weight:600">' + esc(pick.title) + '</span><span class="small muted">' + esc(CLUB.meetup) + ' · Pairing: ' + esc(pick.wine.name) + '</span>' +
        '<div class="row" style="margin-top:6px"><button class="btn btn-gold" style="flex:1" id="rsvp">RSVP</button><a class="btn btn-ghost" style="flex:1" href="#/spin">Spin for next pick</a></div></div>' : '') +
      '<form class="section" id="pf"><label class="sr-only" for="pt">Write a post</label><textarea class="field" id="pt" maxlength="500" placeholder="' + (tab === 'club' ? 'Talk to the club…' : 'Say hi to fellow readers…') + '"></textarea>' +
      '<div class="row between"><label class="small muted row" style="gap:6px"><input type="checkbox" id="sp"> Contains spoilers</label><button class="btn btn-red">Post</button></div></form>' +
      '<div class="section"><span class="eyebrow">' + (tab === 'club' ? 'Club threads' : 'Lounge') + '</span><div>' +
      posts.map(function (p) {
        return '<div class="thread"><b>' + esc(p.who) + (p.spoiler ? '<span class="badge">SPOILERS</span>' : '') + '</b><span style="font-size:14px;line-height:1.5">' + esc(p.text) + '</span>' +
          '<div class="post-actions"><button data-report="' + esc(p.id) + '">Report</button><button data-block="' + esc(p.who) + '">Block user</button></div></div>';
      }).join('') + '</div></div>' +
      '<p class="note" style="margin-top:16px">Preview mode: posts stay on this device. Member sign-in, live chat and moderation tools come with the next step (accounts + database).</p>';
    view.querySelector('.seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (b) location.hash = '#/community?tab=' + b.getAttribute('data-tab');
    });
    var r = document.getElementById('rsvp'); if (r) r.addEventListener('click', function () { store('rsvp', true); r.textContent = '✓ Going'; toast('See you there!'); });
    if (r && store('rsvp')) r.textContent = '✓ Going';
    document.getElementById('pf').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = document.getElementById('pt').value.trim(); if (!t) return;
      var list = store('posts_' + tab) || [];
      list.unshift({ id: 'p' + Date.now(), who: 'You', text: t, spoiler: document.getElementById('sp').checked });
      store('posts_' + tab, list); V.community(q);
    });
    view.onclick = function (e) {
      var rep = e.target.closest('[data-report]'), blk = e.target.closest('[data-block]');
      if (rep) { var h = store('hidden') || []; h.push(rep.getAttribute('data-report')); store('hidden', h); toast('Reported — thanks. A moderator will review it.'); V.community(q); }
      if (blk) { var who = blk.getAttribute('data-block'); if (who === 'You') return; var bl = store('blocked') || []; bl.push(who); store('blocked', bl); toast('You won’t see posts from ' + who); V.community(q); }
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
    var tab = { discover: 'discover', tropes: 'discover', search: 'search', book: 'search', ext: 'search', spin: 'spin', community: 'community', shelf: 'shelf' }[name] || 'discover';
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

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
