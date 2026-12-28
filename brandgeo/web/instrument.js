/* instrument.js - the Live Instrument presentation layer for index-new.html.
 *
 * Scope, deliberately narrow (spec: landing-instrument-spec-2026-08-07.md):
 *   1. Hero replay sequence (spec 3.4): plays ONCE when the card is 30%
 *      visible, never loops, manual replay button re-runs it, a live audit
 *      interrupts it instantly. The markup IS the completed state, so with
 *      this file absent, blocked, or reduced-motion active, the card is
 *      simply complete (spec 3.5).
 *   2. Below-the-fold bar fills and numeral count-ups (motions 2-4), applied
 *      to final-state markup: bars are zeroed only once JS is running, so
 *      content visibility never depends on an animation firing.
 *   3. Chain connector beams: animate only while #chain is in the viewport
 *      (motion 7).
 *   4. Theme toggle icon: re-renders the two inline SVG icons after site.js
 *      writes its emoji (site.js is not functionally altered; spec 2.1).
 *   5. Consent / Jamie coordination (spec 7.4): the Jamie launcher stays
 *      unmounted-looking (hidden) until consent is resolved or the visitor
 *      scrolls past 200px, and never overlaps the consent bar. The
 *      askmywebsiteai widget was probed at build (2026-08-07): its config
 *      answers {"available":false,"reason":"not_published"}, so it renders
 *      nothing and needs no handling; the hide-then-reveal below covers
 *      Jamie, which site.js injects.
 *
 * Same-origin, no inline scripts (CSP), vanilla JS, ES5-friendly.
 */
(function () {
  'use strict';

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── 4. Theme toggle icons ─────────────────────────────────────────── */
  var SUN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  var MOON_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var themeBtn = document.getElementById('themeBtn');
  function paintThemeIcon() {
    if (!themeBtn) return;
    var t = document.documentElement.getAttribute('data-theme');
    themeBtn.innerHTML = t === 'dark' ? MOON_SVG : SUN_SVG;
  }
  if (themeBtn) {
    // site.js's click handler registered first and repaints the emoji; this
    // listener runs after it in registration order and repaints the SVG.
    paintThemeIcon();
    themeBtn.addEventListener('click', paintThemeIcon);
  }

  /* ── Shared helpers ────────────────────────────────────────────────── */
  // Count-up ids land in the caller's bucket so one feature's cancel can
  // never abort another feature's numerals mid-count. Decimal places come
  // from the element's data-dec attribute (the client measurement rates
  // carry one decimal, e.g. 78.6).
  function countUp(el, target, duration, bucket) {
    if (!el) return;
    var dec = parseInt(el.getAttribute('data-dec') || '0', 10) || 0;
    var start = null;
    var id;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      el.textContent = (p * target).toFixed(dec);
      if (p < 1) { id = requestAnimationFrame(step); if (bucket) bucket.push(id); }
    }
    id = requestAnimationFrame(step);
    if (bucket) bucket.push(id);
  }
  function finalNum(el) { return parseFloat(el.getAttribute('data-final')) || 0; }
  function zeroText(el) {
    var dec = parseInt(el.getAttribute('data-dec') || '0', 10) || 0;
    return (0).toFixed(dec);
  }
  function toArray(list) { return Array.prototype.slice.call(list); }

  /* ── 1. The product tour stops when a visitor tests a domain ───────── */
  (function tourGivesWay() {
    var input = document.getElementById('brandInput');
    var btn = document.getElementById('auditBtn');
    function stop() { if (window.bgTour) window.bgTour.stop(); }
    if (btn) btn.addEventListener('click', stop, true);
    if (input) input.addEventListener('keydown', stop, true);
  })();

  /* ── 2. Below-the-fold fills and count-ups (motions 2-4) ───────────── */
  (function initGroupFills() {
    var groups = [document.getElementById('dimsGrid'), document.getElementById('sentBars')];
    groups.forEach(function (group) {
      if (!group) return;
      var bars = toArray(group.querySelectorAll('.ibar span[data-final], .sent-fill[data-final]'));
      var nums = toArray(group.querySelectorAll('.epn[data-final]'));
      if (reduced || !('IntersectionObserver' in window)) return; // final-state markup stands
      // Zero out only now that JS is provably running.
      bars.forEach(function (b) {
        b.style.transition = 'none';
        b.style.width = '0%';
      });
      nums.forEach(function (n) { n.textContent = zeroText(n); });
      // force a reflow so the zero state is committed before transitions return
      void group.offsetWidth;
      bars.forEach(function (b) { b.style.transition = ''; });
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.disconnect();
          bars.forEach(function (b, i) {
            setTimeout(function () { b.style.width = b.getAttribute('data-final') + '%'; }, i * 120);
          });
          nums.forEach(function (n, i) {
            setTimeout(function () { countUp(n, finalNum(n), 900, null); }, i * 120);
          });
        });
      }, { threshold: 0.3 });
      io.observe(group);
    });
  })();

  /* ── 3. Chain beams: animate only while #chain is in view (motion 7) ── */
  (function initChainBeams() {
    var chain = document.getElementById('chain');
    if (!chain || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        chain.classList.toggle('beams-on', entry.isIntersecting);
      });
    }, { threshold: 0.15 });
    io.observe(chain);
  })();

  /* ── 6. Second domain field at the end of the page ─────────────────── */
  // site.js owns the check and its one field, #brandInput. This form hands its
  // text to that field and presses the same button, so there is one check, one
  // rate limit and one result. Does nothing on a page without #againForm.
  (function initAgain() {
    var form = document.getElementById('againForm');
    var input = document.getElementById('againInput');
    var brandInput = document.getElementById('brandInput');
    var auditBtn = document.getElementById('auditBtn');
    if (!form || !input || !brandInput || !auditBtn) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (auditBtn.disabled) return; // a check is already running
      brandInput.value = input.value.trim();
      auditBtn.click();
      // The result replaces the panel in the first screen: beside the field on
      // a wide screen, below it on a narrow one. When the check did not start
      // (too many tries), the reason stands under the first field.
      var skeleton = document.getElementById('auditSkeleton');
      var running = skeleton && !skeleton.hidden;
      var target = document.querySelector(running && window.innerWidth < 900 ? '.hero-visual' : '#free-audit');
      if (target) target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  })();

  /* ── 5. Consent / Jamie coordination (spec 7.4) ────────────────────── */
  (function initLauncherDefer() {
    // Injected only when this script runs, so a blocked script never leaves
    // the launcher hidden forever. visibility (not display): Jamie's own
    // layout math stays intact.
    var st = document.createElement('style');
    st.id = 'bg-defer-css';
    st.textContent =
      '#bg-asst-launcher{visibility:hidden;}' +
      'html.bg-asst-go #bg-asst-launcher{visibility:visible;}';
    document.head.appendChild(st);

    var revealed = false;
    function reveal() {
      if (revealed) return;
      revealed = true;
      document.documentElement.classList.add('bg-asst-go');
      window.removeEventListener('scroll', onScroll);
    }
    function consentBar() { return document.querySelector('.bg-cc'); }
    function positionLauncher() {
      var l = document.getElementById('bg-asst-launcher');
      if (!l) return;
      var bar = consentBar();
      if (bar) {
        // bar sits 12px off the bottom; launcher clears it by another 12px.
        l.style.bottom = (bar.offsetHeight + 24) + 'px';
      } else {
        l.style.bottom = '';
      }
    }
    function onScroll() {
      if ((window.scrollY || window.pageYOffset || 0) > 200) reveal();
    }
    function boot() {
      // ga4-init.js registered its DOMContentLoaded listener first (it loads
      // in the head), so by the time this runs the banner exists if it is
      // going to. No banner = consent already resolved on a previous visit.
      if (!consentBar()) reveal();
      positionLauncher();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', positionLauncher);
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function () {
          if (!consentBar()) {
            reveal();
            positionLauncher();
            mo.disconnect();
          } else {
            positionLauncher();
          }
        });
        mo.observe(document.body, { childList: true, subtree: false });
      } else {
        reveal(); // no observer support: never risk trapping the launcher
      }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
    } else {
      setTimeout(boot, 0);
    }
  })();
})();
