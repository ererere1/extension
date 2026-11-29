(function (root) {
  'use strict';

  if (root.__formsAutomationBooted) return;
  root.__formsAutomationBooted = true;

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var Storage = NS.Storage;
  var doc = typeof document !== 'undefined' ? document : null;
  var url = doc && doc.location && doc.location.href
    ? doc.location.href
    : (root.location && root.location.href) || '';
  var target = NS.Forms.detectForm(url);

  if (!target) return;

  var formKey = target.key;
  var isServerRoom = formKey === 'serverroom';
  var controller = isServerRoom ? new NS.ServerRoomController() : new NS.PageController();
  root.__upsAutomationController = controller;
  root.__formsAutomationEngine = controller;

  var settingsPromise = isServerRoom ? Storage.getServerRoomSettings() : Storage.getSettings();
  settingsPromise.then(function (settings) {
    controller.init(settings.dryRun !== false);
  });

  function matchesForm(payload) {
    return !payload.form || payload.form === formKey;
  }

  function handleCommand(message) {
    var data = message.payload || {};
    if (!matchesForm(data)) {
      return Promise.resolve({ ok: false, reason: 'Perintah ditujukan untuk formulir lain.' });
    }
    var command = message.command;
    if (command === 'START') return controller.start(data.profile, data.template);
    if (command === 'SCAN') return Promise.resolve(controller.scan());
    if (command === 'CONTINUE') {
      return isServerRoom ? controller.continueAutomation() : controller.continueToPage3();
    }
    if (command === 'PAUSE') {
      controller.setPaused(true);
      return Promise.resolve({ ok: true });
    }
    if (command === 'RESUME') {
      controller.setPaused(false);
      return Promise.resolve({ ok: true });
    }
    if (command === 'STOP') {
      controller.stop();
      return Promise.resolve({ ok: true });
    }
    if (command === 'SET_DRY_RUN') {
      controller.dryRun = data.enabled !== false;
      return Promise.resolve({ ok: true, dryRun: controller.dryRun });
    }
    return Promise.resolve({ ok: false, reason: 'Perintah tidak dikenali.' });
  }

  if (root.chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
      if (!message || !message.type) return false;
      if (message.type === 'UPS_PING') {
        sendResponse({
          ok: true,
          form: formKey,
          page: isServerRoom ? controller.current.page : NS.Detector.detectPage(controller.doc).page,
          kind: isServerRoom ? controller.current.kind : '',
          host: NS.Detector.isFormsHost(controller.doc),
          version: NS.Forms.CONTENT_VERSION
        });
        return false;
      }
      if (message.type === 'UPS_GET_STATUS') {
        sendResponse({
          ok: true,
          form: formKey,
          page: isServerRoom ? controller.current.page : NS.Detector.detectPage(controller.doc).page,
          dryRun: controller.dryRun,
          busy: controller.busy
        });
        return false;
      }
      if (message.type === 'UPS_COMMAND') {
        var incoming = message.payload || {};
        if (!matchesForm(incoming.payload || {})) {
          sendResponse({ ok: false, reason: 'Perintah ditujukan untuk formulir lain.' });
          return false;
        }
        handleCommand(incoming).then(function (result) {
          sendResponse(result);
        }).catch(function () {
          sendResponse({ ok: false, reason: 'Kesalahan pada content script.' });
        });
        return true;
      }
      return false;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
