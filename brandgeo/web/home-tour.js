(function () {
  'use strict';

  var api = {
    stop: function () {},
    play: function () {}
  };
  window.bgTour = api;

  function init() {
    var root = document.getElementById('tour');
    if (!root) {
      return;
    }

    var tablist = root.querySelector('[role="tablist"]');
    var tabNodes = root.querySelectorAll('[role="tab"]');
    var panelNodes = root.querySelectorAll('[role="tabpanel"]');
    var pointer = root.querySelector('.tour-pointer');
    var replayBtn = root.querySelector('#tour-replay');

    var tabs = Array.prototype.slice.call(tabNodes);
    var panels = Array.prototype.slice.call(panelNodes);

    if (tabs.length === 0 || panels.length === 0) {
      return;
    }

    var timers = [];
    var observer = null;
    var hasAutoPlayed = false;
    var permanentlyStopped = false;
    var isPlaying = false;

    function prefersReducedMotion() {
      if (!window.matchMedia) {
        return false;
      }
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function clearTimers() {
      var i;
      for (i = 0; i < timers.length; i += 1) {
        window.clearTimeout(timers[i]);
      }
      timers = [];
    }

    function addTimer(fn, delay) {
      var id = window.setTimeout(fn, delay);
      timers.push(id);
      return id;
    }

    function hidePointer() {
      if (!pointer) {
        return;
      }
      pointer.classList.remove('is-visible');
      pointer.classList.remove('is-dipping');
    }

    function movePointerToTab(tab, instant) {
      if (!pointer || !tab || prefersReducedMotion()) {
        return;
      }
      var x = Math.round(tab.offsetLeft + tab.offsetWidth * 0.65);
      var y = Math.round(tab.offsetTop + tab.offsetHeight * 0.65);

      if (instant) {
        pointer.classList.remove('is-visible');
        pointer.style.transition = 'none';
        pointer.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
        /* Force layout so instant placement does not glide from origin */
        void pointer.offsetWidth;
        pointer.style.transition = '';
        pointer.classList.add('is-visible');
        addTimer(function () {
          if (!isPlaying || !pointer) {
            return;
          }
          pointer.classList.add('is-dipping');
          addTimer(function () {
            if (pointer) {
              pointer.classList.remove('is-dipping');
            }
          }, 120);
        }, 80);
        return;
      }

      pointer.classList.add('is-visible');
      pointer.style.transform = 'translate(' + x + 'px, ' + y + 'px)';

      addTimer(function () {
        if (!isPlaying || !pointer) {
          return;
        }
        pointer.classList.add('is-dipping');
        addTimer(function () {
          if (pointer) {
            pointer.classList.remove('is-dipping');
          }
        }, 120);
      }, 500);
    }

    function animateBarsInPanel(panel) {
      if (!panel || prefersReducedMotion()) {
        return;
      }
      var hasBars = panel.querySelector('.tour-bar-fill');
      if (!hasBars) {
        return;
      }
      panel.classList.add('is-bars-reset');
      void panel.offsetWidth;
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            panel.classList.remove('is-bars-reset');
          });
        });
      } else {
        panel.classList.remove('is-bars-reset');
      }
    }

    function activateIndex(index, options) {
      var i;
      var tab;
      var panelId;
      var panel;
      var activePanel = null;
      var opts = options || {};

      if (index < 0 || index >= tabs.length) {
        return;
      }

      for (i = 0; i < tabs.length; i += 1) {
        tab = tabs[i];
        var selected = i === index;
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.setAttribute('tabindex', selected ? '0' : '-1');
        panelId = tab.getAttribute('aria-controls');
        panel = panelId ? document.getElementById(panelId) : panels[i];
        if (panel) {
          if (selected) {
            panel.classList.add('is-active');
            panel.setAttribute('aria-hidden', 'false');
            activePanel = panel;
          } else {
            panel.classList.remove('is-active');
            panel.setAttribute('aria-hidden', 'true');
          }
        }
      }

      if (opts.animateBars !== false && activePanel) {
        animateBarsInPanel(activePanel);
      }

      if (opts.animatePointer) {
        movePointerToTab(tabs[index], Boolean(opts.instantPointer));
      }
    }

    function stop() {
      clearTimers();
      isPlaying = false;
      permanentlyStopped = true;
      hidePointer();
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    }

    function play() {
      clearTimers();
      permanentlyStopped = false;
      if (observer) {
        observer.disconnect();
        observer = null;
      }

      if (prefersReducedMotion()) {
        isPlaying = false;
        hidePointer();
        activateIndex(2, { animateBars: false, animatePointer: false });
        return;
      }

      isPlaying = true;
      activateIndex(0, { animateBars: false, animatePointer: true, instantPointer: true });

      addTimer(function () {
        if (!isPlaying) {
          return;
        }
        activateIndex(1, { animateBars: false, animatePointer: true });
      }, 1100);

      addTimer(function () {
        if (!isPlaying) {
          return;
        }
        activateIndex(2, { animateBars: true, animatePointer: true });
      }, 2400);

      addTimer(function () {
        if (!isPlaying) {
          return;
        }
        activateIndex(3, { animateBars: true, animatePointer: true });
      }, 4000);

      addTimer(function () {
        if (!isPlaying) {
          return;
        }
        activateIndex(2, { animateBars: true, animatePointer: false });
        clearTimers();
        isPlaying = false;
        hidePointer();
      }, 5000);
    }

    function isReplayTarget(target) {
      var node = target;
      if (!replayBtn || !node) {
        return false;
      }
      while (node && node !== root) {
        if (node === replayBtn) {
          return true;
        }
        node = node.parentNode;
      }
      return false;
    }

    function handleUserStop(event) {
      if (isReplayTarget(event.target)) {
        return;
      }
      if (!permanentlyStopped || isPlaying) {
        stop();
      }
    }

    function findTabIndex(tab) {
      var i;
      for (i = 0; i < tabs.length; i += 1) {
        if (tabs[i] === tab) {
          return i;
        }
      }
      return -1;
    }

    function bindEvents() {
      var i;
      for (i = 0; i < tabs.length; i += 1) {
        (function (index) {
          tabs[index].addEventListener('click', function () {
            stop();
            activateIndex(index, { animateBars: true, animatePointer: false });
          });
        })(i);
      }

      if (tablist) {
        tablist.addEventListener('keydown', function (event) {
          var key = event.key;
          var currentIndex = findTabIndex(document.activeElement);
          var nextIndex = -1;

          if (currentIndex === -1) {
            return;
          }

          if (key === 'ArrowRight' || key === 'ArrowDown') {
            nextIndex = (currentIndex + 1) % tabs.length;
          } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
            nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
          } else if (key === 'Home') {
            nextIndex = 0;
          } else if (key === 'End') {
            nextIndex = tabs.length - 1;
          } else {
            return;
          }

          event.preventDefault();
          stop();
          activateIndex(nextIndex, { animateBars: true, animatePointer: false });
          tabs[nextIndex].focus();
        });
      }

      root.addEventListener('click', handleUserStop, true);
      root.addEventListener('keydown', handleUserStop, true);
      root.addEventListener('focusin', handleUserStop, true);

      if (replayBtn) {
        replayBtn.hidden = prefersReducedMotion();
        replayBtn.addEventListener('click', function () {
          play();
        });
      }
    }

    function initObserver() {
      if (prefersReducedMotion()) {
        return;
      }

      if ('IntersectionObserver' in window) {
        observer = new window.IntersectionObserver(function (entries) {
          var i;
          for (i = 0; i < entries.length; i += 1) {
            if (entries[i].isIntersecting && entries[i].intersectionRatio >= 0.4) {
              if (!hasAutoPlayed && !permanentlyStopped) {
                hasAutoPlayed = true;
                if (observer) {
                  observer.disconnect();
                  observer = null;
                }
                play();
              }
              break;
            }
          }
        }, { threshold: 0.4 });
        observer.observe(root);
      } else {
        hasAutoPlayed = true;
        play();
      }
    }

    bindEvents();
    initObserver();

    api.stop = stop;
    api.play = play;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
