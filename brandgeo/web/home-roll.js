(function () {
  'use strict';

  var activeCleanups = [];

  function prefersReducedMotion() {
    if (!window.matchMedia) {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function isElementVisible(el) {
    var node = el;
    var style;
    if (!el || !el.getClientRects) {
      return false;
    }
    while (node && node.nodeType === 1) {
      style = window.getComputedStyle ? window.getComputedStyle(node) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) {
        return false;
      }
      node = node.parentNode;
    }
    return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
  }

  function cleanupElement(el) {
    var i;
    for (i = activeCleanups.length - 1; i >= 0; i -= 1) {
      if (activeCleanups[i].el === el) {
        activeCleanups[i].restore();
        activeCleanups.splice(i, 1);
      }
    }
  }

  function rollPriceElement(el) {
    var children;
    var i;
    var textTargets = [];
    var stripsToAnimate = [];
    var createdEntries = [];
    var totalDigits = 0;
    var timerId = null;
    var restored = false;

    cleanupElement(el);

    children = Array.prototype.slice.call(el.childNodes);
    for (i = 0; i < children.length; i += 1) {
      if (children[i].nodeType === 3 && /[0-9]/.test(children[i].nodeValue)) {
        textTargets.push(children[i]);
      }
    }

    if (textTargets.length === 0) {
      return;
    }

    for (i = 0; i < textTargets.length; i += 1) {
      var textNode = textTargets[i];
      var originalText = textNode.nodeValue;
      var srSpan = document.createElement('span');
      var rollGroup = document.createElement('span');
      var j;

      srSpan.className = 'roll-sr-only';
      srSpan.appendChild(document.createTextNode(originalText));

      rollGroup.className = 'roll-group';
      rollGroup.setAttribute('aria-hidden', 'true');

      for (j = 0; j < originalText.length; j += 1) {
        var ch = originalText.charAt(j);
        if (/[0-9]/.test(ch)) {
          var targetDigit = parseInt(ch, 10);
          var startDigit = targetDigit === 0 ? 9 : 0;
          var slot = document.createElement('span');
          var strip = document.createElement('span');
          var d;

          slot.className = 'roll-slot';
          strip.className = 'roll-strip';
          strip.style.transform = 'translateY(-' + (startDigit * 10) + '%)';

          for (d = 0; d <= 9; d += 1) {
            var digitEl = document.createElement('span');
            digitEl.className = 'roll-digit';
            digitEl.appendChild(document.createTextNode(String(d)));
            strip.appendChild(digitEl);
          }

          slot.appendChild(strip);
          rollGroup.appendChild(slot);

          stripsToAnimate.push({
            strip: strip,
            target: targetDigit,
            delay: totalDigits * 30
          });
          totalDigits += 1;
        } else {
          rollGroup.appendChild(document.createTextNode(ch));
        }
      }

      if (textNode.parentNode === el) {
        el.insertBefore(srSpan, textNode);
        el.insertBefore(rollGroup, textNode);
        el.removeChild(textNode);
        createdEntries.push({
          srSpan: srSpan,
          rollGroup: rollGroup,
          originalText: originalText
        });
      }
    }

    if (createdEntries.length === 0) {
      return;
    }

    function restore() {
      var k;
      if (restored) {
        return;
      }
      restored = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      for (k = 0; k < createdEntries.length; k += 1) {
        var entry = createdEntries[k];
        if (entry.rollGroup.parentNode === el) {
          el.insertBefore(document.createTextNode(entry.originalText), entry.rollGroup);
          el.removeChild(entry.rollGroup);
        }
        if (entry.srSpan.parentNode === el) {
          el.removeChild(entry.srSpan);
        }
      }
    }

    activeCleanups.push({
      el: el,
      restore: restore
    });

    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          var k;
          if (restored) {
            return;
          }
          for (k = 0; k < stripsToAnimate.length; k += 1) {
            var item = stripsToAnimate[k];
            item.strip.style.transitionDelay = item.delay + 'ms';
            item.strip.style.transform = 'translateY(-' + (item.target * 10) + '%)';
          }
        });
      });
    } else {
      var k;
      for (k = 0; k < stripsToAnimate.length; k += 1) {
        var item = stripsToAnimate[k];
        item.strip.style.transitionDelay = item.delay + 'ms';
        item.strip.style.transform = 'translateY(-' + (item.target * 10) + '%)';
      }
    }

    var totalTime = 420 + (totalDigits > 0 ? (totalDigits - 1) * 30 : 0) + 50;
    timerId = window.setTimeout(function () {
      var idx;
      restore();
      for (idx = activeCleanups.length - 1; idx >= 0; idx -= 1) {
        if (activeCleanups[idx].el === el) {
          activeCleanups.splice(idx, 1);
        }
      }
    }, totalTime);
  }

  function handleBillingClick() {
    window.setTimeout(function () {
      var prices;
      var i;
      if (prefersReducedMotion()) {
        return;
      }
      prices = document.querySelectorAll('.plan-price.billing-monthly, .plan-price.billing-yearly');
      for (i = 0; i < prices.length; i += 1) {
        if (isElementVisible(prices[i])) {
          rollPriceElement(prices[i]);
        } else {
          cleanupElement(prices[i]);
        }
      }
    }, 0);
  }

  function init() {
    var toggle = document.getElementById('billingToggle');
    if (!toggle) {
      return;
    }
    toggle.addEventListener('click', handleBillingClick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
