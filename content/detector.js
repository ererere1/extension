(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var V = NS.Validators;

  var PAGE_KEYWORDS = {
    1: [
      ['tag id', 'serial number ups', 'nomor seri ups', 'brand / kode cabang'],
      ['nama cabang', 'nama toko', 'branch name'],
      ['kode cabang', 'kode toko', 'branch code'],
      ['lokasi ups', 'lokasi penempatan ups'],
      ['cabang tier', 'tingkatan cabang', 'tier']
    ],
    2: [
      ['healthy check', 'hasil healthy check'],
      ['suhu ruangan server', 'suhu ruang server'],
      ['keadaan normal', 'kondisi fan ups', 'panel ups', 'indikator ups'],
      ['terakhir pengecekan ups', 'tanggal pengecekan ups']
    ],
    3: [
      ['upload', 'unggah', 'choose file', 'pilih file', 'browse'],
      ['bukti pengecekan', 'bukti foto', 'foto bukti', 'gambar bukti'],
      ['submit', 'kirim respons', 'selesai', 'finish']
    ]
  };

  function visibleText(doc) {
    var body = doc && doc.body;
    if (!body) return '';
    return String(body.innerText || body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function isFormsHost(doc) {
    try {
      var host = (doc || document).location.hostname.toLowerCase();
      return host === 'forms.cloud.microsoft' || host.endsWith('.forms.cloud.microsoft');
    } catch (error) {
      return false;
    }
  }

  function markerPage(text) {
    var patterns = [
      /page\s*(\d+)\s*(?:of|from|dari|\/)\s*[123]\b/i,
      /halaman\s*(\d+)\s*(?:dari|\/)\s*[123]\b/i,
      /\bstep\s*(\d+)\s*(?:of|\/)\s*[123]\b/i
    ];
    for (var i = 0; i < patterns.length; i += 1) {
      var match = text.match(patterns[i]);
      if (match) {
        var page = parseInt(match[1], 10);
        if (page >= 1 && page <= 3) return page;
      }
    }
    return 0;
  }

  function hasVisibleFileInput(doc) {
    var inputs = (doc || document).querySelectorAll('input[type="file"]');
    for (var i = 0; i < inputs.length; i += 1) {
      if (inputs[i].getClientRects().length) return true;
    }
    return false;
  }

  function detectPage(doc) {
    var target = doc || document;
    var text = visibleText(target);
    var marker = markerPage(text);
    var fileVisible = hasVisibleFileInput(target);
    var uploadText = V.matchesText(text, PAGE_KEYWORDS[3][0].concat(PAGE_KEYWORDS[3][1]));
    if (fileVisible && marker !== 3) {
      return { page: 3, source: 'upload', textLength: text.length };
    }
    if (marker === 2 && uploadText) {
      return { page: 3, source: 'upload', textLength: text.length };
    }
    if (marker) return { page: marker, source: 'indicator', textLength: text.length };

    var scores = { 1: 0, 2: 0, 3: 0 };
    Object.keys(PAGE_KEYWORDS).forEach(function (page) {
      PAGE_KEYWORDS[page].forEach(function (group) {
        if (V.matchesText(text, group)) scores[page] += 1;
      });
    });
    if (fileVisible) scores[3] += 2;

    var best = 0;
    var bestScore = 0;
    Object.keys(scores).forEach(function (page) {
      if (scores[page] > bestScore) {
        bestScore = scores[page];
        best = parseInt(page, 10);
      }
    });
    if (bestScore < 2) return { page: 0, source: 'unknown', textLength: text.length };
    return { page: best, source: 'keywords', textLength: text.length };
  }

  NS.Detector = {
    PAGE_KEYWORDS: PAGE_KEYWORDS,
    visibleText: visibleText,
    isFormsHost: isFormsHost,
    detectPage: detectPage,
    hasVisibleFileInput: hasVisibleFileInput
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
