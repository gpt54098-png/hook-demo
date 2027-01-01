(function () {
  'use strict';
  var BAG = 'hook_bag_v1', ORD = 'hook_orders_v1';
  var SHIP = 45, FREE = 1500;

  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function money(n) { return Math.round(n).toLocaleString('en-US') + ' EGP'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bag() { return read(BAG, []); }
  function units() { return bag().reduce(function (n, l) { return n + l.qty; }, 0); }
  function shipFor(sub) { return sub >= FREE ? 0 : SHIP; }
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

  // Delivery dates are baked at build time; keep them current from the lead days.
  var leadEls = document.querySelectorAll('[data-lead]');
  for (var i = 0; i < leadEls.length; i++) {
    var m = /^(\d+)-(\d+)$/.exec(leadEls[i].getAttribute('data-lead'));
    if (!m) continue;
    var t = dates(+m[1], +m[2]);
    leadEls[i].textContent = leadEls[i].className.indexOf('ship') >= 0 ? t : t + ' \u00b7 ' + m[1] + '\u2013' + m[2] + ' days';
  }

  // ---------------------------------------------------------------- shop
  var grid = document.getElementById('grid');
  if (grid) {
    var cards = [].slice.call(grid.children);
    var state = { brand: '', shape: '', page: 1 };
    var PAGE = 24;
    var q = new URLSearchParams(location.search);
    state.brand = q.get('brand') || '';
    state.shape = q.get('shape') || '';
    state.page = Math.max(1, parseInt(q.get('page') || '1', 10) || 1);

    function shown() {
      return cards.filter(function (c) {
        return (!state.brand || c.dataset.brand === state.brand) && (!state.shape || c.dataset.shape === state.shape);
      });
    }

    function paintChips() {
      var bc = document.querySelectorAll('#brandchips .chip');
      for (var i = 0; i < bc.length; i++) bc[i].classList.toggle('on', (bc[i].dataset.brand || '') === state.brand);
      var sc = document.querySelectorAll('#shapechips .chip');
      for (var j = 0; j < sc.length; j++) sc[j].classList.toggle('on', (sc[j].dataset.shape || '') === state.shape);
    }

    function render(push) {
      var v = shown();
      var pages = Math.max(1, Math.ceil(v.length / PAGE));
      if (state.page > pages) state.page = pages;
      var a = (state.page - 1) * PAGE, b = a + PAGE;
      for (var i = 0; i < cards.length; i++) cards[i].style.display = 'none';
      for (var k = a; k < b && k < v.length; k++) v[k].style.display = '';
      var np = document.getElementById('npairs'), nl = document.getElementById('nlabels');
      if (np) np.textContent = v.length;
      if (nl) nl.textContent = new Set(v.map(function (c) { return c.dataset.brand; })).size;
      var pager = document.getElementById('pager');
      if (pager) {
        pager.innerHTML = pages > 1 ? v.length && Array.from({ length: pages }, function (_, n) {
          return '<button type="button" class="chip' + (n + 1 === state.page ? ' on' : '') + '" data-page="' + (n + 1) + '">' + (n + 1) + '</button>';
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
      try { history.replaceState(null, '', s ? '?' + s : location.pathname); } catch (e) {}
    }

    document.getElementById('brandchips').addEventListener('click', function (e) {
      var t = e.target.closest('.chip'); if (!t) return;
      state.brand = t.dataset.brand || ''; state.page = 1; render();
    });
    document.getElementById('shapechips').addEventListener('click', function (e) {
      var t = e.target.closest('.chip'); if (!t) return;
      state.shape = t.dataset.shape || ''; state.page = 1; render();
    });
    document.getElementById('pager').addEventListener('click', function (e) {
      var t = e.target.closest('[data-page]'); if (!t) return;
      state.page = parseInt(t.dataset.page, 10) || 1;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // ------------------------------------------------------------ fit
    var fitEl = document.getElementById('fitdata');
    if (fitEl) {
      var data = JSON.parse(fitEl.textContent);
      var items = data.items, allBrands = data.brands;
      var input = document.getElementById('waist'), box = document.getElementById('fitresults');

      function unit(vals) {
        var n = vals.map(Number).filter(isFinite).sort(function (x, y) { return x - y; });
        if (!n.length) return 'cm';
        return n[Math.floor(n.length / 2)] < 60 ? 'in' : 'cm';
      }
      function match(it, w) {
        var sizes = it[5], vals = it[6], u = unit(vals), best = null, bd = Infinity;
        for (var i = 0; i < sizes.length; i++) {
          var p = Number(vals[i]);
          if (!isFinite(p)) continue;
          var cm = u === 'in' ? p * 2.54 : p, d = Math.abs(cm - w);
          if (d < bd) { bd = d; best = { size: sizes[i], published: p, unit: u, cm: Math.round(cm) }; }
        }
        if (!best || bd > 3.5) return null;
        return best;
      }
      function range(it) {
        var vals = it[6].map(Number).filter(isFinite), u = unit(it[6]);
        if (!vals.length) return null;
        var c = function (n) { return Math.round(u === 'in' ? n * 2.54 : n); };
        return { min: c(Math.min.apply(null, vals)), max: c(Math.max.apply(null, vals)) };
      }

      function run() {
        var w = Number(input.value);
        if (!isFinite(w) || w <= 45 || w >= 160) { box.hidden = true; box.innerHTML = ''; document.getElementById('fit').classList.remove('fit-done'); return; }
        var hits = [];
        for (var i = 0; i < items.length; i++) {
          var m = match(items[i], w);
          if (m) hits.push({ it: items[i], m: m });
        }
        var labels = allBrands.map(function (b) {
          var has = false, lo = Infinity, hi = -Infinity;
          for (var j = 0; j < items.length; j++) {
            if (items[j][2] !== b) continue;
            var r = range(items[j]);
            if (r) { has = true; lo = Math.min(lo, r.min); hi = Math.max(hi, r.max); }
          }
          return { label: b, has: has, lo: lo, hi: hi };
        }).sort(function (a, b) { return (b.has - a.has) || a.label.localeCompare(b.label); });

        var html = '<p class="small" style="margin-bottom:10px">' + (hits.length
          ? hits.length + ' pair' + (hits.length === 1 ? '' : 's') + ' match a ' + w + ' cm waist on the label\u2019s own chart.'
          : 'No label publishes a size for a ' + w + ' cm waist.') + '</p>';
        hits.slice(0, 24).forEach(function (h) {
          var it = h.it, m = h.m;
          html += '<a class="fit-row" href="p/' + it[0] + '.html">' +
            (it[4] ? '<img src="' + esc(it[4]) + '" alt="" loading="lazy">' : '<span></span>') +
            '<span class="fit-name"><span class="eyebrow">' + esc(it[2]) + '</span>' +
            '<span class="small" style="display:block;margin-top:3px">' + esc(it[1]) + '</span>' +
            '<span class="small muted" style="display:block;margin-top:2px">' + esc(it[2]) + ' publishes waist ' +
            m.published + (m.unit === 'in' ? ' in (' + m.cm + ' cm)' : ' cm') + ' for this size</span></span>' +
            '<span class="fit-size">' + esc(m.size) + '</span></a>';
        });
        html += '<div class="fit-labels">' + labels.map(function (l) {
          return '<p class="small"><strong>' + esc(l.label) + '</strong> ' + (l.has
            ? 'publishes a waist chart covering ' + l.lo + '\u2013' + l.hi + ' cm.'
            : 'publishes no measurements for its pants, so there is no size to give you here.') + '</p>';
        }).join('') + '</div>';
        box.innerHTML = html;
        box.hidden = false;
        document.getElementById('fit').classList.add('fit-done');
      }
      input.addEventListener('input', run);
      var pre = q.get('w');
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
        itemsTotal += sub; shipping += shipFor(sub);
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
        itemsTotal += sub; shipping += shipFor(sub);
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

  nav();
})();
