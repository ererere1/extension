(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});

  var KEYS = {
    PROFILE: 'upsProfile',
    STATE: 'upsState',
    SETTINGS: 'upsSettings',
    LOGS: 'upsLogs',
    SR_PROFILE: 'srProfile',
    SR_STATE: 'srState',
    SR_SETTINGS: 'srSettings',
    SR_TEMPLATES: 'srTemplates',
    SR_ACTIVE_TEMPLATE: 'srActiveTemplate',
    SELECTED_FORM: 'formsSelected'
  };

  var DEFAULT_STATE = {
    state: 'IDLE',
    page: 0,
    connected: false,
    busy: false,
    detail: '',
    updatedAt: null
  };

  var DEFAULT_SETTINGS = {
    dryRun: false
  };

  var DEFAULT_SR_STATE = {
    state: 'SR_IDLE',
    page: 0,
    total: 0,
    connected: false,
    busy: false,
    detail: '',
    updatedAt: null
  };

  function get(keys) {
    return new Promise(function (resolve) {
      if (!root.chrome || !chrome.storage || !chrome.storage.local) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, function (items) {
        resolve(items || {});
      });
    });
  }

  function set(items) {
    return new Promise(function (resolve, reject) {
      if (!root.chrome || !chrome.storage || !chrome.storage.local) {
        resolve();
        return;
      }
      chrome.storage.local.set(items, function () {
        var error = root.chrome.runtime && chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve();
      });
    });
  }

  var Storage = {
    KEYS: KEYS,
    DEFAULT_STATE: DEFAULT_STATE,
    DEFAULT_SR_STATE: DEFAULT_SR_STATE,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    get: get,
    set: set,
    getProfile: function () {
      return get(KEYS.PROFILE).then(function (items) {
        return items[KEYS.PROFILE] || null;
      });
    },
    saveProfile: function (profile) {
      return set({ upsProfile: profile });
    },
    getState: function () {
      return get(KEYS.STATE).then(function (items) {
        return Object.assign({}, DEFAULT_STATE, items[KEYS.STATE] || {});
      });
    },
    saveState: function (state) {
      return set({
        upsState: Object.assign({}, state, { updatedAt: Date.now() })
      });
    },
    getSettings: function () {
      return get(KEYS.SETTINGS).then(function (items) {
        return Object.assign({}, DEFAULT_SETTINGS, items[KEYS.SETTINGS] || {});
      });
    },
    saveSettings: function (settings) {
      return set({ upsSettings: settings });
    },
    getLogs: function () {
      return get(KEYS.LOGS).then(function (items) {
        return items[KEYS.LOGS] || [];
      });
    },
    appendLog: function (entry) {
      return get(KEYS.LOGS)
        .then(function (items) {
          var logs = items[KEYS.LOGS] || [];
          var clean = Object.assign({}, entry, {
            form: entry.form || (entry.source === 'serverroom' ? 'serverroom' : 'ups')
          });
          logs.push(clean);
          return set({ upsLogs: logs.slice(-200) });
        })
        .catch(function () {
          /* storage failure must never break the caller */
        });
    },
    clearLogs: function () {
      return set({ upsLogs: [] });
    },
    getServerRoomProfile: function () {
      return get(KEYS.SR_PROFILE).then(function (items) {
        return items[KEYS.SR_PROFILE] || null;
      });
    },
    saveServerRoomProfile: function (profile) {
      return set({ srProfile: profile });
    },
    getServerRoomState: function () {
      return get(KEYS.SR_STATE).then(function (items) {
        return Object.assign({}, DEFAULT_SR_STATE, items[KEYS.SR_STATE] || {});
      });
    },
    saveServerRoomState: function (state) {
      return set({
        srState: Object.assign({}, state, { updatedAt: Date.now() })
      });
    },
    getServerRoomSettings: function () {
      return get(KEYS.SR_SETTINGS).then(function (items) {
        return Object.assign({}, DEFAULT_SETTINGS, items[KEYS.SR_SETTINGS] || {});
      });
    },
    saveServerRoomSettings: function (settings) {
      return set({ srSettings: settings });
    },
    getServerRoomTemplates: function () {
      return get(KEYS.SR_TEMPLATES).then(function (items) {
        return items[KEYS.SR_TEMPLATES] || null;
      });
    },
    saveServerRoomTemplates: function (templates) {
      return set({ srTemplates: templates });
    },
    getServerRoomActiveTemplate: function () {
      return get(KEYS.SR_ACTIVE_TEMPLATE).then(function (items) {
        return items[KEYS.SR_ACTIVE_TEMPLATE] || '';
      });
    },
    saveServerRoomActiveTemplate: function (code) {
      return set({ srActiveTemplate: String(code || '') });
    },
    getSelectedForm: function () {
      return get(KEYS.SELECTED_FORM).then(function (items) {
        return items[KEYS.SELECTED_FORM] === 'serverroom' ? 'serverroom' : 'ups';
      });
    },
    saveSelectedForm: function (formKey) {
      return set({ formsSelected: formKey === 'serverroom' ? 'serverroom' : 'ups' });
    }
  };

  NS.Storage = Storage;
})(typeof globalThis !== 'undefined' ? globalThis : this);
