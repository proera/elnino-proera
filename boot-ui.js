/* Proera boot UI — presentation only.
   Strictly cosmetic: it never touches the exploit chain, never wraps or
   reorders src/core.js logging. It watches the #console element that the
   native bootstrap already writes to, and mirrors progress into the
   loading screen, then reveals the main app. */
(function () {
  'use strict';

  var boot = document.getElementById('boot');
  var app = document.getElementById('app');
  var bar = document.getElementById('boot-bar');
  var progress = boot && boot.querySelector('.boot-progress');
  var stepText = document.getElementById('boot-step');
  var items = Array.prototype.slice.call(document.querySelectorAll('.boot-checks li'));
  var statusDot = document.getElementById('status-dot');
  var statusText = document.getElementById('status-text');
  var fwDetect = document.getElementById('fw-detect');

  if (!boot || !app) return;

  var started = false;
  var finished = false;
  var pct = 0;
  var targetPct = 8;

  if (progress) progress.classList.add('is-idle');

  function setStep(i, label) {
    items.forEach(function (li, n) {
      li.classList.remove('is-active');
      if (n < i) li.classList.add('is-done');
      else li.classList.remove('is-done');
    });
    if (items[i]) items[i].classList.add('is-active');
    if (label && stepText) stepText.textContent = label;
  }

  function paint() {
    if (!bar) return;
    bar.style.width = pct.toFixed(1) + '%';
  }

  // Smoothly chase a target percentage so the bar always looks alive.
  var raf = null;
  function tick() {
    if (finished) return;
    if (pct < targetPct) {
      pct += Math.max(0.12, (targetPct - pct) * 0.035);
      if (pct > targetPct) pct = targetPct;
      paint();
    }
    raf = requestAnimationFrame(tick);
  }

  function bump(to) {
    if (finished || to <= targetPct) return;
    targetPct = Math.min(to, 96);
    if (progress && progress.classList.contains('is-idle')) {
      progress.classList.remove('is-idle');
      pct = 10;
      paint();
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function reveal() {
    if (finished) return;
    finished = true;
    targetPct = 100;
    pct = 100;
    paint();
    if (raf) cancelAnimationFrame(raf);

    items.forEach(function (li) { li.classList.remove('is-active'); li.classList.add('is-done'); });
    if (stepText) stepText.textContent = 'Pronto.';

    setTimeout(function () {
      boot.classList.add('is-done');
      app.hidden = false;
      try { document.body.style.overflow = ''; } catch (e) {}
      setTimeout(function () {
        if (boot.parentNode) boot.parentNode.removeChild(boot);
      }, 700);
    }, 420);
  }

  // ── Mirror the exploit log into the boot screen ──────────────────────
  function classify(text) {
    var t = text.toLowerCase();
    // ordered: most specific first
    if (/native handoff|handoff nativo|boot_native_stage|stage_located/.test(t)) return 3;
    if (/fontranges|font ranges|arw|reader/.test(t)) return 2;
    if (/firmware|firmware.*(1[0-9]\.)|detect/.test(t)) return 1;
    return -1;
  }

  var seen = 0;
  var sawOk = false;
  var sawBad = false;
  function scan() {
    if (finished) return;
    var pre = document.getElementById('console');
    if (!pre) return;
    var txt = pre.textContent || '';
    if (txt.length === seen) return;
    var fresh = txt.slice(seen);
    seen = txt.length;

    started = true;
    if (statusDot) statusDot.classList.add('is-busy');

    var step = classify(fresh);
    if (step >= 0) {
      setStep(step, step === 0 ? 'Carregando shell…'
        : step === 1 ? 'Firmware detectado, preparando…'
        : step === 2 ? 'Explorando FontRanges…'
        : 'Handoff nativo em progresso…');
      bump(20 + step * 22);
    } else {
      bump(targetPct + 0.6);
    }

    // Success / failure banners the upstream page toggles. Only react to a
    // transition, so a banner that was already visible on first paint cannot
    // masquerade as a fresh result.
    var ok = document.getElementById('success-banner');
    var bad = document.getElementById('restart-banner');
    var okVisible = !!(ok && !ok.hidden);
    var badVisible = !!(bad && !bad.hidden);

    if (okVisible && !sawOk) {
      sawOk = true;
      if (statusDot) { statusDot.classList.remove('is-busy'); statusDot.classList.add('is-ok'); }
      if (statusText) statusText.textContent = 'Concluído';
      reveal();
      return;
    }
    if (badVisible && !sawBad) {
      sawBad = true;
      if (statusDot) { statusDot.classList.remove('is-busy'); statusDot.classList.add('is-bad'); }
      if (statusText) statusText.textContent = 'Falhou';
      if (stepText) stepText.textContent = 'Falhou — reinicie o PS5.';
      targetPct = Math.max(pct, 96);
      setTimeout(reveal, 1400);
      return;
    }
  }

  // Fast poll: the native chain writes to #console synchronously.
  var poll = setInterval(scan, 120);

  // Firmware badge mirror.
  setInterval(function () {
    if (!fwDetect) return;
    var pre = document.getElementById('console');
    if (!pre) return;
    var m = (pre.textContent || '').match(/FW[=: ]*(1[0-9]\.\d{2})/i);
    if (m) {
      fwDetect.hidden = false;
      fwDetect.textContent = 'Firmware ' + m[1];
    }
  }, 400);

  // Safety net: if the chain never logs anything, still reveal the app so
  // the console is visible (the exploit's own output stays authoritative).
  setTimeout(function () {
    if (!started) {
      if (stepText) stepText.textContent = 'Aguardando o console nativo…';
      bump(30);
    }
  }, 2500);

  setTimeout(function () {
    if (!started) reveal();
  }, 12000);

  window.addEventListener('beforeunload', function () {
    clearInterval(poll);
    if (raf) cancelAnimationFrame(raf);
  });
})();
