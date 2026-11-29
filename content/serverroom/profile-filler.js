(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var FIELD_KEYWORDS = {
    area: ['area', 'area cabang', 'wilayah cabang', 'wilayah', V.SR_LABELS.area],
    branchName: ['nama cabang', 'nama toko', 'branch name', V.SR_LABELS.branchName],
    branchCode: ['kode cabang', 'kode toko', 'branch code', V.SR_LABELS.branchCode],
    tier: ['cabang tier', 'tingkatan cabang', 'tier', V.SR_LABELS.tier]
  };

  var FIELDS = ['area', 'branchName', 'branchCode', 'tier'];

  function labelFor(field) {
    return V.SR_LABELS[field] || field;
  }

  function applyField(field, value, ctx) {
    var keywords = FIELD_KEYWORDS[field] || [field];
    var question = R.findQuestionByLabel(keywords, ctx.doc, ctx.scope) ||
      R.findControlByKeywords(keywords, ctx.doc, ctx.scope);
    if (!question) {
      ctx.log('warn', 'Field identitas tidak dikenali: ' + labelFor(field));
      return { field: field, found: false, verified: false, applied: false };
    }
    if (ctx.used.indexOf(question.element) !== -1) {
      ctx.log('warn', 'Field identitas bertabrakan: ' + labelFor(field));
      return { field: field, found: true, verified: false, applied: false, ambiguous: true };
    }
    ctx.used.push(question.element);
    if (!V.isFilled(value)) {
      ctx.log('warn', 'Profil identitas kosong: ' + labelFor(field));
      return { field: field, found: true, verified: false, applied: false, missingProfile: true };
    }
    if (ctx.dryRun) {
      ctx.log('info', '[DRY RUN] Identitas dikenali: ' + labelFor(field));
      R.flash(question.element, ctx.flashDelay || 0);
      return { field: field, found: true, verified: false, applied: false, dryRun: true };
    }

    var control = R.findTextControl(question);
    var group = control ? null : R.identifyRadioGroup(question);
    if (!control && !(group && group.options.length)) {
      if (R.selectByText(question, value, ctx.doc)) {
        ctx.log('info', 'Opsi identitas dipilih dari teks: ' + labelFor(field));
        return { field: field, found: true, verified: true, applied: true, byText: true };
      }
      ctx.log('warn', 'Kontrol identitas tidak ditemukan: ' + labelFor(field));
      return { field: field, found: true, verified: false, applied: false, noControl: true };
    }

    var changed = false;
    var verified = false;
    if (control) {
      var current = R.readValue(control);
      if (V.isFilled(current) && V.normalizeText(current) === V.normalizeText(value)) {
        ctx.log('info', 'Nilai identitas sudah sesuai: ' + labelFor(field));
        return { field: field, found: true, verified: true, applied: false, already: true };
      }
      if (V.isFilled(current)) {
        ctx.log('info', 'Nilai identitas ditimpa dari template: ' + labelFor(field));
      }
      changed = R.setValue(control, value);
      verified = changed && R.verifyValue(control, value);
    } else {
      var existing = group.options.filter(function (option) { return !!option.checked; });
      var desired = R.findOptionByLabel(group, value);
      if (existing.length && desired && !desired.checked) {
        ctx.log('info', 'Pilihan identitas ditimpa dari template: ' + labelFor(field));
      }
      if (desired && desired.checked) {
        ctx.log('info', 'Pilihan identitas sudah sesuai: ' + labelFor(field));
        return { field: field, found: true, verified: true, applied: false, already: true };
      }
      changed = R.selectOption(group, value, ctx.doc);
      verified = changed && R.verifySelectedOption(group, value).selected;
      if (!verified && R.selectByText(question, value, ctx.doc)) {
        ctx.log('info', 'Opsi identitas dipilih dari teks: ' + labelFor(field));
        verified = true;
      }
    }
    if (verified) R.flash(question.element, ctx.flashDelay || 0);
    ctx.log(verified ? 'info' : 'error', (verified ? 'Identitas terisi: ' : 'Verifikasi gagal: ') + labelFor(field));
    return { field: field, found: true, applied: changed, verified: verified };
  }

  function fillIdentity(profile, ctx) {
    return FIELDS.map(function (field, index) {
      ctx.flashDelay = index * 140;
      return applyField(field, profile[field], ctx);
    });
  }

  function detectIdentity(ctx) {
    return FIELDS.map(function (field) {
      var question = R.findQuestionByLabel(FIELD_KEYWORDS[field], ctx.doc, ctx.scope);
      return {
        field: field,
        found: !!question,
        label: question ? question.labelText : ''
      };
    });
  }

  NS.ServerRoomFiller = {
    FIELD_KEYWORDS: FIELD_KEYWORDS,
    FIELDS: FIELDS,
    fillIdentity: fillIdentity,
    applyField: applyField,
    detectIdentity: detectIdentity
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
