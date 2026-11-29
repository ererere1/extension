(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var V = NS.Validators;
  var R = NS.Recognizer;
  var F = NS.ServerRoomFiller;
  var Q = NS.QuestionScanner;
  var D = NS.ServerRoomDetector;
  var NAV = NS.Navigation;

  var MAX_PAGES = 25;
  var FINAL_MESSAGE = 'Automation selesai. Semua halaman telah diproses. Silakan periksa kembali jawaban sebelum menekan tombol Kirim secara manual.';

  function questionTemplateId(labelText) {
    var match = String(labelText || '').match(/^\s*(\d+)[\.\)]/);
    return match ? 'q' + match[1] : '';
  }

  function cleanQuestionText(labelText) {
    return V.normalizeText(String(labelText || '')
      .replace(/^\s*\d+\s*[\.\)]\s*/, '')
      .replace(/\b(pertanyaan ini wajib|this question is required|wajib diisi|required)\b/gi, '')
      .replace(/\*/g, ''));
  }

  function send(type, payload) {
    if (!root.chrome || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: type, payload: payload || {} });
    } catch (error) {
      return;
    }
  }

  function ServerRoomController() {
    this.doc = typeof document !== 'undefined' ? document : null;
    this.form = 'serverroom';
    this.busy = false;
    this.paused = false;
    this.stopped = false;
    this.navLocked = false;
    this.dryRun = true;
    this.profile = null;
    this.template = null;
    this.templateAnswers = { ids: {}, labels: {} };
    this.current = { page: 0, total: 0, kind: 'unknown' };
    this.ctx = null;
    this.observer = null;
    this.debounce = null;
    this.autoCount = 0;
    this.manualCount = 0;
    this.manualPending = 0;
    this.waitingManual = false;
    this.finished = false;
    this.lastResult = null;
    this.manualWatch = null;
    this.manualGuard = 0;
    this.manualFinish = false;
  }

  ServerRoomController.prototype.log = function (level, message) {
    NS.Logger.log(level, message, 'serverroom');
  };

  ServerRoomController.prototype.makeContext = function () {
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

  ServerRoomController.prototype.syncContext = function () {
    if (this.ctx) {
      this.ctx.dryRun = this.dryRun;
      return this.ctx;
    }
    this.ctx = this.makeContext();
    return this.ctx;
  };

  ServerRoomController.prototype.emitState = function (state, detail) {
    send('UPS_STATE', {
      form: this.form,
      state: state,
      page: this.current.page,
      total: this.current.total,
      connected: true,
      busy: this.busy,
      detail: detail || ''
    });
  };

  ServerRoomController.prototype.result = function (action, data) {
    this.lastResult = data;
    send('UPS_RESULT', { form: this.form, action: action, data: data });
    return data;
  };

  ServerRoomController.prototype.init = function (dryRun) {
    var self = this;
    this.dryRun = dryRun !== false;
    NS.Logger.setMode('relay');
    if (!this.doc || !NS.Forms.detectFormKey(this.doc.location && this.doc.location.href)) return;
    this.observer = new root.MutationObserver(function () {
      if (self.debounce) clearTimeout(self.debounce);
      self.debounce = setTimeout(function () { self.onDomChange(); }, 250);
    });
    this.observer.observe(this.doc.body, { childList: true, subtree: true, characterData: true });
    this.onDomChange();
  };

  ServerRoomController.prototype.onDomChange = function () {
    var detected = D.detect(this.doc);
    this.current = detected;
    send('UPS_PAGE_DETECTED', {
      form: this.form,
      page: detected.page,
      total: detected.total,
      kind: detected.kind
    });
  };

  ServerRoomController.prototype.scan = function () {
    var questions = Q.collect(this.doc, this.doc.body);
    var items = questions.map(function (question) {
      return Q.report(question);
    });
    var detected = D.detect(this.doc);
    var report = {
      page: detected.page,
      total: detected.total,
      kind: detected.kind,
      items: items
    };
    send('UPS_REPORT', { form: this.form, kind: 'scan', data: report });
    return report;
  };

  ServerRoomController.prototype.waitForChange = function (before, ctx, timeoutMs) {
    var timeout = timeoutMs || 10000;
    var start = Date.now();
    return new Promise(function (resolve) {
      var settled = false;
      var observer = null;
      var timer = null;
      function finish(changed) {
        if (settled) return;
        settled = true;
        if (observer) observer.disconnect();
        if (timer) clearInterval(timer);
        resolve(changed);
      }
      function check() {
        if (D.signature(ctx.doc) !== before) finish(true);
        else if (Date.now() - start >= timeout) finish(false);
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
  };

  ServerRoomController.prototype.clearManualWatch = function () {
    var watch = this.manualWatch;
    if (!watch) return;
    this.manualWatch = null;
    watch.stop();
  };

  ServerRoomController.prototype.resumeAfterManual = function (guard) {
    var self = this;
    if (this.busy || this.stopped || this.paused || this.finished) return;
    this.clearManualWatch();
    this.manualPending = 0;
    this.waitingManual = false;
    this.manualFinish = false;
    this.busy = true;
    this.emitState('SR_AUTO_FILLING', 'Jawaban manual lengkap. Melanjutkan otomatis.');
    this.log('info', 'Jawaban manual lengkap. Automation dilanjutkan otomatis.');
    var ctx = this.syncContext();
    ctx.used = [];
    ctx.navLocked = false;
    this.navLocked = false;
    return this.advance(ctx).then(function (navigation) {
      if (!navigation.ok) {
        self.busy = false;
        self.emitState('SR_ERROR', navigation.reason);
        return self.result('CONTINUE', navigation);
      }
      if (navigation.simulated) {
        self.busy = false;
        return self.result('CONTINUE', { ok: true, simulated: true, autoCount: self.autoCount, manualCount: self.manualCount });
      }
      return self.processCurrent(ctx, guard).then(function (result) {
        self.busy = false;
        return self.result('CONTINUE', result);
      });
    });
  };

  ServerRoomController.prototype.finishAfterManual = function () {
    if (this.busy || this.stopped || this.paused || this.finished) return;
    this.clearManualWatch();
    this.manualPending = 0;
    this.waitingManual = false;
    this.manualFinish = false;
    this.emitState('SR_AUTO_FILLING', 'Jawaban manual lengkap. Pemeriksaan akhir disiapkan.');
    this.log('info', 'Jawaban manual lengkap. Halaman akhir disiapkan otomatis.');
    return Promise.resolve(this.enterFinalManual());
  };

  ServerRoomController.prototype.watchManualAnswers = function (ctx, guard) {
    var self = this;
    this.clearManualWatch();
    this.manualGuard = guard;
    var timer = null;
    var observer = null;
    var stopped = false;

    function stop() {
      if (stopped) return;
      stopped = true;
      if (timer) clearTimeout(timer);
      if (observer) observer.disconnect();
      if (self.doc && self.doc.removeEventListener) {
        self.doc.removeEventListener('input', schedule, true);
        self.doc.removeEventListener('change', schedule, true);
        self.doc.removeEventListener('click', schedule, true);
      }
      self.manualWatch = null;
    }
    function schedule() {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, 650);
    }
    function check() {
      if (stopped) return;
      if (self.stopped || self.paused || self.busy || self.finished || self.navLocked) {
        stop();
        return;
      }
      if (self.validateManual().length) {
        timer = setTimeout(check, 350);
        return;
      }
      if (self.manualFinish) self.finishAfterManual();
      else self.resumeAfterManual(guard);
    }

    this.manualWatch = { stop: stop };
    if (this.doc && this.doc.addEventListener) {
      this.doc.addEventListener('input', schedule, true);
      this.doc.addEventListener('change', schedule, true);
      this.doc.addEventListener('click', schedule, true);
    }
    try {
      observer = new root.MutationObserver(schedule);
      observer.observe(this.doc.body, { childList: true, subtree: true, characterData: true, attributes: true });
    } catch (error) {
      observer = null;
    }
    schedule();
  };

  ServerRoomController.prototype.advance = function (ctx) {
    var self = this;
    if (ctx.navLocked || this.navLocked) {
      return Promise.resolve({ ok: false, reason: 'Navigasi sedang terkunci.' });
    }
    var before = D.signature(this.doc);
    var navigation = NAV.clickNext(ctx);
    if (!navigation.clicked && !navigation.simulated) {
      this.emitState('SR_ERROR', navigation.reason);
      return Promise.resolve({ ok: false, reason: navigation.reason });
    }
    if (navigation.simulated) return Promise.resolve({ ok: true, simulated: true });
    this.navLocked = true;
    ctx.navLocked = true;
    return this.waitForChange(before, ctx).then(function (changed) {
      self.navLocked = false;
      ctx.navLocked = false;
      if (!changed) return { ok: false, reason: 'Halaman berikutnya tidak terdeteksi.' };
      return { ok: true };
    });
  };

  ServerRoomController.prototype.enterFinalManual = function () {
    this.clearManualWatch();
    this.finished = true;
    this.waitingManual = false;
    this.manualFinish = false;
    this.busy = false;
    this.navLocked = true;
    this.emitState('SR_FINAL_MANUAL', FINAL_MESSAGE);
    this.log('info', 'Halaman terakhir tercapai. Submit tidak dilakukan.');
    send('UPS_NOTIFY', {
      form: this.form,
      title: 'Server Room 2026 - Manual Review',
      message: FINAL_MESSAGE
    });
    return this.result('START', {
      ok: true,
      final: true,
      autoCount: this.autoCount,
      manualCount: this.manualCount,
      manualPending: this.manualPending,
      page: this.current.page,
      total: this.current.total
    });
  };

  ServerRoomController.prototype.waitForReady = function (ctx, kind) {
    function ready() {
      if (kind === 'final') return true;
      if (kind === 'identity') {
        return F.detectIdentity(ctx).some(function (item) { return item.found; });
      }
      return Q.collect(ctx.doc, ctx.doc.body).length > 0;
    }
    function poll(attempt) {
      if (ready() || attempt >= 12) return Promise.resolve(ready());
      return new Promise(function (resolve) { setTimeout(resolve, 400); }).then(function () {
        return poll(attempt + 1);
      });
    }
    return poll(0);
  };

  ServerRoomController.prototype.processCurrent = function (ctx, guard) {
    var self = this;
    if (this.stopped) {
      return Promise.resolve(this.result('START', { ok: true, stopped: true, autoCount: this.autoCount, manualCount: this.manualCount }));
    }
    if (this.paused) {
      this.emitState('SR_PAUSED', 'Automation dijeda.');
      return Promise.resolve(this.result('START', { ok: true, paused: true, autoCount: this.autoCount, manualCount: this.manualCount }));
    }
    if (guard > MAX_PAGES) {
      var limit = { ok: false, reason: 'Batas halaman tercapai. Periksa navigasi formulir.' };
      this.emitState('SR_ERROR', limit.reason);
      return Promise.resolve(this.result('START', limit));
    }

    var detected = D.detect(this.doc);
    if (detected.kind === 'unknown') {
      var unknown = { ok: false, reason: 'Halaman tidak dikenali. Segarkan tab atau gunakan Scan & Report.' };
      this.emitState('SR_ERROR', unknown.reason);
      return Promise.resolve(this.result('START', unknown));
    }
    var selfReady = this;
    return this.waitForReady(ctx, detected.kind).then(function (ready) {
      if (!ready) {
        var notReady = { ok: false, reason: 'Pertanyaan pada halaman belum termuat.' };
        selfReady.emitState('SR_ERROR', notReady.reason);
        return selfReady.result('START', notReady);
      }
      return selfReady.processReady(ctx, guard, detected);
    });
  };

  ServerRoomController.prototype.buildTemplateAnswers = function () {
    var map = { ids: {}, labels: {}, indices: {}, labelIndices: {} };
    if (this.template && this.template.pages) {
      this.template.pages.forEach(function (page) {
        (page.questions || []).forEach(function (question) {
          var answer = question.answer || '';
          var index = Number(question.answerIndex);
          if (!Number.isInteger(index)) index = (question.options || []).indexOf(answer);
          if (question.id) {
            map.ids[question.id] = answer;
            map.indices[question.id] = index;
          }
          if (question.label) {
            var key = cleanQuestionText(question.label);
            map.labels[key] = answer;
            map.labelIndices[key] = index;
          }
        });
      });
    }
    this.templateAnswers = map;
  };

  ServerRoomController.prototype.templateAnswer = function (question) {
    var map = this.templateAnswers;
    var id = questionTemplateId(question.labelText);
    if (id && Object.prototype.hasOwnProperty.call(map.ids, id)) return map.ids[id];
    var label = cleanQuestionText(question.labelText);
    if (!label) return '';
    if (Object.prototype.hasOwnProperty.call(map.labels, label)) return map.labels[label];
    var keys = Object.keys(map.labels);
    for (var index = 0; index < keys.length; index += 1) {
      if (map.labels[keys[index]] && (keys[index].indexOf(label) !== -1 || label.indexOf(keys[index]) !== -1)) {
        return map.labels[keys[index]];
      }
    }
    return '';
  };

  ServerRoomController.prototype.templateAnswerIndex = function (question) {
    var map = this.templateAnswers;
    var id = questionTemplateId(question.labelText);
    if (id && Object.prototype.hasOwnProperty.call(map.indices, id)) return map.indices[id];
    var label = cleanQuestionText(question.labelText);
    if (!label) return -1;
    if (Object.prototype.hasOwnProperty.call(map.labelIndices, label)) return map.labelIndices[label];
    var keys = Object.keys(map.labelIndices);
    for (var index = 0; index < keys.length; index += 1) {
      if (map.labels[keys[index]] && (keys[index].indexOf(label) !== -1 || label.indexOf(keys[index]) !== -1)) {
        return map.labelIndices[keys[index]];
      }
    }
    return -1;
  };

  ServerRoomController.prototype.autoFillQuestions = function () {
    var self = this;
    var questions = Q.collect(this.doc, this.doc.body);
    var manual = [];
    questions.forEach(function (question) {
      var finding = Q.classify(question);
      var templateAnswer = self.templateAnswer(question);
      var templateIndex = self.templateAnswerIndex(question);
      if (templateAnswer && finding.group && finding.originalGroup) {
        var alreadyCorrect = R.verifySelectedOption(finding.originalGroup, templateAnswer).selected;
        if (finding.answered && alreadyCorrect) {
          self.log('info', 'Sesuai template: ' + question.labelText + ' → ' + templateAnswer);
          self.autoCount += 1;
          return;
        }
        var templateSelected = R.selectOption(finding.originalGroup, templateAnswer, self.doc);
        var selectedCorrectly = templateSelected && R.verifySelectedOption(finding.originalGroup, templateAnswer).selected;
        if (!templateSelected && templateIndex >= 0) {
          templateSelected = R.selectOptionByIndex(finding.originalGroup, templateIndex, self.doc);
          selectedCorrectly = templateSelected && R.verifySelectedOptionByIndex(finding.originalGroup, templateIndex);
        }
        if (selectedCorrectly) {
          self.log('info', (finding.answered ? 'Ditimpa sesuai template: ' : 'Diisi sesuai template: ') +
            question.labelText + ' → ' + templateAnswer);
          self.autoCount += 1;
          return;
        }
        self.log('warn', 'Jawaban template gagal dipilih: ' + question.labelText + ' → ' + templateAnswer);
      }
      if (finding.answered) return;
      if (finding.kind === 'auto' && !this.template) {
        var selected = R.selectOption(finding.group, finding.answer, self.doc);
        if (selected) self.autoCount += 1;
        else self.log('warn', 'Jawaban Ya gagal dipilih: ' + question.labelText);
        return;
      }
      manual.push({ question: question, finding: finding });
    });
    var manualPending = manual.filter(function (item) {
      return !Q.isAnswered(item.question);
    }).length;
    this.manualCount += manual.length;
    this.manualPending = manualPending;
    this.log('info', 'Halaman diproses: ' + this.autoCount + ' otomatis, ' + manual.length +
      ' manual, ' + manualPending + ' belum dijawab.');
    return { manual: manual, manualPending: manualPending };
  };

  ServerRoomController.prototype.processReady = function (ctx, guard, detected) {
    var self = this;
    this.clearManualWatch();
    this.current = detected;
    ctx.used = [];
    ctx.navLocked = false;
    this.navLocked = false;
    this.waitingManual = false;
    this.manualPending = 0;

    if (detected.kind === 'identity') {
      this.emitState('SR_IDENTITY_PROCESSING', 'Mengisi identitas cabang');
      var identity = F.fillIdentity(this.profile, ctx);
      var allFound = identity.every(function (item) { return item.found; });
      var allVerified = identity.every(function (item) { return item.verified || item.dryRun; });
      if (!allFound || !allVerified) {
        var identityError = {
          ok: false,
          reason: allFound ? 'Verifikasi identitas gagal.' : 'Ada field identitas yang tidak dikenali.',
          results: identity
        };
        this.emitState('SR_ERROR', identityError.reason);
        return Promise.resolve(this.result('START', identityError));
      }
      this.log('info', 'Identitas cabang terverifikasi.');
      this.autoFillQuestions();
      return this.advance(ctx).then(function (navigation) {
        if (!navigation.ok) return self.result('START', navigation);
        if (navigation.simulated) {
          return self.result('START', { ok: true, simulated: true, autoCount: self.autoCount, manualCount: self.manualCount });
        }
        return self.processCurrent(ctx, guard + 1);
      });
    }

    this.emitState('SR_AUTO_FILLING', 'Mengisi jawaban otomatis');
    var filled = this.autoFillQuestions();
    var manual = filled.manual;
    var manualPending = filled.manualPending;

    var isFinal = detected.kind === 'final';
    if (!isFinal) this.manualFinish = false;
    if (this.template && manualPending) {
      this.log('warn', manualPending + ' pertanyaan tanpa jawaban template. Tetap melanjutkan halaman.');
      manualPending = 0;
      this.manualPending = 0;
    }
    if (manualPending) {
      this.waitingManual = true;
      this.busy = false;
      this.manualGuard = guard;
      this.manualFinish = isFinal;
      var detail = manualPending + ' pertanyaan manual belum dijawab. Pilih jawaban Anda; ' +
        (isFinal ? 'pemeriksaan akan selesai sendiri.' : 'automation akan melanjutkan sendiri.');
      this.emitState('SR_WAITING_MANUAL', detail);
      send('UPS_NOTIFY', {
        form: this.form,
        title: isFinal ? 'Server Room 2026 - Manual Review' : 'Server Room 2026 - Manual Check',
        message: detail
      });
      this.watchManualAnswers(ctx, guard);
      return Promise.resolve(this.result('START', {
        ok: true,
        waitingManual: true,
        autoResume: true,
        final: isFinal,
        autoCount: this.autoCount,
        manualCount: this.manualCount,
        manualPending: this.manualPending,
        page: this.current.page,
        total: this.current.total,
        questions: manual.map(function (item) { return Q.report(item.question, item.finding); })
      }));
    }
    if (isFinal) return Promise.resolve(this.enterFinalManual());
    if (manual.length) this.log('info', 'Jawaban manual sudah lengkap. Melanjutkan otomatis.');

    return this.advance(ctx).then(function (navigation) {
      if (!navigation.ok) return self.result('START', navigation);
      if (navigation.simulated) {
        return self.result('START', { ok: true, simulated: true, autoCount: self.autoCount, manualCount: self.manualCount });
      }
      return self.processCurrent(ctx, guard + 1);
    });
  };

  ServerRoomController.prototype.validateManual = function () {
    var self = this;
    var questions = Q.collect(this.doc, this.doc.body);
    var missing = [];
    questions.forEach(function (question) {
      var finding = Q.classify(question);
      if (finding.kind !== 'manual') return;
      if (self.templateAnswer(question)) return;
      if (!Q.isAnswered(question)) missing.push(question.labelText);
    });
    return missing;
  };

  ServerRoomController.prototype.start = function (profile, template) {
    var self = this;
    if (this.busy) return Promise.resolve({ ok: false, reason: 'Automation sudah berjalan.' });
    if (this.finished) return Promise.resolve({ ok: false, reason: 'Automation selesai. Submit tetap manual.' });
    var validation = V.validateServerRoomProfile(profile);
    if (!validation.valid) {
      this.emitState('SR_ERROR', 'Profil Server Room belum lengkap.');
      return Promise.resolve({ ok: false, reason: 'Profil Server Room belum lengkap.', errors: validation.errors });
    }
    this.template = template && NS.ServerRoomTemplate
      ? NS.ServerRoomTemplate.normalize(template)
      : (template || null);
    this.buildTemplateAnswers();
    var effectiveProfile = Object.assign({}, validation.value);
    if (this.template && this.template.profile) {
      Object.keys(this.template.profile).forEach(function (field) {
        if (self.template.profile[field]) effectiveProfile[field] = self.template.profile[field];
      });
      var templateValidation = V.validateServerRoomProfile(effectiveProfile);
      if (!templateValidation.valid) {
        this.emitState('SR_ERROR', 'Profil pada template belum lengkap.');
        return Promise.resolve({
          ok: false,
          reason: 'Profil pada template belum lengkap.',
          errors: templateValidation.errors
        });
      }
      effectiveProfile = templateValidation.value;
    }
    this.clearManualWatch();
    this.profile = effectiveProfile;
    this.stopped = false;
    this.paused = false;
    this.busy = true;
    this.autoCount = 0;
    this.manualCount = 0;
    this.manualPending = 0;
    this.waitingManual = false;
    this.manualGuard = 0;
    this.manualFinish = false;
    this.current = D.detect(this.doc);
    this.log('info', (this.template ? 'Template ' + this.template.branchCode + ' dipakai. ' : '') +
      (this.dryRun
        ? 'DRY-RUN aktif: field hanya dikenali.'
        : 'Mode isi aktif: identitas dan jawaban template akan ditulis.'));
    var ctx = this.syncContext();
    ctx.used = [];
    return this.processCurrent(ctx, 0).then(function (result) {
      self.busy = false;
      if (!result || !result.ok) self.emitState('SR_ERROR', (result && result.reason) || 'Automation gagal.');
      return result;
    });
  };

  ServerRoomController.prototype.continueAutomation = function () {
    var self = this;
    if (this.busy) return Promise.resolve({ ok: false, reason: 'Automation masih berjalan.' });
    if (!this.profile) return Promise.resolve({ ok: false, reason: 'Mulai automation terlebih dahulu.' });
    if (this.finished) return Promise.resolve({ ok: false, reason: 'Automation sudah selesai.' });
    this.clearManualWatch();
    var missing = this.validateManual();
    if (missing.length) {
      this.manualPending = missing.length;
      this.emitState('SR_WAITING_MANUAL', missing.length + ' pertanyaan manual belum dijawab.');
      this.waitingManual = true;
      this.watchManualAnswers(this.syncContext(), this.manualGuard || 0);
      return Promise.resolve(this.result('CONTINUE', {
        ok: false,
        reason: 'Masih ada pertanyaan manual yang belum dijawab.',
        missing: missing,
        autoCount: this.autoCount,
        manualCount: this.manualCount,
        manualPending: this.manualPending
      }));
    }
    if (this.manualFinish) return Promise.resolve(this.finishAfterManual());
    this.manualFinish = false;
    this.busy = true;
    this.waitingManual = false;
    var ctx = this.syncContext();
    ctx.used = [];
    ctx.navLocked = false;
    this.navLocked = false;
    return this.advance(ctx).then(function (navigation) {
      if (!navigation.ok) {
        self.busy = false;
        return self.result('CONTINUE', navigation);
      }
      if (navigation.simulated) {
        self.busy = false;
        return self.result('CONTINUE', {
          ok: true,
          simulated: true,
          autoCount: self.autoCount,
          manualCount: self.manualCount
        });
      }
      return self.processCurrent(ctx, 0).then(function (result) {
        self.busy = false;
        return self.result('CONTINUE', result);
      });
    });
  };

  ServerRoomController.prototype.setPaused = function (paused) {
    this.paused = !!paused;
    if (paused) {
      this.clearManualWatch();
      this.emitState('SR_PAUSED', 'Automation dijeda.');
    } else if (this.waitingManual) {
      this.emitState('SR_WAITING_MANUAL', 'Menunggu input manual.');
      this.watchManualAnswers(this.syncContext(), this.manualGuard || 0);
    } else if (!this.finished) {
      this.emitState('SR_AUTO_FILLING', 'Automation dilanjutkan.');
    }
    this.log('info', paused ? 'Automation dijeda.' : 'Automation dilanjutkan.');
  };

  ServerRoomController.prototype.stop = function () {
    this.clearManualWatch();
    this.stopped = true;
    this.paused = false;
    this.busy = false;
    this.manualGuard = 0;
    this.manualFinish = false;
    this.navLocked = true;
    this.emitState('SR_STOPPED', 'Automation dihentikan.');
    this.log('info', 'Automation dihentikan.');
  };

  NS.ServerRoomController = ServerRoomController;
})(typeof globalThis !== 'undefined' ? globalThis : this);
