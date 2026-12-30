/* Walakulu Prints — calculator + live sync with site.json */
(function () {
  var S = window.SITE || { currency: 'LKR', prices: { bw: 5, color: 15 }, whatsapp: '' };
  var $ = function (id) { return document.getElementById(id); };
  var num = function (el, min) { var v = parseInt(el.value, 10); return isNaN(v) || v < min ? min : v; };

  /* Order source tracking: a link like ?src=gbp adds "(Found you on Google Maps)" to every WhatsApp message. */
  var src = '';
  try {
    src = (new URLSearchParams(location.search).get(S.srcParam || 'src') || '').toLowerCase();
    if (src) sessionStorage.setItem('wp_src', src); else src = sessionStorage.getItem('wp_src') || '';
  } catch (e) {}
  function tag(msg) {
    var where = S.sources && Object.prototype.hasOwnProperty.call(S.sources, src) ? S.sources[src] : '';
    return where ? msg + '\n(Found you on ' + where + ')' : msg;
  }
  function waLink(msg) {
    return S.whatsapp + (S.whatsapp.indexOf('?') > -1 ? '&' : '?') + 'text=' + encodeURIComponent(tag(msg));
  }
  function setWaLinks() {
    if (S.waMessage) document.querySelectorAll('[data-wa]').forEach(function (a) { a.href = waLink(S.waMessage); });
    /* The sticky order button opens WhatsApp with a ready-to-fill order template. */
    var order = S.orderMessage || S.waMessage;
    if (order) document.querySelectorAll('[data-wa-order]').forEach(function (a) { a.href = waLink(order); });
    /* Links with their own message (e.g. "order this book") keep that message and get the same tag. */
    document.querySelectorAll('[data-wa-msg]').forEach(function (a) { a.href = waLink(a.getAttribute('data-wa-msg')); });
  }

  /* Book photo gallery: tap a thumbnail to show it large. */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('.thumb');
    var main = $('g-main');
    if (!t || !main) return;
    main.src = t.getAttribute('data-full');
    main.alt = t.getAttribute('data-alt') || '';
    document.querySelectorAll('.thumb').forEach(function (b) { b.classList.toggle('is-on', b === t); b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
  });

  function calc() {
    var bw = num($('c-bw'), 0), col = num($('c-col'), 0), copies = num($('c-copies'), 1);
    var total = (bw * S.prices.bw + col * S.prices.color) * copies;
    $('c-total').textContent = S.currency + ' ' + total.toLocaleString('en-LK');
    var lines = ['Hi ' + (S.name || '') + '! I\'d like to print:'];
    if (bw) lines.push('• B/W A4: ' + bw + ' side' + (bw > 1 ? 's' : ''));
    if (col) lines.push('• Colour A4: ' + col + ' side' + (col > 1 ? 's' : ''));
    lines.push('• Copies: ' + copies);
    lines.push('Estimated total: ' + S.currency + ' ' + total);
    lines.push('I\'ll send the documents now.');
    $('c-send').href = waLink(lines.join('\n'));
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-step]');
    if (!b) return;
    var p = b.getAttribute('data-step').split(':'), el = $(p[0]);
    var min = parseInt(el.min, 10) || 0;
    el.value = Math.max(min, num(el, min) + parseInt(p[1], 10));
    calc();
  });
  ['c-bw', 'c-col', 'c-copies'].forEach(function (id) { var el = $(id); if (el) el.addEventListener('input', calc); });
  if (src) setWaLinks();
  if ($('calc')) calc();

  /* Live sync: if site.json was edited without rebuilding, pick up new prices/contacts. */
  if (location.protocol.indexOf('http') === 0 && window.fetch) {
    fetch('/site.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) return;
      S.currency = d.pricing.currency;
      d.pricing.items.forEach(function (i) { S.prices[i.id] = i.price; });
      S.whatsapp = d.contact.whatsapp;
      S.waMessage = d.contact.whatsappMessage;
      S.orderMessage = d.contact.orderMessage || d.contact.whatsappMessage;
      if (d.tracking && d.tracking.sources) S.sources = d.tracking.sources;
      var map = { 'contact.phoneDisplay': d.contact.phoneDisplay };
      d.pricing.items.forEach(function (i) { map['price.' + i.id] = i.price; });
      document.querySelectorAll('[data-bind]').forEach(function (el) {
        var k = el.getAttribute('data-bind');
        if (map[k] != null) el.textContent = map[k];
      });
      document.querySelectorAll('[data-tel]').forEach(function (a) { a.href = 'tel:' + d.contact.phoneIntl; });
      setWaLinks();
      if ($('calc')) calc();
    }).catch(function () {});
  }
})();
