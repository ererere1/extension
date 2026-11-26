(function () {
  'use strict';

  var NS = (window.UPSAutomation = window.UPSAutomation || {});
  var Forms = NS.Forms;

  var STATE_LABELS = {
    IDLE: 'IDLE',
    CONNECTING: 'CONNECTING',
    PROFILE_LOADING: 'PROFILE_LOADING',
    PAGE_1_PROCESSING: 'PAGE_1_PROCESSING',
    PAGE_1_VALIDATING: 'PAGE_1_VALIDATING',
    PAGE_2_PROCESSING: 'PAGE_2_PROCESSING',
    PAGE_2_WAITING_MANUAL: 'PAGE_2_WAITING_MANUAL',
    PAGE_2_VALIDATING: 'PAGE_2_VALIDATING',
    PAGE_3_MANUAL: 'PAGE_3_MANUAL',
    PAUSED: 'PAUSED',
    ERROR: 'ERROR',
    STOPPED: 'STOPPED',
    SR_IDLE: 'SR_IDLE',
    SR_CONNECTING: 'SR_CONNECTING',
    SR_PROFILE_LOADING: 'SR_PROFILE_LOADING',
    SR_IDENTITY_PROCESSING: 'SR_IDENTITY_PROCESSING',
    SR_AUTO_FILLING: 'SR_AUTO_FILLING',
    SR_WAITING_MANUAL: 'SR_WAITING_MANUAL',
    SR_PAUSED: 'SR_PAUSED',
    SR_FINAL_MANUAL: 'SR_FINAL_MANUAL',
    SR_STOPPED: 'SR_STOPPED',
    SR_ERROR: 'SR_ERROR'
  };

  var PROFILE_LABELS = {
    ups: [
      ['tagId', 'Tag ID / Serial Number UPS'],
      ['branchName', 'Nama Cabang'],
      ['branchCode', 'Kode Cabang'],
      ['tier', 'Cabang Tier'],
      ['location', 'Lokasi UPS'],
      ['lastCheckDate', 'Terakhir Pengecekan'],
      ['temperature', 'Suhu Ruangan'],
      ['healthyCheck', 'Healthy Check'],
      ['panelCheck', 'Panel & Indikator'],
      ['fanCheck', 'Fan UPS']
    ],
    serverroom: [
      ['area', 'Area'],
      ['branchName', 'Nama Cabang'],
      ['branchCode', 'Kode Cabang'],
      ['tier', 'Cabang Tier']
    ]
  };

  var fields = {
    formPicker: document.getElementById('formPicker'),
    formTrigger: document.getElementById('formTrigger'),
    formLabel: document.getElementById('formLabel'),
    formOptions: document.getElementById('formOptions'),
    formUrl: document.getElementById('formUrl'),
    connection: document.getElementById('connection'),
    automationState: document.getElementById('automationState'),
    activePage: document.getElementById('activePage'),
    detail: document.getElementById('detail'),
    recognizedCount: document.getElementById('recognizedCount'),
    unrecognizedCount: document.getElementById('unrecognizedCount'),
    recognizedLabel: document.getElementById('recognizedLabel'),
    unrecognizedLabel: document.getElementById('unrecognizedLabel'),
    profileSummary: document.getElementById('profileSummary'),
    profileTitle: document.getElementById('profileTitle'),
    manualNotice: document.getElementById('manualNotice'),
    manualTitle: document.getElementById('manualTitle'),
    manualText: document.getElementById('manualText'),
    manualList: document.getElementById('manualList'),
    logList: document.getElementById('logList'),
    scanReport: document.getElementById('scanReport'),
    dryRun: document.getElementById('dryRun'),
    progress: document.getElementById('progress'),
    hint: document.getElementById('hint')
  };

  var selectedForm = 'ups';
  var formOptionButtons = Array.prototype.slice.call(fields.formOptions.querySelectorAll('.form-option'));

  function send(type, payload) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage({ type: type, payload: payload || { form: selectedForm } }, function (response) {
        resolve(response);
      });
    });
  }

  function formatTime(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '--:--';
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
  }

  function renderForm() {
    var target = Forms.get(selectedForm);
    fields.formLabel.textContent = target.name;
    formOptionButtons.forEach(function (button) {
      button.setAttribute('aria-selected', button.getAttribute('data-value') === selectedForm ? 'true' : 'false');
    });
    fields.formUrl.textContent = target.url.replace('https://', '').slice(0, 56) + '…';
    fields.formUrl.title = target.url;
    fields.profileTitle.textContent = selectedForm === 'serverroom'
      ? 'Server Room Profile'
      : 'Branch Profile';
    fields.progress.hidden = selectedForm === 'serverroom';
    fields.hint.textContent = selectedForm === 'serverroom'
      ? 'Identitas dan pilihan Ya/Tidak sederhana diisi otomatis. Pertanyaan kompleks menunggu input Anda, lalu automation lanjut sendiri. Submit tidak pernah ditekan.'
      : 'Matikan Dry-Run agar field benar-benar diketik. Page 1 & 2 otomatis; upload & Submit tetap manual.';
    fields.recognizedLabel.textContent = selectedForm === 'serverroom' ? 'Otomatis' : 'Dikenali';
    fields.unrecognizedLabel.textContent = selectedForm === 'serverroom' ? 'Manual' : 'Belum dikenali';
  }

  function renderManual(state) {
    var isServerRoom = selectedForm === 'serverroom';
    var finalState = isServerRoom ? 'SR_FINAL_MANUAL' : 'PAGE_3_MANUAL';
    var waitingState = 'SR_WAITING_MANUAL';
    var show = state.state === finalState || state.state === waitingState;
    fields.manualNotice.hidden = !show;
    if (!show) return;
    fields.manualTitle.textContent = state.state === finalState
      ? (isServerRoom ? 'AUTOMATION SELESAI' : 'MANUAL REVIEW')
      : 'INPUT MANUAL';
    fields.manualText.textContent = state.state === finalState
      ? (isServerRoom
        ? 'Automation selesai. Semua halaman telah diproses. Silakan periksa kembali jawaban sebelum menekan tombol Kirim secara manual.'
        : 'Page 3 terdeteksi. Silakan upload bukti pengecekan UPS secara manual. Periksa kembali seluruh data sebelum Submit.')
      : (isServerRoom
        ? 'Beberapa pertanyaan perlu dipilih sendiri. Setelah jawaban lengkap, automation akan melanjutkan otomatis.'
        : 'Beberapa pertanyaan perlu diperiksa dan dipilih sendiri. Setelah selesai, klik Lanjutkan.');
    fields.manualList.innerHTML = '';
    var entries = isServerRoom
      ? ['Pertanyaan kompleks tidak diotomatisasi', 'Kirim dilakukan manual']
      : ['Page 3 of 3', 'Automation Stopped', 'Waiting for Manual Upload', 'Manual Review Required'];
    entries.forEach(function (entry) {
      var item = document.createElement('li');
      item.textContent = entry;
      fields.manualList.appendChild(item);
    });
  }

  function renderConnection(state) {
    var connected = !!state.connected;
    fields.connection.textContent = connected ? 'Terhubung' : 'Belum terhubung';
    fields.connection.className = 'pill ' + (connected ? 'pill-ok' : 'pill-warn');
    fields.automationState.textContent = STATE_LABELS[state.state] || state.state || 'IDLE';
    if (selectedForm === 'serverroom') {
      fields.activePage.textContent = state.page
        ? 'Halaman ' + state.page + (state.total ? ' dari ' + state.total : '')
        : '-';
    } else {
      fields.activePage.textContent = state.page ? 'Page ' + state.page + ' of 3' : '-';
    }
    fields.detail.textContent = state.detail || 'Siap digunakan.';

    var steps = document.querySelectorAll('.progress-step');
    Array.prototype.forEach.call(steps, function (step) {
      var number = parseInt(step.getAttribute('data-step'), 10);
      step.className = 'progress-step' + (number === state.page ? ' active' : '') +
        (state.page && number < state.page ? ' done' : '');
    });
    renderManual(state);
  }

  function renderProfile(profile) {
    if (!profile) {
      fields.profileSummary.className = 'profile-summary full';
      fields.profileSummary.textContent = 'Profil belum disimpan.';
      return;
    }
    fields.profileSummary.className = 'profile-summary';
    fields.profileSummary.innerHTML = '';
    PROFILE_LABELS[selectedForm].forEach(function (item) {
      var block = document.createElement('div');
      block.className = 'item';
      var caption = document.createElement('span');
      caption.textContent = item[1];
      var value = document.createElement('strong');
      value.textContent = profile[item[0]] || '-';
      block.appendChild(caption);
      block.appendChild(value);
      fields.profileSummary.appendChild(block);
    });
  }

  function computeCounters(data) {
    var recognized = 0;
    var unrecognized = 0;
    var result = data.lastResult && data.lastResult.data;
    if (result && selectedForm === 'serverroom') {
      recognized = result.autoCount || 0;
      unrecognized = result.manualPending || result.manualCount || (result.missing && result.missing.length) || 0;
    } else if (result) {
      var fixed = result.results || [];
      recognized += fixed.filter(function (item) { return item.found; }).length;
      unrecognized += fixed.filter(function (item) { return !item.found; }).length;
      if (result.date) recognized += result.date.found ? 1 : 0;
      if (result.date && !result.date.found) unrecognized += 1;
      if (result.manual) {
        Object.keys(result.manual).forEach(function (key) {
          var item = result.manual[key];
          if (item && item.found) recognized += 1;
          else unrecognized += 1;
        });
      }
      if (result.missing) unrecognized += result.missing.length;
    } else if (data.report && data.report.kind === 'scan') {
      var items = (data.report.data && data.report.data.items) || [];
      if (selectedForm === 'serverroom') {
        recognized = items.filter(function (item) { return item.kind === 'auto'; }).length;
        unrecognized = items.filter(function (item) { return item.kind === 'manual'; }).length;
      } else {
        recognized = items.length;
      }
    }
    fields.recognizedCount.textContent = String(recognized);
    fields.unrecognizedCount.textContent = String(unrecognized);
  }

  function renderLogs(logs) {
    fields.logList.innerHTML = '';
    if (!logs || !logs.length) {
      var empty = document.createElement('li');
      empty.className = 'log-empty';
      empty.textContent = 'Belum ada aktivitas.';
      fields.logList.appendChild(empty);
      return;
    }
    logs.slice(-60).forEach(function (entry) {
      var item = document.createElement('li');
      var time = document.createElement('time');
      time.textContent = formatTime(entry.time);
      var message = document.createElement('span');
      message.className = entry.level || 'info';
      message.textContent = '[' + (entry.level || 'info').toUpperCase() + '] ' + entry.message;
      item.appendChild(time);
      item.appendChild(message);
      fields.logList.appendChild(item);
    });
    fields.logList.scrollTop = fields.logList.scrollHeight;
  }

  function renderScanReport(report) {
    if (!report || report.kind !== 'scan') {
      fields.scanReport.hidden = true;
      return;
    }
    var items = (report.data && report.data.items) || [];
    fields.scanReport.innerHTML = '';
    var title = document.createElement('strong');
    title.textContent = 'Scan report · ' + (report.data ? report.data.kind : '?') + ' · ' +
      items.length + ' pertanyaan';
    fields.scanReport.appendChild(title);
    items.slice(0, 40).forEach(function (item) {
      var row = document.createElement('div');
      row.textContent = item.label + ' — ';
      var type = document.createElement('em');
      type.textContent = item.kind + ' [' + item.controlType + ']' +
        (item.options && item.options.length ? ' ' + item.options.join(' / ') : '');
      row.appendChild(type);
      fields.scanReport.appendChild(row);
    });
    fields.scanReport.hidden = false;
  }

  function render(data) {
    if (!data) return;
    renderForm();
    renderConnection(data.state || {});
    renderProfile(data.profile);
    computeCounters(data);
    renderLogs(data.logs);
    renderScanReport(data.report);
    fields.dryRun.checked = !!(data.settings && data.settings.dryRun);
    var state = data.state && data.state.state;
    var terminal = selectedForm === 'serverroom'
      ? state === 'SR_FINAL_MANUAL'
      : state === 'PAGE_3_MANUAL';
    var manualAutoResume = selectedForm === 'serverroom' && state === 'SR_WAITING_MANUAL';
    document.getElementById('continue').disabled = terminal || manualAutoResume;
    document.getElementById('start').disabled = terminal;
  }

  function refresh() {
    send('GET_DASHBOARD').then(render);
  }

  function runAction(type, payload) {
    return send(type, Object.assign({ form: selectedForm }, payload || {})).then(function (response) {
      if (response && response.ok === false && response.reason) {
        if (NS.Logger) NS.Logger.warn(response.reason, 'popup');
      }
      setTimeout(refresh, 250);
      return response;
    });
  }

  function setFormOptionsOpen(open) {
    fields.formOptions.hidden = !open;
    fields.formTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function chooseForm(value) {
    var next = Forms.get(value) ? value : 'ups';
    setFormOptionsOpen(false);
    if (next === selectedForm) return;
    selectedForm = next;
    renderForm();
    send('SET_FORM', { form: selectedForm }).then(refresh);
  }

  fields.formTrigger.addEventListener('click', function () {
    setFormOptionsOpen(fields.formOptions.hidden);
  });
  fields.formTrigger.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    setFormOptionsOpen(true);
    formOptionButtons[0].focus();
  });
  formOptionButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      chooseForm(button.getAttribute('data-value'));
    });
  });
  document.addEventListener('click', function (event) {
    if (!fields.formPicker.contains(event.target)) setFormOptionsOpen(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') setFormOptionsOpen(false);
  });

  document.getElementById('start').addEventListener('click', function () { runAction('START'); });
  document.getElementById('continue').addEventListener('click', function () { runAction('CONTINUE'); });
  document.getElementById('pause').addEventListener('click', function () { runAction('PAUSE'); });
  document.getElementById('resume').addEventListener('click', function () { runAction('RESUME'); });
  document.getElementById('stop').addEventListener('click', function () { runAction('STOP'); });
  document.getElementById('scan').addEventListener('click', function () { runAction('SCAN'); });
  document.getElementById('openForm').addEventListener('click', function () { runAction('OPEN_FORM'); });
  document.getElementById('editProfile').addEventListener('click', function () {
    var target = Forms.get(selectedForm);
    chrome.tabs.create({ url: chrome.runtime.getURL(target.optionsPage) });
  });
  document.getElementById('clearLog').addEventListener('click', function () {
    chrome.storage.local.remove('upsLogs', refresh);
  });
  fields.dryRun.addEventListener('change', function () {
    runAction('SET_DRY_RUN', { enabled: fields.dryRun.checked });
  });

  chrome.storage.onChanged.addListener(function () { refresh(); });
  chrome.storage.local.get('formsSelected', function (items) {
    selectedForm = items.formsSelected === 'serverroom' ? 'serverroom' : 'ups';
    renderForm();
    refresh();
  });
})();
