/* Demo page: tabs, question filters and cell details. Every number is already
   in demo.html, so the page reads fine without this file. */
(function () {
  'use strict';
  var bar = document.getElementById('demoTabs');
  if (!bar) return;
  var tabs = Array.prototype.slice.call(bar.querySelectorAll('[data-tab]'));
  var panel = function (t) { return document.getElementById(t.getAttribute('data-tab')); };

  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', 'Demo sections');
  tabs.forEach(function (t) {
    t.setAttribute('role', 'tab');
    t.id = 'tab-' + t.getAttribute('data-tab');
    t.setAttribute('aria-controls', t.getAttribute('data-tab'));
    panel(t).setAttribute('role', 'tabpanel');
    panel(t).setAttribute('aria-labelledby', t.id);
  });

  function show(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
      panel(x).hidden = !on;
    });
    if (focus) t.focus({ preventScroll: true });
    if (t.scrollIntoView && bar.scrollWidth > bar.clientWidth) {
      bar.scrollLeft = t.offsetLeft - bar.offsetLeft - 20;
    }
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function (e) {
      e.preventDefault();
      show(t);
      history.replaceState(null, '', '#' + t.getAttribute('data-tab'));
    });
    t.addEventListener('keydown', function (e) {
      var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (e.key === ' ') { e.preventDefault(); t.click(); return; }
      if (n === undefined) return;
      e.preventDefault();
      show(tabs[(n + tabs.length) % tabs.length], true);
    });
  });
  show(tabs.filter(function (t) { return '#' + t.getAttribute('data-tab') === location.hash; })[0] || tabs[0]);

  /* Questions table */
  var table = document.getElementById('demoTable');
  var body = table.tBodies[0];
  var rows = Array.prototype.slice.call(body.rows);
  var heads = Array.prototype.map.call(table.tHead.rows[0].cells, function (c) { return c.textContent; });
  var ctl = document.getElementById('demoCtl');
  var det = document.getElementById('demoDetail');
  ctl.hidden = false;
  det.hidden = false;

  ctl.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var view = b.getAttribute('data-view');
    Array.prototype.forEach.call(ctl.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    var list = rows.slice();
    if (view !== 'all') list.sort(function (a, c) { return a.getAttribute('data-r') - c.getAttribute('data-r'); });
    list.forEach(function (r) {
      r.hidden = view === 'gaps' && r.getAttribute('data-gap') !== '1';
      body.appendChild(r);
    });
  });

  function names(s) {
    var a = s.split('');
    if (!a.length) return 'None of the five main competitors was in it.';
    if (a.length === 1) return 'Competitor ' + a[0] + ' was in it.';
    return 'Competitors ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] + ' were in it.';
  }
  Array.prototype.forEach.call(body.querySelectorAll('button.cx'), function (b) {
    var v = b.getAttribute('data-v').split(',');
    var td = b.parentNode;
    b.setAttribute('aria-label', heads[td.cellIndex] + ', ' + td.parentNode.cells[0].textContent + ': named in ' + v[0] + ' of ' + v[1] + ' answers');
    b.setAttribute('aria-pressed', 'false');
  });
  body.addEventListener('click', function (e) {
    var b = e.target.closest('button.cx');
    if (!b) return;
    var old = body.querySelector('button.cx[aria-pressed="true"]');
    if (old) old.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-pressed', 'true');
    var v = b.getAttribute('data-v').split(',');
    var td = b.parentNode;
    var latest = v[2] === '1'
      ? 'The latest answer named the brand' + (v[3] !== '0' ? ' in position ' + v[3] + '.' : ', without a list position.')
      : 'The latest answer left the brand out.';
    det.textContent = '';
    var p = document.createElement('p');
    var s = document.createElement('strong');
    s.textContent = heads[td.cellIndex] + ': ' + td.parentNode.cells[0].textContent;
    p.appendChild(s);
    det.appendChild(p);
    var q = document.createElement('p');
    q.textContent = 'Named in ' + v[0] + ' of ' + v[1] + (v[1] === '1' ? ' answer. ' : ' answers. ') + latest + ' ' + names(v[4]);
    det.appendChild(q);
  });
})();
