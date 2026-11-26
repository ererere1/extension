(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var FIELD_KEYWORDS = {
    tagId: ['tag id', 'tag id / serial number ups', 'serial number ups', 'nomor seri ups', 'brand / kode cabang'],
    branchName: ['nama cabang', 'nama toko', 'branch name'],
    branchCode: ['kode cabang', 'kode toko', 'branch code'],
    location: ['lokasi ups', 'lokasi penempatan ups', 'lokasi'],
    tier: ['cabang tier', 'tingkatan cabang', 'tier'],
    lastCheckDate: ['terakhir pengecekan ups', 'tanggal terakhir pengecekan ups', 'tanggal pengecekan ups', 'terakhir pengecekan', 'tanggal pengecekan', 'last check ups', 'm/d/yyyy', 'mm/dd/yyyy', 'date'],
    healthyCheck: ['hasil healthy check', 'healthy check', 'hasil pemeriksaan ups'],
    panelCheck: ['kondisi panel ups', 'panel ups dan indikator', 'indikator ups', 'keadaan normal'],
    fanCheck: ['kondisi fan ups', 'fan ups berputar', 'kondisi kipas ups', 'fan ups normal'],
    temperature: ['suhu ruangan server', 'suhu ruang server', 'kondisi suhu ruangan server', 'kondisi suhu', 'suhu server', 'pengukuran suhu', 'suhu ruangan', 'suhu']
  };

  function applyField(field, profileValue, ctx) {
    var value = profileValue;
    var writeValue = value;
    var keywords = FIELD_KEYWORDS[field] || [field];
    var question = R.findQuestionByLabel(keywords, ctx.doc, ctx.scope) ||
      R.findControlByKeywords(keywords, ctx.doc, ctx.scope);
    if (!question) {
      ctx.log('warn', 'Field tidak dikenali: ' + V.LABELS[field]);
      return { field: field, found: false, verified: false, applied: false };
    }
    if (ctx.used.indexOf(question.element) !== -1) {
      ctx.log('warn', 'Field bertabrakan dengan field lain: ' + V.LABELS[field]);
      return { field: field, found: true, verified: false, applied: false, ambiguous: true };
    }
    ctx.used.push(question.element);
    if (field === 'lastCheckDate' && NS.DatePicker) {
      var picker = NS.DatePicker.detect(question, ctx.doc, true);
      if (picker) {
        if (ctx.dryRun) {
          ctx.log('info', '[DRY RUN] Kalender tanggal dikenali: ' + V.LABELS[field]);
          R.flash(question.element, ctx.flashDelay || 0);
          return { field: field, found: true, verified: false, applied: false, dryRun: true, picker: true };
        }
        return {
          field: field,
          found: true,
          verified: false,
          applied: false,
          picker: true,
          pickerDescriptor: picker
        };
      }
    }
    var control = R.findTextControl(question);
    if (!control && field === 'lastCheckDate') {
      R.selectByText(question, 'Please input date');
      control = R.findTextControl(question) ||
        R.findControlByKeywords(FIELD_KEYWORDS[field], ctx.doc, question.element);
      if (control) ctx.log('info', 'Kontrol tanggal ditemukan setelah membuka pertanyaan.');
    }
    var dateFormats = null;
    if (control && field === 'lastCheckDate') {
      var controlType = String(control.type || '').toLowerCase();
      dateFormats = controlType === 'date'
        ? [V.toInputDate(value), V.toDisplayDate(value)]
        : [V.toDisplayDate(value), V.toInputDate(value)];
      writeValue = dateFormats[0];
    }
    var group = control ? null : R.identifyRadioGroup(question);
    if (!control && !(group && (group.type === 'radio' || group.type === 'checkbox'))) {
      if (!ctx.dryRun && field === 'tier' && R.selectByText(question, value, ctx.doc)) {
        ctx.log('info', 'Opsi dipilih dari teks: ' + V.LABELS[field]);
        return { field: field, found: true, applied: true, verified: true, byText: true };
      }
      var detail = (question.controls || []).map(function (item) {
        var role = item.getAttribute && item.getAttribute('role');
        return String(item.tagName || '?').toLowerCase() +
          (item.type ? '[' + item.type + ']' : '') +
          (role ? '{' + role + '}' : '');
      }).join(', ');
      ctx.log('warn', 'Kontrol input tidak ditemukan untuk: ' + V.LABELS[field] +
        ' (label: ' + R.textOf(question.element) + '; kontrol: ' + (detail || 'tidak ada') + ')');
      return { field: field, found: true, verified: false, applied: false, noControl: true };
    }
    if (!V.isFilled(value)) {
      ctx.log('warn', 'Profil kosong untuk: ' + V.LABELS[field]);
      return { field: field, found: true, verified: false, applied: false, missingProfile: true };
    }
    if (ctx.dryRun) {
      ctx.log('info', '[DRY RUN] Field dikenali: ' + V.LABELS[field]);
      R.flash(question.element, ctx.flashDelay || 0);
      return { field: field, found: true, verified: false, applied: false, dryRun: true };
    }
    var changed = false;
    var verified = false;
    if (control) {
      var wasReadOnly = control.readOnly === true;
      if (wasReadOnly) {
        try { control.readOnly = false; } catch (error) { /* best effort */ }
      }
      var formats = dateFormats || [writeValue];
      for (var index = 0; index < formats.length && !verified; index += 1) {
        changed = R.setValue(control, formats[index]);
        verified = changed && R.verifyValue(control, formats[index]);
      }
      if (wasReadOnly) {
        try { control.readOnly = true; } catch (error) { /* best effort */ }
      }
    } else {
      changed = R.selectOption(group, value, ctx.doc);
      verified = changed;
    }
    if (verified) R.flash(question.element, ctx.flashDelay || 0);
    ctx.log(verified ? 'info' : 'error', (verified ? 'Field terisi: ' : 'Verifikasi gagal: ') + V.LABELS[field]);
    return { field: field, found: true, applied: changed, verified: verified };
  }

  function run(fields, profile, ctx) {
    return fields.map(function (field, index) {
      ctx.flashDelay = index * 140;
      return applyField(field, profile[field], ctx);
    });
  }

  function detectFields(fields, ctx) {
    return fields.map(function (field) {
      var question = R.findQuestionByLabel(FIELD_KEYWORDS[field] || [field], ctx.doc, ctx.scope);
      if (question && ctx.used.indexOf(question.element) === -1) ctx.used.push(question.element);
      var control = question ? R.findTextControl(question) : null;
      var group = question && !control ? R.identifyRadioGroup(question) : null;
      return {
        field: field,
        found: !!question,
        hasControl: !!control || !!(group && group.type === 'radio'),
        label: question ? question.labelText : ''
      };
    });
  }

  function fillPage1(profile, ctx) {
    return run(['tagId', 'branchName', 'branchCode', 'location', 'tier'], profile, ctx);
  }

  function fillPage2Auto(profile, ctx) {
    return run([
      'lastCheckDate', 'healthyCheck', 'panelCheck', 'fanCheck', 'temperature'
    ], profile, ctx);
  }

  NS.ProfileFiller = {
    FIELD_KEYWORDS: FIELD_KEYWORDS,
    fillPage1: fillPage1,
    fillPage2Auto: fillPage2Auto,
    applyField: applyField,
    detectFields: detectFields
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
