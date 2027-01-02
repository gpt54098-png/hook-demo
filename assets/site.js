(function () {
  'use strict';
  var BAG = 'hook_bag_v1', ORD = 'hook_orders_v1';

  // the bag count rides in the header, in gold
  function bagcount() {
    var n = bag().reduce(function (s, l) { return s + (l.qty || 1); }, 0);
    document.querySelectorAll('.bar-right a').forEach(function (a) {
      var b = a.querySelector('.bagcount');
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement('b'); b.className = 'bagcount'; a.appendChild(b); }
      b.textContent = n;
    });
  }

  var SHIP = 45, FREE = 1500;

  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function money(n) { return Math.round(n).toLocaleString('en-US') + ' EGP'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bag() { return read(BAG, []); }
  // the whole catalogue is fetched only when a tile is tapped, never inlined
  var CATP = null;
  function ensureCat() {
    if (!CATP) CATP = fetch('catalogue.json').then(function (r) { return r.json(); });
    return CATP;
  }
  function cardHTML(it) {
    return '<a class="card" href="p/' + it.s + '.html" data-brand="' + esc(it.b) + '" data-shape="' + esc(it.h) +
      '" data-g="' + esc(it.g || '') + '">' +
      '<div class="well stage-well"><img src="' + esc(it.i) + '" alt="' + esc(it.t) + '" class="cut" loading="lazy" decoding="async">' +
      (it.st ? '<span class="shape-tag">' + esc(it.st) + '</span>' : '') + '</div>' +
      '<div class="name">' + esc(it.t) + '</div>' +
      '<div class="row"><span class="price">' + esc(it.p) + '</span><span class="ship">' + esc(it.w) + '</span></div></a>';
  }
  function paintFiltered() {
    ensureCat().then(function (cat) {
      var v = cat.filter(function (it) {
        return (!state.brand || nz(it.b) === nz(state.brand)) &&
               (!state.shape || it.h === state.shape) &&
               (!state.g || it.g === state.g);
      });
      var pages = Math.max(1, Math.ceil(v.length / PAGE));
      if (state.page > pages) state.page = pages;
      var a = (state.page - 1) * PAGE;
      document.getElementById('grid').innerHTML = v.slice(a, a + PAGE).map(cardHTML).join('');
      var fs = document.getElementById('browse-result');
      if (fs) {
        fs.hidden = false;
        var nl = new Set(v.map(function (x) { return x.b; })).size;
        fs.textContent = v.length + (v.length === 1 ? ' pair' : ' pairs') + ' \u00b7 from ' +
          nl + (nl === 1 ? ' label' : ' labels');
      }
      var total = document.querySelector('.browse-total');
      if (total) total.style.display = 'none';
      var pi = document.getElementById('pagerinfo');
      if (pi) pi.textContent = pages > 1 ? 'page ' + state.page + ' of ' + pages : '';
      var pager = document.getElementById('pager');
      if (pager) {
        pager.innerHTML = pages > 1 ? Array.from({ length: pages }, function (_, n) {
          return '<a class="page-btn' + (n + 1 === state.page ? ' on' : '') + '" href="#" data-page="' + (n + 1) + '">' + (n + 1) + '</a>';
        }).join('') : '';
      }
      paintChips();
      window.__painted = 1;
    });
  }
  // one normal form for both sides: the tile carries a URL-encoded label, the card the label itself
  function dv(s) { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return String(s); } }
  function nz(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function units() { return bag().reduce(function (n, l) { return n + l.qty; }, 0); }
  function shipFor(labels) { return SHIP * Math.max(0, labels - 1); }
  function pic(u) { return /^https?:/.test(u) ? u : '../' + u; }

  function dates(min, max) {
    var d = new Date();
    var a = new Date(d.getTime() + min * 86400000), b = new Date(d.getTime() + max * 86400000);
    function f(x) { return x.getDate() + ' ' + x.toLocaleString('en-GB', { month: 'short' }); }
    return f(a) + ' \u2013 ' + f(b);
  }

  function nav() {
    var n = units();
    var els = document.querySelectorAll('[data-bag]');
    for (var i = 0; i < els.length; i++) els[i].textContent = n ? 'Bag (' + n + ')' : 'Bag';
  }

  // ---------------------------------------------------------------- shop
  var grid = document.getElementById('grid');
  if (grid) {
    var cards = [].slice.call(grid.children);
    var state = { brand: '', shape: '', g: '', page: 1 };
    var PAGE = 24;
    // search: the catalogue is fetched on the first keystroke, never on load
    var HOME = grid.innerHTML, PGEL = document.getElementById('pager'),
        PIEL = document.getElementById('pagerinfo'),
        PGHOME = PGEL ? PGEL.innerHTML : '', PIHOME = PIEL ? PIEL.textContent : '';
    var FIND = document.getElementById('find'), FC = document.getElementById('find-count');
    var ftimer = null;

    function fclear() {
      grid.innerHTML = HOME;
      if (PGEL) PGEL.innerHTML = PGHOME;
      if (PIEL) PIEL.textContent = PIHOME;
      if (FC) { FC.hidden = true; FC.textContent = ''; }
      var t = document.querySelector('.browse-total');
      if (t) t.style.display = '';
    }
    function ffind() {
      var raw = (FIND.value || '').trim();
      var toks = raw.toLowerCase().split(/\s+/).filter(Boolean);
      if (!toks.length) { fclear(); return; }
      ensureCat().then(function (cat) {
        var v = cat.filter(function (it) {
          var hay = String(it.t + ' ' + it.b + ' ' + (it.st || '') + ' ' + (it.h || '').replace(/-/g, ' ')).toLowerCase();
          for (var i = 0; i < toks.length; i++) { if (hay.indexOf(toks[i]) < 0) return false; }
          return true;
        });
        grid.innerHTML = v.map(cardHTML).join('');
        if (PGEL) PGEL.innerHTML = '';
        if (PIEL) PIEL.textContent = '';
        var t = document.querySelector('.browse-total');
        if (t) t.style.display = 'none';
        if (FC) {
          FC.hidden = false;
          FC.textContent = v.length
            ? v.length + (v.length === 1 ? ' pair' : ' pairs') + ' \u00b7 from ' +
              new Set(v.map(function (x) { return x.b; })).size +
              (new Set(v.map(function (x) { return x.b; })).size === 1 ? ' label' : ' labels')
            : 'Nothing matches \u201c' + raw + '\u201d. Try a label, a shape or a colour.';
        }
      });
    }
    if (FIND) {
      FIND.addEventListener('input', function () { clearTimeout(ftimer); ftimer = setTimeout(ffind, 120); });
      FIND.addEventListener('keydown', function (e) { if (e.key === 'Escape') { FIND.value = ''; fclear(); } });
    }
    var q = new URLSearchParams(location.search);
    state.brand = q.get('brand') || '';
    state.shape = q.get('shape') || '';
    state.page = Math.max(1, parseInt(q.get('page') || '1', 10) || 1);

    function shown() {
      return cards.filter(function (c) {
        return (!state.brand || nz(c.dataset.brand) === nz(state.brand)) && (!state.shape || c.dataset.shape === state.shape) &&
          (!state.g || c.dataset.g === state.g);
      });
    }

    function paintChips() {
      var tiles = document.querySelectorAll('[data-f]');
      for (var i = 0; i < tiles.length; i++) {
        var t = tiles[i], kv = (t.getAttribute('data-f') || '').split('|'), on = false;
        if (kv[0] === 'all') on = !state.brand && !state.shape && !state.g;
        else if (kv[0] === 'brand') on = !!state.brand && nz(dv(kv[1])) === nz(state.brand);
        else if (kv[0] === 'shape') on = !!state.shape &&
          state.shape === (t.getAttribute('data-ns') ? 'not-stated-by-the-label' : kv[1]);
        else if (kv[0] === 'g') on = !!state.g && state.g === kv[1];
        t.classList.toggle('on', on);
      }
    }


  function render(push) {
      var on = state.brand || state.shape || state.g;
      if (!on) {
        if (window.__painted) { location.href = './'; return; }
        var f0 = document.getElementById('browse-result');
        if (f0) { f0.hidden = true; f0.textContent = ''; }
        var t0 = document.querySelector('.browse-total');
        if (t0) t0.style.display = '';
        return;
      }
      if (document.getElementById('grid')) { paintFiltered(); return; }
      var v = shown();
      var pages = Math.max(1, Math.ceil(v.length / PAGE));
      if (state.page > pages) state.page = pages;
      var a = (state.page - 1) * PAGE, b = a + PAGE;
      for (var i = 0; i < cards.length; i++) cards[i].style.display = 'none';
      for (var k = a; k < b && k < v.length; k++) v[k].style.display = '';
      // The hero sentence states the catalogue and never changes. A filtered
      // count goes on its own line, and only while a filter is on.
      // one number at a time: the panel's own count stands when nothing is filtered,
      // the result line takes over below the tiles when something is
      var fs = document.getElementById('browse-result');
      var total = document.querySelector('.browse-total');
      var active = state.brand || state.shape || state.g;
      if (fs) {
        if (active) {
          fs.hidden = false;
          fs.textContent = v.length + ' pairs \u00b7 from ' +
            new Set(v.map(function (c) { return c.dataset.brand; })).size + ' labels';
        } else {
          fs.hidden = true;
          fs.textContent = '';
        }
      }
      if (total) total.style.display = active ? 'none' : '';
      var pi = document.getElementById('pagerinfo');
      if (pi) pi.textContent = pages > 1 ? 'page ' + state.page + ' of ' + pages : '';
      var pager = document.getElementById('pager');
      if (pager) {
        pager.innerHTML = pages > 1 ? v.length && Array.from({ length: pages }, function (_, n) {
          return '<a class="page-btn' + (n + 1 === state.page ? ' on' : '') + '" href="#" data-page="' + (n + 1) + '">' + (n + 1) + '</a>';
        }).join('') : '';
      }
      paintChips();
      var params = new URLSearchParams();
      if (state.brand) params.set('brand', state.brand);
      if (state.shape) params.set('shape', state.shape);
      if (state.page > 1) params.set('page', state.page);
      var w = document.getElementById('waist');
      if (w && w.value) params.set('w', w.value);
      var s = params.toString();
      try { history.replaceState(null, '', (s ? '?' + s : location.pathname) + location.hash); } catch (e) {}
    }

    document.addEventListener('click', function (e) {
      var more = e.target.closest('[data-more]');
      if (more) { more.style.display = 'none'; var ex = document.querySelectorAll('.tile.extra'); for (var i = 0; i < ex.length; i++) ex[i].hidden = false; return; }
      var t = e.target.closest('[data-f]');
      if (!t) return;
      e.preventDefault();
      var kv = t.getAttribute('data-f').split('|');
      if (kv[0] === 'all') { state.brand = ''; state.shape = ''; state.g = ''; }
      else if (kv[0] === 'brand') { var b = dv(kv[1]); state.brand = (state.brand === b ? '' : b); }
      else if (kv[0] === 'shape') {
        var val = t.getAttribute('data-ns') ? 'not-stated-by-the-label' : kv[1];
        state.shape = (state.shape === val ? '' : val);
      }
      else if (kv[0] === 'g') { state.g = (state.g === kv[1] ? '' : kv[1]); }
      else { return; }
      state.page = 1;
      render();
    });
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-page]');
      if (!t) return;
      e.preventDefault();
      state.page = parseInt(t.dataset.page, 10) || 1;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // ------------------------------------------------------------ fit
    var fitEl = document.getElementById('fitdata');
    if (fitEl) {
      var items = JSON.parse(fitEl.textContent).items;
      var input = document.getElementById('waist'), box = document.getElementById('fitresults');
      var h2 = document.querySelector('#fit .fit-h'), lead = document.getElementById('fitlead');
      var labelsTpl = document.getElementById('fitlabels');
      var headTpl = document.getElementById('fithead');

      // The fit answers only where the label states its unit. Everything else keeps
      // the label's chart on the product page and gets no size from us: nothing here
      // guesses a unit from the size of the numbers or from the ratio between the
      // waist row and the size column.
      function match(it, w) {
        var sizes = it[5], vals = it[6], skip = it[7] || [], u = it[8], best = null, bd = Infinity;
        if (!u) return null;
        for (var i = 0; i < sizes.length; i++) {
          if (skip.indexOf(sizes[i]) >= 0) continue;
          var p = Number(vals[i]);
          if (!isFinite(p)) continue;
          var cm = u === 'in' ? p * 2.54 : p, d = Math.abs(cm - w);
          if (d < bd) { bd = d; best = { size: sizes[i], published: p, unit: u, cm: Math.round(cm) }; }
        }
        if (!best || bd > 3.5) return null;
        return best;
      }
      function article(n) { return /^(8|11|18)/.test(String(n)) ? 'an' : 'a'; }

      function run() {
        var w = Number(input.value);
        var ready = isFinite(w) && w > 45 && w < 160;
        document.getElementById('fit').classList.toggle('fit-done', ready);
        if (h2) h2.style.display = ready ? 'none' : '';
        if (lead) lead.style.display = ready ? 'none' : '';
        if (!ready) { box.hidden = true; box.innerHTML = ''; return; }
        var hits = [];
        for (var i = 0; i < items.length; i++) {
          var m = match(items[i], w);
          if (m) hits.push({ it: items[i], m: m });
        }
        var head = '';
        if (headTpl) {
          head = JSON.parse(headTpl.textContent)
            .replace(/\d+\s*pairs?/, hits.length + (hits.length === 1 ? ' pair' : ' pairs'))
            .replace(/an? \d+ cm/, article(w) + ' ' + w + ' cm');
        } else {
          head = hits.length + ' pair' + (hits.length === 1 ? '' : 's') + ' match ' + article(w) + ' ' + w +
            ' cm waist on the label\u2019s own chart.';
        }
        var html = '<p class="small" style="margin-bottom:10px">' + head + '</p>';
        hits.slice(0, 24).forEach(function (h) {
          var it = h.it, m = h.m;
          var line = 'On ' + it[2] + (/s$/.test(it[2]) ? ' chart, size ' : '\u2019s chart, size ') + m.size + ' is waist ' + m.published +
            (m.unit === 'in' ? ' in (' + m.cm + ' cm)' : ' cm') + '.';
          html += '<a class="fit-row" href="p/' + it[0] + '.html">' +
            (it[4] ? '<img src="' + esc(it[4]) + '" alt="" loading="lazy">' : '<span></span>') +
            '<span class="fit-name"><span class="eyebrow">' + esc(it[2]) + '</span>' +
            '<span class="small" style="display:block;margin-top:3px">' + esc(it[1]) + '</span>' +
            '<span class="small muted" style="display:block;margin-top:2px">' + esc(line) + '</span></span>' +
            '<span class="fit-size">' + esc(m.size) + '</span></a>';
        });
        if (labelsTpl) html += '<div class="fit-labels">' + labelsTpl.innerHTML + '</div>';
        box.innerHTML = html;
        box.hidden = false;
      }
      input.addEventListener('input', run);
      var pre = new URLSearchParams(location.search).get('w');
      if (pre) { input.value = pre; run(); }
    }

    render();
  }

  // ---------------------------------------------------------------- product
  var form = document.getElementById('buy');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var item = JSON.parse(form.getAttribute('data-item'));
      var size = form.querySelector('input[name=size]:checked');
      if (!size) { form.querySelector('input[name=size]').reportValidity(); return; }
      var lines = bag();
      var hit = null;
      for (var i = 0; i < lines.length; i++) if (lines[i].slug === item.slug && lines[i].size === size.value) hit = lines[i];
      if (hit) hit.qty = Math.min(5, hit.qty + 1);
      else lines.push({ slug: item.slug, size: size.value, qty: 1, title: item.title, brand: item.brand,
        price: item.price, img: item.img, lead: item.lead, returns: item.returns });
      save(BAG, lines.slice(0, 20));
      nav();
      var go = e.submitter ? e.submitter.value : 'bag';
      location.href = '../' + (go === 'checkout' ? 'checkout/' : 'bag/');
    });
  }

  // ---------------------------------------------------------------- bag
  var bagBody = document.getElementById('bagbody');
  if (bagBody) {
    var lines = bag();
    var h = document.getElementById('bagh');
    if (!lines.length) {
      h.textContent = 'Nothing in the bag yet.';
      bagBody.innerHTML = '<p class="lede">The <a href="../" style="color:var(--gold-light)">shop</a> lists every pair ' +
        'HOOK can actually ship today, with the label named on each card and the sizes that label publishes. ' +
        'Pick a size on the pair and it lands here.</p>';
    } else {
      var brands = [];
      lines.forEach(function (l) { if (brands.indexOf(l.brand) < 0) brands.push(l.brand); });
      var n = lines.reduce(function (a, l) { return a + l.qty; }, 0);
      h.textContent = n + ' pair' + (n === 1 ? '' : 's') + (brands.length > 1 ? ', ' + brands.length + ' labels' : '') + '.';
      var itemsTotal = 0, shipping = 0, html = '';
      brands.forEach(function (b) {
        var sub = 0;
        lines.filter(function (l) { return l.brand === b; }).forEach(function (l) { sub += l.price * l.qty; });
        itemsTotal += sub;
        html += '<div class="parcel"><div class="top"><span class="eyebrow">' + esc(b) + '</span>' +
          '<span class="status neutral">Ships on its own</span></div>';
        lines.filter(function (l) { return l.brand === b; }).forEach(function (l) {
          html += '<div class="item">' + (l.img ? '<img src="' + esc(pic(l.img)) + '" alt="">' : '') +
            '<div><div class="small">' + esc(l.title) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Size ' + esc(l.size) + ' \u00b7 ' + l.qty + ' item</div>' +
            '<div class="small" style="margin-top:6px">' + money(l.price * l.qty) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Arrives ' + (l.lead ? l.lead[0] + '\u2013' + l.lead[1] + ' days' : 'at dispatch') +
            ' \u00b7 ' + esc(l.returns) + '</div>' +
            '<button class="pill" type="button" data-remove="' + esc(l.slug + '|' + l.size) + '">Remove</button></div></div>';
        });
        html += '</div>';
      });
      shipping = shipFor(brands.length);
      html += '<div class="totals"><div class="r"><span class="muted">Items</span><span>' + money(itemsTotal) + '</span></div>' +
        '<div class="r"><span class="muted">Shipping, ' + (brands.length > 1 ? brands.length + ' parcels' : 'one parcel') + '</span><span>' +
        (shipping === 0 ? 'Free' : money(shipping)) + '</span></div>' +
        '<div class="r grand"><span>Total</span><span>' + money(itemsTotal + shipping) + '</span></div></div>' +
        '<a class="btn" href="../checkout/">Checkout \u00b7 ' + money(itemsTotal + shipping) + '</a>' +
        '<p class="note"><strong>' + (brands.length > 1 ? brands.length + ' labels, ' + brands.length + ' parcels.' : 'One parcel, one payment.') +
        '</strong> You pay the courier once, for the parcels that reach you. Each label ships its own parcel with its ' +
        'own tracking, and a parcel that never arrives is never charged.</p>';
      bagBody.innerHTML = html;
      bagBody.addEventListener('click', function (e) {
        var t = e.target.closest('[data-remove]'); if (!t) return;
        var p = t.dataset.remove.split('|');
        save(BAG, bag().filter(function (l) { return !(l.slug === p[0] && l.size === p[1]); }));
        location.reload();
      });
    }
    nav();
  }

  // ---------------------------------------------------------------- checkout
  var coForm = document.getElementById('coform');
  if (coForm) {
    var GOVS = ['Cairo', 'Giza', 'Alexandria', 'Dakahlia', 'Red Sea', 'Beheira', 'Fayoum', 'Gharbia', 'Ismailia',
      'Menoufia', 'Minya', 'Qalyubia', 'New Valley', 'Suez', 'Aswan', 'Assiut', 'Beni Suef', 'Port Said', 'Damietta',
      'Sharkia', 'South Sinai', 'Kafr El Sheikh', 'Matrouh', 'Luxor', 'Qena', 'North Sinai', 'Sohag'];
    var sel = coForm.querySelector('select[name=governorate]');
    GOVS.forEach(function (g) { var o = document.createElement('option'); o.value = g; o.textContent = g; sel.appendChild(o); });

    var lines = bag();
    if (!lines.length) {
      document.getElementById('coh').textContent = 'Nothing to check out.';
      document.getElementById('colines').innerHTML = '<p class="lede">The bag is empty. ' +
        '<a href="../" style="color:var(--gold-light)">Back to the shop</a>.</p>';
      coForm.style.display = 'none';
    } else {
      var brands = [];
      lines.forEach(function (l) { if (brands.indexOf(l.brand) < 0) brands.push(l.brand); });
      document.getElementById('coh').textContent = brands.length > 1 ? brands.length + ' labels, one payment.' : 'One payment.';
      var itemsTotal = 0, shipping = 0, html = '';
      brands.forEach(function (b) {
        var sub = 0;
        lines.filter(function (l) { return l.brand === b; }).forEach(function (l) { sub += l.price * l.qty; });
        itemsTotal += sub;
        html += '<div class="parcel"><div class="top"><span class="eyebrow">' + esc(b) + '</span>' +
          '<span class="status neutral">Ships on its own</span></div>';
        lines.filter(function (l) { return l.brand === b; }).forEach(function (l) {
          html += '<div class="item">' + (l.img ? '<img src="' + esc(pic(l.img)) + '" alt="">' : '') +
            '<div><div class="small">' + esc(l.title) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Size ' + esc(l.size) + ' \u00b7 ' + l.qty + ' item</div>' +
            '<div class="small" style="margin-top:6px">' + money(l.price * l.qty) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Arrives ' + (l.lead ? l.lead[0] + '\u2013' + l.lead[1] + ' days' : 'at dispatch') +
            ' \u00b7 ' + esc(l.returns) + '</div></div></div>';
        });
        html += '</div>';
      });
      shipping = shipFor(brands.length);
      document.getElementById('colines').innerHTML = html;
      document.getElementById('cototals').innerHTML =
        '<div class="r"><span class="muted">Items</span><span>' + money(itemsTotal) + '</span></div>' +
        '<div class="r"><span class="muted">Shipping, ' + (brands.length > 1 ? brands.length + ' parcels' : 'one parcel') + '</span><span>' +
        (shipping === 0 ? 'Free' : money(shipping)) + '</span></div>' +
        '<div class="r grand"><span>Total</span><span>' + money(itemsTotal + shipping) + '</span></div>';
      document.getElementById('cobtn').textContent = money(itemsTotal + shipping) + ' due at the door \u00b7 simulated, nothing is charged';

      coForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var f = new FormData(coForm);
        var alpha = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', ref = 'HK-';
        for (var i = 0; i < 8; i++) ref += alpha[Math.floor(Math.random() * alpha.length)];
        var order = {
          ref: ref, name: String(f.get('name') || '').trim(), phone: String(f.get('phone') || '').trim(),
          governorate: String(f.get('governorate') || ''), address: String(f.get('address') || '').trim(),
          items: lines, itemsTotal: itemsTotal, shipping: shipping, total: itemsTotal + shipping,
          parcels: brands, created: new Date().toISOString()
        };
        var all = read(ORD, {});
        all[ref] = order;
        save(ORD, all);
        save(BAG, []);
        location.href = '../order/?ref=' + encodeURIComponent(ref);
      });
    }
    nav();
  }

  // ---------------------------------------------------------------- order
  var oBody = document.getElementById('obody');
  if (oBody) {
    var ref = new URLSearchParams(location.search).get('ref');
    var all = read(ORD, {});
    var o = ref ? all[ref] : null;
    var oh = document.getElementById('oh');
    if (!o) {
      oh.textContent = 'No order to show.';
      oBody.innerHTML = '<p class="lede">This demo keeps simulated orders in your own browser only. ' +
        '<a href="../" style="color:var(--gold-light)">Back to the shop</a>.</p>';
    } else {
      oh.textContent = 'Reference ' + o.ref;
      var html = '<div class="simorder"><strong>This order was NOT placed.</strong> This is a static demo of the HOOK ' +
        'shop: nothing was sent to any label, no card was taken and no money moved. On the real shop this page would ' +
        'carry the live state of the order.</div>';
      html += '<div class="parcel"><div class="top"><span class="eyebrow">' + esc(o.name) + ' \u00b7 ' + esc(o.governorate) +
        '</span><span class="status neutral">Simulated</span></div>' +
        '<div class="small muted" style="margin-top:8px">' + esc(o.address) + ' \u00b7 ' + esc(o.phone) + '</div></div>';
      o.parcels.forEach(function (b) {
        html += '<div class="parcel"><div class="top"><span class="eyebrow">' + esc(b) + '</span>' +
          '<span class="status neutral">Ships on its own</span></div>';
        o.items.filter(function (l) { return l.brand === b; }).forEach(function (l) {
          html += '<div class="item">' + (l.img ? '<img src="' + esc(pic(l.img)) + '" alt="">' : '') +
            '<div><div class="small">' + esc(l.title) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Size ' + esc(l.size) + ' \u00b7 ' + l.qty + ' item</div>' +
            '<div class="small" style="margin-top:6px">' + money(l.price * l.qty) + '</div>' +
            '<div class="small muted" style="margin-top:4px">Arrives in ' + (l.lead ? l.lead[0] + '\u2013' + l.lead[1] + ' days' : '2\u20135 days') +
            ' \u00b7 ' + esc(l.returns) + '</div></div></div>';
        });
        html += '</div>';
      });
      html += '<div class="totals"><div class="r"><span class="muted">Items</span><span>' + money(o.itemsTotal) + '</span></div>' +
        '<div class="r"><span class="muted">Shipping, ' + (o.parcels.length > 1 ? o.parcels.length + ' parcels' : 'one parcel') +
        '</span><span>' + (o.shipping === 0 ? 'Free' : money(o.shipping)) + '</span></div>' +
        '<div class="r grand"><span>Due at the door</span><span>' + money(o.total) + '</span></div></div>' +
        '<p class="note"><strong>What the real shop does next.</strong> Each label packs its own parcel and sends it ' +
        'with its own tracking. You pay the courier in cash when the parcel reaches you, and a parcel that never ' +
        'arrives is never charged.</p>' +
        '<a class="btn" href="../">Back to the shop</a>';
      oBody.innerHTML = html;
    }
    nav();
  }

  bagcount();
  try { nav(); } catch (e) {}
  var allf = document.querySelector('.allf');
  var bsec = document.getElementById('browse');
  function drawer(open) {
    if (!bsec || !allf) return;
    bsec.classList.toggle('open', open);
    allf.setAttribute('aria-expanded', open ? 'true' : 'false');
    allf.classList.toggle('on', open);
    var p = allf.querySelector('.plus');
    if (p) p.textContent = open ? '\u2212' : '+';
  }
  if (allf) allf.addEventListener('click', function () {
    drawer(!bsec.classList.contains('open'));
  });
  var fl = document.querySelector('.fitline');
  if (fl) fl.addEventListener('click', function (e) {
    e.preventDefault();
    drawer(true);
    var f = document.getElementById('fit');
    if (f) setTimeout(function () { f.scrollIntoView({ block: 'start' }); }, 40);
  });
  if (location.hash) {
    var target = location.hash;
    setTimeout(function () {
      var el = document.getElementById(target.replace('#', ''));
      if (el) el.scrollIntoView({ block: 'start' });
    }, 120);
  }
})();
