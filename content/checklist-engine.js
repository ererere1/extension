(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var MANUAL_FIELDS = {
    date: {
      label: 'Terakhir Pengecekan UPS',
      keywords: ['terakhir pengecekan ups', 'tanggal terakhir pengecekan ups', 'tanggal pengecekan ups', 'last check ups'],
      kind: 'text'
    },
    healthy: {
      label: 'Hasil Healthy Check',
      keywords: ['hasil healthy check', 'healthy check', 'hasil pemeriksaan ups'],
      kind: 'choice',
      options: ['Normal', 'Tidak Normal', 'Healthy', 'Unhealthy', 'Baik', 'Rusak']
    },
    condition: {
      label: 'Keadaan normal',
      keywords: ['keadaan normal', 'kondisi ups dalam keadaan normal', 'kondisi ups normal'],
      kind: 'choice',
      options: ['Normal', 'Tidak Normal', 'Ya', 'Tidak']
    },
    fan: {
      label: 'Kondisi fan UPS berputar / normal',
      keywords: ['kondisi fan ups', 'fan ups berputar', 'kondisi kipas ups', 'fan ups normal'],
      kind: 'choice',
      options: ['Normal', 'Tidak Normal', 'Ya', 'Tidak']
    },
    temperature: {
      label: 'Suhu ruangan server',
      keywords: ['suhu ruangan server', 'suhu ruang server', 'kondisi suhu ruangan server', 'kondisi suhu', 'suhu server', 'pengukuran suhu', 'suhu ruangan', 'suhu'],
      kind: 'text'
    },
    panel: {
      label: 'Kondisi panel UPS dan indikator UPS',
      keywords: ['kondisi panel ups', 'panel ups dan indikator', 'indikator ups dalam keadaan normal', 'indikator ups'],
      kind: 'choice',
      options: ['Normal', 'Tidak Normal', 'Ya', 'Tidak']
    }
  };

  function inspectChoice(question, options, ctx) {
    var group = R.identifyRadioGroup(question);
    if (!group) {
      ctx.log('warn', 'Grup pilihan tidak dikenali: ' + question.labelText);
      return { found: true, groupFound: false, recognizedOptions: [], matchedLabels: [], selected: null, complete: false };
    }
    var matchedLabels = [];
    var selected = null;
    options.forEach(function (label) {
      var result = R.verifySelectedOption(group, label);
      if (result.found) matchedLabels.push(label);
      if (result.found && result.selected) selected = label;
    });
    var optionNames = group.options.map(function (option) {
      return V.normalizeText(option.label);
    });
    var missingExpected = options.filter(function (label) {
      var needle = V.normalizeText(label);
      return !optionNames.some(function (name) { return name.indexOf(needle) !== -1; });
    });
    if (missingExpected.length) {
      ctx.log('warn', 'Pilihan tidak dikenali pada: ' + question.labelText);
    }
    return {
      found: true,
      groupFound: true,
      type: group.type,
      recognizedOptions: group.options.map(function (option) { return option.label; }),
      matchedLabels: matchedLabels,
      selected: selected,
      complete: !!selected
    };
  }

  function inspect(ctx) {
    var results = {};
    Object.keys(MANUAL_FIELDS).forEach(function (key) {
      var config = MANUAL_FIELDS[key];
      var question = R.findQuestionByLabel(config.keywords, ctx.doc, ctx.scope);
      if (!question) {
        ctx.log('warn', 'Pertanyaan manual tidak dikenali: ' + config.label);
        results[key] = { found: false, complete: false, label: config.label };
        return;
      }
      if (ctx.used.indexOf(question.element) === -1) ctx.used.push(question.element);
      if (config.kind === 'text') {
        var control = R.findTextControl(question);
        var filled = !!control && V.isFilled(R.readValue(control));
        results[key] = {
          found: true,
          complete: filled,
          label: config.label,
          controlType: control ? String(control.type || control.tagName.toLowerCase()) : 'unknown'
        };
      } else {
        results[key] = Object.assign({ label: config.label }, inspectChoice(question, config.options, ctx));
      }
    });
    return results;
  }

  function validateManual(ctx) {
    var report = inspect(ctx);
    var missing = [];
    Object.keys(MANUAL_FIELDS).forEach(function (key) {
      if (!report[key] || !report[key].complete) missing.push(MANUAL_FIELDS[key].label);
    });
    return { complete: missing.length === 0, missing: missing, report: report };
  }

  NS.ChecklistEngine = {
    MANUAL_FIELDS: MANUAL_FIELDS,
    inspect: inspect,
    inspectChoice: inspectChoice,
    validateManual: validateManual
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
