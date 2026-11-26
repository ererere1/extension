(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var D = NS.Detector;
  var R = NS.Recognizer;
  var F = NS.ProfileFiller;
  var C = NS.ChecklistEngine;
  var DG = NS.DateGuard;
  var NAV = NS.Navigation;
  var V = NS.Validators;
  var PAGE2_FIELDS = ['lastCheckDate', 'healthyCheck', 'panelCheck', 'fanCheck', 'temperature'];

  function page2Ready(ctx) {
    return PAGE2_FIELDS.every(function (field) {
      var keywords = F.FIELD_KEYWORDS[field] || [field];
      return !!(R.findQuestionByLabel(keywords, ctx.doc, ctx.scope) ||
        R.findControlByKeywords(keywords, ctx.doc, ctx.scope));
    });
  }

  function forceDate(profile, ctx) {
    var display = V.toDisplayDate(profile.lastCheckDate);
    var iso = V.toInputDate(profile.lastCheckDate);
    var controls = R.controlsIn(ctx.doc.body).filter(function (control) {
      if (!R.isTextControl(control) || R.isFileControl(control) || R.isButton(control) || !R.isVisible(control)) return false;
      var placeholder = control.getAttribute ? control.getAttribute('placeholder') : '';
      var aria = control.getAttribute ? control.getAttribute('aria-label') : '';
      var context = [placeholder, aria, R.textOf(control.parentElement)].join(' ');
      return /m\/?d\/?yyyy|mm\/?dd\/?yyyy|\bdate\b|tanggal/i.test(context);
    });
    for (var i = 0; i < controls.length; i += 1) {
      var values = [display, iso];
      for (var j = 0; j < values.length; j += 1) {
        if (R.setValue(controls[i], values[j]) && R.verifyValue(controls[i], values[j])) {
          return true;
        }
      }
    }
    return false;
  }

  function send(type, payload) {
    if (!root.chrome || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: type, payload: payload || {} });
    } catch (error) {
      /* messaging must not break page logic */
    }
  }

  function PageController() {
    this.doc = typeof document !== 'undefined' ? document : null;
    this.busy = false;
    this.navLocked = false;
    this.dryRun = true;
    this.currentPage = 0;
    this.observer = null;
    this.debounce = null;
    this.lastReport = null;
    this.ctx = null;
  }

  PageController.prototype.log = function (level, message) {
    NS.Logger.log(level, message, 'content');
  };

  PageController.prototype.makeContext = function () {
    var self = this;
    return {
      doc: this.doc,
      scope: this.doc ? this.doc.body : null,
      dryRun: this.dryRun,
      used: [],
      navLocked: false,
      log: function (level, message) { self.log(level, message); }
    };
  };

  PageController.prototype.syncContext = function () {
    if (this.ctx) {
      this.ctx.dryRun = this.dryRun;
      return this.ctx;
    }
    this.ctx = this.makeContext();
    return this.ctx;
  };

  PageController.prototype.emitState = function (state, detail) {
    send('UPS_STATE', {
      state: state,
      page: this.currentPage,
      connected: D.isFormsHost(this.doc),
      busy: this.busy,
      detail: detail || ''
    });
  };

  PageController.prototype.init = function (dryRun) {
    var self = this;
    this.dryRun = dryRun !== false;
    NS.Logger.setMode('relay');
    if (!this.doc || !D.isFormsHost(this.doc)) return;
    this.log('info', 'Microsoft Forms terdeteksi.');

    this.observer = new root.MutationObserver(function () {
      if (self.debounce) clearTimeout(self.debounce);
      self.debounce = setTimeout(function () {
        self.onDomChange();
      }, 250);
    });
    this.observer.observe(this.doc.body, { childList: true, subtree: true, characterData: true });
    this.onDomChange(true);
  };

  PageController.prototype.onDomChange = function (initial) {
    var detected = D.detectPage(this.doc);
    var page = detected.page;
    if (page === this.currentPage && !initial) return;
    this.currentPage = page;
    if (!page) {
      this.log('warn', 'Halaman formulir belum dikenali. Mungkin diperlukan login manual.');
      send('UPS_PAGE_DETECTED', { page: 0, source: detected.source });
      return;
    }
    this.log('info', 'Halaman ' + page + ' terdeteksi (' + detected.source + ').');
    send('UPS_PAGE_DETECTED', { page: page, source: detected.source });
    if (page === 3) this.enterManualReview();
  };

  PageController.prototype.enterManualReview = function () {
    if (this.lastReport && this.lastReport.state === 'PAGE_3_MANUAL') return;
    this.lastReport = { state: 'PAGE_3_MANUAL' };
    this.navLocked = true;
    this.log('info', 'Page 3 terdeteksi. Automation dihentikan.');
    this.emitState('PAGE_3_MANUAL', 'Waiting for Manual Upload');
    send('UPS_NOTIFY', {
      title: 'UPS Automation – Manual Review',
      message: 'Page 3 terdeteksi. Silakan upload bukti pengecekan UPS secara manual. Periksa kembali seluruh data sebelum Submit.'
    });
  };

  PageController.prototype.scan = function () {
    var seen = [];
    var items = [];
    var walker = this.doc.createTreeWalker(this.doc.body, root.NodeFilter.SHOW_TEXT, null, false);
    var node;
    while ((node = walker.nextNode()) && items.length < 80) {
      var text = R.textOf(node);
      if (!text || text.length < 3 || text.length > 200) continue;
      var parent = node.parentElement;
      if (!parent || R.isHidden(parent)) continue;
      var container = parent;
      var controls = [];
      for (var depth = 0; depth < 5 && container; depth += 1) {
        controls = R.controlsIn(container);
        if (controls.length) break;
        container = container.parentElement;
      }
      if (!controls.length || seen.indexOf(container) !== -1) continue;
      seen.push(container);
      var group = R.identifyRadioGroup({ element: container, labelText: text, controls: controls });
      items.push({
        label: text,
        controlType: group ? group.type : (R.findTextControl({ controls: controls }) ? 'text' : 'unknown'),
        options: group ? group.options.map(function (option) { return option.label; }) : []
      });
    }
    var report = { page: this.currentPage, items: items };
    this.log('info', 'Scan selesai. ' + items.length + ' label dengan kontrol ditemukan.');
    send('UPS_REPORT', { kind: 'scan', data: report });
    return report;
  };

  PageController.prototype.processPage1 = function (profile, ctx) {
    this.emitState('PAGE_1_PROCESSING', 'Mengisi data UPS & identitas cabang');
    var results = F.fillPage1(profile, ctx);
    var allFound = results.every(function (item) { return item.found; });
    var allVerified = results.every(function (item) { return item.verified || item.dryRun; });
    if (!allFound) {
      this.emitState('ERROR', 'Ada field Page 1 yang tidak dikenali.');
      return { ok: false, reason: 'Ada field Page 1 yang tidak dikenali.', results: results };
    }
    this.emitState('PAGE_1_VALIDATING', 'Memverifikasi Page 1');
    if (!allVerified) {
      this.emitState('ERROR', 'Verifikasi nilai Page 1 gagal.');
      return { ok: false, reason: 'Verifikasi nilai Page 1 gagal.', results: results };
    }
    this.log('info', 'Page 1 valid.');
    var navigation = NAV.clickNext(ctx);
    if (!navigation.clicked && !navigation.simulated) {
      this.emitState('ERROR', navigation.reason);
      return { ok: false, reason: navigation.reason, results: results };
    }
    if (navigation.simulated) {
      return { ok: true, simulated: true, results: results };
    }
    return NAV.waitForPage(2, ctx).then(function (detected) {
      if (detected.page !== 2) {
        this.emitState('ERROR', 'Halaman 2 tidak terdeteksi setelah navigasi.');
        return { ok: false, reason: 'Halaman 2 tidak terdeteksi setelah navigasi.', results: results };
      }
      return { ok: true, results: results };
    }.bind(this));
  };

  PageController.prototype.processPage2 = function (profile, ctx) {
    var self = this;
    this.emitState('PAGE_2_PROCESSING', 'Mengisi pengecekan UPS');
    this.navLocked = false;
    ctx.navLocked = false;
    ctx.used = [];
    this.log('info', 'Mengisi tanggal, healthy check, checklist, dan suhu dari profil.');

    function waitForFields(attempt) {
      if (page2Ready(ctx) || attempt >= 12) return Promise.resolve();
      return new Promise(function (resolve) { setTimeout(resolve, 400); }).then(function () {
        return waitForFields(attempt + 1);
      });
    }

    return waitForFields(0).then(function () {
      var results = F.fillPage2Auto(profile, ctx);
      var allFound = results.every(function (item) { return item.found; });
      if (!allFound) {
        self.emitState('ERROR', 'Ada field Page 2 yang tidak dikenali.');
        return { ok: false, reason: 'Ada field Page 2 yang tidak dikenali.', results: results };
      }
      var pickerResult = results.filter(function (item) {
        return item.picker && !item.dryRun && !ctx.dryRun;
      })[0];
      var pickerPromise = pickerResult && NS.DatePicker
        ? NS.DatePicker.setDate(pickerResult.pickerDescriptor, profile.lastCheckDate, ctx)
          .then(function (ok) {
            if (ok) {
              pickerResult.verified = true;
              self.log('info', 'Tanggal dipilih dari kalender.');
            } else {
              self.log('warn', 'Kalender tanggal gagal dipilih; mencoba pengisian teks.');
            }
          })
        : Promise.resolve();

      return pickerPromise.then(function () {
        var allVerified = results.every(function (item) { return item.verified || item.dryRun; });
        var dateResult = results.filter(function (item) { return item.field === 'lastCheckDate'; })[0];
        if (!dateResult || !dateResult.verified) {
          if (forceDate(profile, ctx)) {
            self.log('info', 'Tanggal terisi via pencocokan placeholder.');
            allVerified = results.every(function (item) {
              return item.verified || item.dryRun || item.field === 'lastCheckDate';
            });
          }
        }
        self.emitState('PAGE_2_VALIDATING', 'Memverifikasi Page 2');
        if (!allVerified) {
          self.emitState('ERROR', 'Verifikasi nilai Page 2 gagal.');
          return { ok: false, reason: 'Verifikasi nilai Page 2 gagal.', results: results };
        }
        var manual = C.validateManual(ctx);
        var dateReport = DG.checkDate(ctx);
        var missing = manual.missing.slice();
        if (!dateReport.filled) missing.push('Tanggal pengecekan');
        if (missing.length) {
          self.emitState('ERROR', 'Data Page 2 belum lengkap.');
          return { ok: false, reason: 'Data Page 2 belum lengkap.', missing: missing, results: results };
        }
        self.log('info', 'Page 2 valid. Melanjutkan ke Page 3.');
        R.flash(self.doc.body, 0);
        var navigation = NAV.clickNext(ctx);
        if (!navigation.clicked && !navigation.simulated) {
          self.emitState('ERROR', navigation.reason);
          return { ok: false, reason: navigation.reason, results: results };
        }
        if (navigation.simulated) return { ok: true, simulated: true, results: results };
        return NAV.waitForPage(3, ctx).then(function (detected) {
          if (detected.page !== 3) {
            self.emitState('ERROR', 'Page 3 tidak terdeteksi setelah navigasi.');
            return { ok: false, reason: 'Page 3 tidak terdeteksi setelah navigasi.', results: results };
          }
          self.currentPage = 3;
          self.enterManualReview();
          return { ok: true, results: results, manualReview: true };
        });
      });
    });
  };

  PageController.prototype.start = function (profile) {
    var self = this;
    if (this.busy) return Promise.resolve({ ok: false, reason: 'Automation sudah berjalan.' });
    if (!D.isFormsHost(this.doc)) {
      this.emitState('ERROR', 'Halaman bukan Microsoft Forms.');
      return Promise.resolve({ ok: false, reason: 'Halaman bukan Microsoft Forms.' });
    }
    this.busy = true;
    var validation = V.validateProfile(profile);
    if (!validation.valid) {
      this.busy = false;
      this.emitState('ERROR', 'Profil cabang belum lengkap.');
      return Promise.resolve({ ok: false, reason: 'Profil cabang belum lengkap.', errors: validation.errors });
    }
    this.emitState('PROFILE_LOADING', 'Profil cabang dimuat');
    this.log('info', 'Profil cabang dimuat.');
    this.log('info', this.dryRun
      ? 'DRY-RUN aktif: field hanya dikenali, tidak ditulis.'
      : 'Mode isi aktif: field akan ditulis ke formulir.');
    var ctx = this.syncContext();
    ctx.used = [];
    ctx.navLocked = false;
    this.navLocked = false;
    this.currentPage = D.detectPage(this.doc).page;
    if (!this.currentPage) {
      this.busy = false;
      this.emitState('ERROR', 'Halaman formulir tidak dikenali.');
      return Promise.resolve({ ok: false, reason: 'Halaman formulir tidak dikenali.' });
    }

    var work;
    if (this.currentPage === 1) work = this.processPage1(validation.value, ctx);
    else if (this.currentPage === 2) work = this.processPage2(validation.value, ctx);
    else if (this.currentPage === 3) {
      this.enterManualReview();
      work = Promise.resolve({ ok: true, manualReview: true });
    } else work = Promise.resolve({ ok: false, reason: 'State halaman tidak dikenali.' });

    return Promise.resolve(work).then(function (result) {
      if (result.ok && result.manualReview) return result;
      if (result.ok && self.currentPage === 1 && !result.simulated) {
        return NAV.waitForPage(2, ctx, 10000).then(function (detected) {
          if (detected.page !== 2) {
            return { ok: false, reason: 'Page 2 tidak terdeteksi setelah navigasi.' };
          }
          self.currentPage = 2;
          ctx.used = [];
          ctx.navLocked = false;
          self.navLocked = false;
          return self.processPage2(validation.value, ctx);
        });
      }
      return result;
    }).catch(function (error) {
      self.emitState('ERROR', 'Kesalahan saat memproses halaman.');
      return { ok: false, reason: 'Kesalahan saat memproses halaman.' };
    }).then(function (result) {
      self.busy = false;
      send('UPS_RESULT', { action: 'START', data: result });
      return result;
    });
  };

  PageController.prototype.continueToPage3 = function () {
    var self = this;
    if (this.busy) return Promise.resolve({ ok: false, reason: 'Automation masih berjalan.' });
    if (this.navLocked) return Promise.resolve({ ok: false, reason: 'Navigasi sedang terkunci.' });
    var page = D.detectPage(this.doc).page;
    this.currentPage = page;
    if (page !== 2) {
      this.emitState('ERROR', 'Tombol Continue hanya tersedia di Page 2.');
      return Promise.resolve({ ok: false, reason: 'Harus berada di Page 2.' });
    }
    this.busy = true;
    var ctx = this.syncContext();
    ctx.used = [];
    var dateReport = DG.checkDate(ctx);
    var manual = C.validateManual(ctx);
    var missing = manual.missing.slice();
    if (!dateReport.filled) missing.push('Tanggal pengecekan');
    if (missing.length) {
      this.busy = false;
      this.emitState('PAGE_2_WAITING_MANUAL', 'Data manual belum lengkap');
      this.log('warn', 'Lanjut ke Page 3 dibatalkan. Data belum lengkap.');
      var blocked = { ok: false, reason: 'Data belum lengkap.', missing: missing, report: manual.report };
      send('UPS_RESULT', { action: 'CONTINUE', data: blocked });
      return Promise.resolve(blocked);
    }

    this.emitState('PAGE_2_VALIDATING', 'Validasi manual berhasil');
    this.log('info', 'Validasi Page 2 berhasil. Melanjutkan ke Page 3.');
    var navigation = NAV.clickNext(ctx);
    if (!navigation.clicked && !navigation.simulated) {
      this.busy = false;
      this.emitState('ERROR', navigation.reason);
      return Promise.resolve({ ok: false, reason: navigation.reason });
    }
    if (navigation.simulated) {
      this.busy = false;
      return Promise.resolve({ ok: true, simulated: true });
    }
    return NAV.waitForPage(3, ctx).then(function (detected) {
      if (detected.page !== 3) {
        this.emitState('ERROR', 'Page 3 tidak terdeteksi setelah navigasi.');
        return { ok: false, reason: 'Page 3 tidak terdeteksi setelah navigasi.' };
      }
      this.enterManualReview();
      return { ok: true };
    }.bind(this)).catch(function () {
      this.emitState('ERROR', 'Gagal mendeteksi Page 3.');
      return { ok: false, reason: 'Gagal mendeteksi Page 3.' };
    }.bind(this)).then(function (result) {
      this.busy = false;
      send('UPS_RESULT', { action: 'CONTINUE', data: result });
      return result;
    }.bind(this));
  };

  PageController.prototype.setPaused = function (paused) {
    this.navLocked = paused;
    this.log('info', paused ? 'Automation dijeda.' : 'Automation dilanjutkan.');
  };

  PageController.prototype.stop = function () {
    this.navLocked = true;
    this.busy = false;
    this.log('info', 'Automation dihentikan.');
  };

  NS.PageController = PageController;
})(typeof globalThis !== 'undefined' ? globalThis : this);
