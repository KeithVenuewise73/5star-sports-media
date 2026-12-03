/* The photo shop page. One photo at a time: pick a product, press Buy, pay on the payment
   service's own page. Prices and what is on sale come from the service, never from this page,
   and nothing here can start an order the service has not offered. After paying, a buyer of a
   download gets their link here. */
(function () {
  'use strict';
  var CFG = window.REVIEW_CONFIG || {};
  var root = document.getElementById('shop-root');
  var qs = new URLSearchParams(location.search);
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var SESSION = /^cs_[A-Za-z0-9_]{8,200}$/;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function money(c) { return '$' + (c / 100).toFixed(2); }
  function clear() { while (root.firstChild) root.removeChild(root.firstChild); }
  function box(title, lines, testid) {
    clear();
    var b = el('div', 'sh-box'); if (testid) b.setAttribute('data-testid', testid);
    b.appendChild(el('h1', 'sh-h', title));
    lines.forEach(function (t) { b.appendChild(el('p', null, t)); });
    b.appendChild(Object.assign(el('a', 'tp-dl-big', 'Back to the photos'), { href: 'photo-galleries.html' }));
    root.appendChild(b);
  }

  /* The picture shown must be one of OUR public photos: nothing else can be put on this page by a link. */
  function safeImage(u) {
    try { var x = new URL(u); return x.origin === new URL(CFG.supabaseUrl).origin && x.pathname.indexOf('/storage/v1/object/public/review-public/') === 0 ? x.href : ''; } catch (e) { return ''; }
  }

  /* --- after paying: the download for a digital purchase --- */
  var paid = qs.get('paid');
  if (paid) {
    if (!SESSION.test(paid)) return box('We could not find that order', ['If you paid, check your email for the receipt, or contact us.'], 'shop-unknown');
    box('Thank you!', ['Checking your order…'], 'shop-paid');
    var tries = 0;
    (function poll() {
      fetch(CFG.serviceUrl + '/site/shop-download?session=' + encodeURIComponent(paid)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (j && j.url) {
          clear();
          var b = el('div', 'sh-box'); b.setAttribute('data-testid', 'shop-download');
          b.appendChild(el('h1', 'sh-h', 'Thank you! Your photo is ready'));
          var a = el('a', 'tp-dl-big', 'Download your photo'); a.href = j.url; a.rel = 'noopener'; a.setAttribute('data-testid', 'shop-download-link');
          b.appendChild(a);
          b.appendChild(el('p', 'sh-note', 'This link works for ten minutes. Reload this page for a new one.'));
          root.appendChild(b);
        } else if (++tries < 6) setTimeout(poll, 2500);
        else box('Thank you!', ['Your payment went through. If you bought a printed item, it is on its way and you will get a receipt by email. If you bought a download and it does not appear, reload this page in a minute.'], 'shop-thanks');
      }).catch(function () { if (++tries < 6) setTimeout(poll, 2500); });
    })();
    return;
  }
  if (qs.get('canceled')) return box('No charge was made', ['You can pick a different item, or go back to the photos.'], 'shop-canceled');

  /* --- picking a product --- */
  var photo = qs.get('photo') || '';
  if (!UUID.test(photo)) return box('Pick a photo first', ['Open a photo in a team gallery and choose "Buy or make a gift".'], 'shop-nophoto');
  var img = safeImage(qs.get('img') || '');

  fetch(CFG.serviceUrl + '/site/shop?photo=' + encodeURIComponent(photo)).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.open) {
      var why = j && j.reason === 'not-connected' ? 'The photo shop is not open yet. Please check back soon.' : 'This photo is not available in the shop.';
      return box('Not available', [why], 'shop-closed');
    }
    render(j.products);
  }, function () { box('We could not reach the shop', ['Check your internet and try again in a minute.'], 'shop-error'); });

  function render(products) {
    clear();
    var wrap = el('div', 'sh-wrap');
    var left = el('div', 'sh-photo');
    if (img) { var im = el('img'); im.src = img; im.alt = 'Your photo'; im.setAttribute('data-testid', 'shop-photo'); left.appendChild(im); }
    var right = el('div', 'sh-box'); right.setAttribute('data-testid', 'shop-products');
    right.appendChild(el('h1', 'sh-h', 'Choose what you want'));
    var chosen = products[0].key;
    products.forEach(function (p, i) {
      var row = el('div', 'sh-prod');
      var lab = el('label');
      var radio = el('input'); radio.type = 'radio'; radio.name = 'prod'; radio.value = p.key; radio.checked = i === 0; radio.setAttribute('data-testid', 'shop-pick-' + p.key);
      radio.addEventListener('change', function () { chosen = p.key; sync(); });
      lab.appendChild(radio); lab.appendChild(el('span', null, p.title + (p.kind === 'digital' ? ' (instant download)' : ' (shipped to you)')));
      row.appendChild(lab); row.appendChild(el('span', 'sh-price', money(p.price_cents)));
      right.appendChild(row);
    });
    var qtyRow = el('div', 'sh-prod'); var ql = el('label', null, 'How many '); var qty = el('input', 'sh-qty'); qty.type = 'number'; qty.min = '1'; qty.max = '20'; qty.value = '1'; qty.setAttribute('data-testid', 'shop-qty'); ql.appendChild(qty); qtyRow.appendChild(ql);
    var total = el('span', 'sh-price'); total.setAttribute('data-testid', 'shop-total'); qtyRow.appendChild(total); right.appendChild(qtyRow);
    var msg = el('div', 'sh-msg'); msg.hidden = true; msg.setAttribute('role', 'status'); msg.setAttribute('data-testid', 'shop-msg');
    var buy = el('button', 'sh-buy', 'Buy now'); buy.type = 'button'; buy.setAttribute('data-testid', 'shop-buy');
    right.appendChild(buy); right.appendChild(msg);
    right.appendChild(el('p', 'sh-note', 'You pay on a secure payment page. We never see your card. Printed items are made to order and shipped to the address you give there; the picture on the item is cropped to fit its shape.'));
    wrap.appendChild(left); wrap.appendChild(right); root.appendChild(wrap);

    function current() { return products.filter(function (p) { return p.key === chosen; })[0]; }
    function n() { var v = parseInt(qty.value, 10); return v >= 1 && v <= 20 ? v : 1; }
    function sync() { var p = current(); total.textContent = 'Total ' + money(p.price_cents * n()) + (p.kind === 'printed' ? ' + shipping' : ''); }
    qty.addEventListener('input', sync); sync();
    function say(t, bad) { msg.hidden = false; msg.className = 'sh-msg' + (bad ? ' bad' : ''); msg.textContent = t; }

    buy.addEventListener('click', function () {
      buy.disabled = true; say('Taking you to the payment page…');
      fetch(CFG.serviceUrl + '/site/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photo: photo, product: chosen, qty: n() }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (x.ok && x.j.url && /^https:\/\//.test(x.j.url)) { location.href = x.j.url; return; }
          buy.disabled = false; say((x.j && x.j.error) || 'Something went wrong. Nothing was charged.', true);
        }, function () { buy.disabled = false; say('We could not reach the shop. Nothing was charged. Try again in a minute.', true); });
    });
  }
})();
