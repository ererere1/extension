importScripts('../utils/logger.js', '../utils/storage.js', '../utils/validators.js', '../utils/sr-template.js', '../utils/forms.js');

(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var Storage = NS.Storage;
  var Logger = NS.Logger;
  var Validators = NS.Validators;
  var Forms = NS.Forms;

  var STATE_META = {
    ups: {
      idle: 'IDLE',
      connecting: 'CONNECTING',
      profile: 'PROFILE_LOADING',
      manual: 'PAGE_3_MANUAL',
      stopped: 'STOPPED',
      error: 'ERROR',
      terminal: ['PAGE_3_MANUAL', 'STOPPED'],
      processing: [
        'CONNECTING', 'PROFILE_LOADING', 'PAGE_1_PROCESSING', 'PAGE_1_VALIDATING',
        'PAGE_2_PROCESSING', 'PAGE_2_WAITING_MANUAL', 'PAGE_2_VALIDATING', 'PAUSED'
      ]
    },
    serverroom: {
      idle: 'SR_IDLE',
      connecting: 'SR_CONNECTING',
      profile: 'SR_PROFILE_LOADING',
      manual: 'SR_FINAL_MANUAL',
      stopped: 'SR_STOPPED',
      error: 'SR_ERROR',
      terminal: ['SR_FINAL_MANUAL', 'SR_STOPPED'],
      processing: [
        'SR_CONNECTING', 'SR_PROFILE_LOADING', 'SR_IDENTITY_PROCESSING',
        'SR_AUTO_FILLING', 'SR_WAITING_MANUAL', 'SR_PAUSED'
      ]
    }
  };

  function formOf(message) {
    var payload = (message && message.payload) || {};
    var inner = payload.payload || {};
    var key = payload.form || inner.form || (message && message.form);
    return Forms.get(key) ? key : 'ups';
  }

  function getState(form) {
    return form === 'serverroom' ? Storage.getServerRoomState() : Storage.getState();
  }

  function saveState(form, state) {
    return form === 'serverroom' ? Storage.saveServerRoomState(state) : Storage.saveState(state);
  }

  function setState(form, next, detail, extra) {
    var meta = STATE_META[form];
    var options = extra || {};
    return getState(form).then(function (current) {
      if (meta.terminal.indexOf(current.state) !== -1 && meta.processing.indexOf(next) !== -1) {
        return current;
      }
      var updated = Object.assign({}, current, {
        state: next,
        detail: detail || '',
        busy: meta.processing.indexOf(next) !== -1 &&
          next !== 'PAGE_2_WAITING_MANUAL' && next !== 'SR_WAITING_MANUAL'
      });
      if (typeof options.page === 'number') updated.page = options.page;
      if (typeof options.total === 'number') updated.total = options.total;
      if (next === meta.manual || next === meta.stopped || next === meta.error || next === meta.idle) {
        updated.busy = false;
      }
      if (next === meta.manual || next === meta.idle) updated.connected = true;
      if (next === meta.error) Logger.warn(form + ' / ' + (detail || next), 'background');
      return saveState(form, updated).then(function () { return updated; });
    });
  }

  function findFormsTab(form) {
    return new Promise(function (resolve) {
      chrome.tabs.query({ url: Forms.HOST_PATTERN }, function (tabs) {
        var matches = (tabs || []).filter(function (tab) {
          return Forms.detectFormKey(tab.url) === form;
        });
        resolve(matches.length ? matches[matches.length - 1] : null);
      });
    });
  }

  function ensureTab(form) {
    return findFormsTab(form).then(function (tab) {
      if (tab) return tab;
      return new Promise(function (resolve) {
        chrome.tabs.create({ url: Forms.urlFor(form), active: true }, function (created) {
          resolve(created);
        });
      });
    });
  }

  function sendToTab(tabId, type, payload, attempt) {
    var tries = attempt || 0;
    return new Promise(function (resolve) {
      chrome.tabs.sendMessage(tabId, { type: type, payload: payload || {} }, function (response) {
        var error = chrome.runtime.lastError;
        if (error && tries < 6) {
          setTimeout(function () {
            sendToTab(tabId, type, payload, tries + 1).then(resolve);
          }, 300);
          return;
        }
        if (error) {
          resolve({ ok: false, reason: 'Content script belum siap pada tab Microsoft Forms.' });
          return;
        }
        resolve(response || { ok: true });
      });
    });
  }

  function command(tabId, name, form, payload) {
    var data = Object.assign({}, payload || {}, { form: form });
    return sendToTab(tabId, 'UPS_COMMAND', { command: name, payload: data });
  }

  function getProfile(form) {
    return form === 'serverroom' ? Storage.getServerRoomProfile() : Storage.getProfile();
  }

  function getActiveServerRoomTemplate() {
    return Promise.all([
      Storage.getServerRoomTemplates(),
      Storage.getServerRoomActiveTemplate()
    ]).then(function (values) {
      var templates = NS.ServerRoomTemplate.normalizeTemplates(values[0]);
      var code = NS.ServerRoomTemplate.normalizeBranchCode(values[1]);
      return templates.filter(function (item) { return item.branchCode === code; })[0] || templates[0] || null;
    });
  }

  function getSettings(form) {
    return form === 'serverroom' ? Storage.getServerRoomSettings() : Storage.getSettings();
  }

  function saveSettings(form, settings) {
    return form === 'serverroom'
      ? Storage.saveServerRoomSettings(settings)
      : Storage.saveSettings(settings);
  }

  function validate(form, profile) {
    return form === 'serverroom'
      ? Validators.validateServerRoomProfile(profile)
      : Validators.validateProfile(profile);
  }

  function getDashboard(form) {
    var reportKey = form === 'serverroom' ? 'srLastReport' : 'upsLastReport';
    var resultKey = form === 'serverroom' ? 'srLastResult' : 'upsLastResult';
    return Promise.all([
      getState(form),
      form === 'serverroom'
        ? getActiveServerRoomTemplate().then(function (template) { return template ? template.profile : null; })
        : getProfile(form),
      getSettings(form),
      Storage.getLogs(),
      Storage.get(reportKey),
      Storage.get(resultKey)
    ]).then(function (values) {
      var logs = (values[3] || []).filter(function (entry) {
        return (entry.form || 'ups') === form;
      });
      return {
        form: form,
        state: values[0],
        profile: values[1],
        settings: values[2],
        logs: logs.slice(-80),
        report: (values[4] && values[4][reportKey]) || null,
        lastResult: (values[5] && values[5][resultKey]) || null
      };
    });
  }

  function handleStart(form) {
    var meta = STATE_META[form];
    return getState(form).then(function (current) {
      if (current.state === meta.manual) {
        return { ok: false, reason: 'Automation sudah dihentikan pada halaman terakhir. Submit tetap manual.' };
      }
      if (current.state === meta.stopped) return setState(form, meta.idle, 'Siap digunakan');
      return current;
    }).then(function () {
      return setState(form, meta.connecting, 'Menghubungkan ke Microsoft Forms');
    }).then(function () {
      return findFormsTab(form).then(function (tab) {
        if (!tab) {
          throw new Error('Tab ' + Forms.nameFor(form) + ' tidak ditemukan. Buka formulir tersebut di Chrome.');
        }
        return tab;
      });
    }).then(function (tab) {
      return sendToTab(tab.id, 'UPS_PING', { form: form }).then(function (response) {
        if (!response || !response.ok) throw new Error('Content script belum siap. Segarkan tab formulir.');
        if (response.host === false) throw new Error('Host halaman bukan forms.cloud.microsoft.');
        if (response.version !== Forms.CONTENT_VERSION) {
          throw new Error('Content script lama. Segarkan tab formulir (Ctrl+Shift+R) setelah reload extension.');
        }
        if (response.form && response.form !== form) {
          throw new Error('Tab yang terbuka bukan ' + Forms.nameFor(form) + '.');
        }
        if (!response.page && !response.kind) {
          throw new Error('Formulir belum terdeteksi. Klik Scan & Report atau segarkan tab.');
        }
        return tab;
      });
    }).then(function (tab) {
      if (form !== 'serverroom') {
        return getProfile(form).then(function (profile) {
          var validation = validate(form, profile);
          if (!validation.valid) throw new Error('Profil ' + Forms.nameFor(form) + ' belum lengkap.');
          return setState(form, meta.profile, 'Profil dimuat').then(function () {
            return command(tab.id, 'START', form, { profile: validation.value });
          });
        });
      }
      return getActiveServerRoomTemplate().then(function (template) {
        if (!template) throw new Error('Template Server Room belum dibuat.');
        var validation = validate(form, template.profile);
        if (!validation.valid) throw new Error('Profil pada template belum lengkap.');
        return setState(form, meta.profile, 'Template ' + template.branchCode + ' dimuat').then(function () {
          return command(tab.id, 'START', form, {
            profile: validation.value,
            template: template
          });
        });
      });
    }).then(function (result) {
      if (!result || !result.ok) {
        setState(form, meta.error, (result && result.reason) || 'Automation gagal dimulai.');
      }
      return result;
    }).catch(function (error) {
      setState(form, meta.error, error.message || 'Automation gagal dimulai.');
      return { ok: false, reason: error.message || 'Automation gagal dimulai.' };
    });
  }

  chrome.runtime.onInstalled.addListener(function () {
    Promise.all([
      Storage.getState(),
      Storage.getServerRoomState(),
      Storage.getSettings(),
      Storage.getServerRoomSettings()
    ]).then(function (values) {
      var patches = {};
      if (!values[0] || !values[0].state) patches[Storage.KEYS.STATE] = Storage.DEFAULT_STATE;
      if (!values[1] || !values[1].state) patches[Storage.KEYS.SR_STATE] = Storage.DEFAULT_SR_STATE;
      if (!values[2] || typeof values[2].dryRun !== 'boolean') {
        patches[Storage.KEYS.SETTINGS] = Storage.DEFAULT_SETTINGS;
      }
      if (!values[3] || typeof values[3].dryRun !== 'boolean') {
        patches[Storage.KEYS.SR_SETTINGS] = Storage.DEFAULT_SETTINGS;
      }
      if (Object.keys(patches).length) return Storage.set(patches);
    }).then(function () {
      Logger.info('Forms Automation siap untuk UPS dan Server Room 2026.', 'background');
    });
  });

  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (!message || !message.type) return false;
    var type = message.type;
    var payload = message.payload || {};
    var form = formOf(message);
    var meta = STATE_META[form];

    if (type === 'UPS_LOG') {
      var entry = Object.assign({}, payload, {
        form: payload.form || (payload.source === 'serverroom' ? 'serverroom' : 'ups')
      });
      Storage.appendLog(entry);
      sendResponse({ ok: true });
      return false;
    }
    if (type === 'UPS_STATE') {
      setState(form, payload.state, payload.detail, payload).then(function (state) {
        sendResponse({ ok: true, state: state });
      });
      return true;
    }
    if (type === 'UPS_PAGE_DETECTED') {
      getState(form).then(function (state) {
        var detected = !!((payload.page || 0) > 0 || payload.kind);
        var recovery = state.state === meta.error && detected
          ? { state: meta.idle, detail: 'Formulir terdeteksi. Siap memulai.' }
          : {};
        return saveState(form, Object.assign({}, state, recovery, {
          page: payload.page || state.page,
          total: payload.total || state.total || 0,
          connected: detected,
          detail: detected && !recovery.detail
            ? 'Halaman ' + payload.page + ' terdeteksi'
            : (recovery.detail || 'Formulir belum terdeteksi')
        }));
      }).then(function () { sendResponse({ ok: true }); });
      return true;
    }
    if (type === 'UPS_RESULT') {
      var resultKey = form === 'serverroom' ? 'srLastResult' : 'upsLastResult';
      var stored = Object.assign({}, payload, { form: form });
      Storage.set({ [resultKey]: stored }).then(function () {
        Logger.info('Hasil ' + form + ' / ' + payload.action + ': ' +
          ((payload.data && payload.data.reason) || 'berhasil'), 'background');
        sendResponse({ ok: true });
      });
      return true;
    }
    if (type === 'UPS_NOTIFY') {
      Logger.warn(payload.message || 'Notifikasi manual.', 'background');
      try {
        chrome.action.setBadgeText({ text: 'MANUAL' });
        chrome.action.setBadgeBackgroundColor({ color: '#b45309' });
      } catch (error) {
        return false;
      }
      sendResponse({ ok: true });
      return false;
    }
    if (type === 'UPS_REPORT') {
      var reportKey = form === 'serverroom' ? 'srLastReport' : 'upsLastReport';
      Storage.set({ [reportKey]: Object.assign({}, payload, { form: form }) }).then(function () {
        sendResponse({ ok: true });
      });
      return true;
    }
    if (type === 'GET_DASHBOARD') {
      getDashboard(form).then(function (data) { sendResponse(data); });
      return true;
    }
    if (type === 'GET_PROFILE') {
      getProfile(form).then(function (profile) { sendResponse({ form: form, profile: profile }); });
      return true;
    }
    if (type === 'SET_FORM') {
      Storage.saveSelectedForm(form).then(function () {
        sendResponse({ ok: true, form: form });
      });
      return true;
    }
    if (type === 'SET_DRY_RUN') {
      saveSettings(form, { dryRun: !!payload.enabled }).then(function () {
        return findFormsTab(form);
      }).then(function (tab) {
        if (tab) return command(tab.id, 'SET_DRY_RUN', form, { enabled: !!payload.enabled });
        return null;
      }).then(function () {
        sendResponse({ ok: true });
      });
      return true;
    }
    if (type === 'OPEN_FORM') {
      ensureTab(form).then(function (tab) {
        try { chrome.tabs.update(tab.id, { active: true }); } catch (error) {
          return;
        }
        sendResponse({ ok: true, tabId: tab.id });
      });
      return true;
    }
    if (type === 'START') {
      handleStart(form).then(function (result) { sendResponse(result); });
      return true;
    }
    if (type === 'SCAN' || type === 'CONTINUE' || type === 'PAUSE' || type === 'RESUME' || type === 'STOP') {
      findFormsTab(form).then(function (tab) {
        if (!tab) return { ok: false, reason: 'Tab ' + Forms.nameFor(form) + ' tidak ditemukan.' };
        return command(tab.id, type, form);
      }).then(function (result) {
        if (type === 'STOP') setState(form, meta.stopped, 'Automation dihentikan');
        if (type === 'PAUSE') {
          setState(form, form === 'serverroom' ? 'SR_PAUSED' : 'PAUSED', 'Automation dijeda');
        }
        if (type === 'RESUME') {
          setState(form, form === 'serverroom' ? 'SR_AUTO_FILLING' : 'PAGE_2_WAITING_MANUAL', 'Automation dilanjutkan');
        }
        if (type === 'SCAN' && result && result.ok) {
          Logger.info('Scan ' + form + ' selesai: ' +
            ((result.data && result.data.items && result.data.items.length) || 0) + ' pertanyaan ditemukan.', 'background');
        }
        sendResponse(result);
      }).catch(function () {
        sendResponse({ ok: false, reason: 'Gagal mengirim perintah ke tab.' });
      });
      return true;
    }
    if (type === 'CLEAR_BADGE') {
      try { chrome.action.setBadgeText({ text: '' }); } catch (error) {
        return false;
      }
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
