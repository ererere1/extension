(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var MAX_LOGS = 200;
  var SENSITIVE = /(cookie|password|passwd|token|bearer|authorization|otp|credential)/i;

  var Logger = {
    mode: 'local',
    setMode: function (mode) {
      Logger.mode = mode === 'relay' ? 'relay' : 'local';
    },
    sanitize: function (message) {
      var text = String(message == null ? '' : message).replace(/\s+/g, ' ').trim();
      if (SENSITIVE.test(text)) return '[redacted]';
      return text.slice(0, 300);
    },
    log: function (level, message, source) {
      var entry = {
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        time: Date.now(),
        level: level || 'info',
        source: source || 'system',
        message: Logger.sanitize(message)
      };
      if (Logger.mode === 'relay' && root.chrome && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage({ type: 'UPS_LOG', payload: entry });
        } catch (error) {
          /* logging must never break automation */
        }
        return entry;
      }
      NS.Storage.appendLog(entry);
      return entry;
    },
    info: function (message, source) {
      return Logger.log('info', message, source);
    },
    warn: function (message, source) {
      return Logger.log('warn', message, source);
    },
    error: function (message, source) {
      return Logger.log('error', message, source);
    }
  };

  NS.Logger = Logger;
})(typeof globalThis !== 'undefined' ? globalThis : this);
