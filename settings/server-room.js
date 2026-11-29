(function () {
  'use strict';

  var NS = (window.UPSAutomation = window.UPSAutomation || {});
  var Validators = NS.Validators;
  var Storage = NS.Storage;
  var Logger = NS.Logger;

  var T = NS.ServerRoomTemplate;
  var templateSelect = document.getElementById('templateSelect');
  var templateBranchCode = document.getElementById('templateBranchCode');
  var newTemplateCode = document.getElementById('newTemplateCode');
  var templatePages = document.getElementById('templatePages');
  var templateStatus = document.getElementById('templateStatus');
  var templates = [];
  var activeCode = '';

  function setTemplateStatus(text, kind) {
    templateStatus.textContent = text;
    templateStatus.className = 'status status-' + (kind || 'empty');
  }

  function setTemplateError(field, message) {
    var target = document.querySelector('[data-error="' + field + '"]');
    if (target) target.textContent = message || '';
  }

  function findTemplate(code) {
    return templates.filter(function (template) { return template.branchCode === code; })[0] || null;
  }

  function makeField(labelText, control) {
    var field = document.createElement('label');
    field.className = 'field';
    var caption = document.createElement('span');
    caption.textContent = labelText;
    field.appendChild(caption);
    field.appendChild(control);
    return field;
  }

  function renderProfileFields(template) {
    var grid = document.createElement('div');
    grid.className = 'grid template-profile';

    var area = document.createElement('select');
    area.id = 'tpl-area';
    area.appendChild(new Option('Pilih Area', ''));
    Validators.AREAS.forEach(function (value) { area.appendChild(new Option(value, value)); });
    area.value = template.profile.area;

    var branchName = document.createElement('input');
    branchName.id = 'tpl-branchName';
    branchName.type = 'text';
    branchName.maxLength = 200;
    branchName.value = template.profile.branchName;

    var branchCode = document.createElement('input');
    branchCode.id = 'tpl-branchCode';
    branchCode.type = 'text';
    branchCode.maxLength = 200;
    branchCode.value = template.profile.branchCode;
    branchCode.addEventListener('input', function () {
      templateBranchCode.value = branchCode.value;
    });

    var tier = document.createElement('select');
    tier.id = 'tpl-tier';
    tier.appendChild(new Option('Pilih Tier', ''));
    Validators.TIERS.forEach(function (value) { tier.appendChild(new Option(value, value)); });
    tier.value = template.profile.tier;

    grid.appendChild(makeField('Area', area));
    grid.appendChild(makeField('Nama Cabang', branchName));
    grid.appendChild(makeField('Kode Cabang', branchCode));
    grid.appendChild(makeField('Cabang Tier', tier));
    return grid;
  }

  function renderTemplatePages(template) {
    templatePages.innerHTML = '';
    if (!template) return;
    template.pages.forEach(function (page) {
      var details = document.createElement('details');
      details.className = 'template-page';
      details.open = true;
      var summary = document.createElement('summary');
      summary.textContent = 'Page ' + page.page + ' · ' + page.title;
      details.appendChild(summary);
      var list = document.createElement('div');
      list.className = 'template-questions';
      if (page.page === 1) list.appendChild(renderProfileFields(template));
      page.questions.forEach(function (question) {
        var item = document.createElement('div');
        item.className = 'template-question';
        var text = document.createElement('div');
        text.className = 'template-question-label';
        text.textContent = question.label;
        if (question.note) {
          var note = document.createElement('small');
          note.textContent = question.note;
          text.appendChild(note);
        }
        item.appendChild(text);
        var answers = document.createElement('div');
        answers.className = 'template-answers';
        answers.setAttribute('data-question-id', question.id);
        question.options.forEach(function (option, index) {
          var choice = document.createElement('label');
          choice.className = 'template-option';
          var radio = document.createElement('input');
          radio.type = 'radio';
          radio.name = 'tpl-' + question.id;
          radio.value = option;
          radio.setAttribute('data-option-index', String(index));
          radio.checked = Number(question.answerIndex) === index ||
            (!Number.isInteger(question.answerIndex) && question.answer === option);
          var caption = document.createElement('span');
          caption.textContent = option;
          choice.appendChild(radio);
          choice.appendChild(caption);
          answers.appendChild(choice);
        });
        item.appendChild(answers);
        list.appendChild(item);
      });
      details.appendChild(list);
      templatePages.appendChild(details);
    });
  }

  function renderTemplateList(code) {
    templateSelect.innerHTML = '';
    templates.forEach(function (template) {
      var option = document.createElement('option');
      option.value = template.branchCode;
      option.textContent = template.branchCode;
      templateSelect.appendChild(option);
    });
    var selected = findTemplate(code) || templates[0] || null;
    templateSelect.value = selected ? selected.branchCode : '';
    templateSelect.disabled = !selected;
    templateBranchCode.value = selected ? selected.branchCode : '';
    newTemplateCode.value = '';
    setTemplateError('templateBranchCode', '');
    setTemplateError('newTemplateCode', '');
    activeCode = selected ? selected.branchCode : '';
    renderTemplatePages(selected);
    if (selected) setTemplateStatus('Template ' + selected.branchCode + ' siap', 'ok');
    else setTemplateStatus('Belum ada template', 'empty');
  }

  function collectActiveTemplate() {
    var active = findTemplate(activeCode);
    if (!active) return null;
    var template = T.normalize(active);
    template.branchCode = T.normalizeBranchCode(templateBranchCode.value);
    template.profile.branchCode = template.branchCode;
    ['area', 'branchName', 'branchCode', 'tier'].forEach(function (field) {
      var input = document.getElementById('tpl-' + field);
      if (input) template.profile[field] = input.value.trim();
    });
    template.pages.forEach(function (page) {
      page.questions.forEach(function (question) {
        var group = templatePages.querySelector('[data-question-id="' + question.id + '"]');
        var selected = group ? group.querySelector('input:checked') : null;
        if (!selected) {
          question.answer = '';
          question.answerIndex = -1;
          return;
        }
        var index = Number(selected.getAttribute('data-option-index'));
        question.answerIndex = Number.isInteger(index) && index >= 0 && index < question.options.length
          ? index
          : question.options.indexOf(selected.value);
        question.answer = question.options[question.answerIndex] || selected.value;
      });
    });
    return template;
  }

  function persistTemplates(message) {
    return Storage.saveServerRoomTemplates(templates).then(function () {
      setTemplateStatus(message || 'Tersimpan', 'ok');
      Logger.info('Template Server Room disimpan.', 'settings');
    }).catch(function () {
      setTemplateStatus('Gagal menyimpan template', 'error');
    });
  }

  var saveTimer = null;

  function scheduleTemplateSave() {
    if (saveTimer) clearTimeout(saveTimer);
    setTemplateStatus('Menyimpan perubahan...', 'empty');
    saveTimer = setTimeout(function () {
      saveTimer = null;
      var active = findTemplate(activeCode);
      if (!active) return;
      var updated = collectActiveTemplate();
      templates[templates.indexOf(active)] = updated;
      persistTemplates('Template ' + updated.branchCode + ' tersimpan').then(function () {
        return selectActiveTemplate(updated.branchCode);
      });
    }, 250);
  }

  function selectActiveTemplate(code) {
    return Storage.saveServerRoomActiveTemplate(code);
  }

  function loadTemplates() {
    return Promise.all([
      Storage.getServerRoomTemplates(),
      Storage.getServerRoomActiveTemplate()
    ]).then(function (values) {
      templates = T.normalizeTemplates(values[0]);
      if (templates.length) return values[1];
      templates = [T.create('d350')];
      return persistTemplates('Template d350 disiapkan').then(function () { return ''; });
    }).then(function (activeCodeStored) {
      var selected = findTemplate(activeCodeStored) || templates[0] || null;
      renderTemplateList(selected ? selected.branchCode : '');
      if (selected) selectActiveTemplate(selected.branchCode);
    }).catch(function () {
      setTemplateStatus('Gagal memuat template', 'error');
    });
  }

  document.getElementById('addTemplate').addEventListener('click', function () {
    var code = T.normalizeBranchCode(newTemplateCode.value);
    setTemplateError('newTemplateCode', '');
    if (!code) {
      setTemplateError('newTemplateCode', 'Kode cabang wajib diisi.');
      return;
    }
    if (findTemplate(code)) {
      setTemplateError('newTemplateCode', 'Kode cabang sudah dipakai.');
      return;
    }
    var template = T.create(code);
    templates.push(template);
    persistTemplates('Template ' + code + ' ditambahkan').then(function () {
      renderTemplateList(code);
      return selectActiveTemplate(code);
    });
  });

  document.getElementById('renameTemplate').addEventListener('click', function () {
    var active = findTemplate(activeCode);
    if (!active) return;
    var code = T.normalizeBranchCode(templateBranchCode.value);
    setTemplateError('templateBranchCode', '');
    if (!code) {
      setTemplateError('templateBranchCode', 'Kode Cabang wajib diisi.');
      return;
    }
    if (code !== active.branchCode && findTemplate(code)) {
      setTemplateError('templateBranchCode', 'Kode cabang sudah dipakai.');
      return;
    }
    var updated = collectActiveTemplate();
    updated.branchCode = code;
    var index = templates.indexOf(active);
    templates[index] = updated;
    persistTemplates('Kode cabang disimpan').then(function () {
      renderTemplateList(code);
      return selectActiveTemplate(code);
    });
  });

  document.getElementById('saveTemplate').addEventListener('click', function () {
    var active = findTemplate(activeCode);
    if (!active) return;
    var template = collectActiveTemplate();
    var validation = T.validate(template);
    if (!validation.valid) {
      setTemplateError('templateBranchCode', validation.errors.branchCode || '');
      setTemplateStatus('Validasi gagal', 'error');
      return;
    }
    templates[templates.indexOf(active)] = validation.value;
    persistTemplates('Template ' + validation.value.branchCode + ' disimpan').then(function () {
      renderTemplateList(validation.value.branchCode);
      return selectActiveTemplate(validation.value.branchCode);
    });
  });

  document.getElementById('deleteTemplate').addEventListener('click', function () {
    var active = findTemplate(activeCode);
    if (!active) return;
    templates.splice(templates.indexOf(active), 1);
    persistTemplates('Template dihapus').then(function () {
      var nextCode = templates.length ? templates[0].branchCode : '';
      renderTemplateList(nextCode);
      return selectActiveTemplate(nextCode);
    });
  });

  templateBranchCode.addEventListener('input', function () {
    var input = document.getElementById('tpl-branchCode');
    if (input) input.value = templateBranchCode.value;
  });

  templatePages.addEventListener('input', scheduleTemplateSave);
  templatePages.addEventListener('change', scheduleTemplateSave);

  templateSelect.addEventListener('change', function () {
    var active = findTemplate(activeCode);
    if (active) {
      templates[templates.indexOf(active)] = collectActiveTemplate();
      persistTemplates('Template disimpan');
    }
    renderTemplateList(templateSelect.value);
    selectActiveTemplate(templateSelect.value);
  });

  loadTemplates();
})();
