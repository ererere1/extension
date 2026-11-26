(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var NEXT_PATTERN = /^(next|berikutnya|lanjut|lanjutan|selanjutnya|continue)\b/i;
  var FORBIDDEN_PATTERN = /(submit|kirim|finish|selesai|upload|unggah|save|simpan)/i;

  function findNextButtons(doc) {
    var target = doc || document;
    var elements = target.querySelectorAll('button, [role="button"], input[type="button"], a');
    var matches = [];
    Array.prototype.forEach.call(elements, function (element) {
      if (!R.isVisible(element) || R.isFileControl(element)) return;
      var name = R.accessibleName(element) || R.textOf(element);
      if (!name || !NEXT_PATTERN.test(name) || FORBIDDEN_PATTERN.test(name)) return;
      matches.push({ element: element, name: name });
    });
    return matches;
  }

  function findNextButton(doc) {
    var matches = findNextButtons(doc);
    if (matches.length !== 1) return null;
    return matches[0].element;
  }

  function clickNext(ctx) {
    var button = findNextButton(ctx.doc);
    if (!button) {
      ctx.log('warn', 'Tombol Next tidak ditemukan secara unik. Navigasi dibatalkan.');
      return { clicked: false, simulated: false, reason: 'Tombol Next tidak ditemukan secara unik.' };
    }
    if (ctx.dryRun) {
      ctx.log('info', '[DRY RUN] Tombol Next akan ditekan: ' + R.textOf(button));
      return { clicked: false, simulated: true };
    }
    if (ctx.navLocked) {
      ctx.log('warn', 'Navigasi sedang terkunci. Klik Next dibatalkan.');
      return { clicked: false, simulated: false, reason: 'Navigasi terkunci.' };
    }
    ctx.navLocked = true;
    try {
      button.click();
    } catch (error) {
      ctx.navLocked = false;
      ctx.log('error', 'Gagal menekan tombol Next.');
      return { clicked: false, simulated: false, reason: 'Gagal menekan tombol Next.' };
    }
    ctx.log('info', 'Tombol Next ditekan satu kali.');
    return { clicked: true, simulated: false };
  }

  function waitForPage(expectedPage, ctx, timeoutMs) {
    var timeout = timeoutMs || 8000;
    var start = Date.now();
    return new Promise(function (resolve) {
      var settled = false;
      var observer = null;
      var timer = null;
      function finish(detected) {
        if (settled) return;
        settled = true;
        if (observer) observer.disconnect();
        if (timer) clearInterval(timer);
        resolve(detected);
      }
      function check() {
        var detected = NS.Detector.detectPage(ctx.doc);
        if (detected.page === expectedPage) finish(detected);
        else if (Date.now() - start >= timeout) finish(detected);
      }
      try {
        observer = new root.MutationObserver(check);
        observer.observe(ctx.doc.body, { childList: true, subtree: true, characterData: true });
      } catch (error) {
        observer = null;
      }
      timer = setInterval(check, 350);
      check();
    });
  }

  NS.Navigation = {
    NEXT_PATTERN: NEXT_PATTERN,
    FORBIDDEN_PATTERN: FORBIDDEN_PATTERN,
    findNextButtons: findNextButtons,
    findNextButton: findNextButton,
    clickNext: clickNext,
    waitForPage: waitForPage
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
