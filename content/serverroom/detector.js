(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var V = NS.Validators;
  var R = NS.Recognizer;
  var NAV = NS.Navigation;

  var IDENTITY_KEYWORDS = [
    ['area', 'area cabang', 'wilayah'],
    ['nama cabang', 'nama toko', 'branch name'],
    ['kode cabang', 'kode toko', 'branch code'],
    ['cabang tier', 'tingkatan cabang', 'tier']
  ];

  var SUBMIT_PATTERN = /^(submit|kirim|kirim respons|selesai|finish|done)\b/i;

  function visibleText(doc) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    var body = target && target.body;
    if (!body) return '';
    return String(body.innerText || body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function pageMarker(text) {
    var patterns = [
      /page\s*(\d+)\s*(?:of|from|dari|\/)\s*(\d+)\b/i,
      /halaman\s*(\d+)\s*(?:dari|\/)\s*(\d+)\b/i,
      /\bstep\s*(\d+)\s*(?:of|from|dari|\/)\s*(\d+)\b/i,
      /langkah\s*(\d+)\s*(?:dari|\/)\s*(\d+)\b/i
    ];
    for (var i = 0; i < patterns.length; i += 1) {
      var match = text.match(patterns[i]);
      if (match) {
        return { page: parseInt(match[1], 10), total: parseInt(match[2], 10) };
      }
    }
    return null;
  }

  function identityScore(text) {
    return IDENTITY_KEYWORDS.filter(function (group) {
      return V.matchesText(text, group);
    }).length;
  }

  function visibleButtons(doc) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    if (!target || !target.querySelectorAll) return [];
    var elements = target.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"], a');
    return Array.prototype.filter.call(elements, function (element) {
      return R.isVisible(element) && !R.isFileControl(element);
    });
  }

  function submitButtons(doc) {
    return visibleButtons(doc).filter(function (element) {
      var name = R.accessibleName(element) || R.textOf(element);
      return !!name && SUBMIT_PATTERN.test(name);
    });
  }

  function detect(doc) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    var text = visibleText(target);
    var marker = pageMarker(text);
    var identity = identityScore(text);
    var submit = submitButtons(target);
    var next = NAV.findNextButtons(target || document);
    var page = marker ? marker.page : 0;
    var total = marker ? marker.total : 0;
    var kind = 'unknown';
    var source = 'unknown';

    if (identity >= 2 && submit.length === 0) {
      kind = 'identity';
      source = 'identity-fields';
    } else if (submit.length && next.length === 0) {
      kind = 'final';
      source = 'submit-button';
    } else if (next.length) {
      kind = 'questions';
      source = 'next-button';
    } else if (identity >= 2) {
      kind = 'identity';
      source = 'identity-fields';
    } else if (submit.length) {
      kind = 'final';
      source = 'submit-button';
    }

    return {
      page: page,
      total: total,
      kind: kind,
      source: source,
      textLength: text.length,
      nextCount: next.length,
      submitCount: submit.length
    };
  }

  function signature(doc) {
    var detected = detect(doc);
    return detected.page + '|' + detected.total + '|' + detected.kind + '|' +
      detected.textLength + '|' + visibleText(doc).slice(0, 220);
  }

  NS.ServerRoomDetector = {
    IDENTITY_KEYWORDS: IDENTITY_KEYWORDS,
    visibleText: visibleText,
    pageMarker: pageMarker,
    identityScore: identityScore,
    detect: detect,
    signature: signature
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
