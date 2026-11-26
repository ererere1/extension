(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var DATE_KEYWORDS = [
    'terakhir pengecekan ups',
    'tanggal terakhir pengecekan ups',
    'tanggal pengecekan ups',
    'terakhir pengecekan',
    'tanggal pengecekan',
    'last check ups'
  ];

  function checkDate(ctx) {
    var question = R.findQuestionByLabel(DATE_KEYWORDS, ctx.doc, ctx.scope);
    if (!question) {
      ctx.log('warn', 'Field tanggal pengecekan tidak dikenali.');
      return { found: false, filled: false, warning: 'Field tanggal pengecekan tidak dikenali.' };
    }
    var control = R.findTextControl(question);
    if (!control) {
      ctx.log('warn', 'Kontrol tanggal tidak ditemukan.');
      return { found: true, filled: false, warning: 'Kontrol tanggal tidak ditemukan.' };
    }
    var filled = V.isFilled(R.readValue(control));
    if (!filled) ctx.log('warn', 'Tanggal pengecekan belum diisi secara manual.');
    return { found: true, filled: filled, warning: filled ? '' : 'Tanggal pengecekan belum diisi secara manual.' };
  }

  NS.DateGuard = {
    DATE_KEYWORDS: DATE_KEYWORDS,
    checkDate: checkDate
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
