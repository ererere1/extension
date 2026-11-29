(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  if (!root.FormsAutomation) root.FormsAutomation = NS;

  var TARGETS = {
    ups: {
      key: 'ups',
      name: 'UPS Automation',
      shortName: 'UPS',
      id: '4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UNUNQR0ZZSFNSTjExTEJUQ1lNTU9YTFlYNy4u',
      url: 'https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UNUNQR0ZZSFNSTjExTEJUQ1lNTU9YTFlYNy4u&route=shorturl',
      optionsPage: 'settings/profile.html'
    },
    serverroom: {
      key: 'serverroom',
      name: 'Server Room 2026',
      shortName: 'Server Room',
      id: '4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UME5KQklBUlBHQUcyQ1BESVE5TDFEWUtLUC4u',
      url: 'https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UME5KQklBUlBHQUcyQ1BESVE5TDFEWUtLUC4u&route=shorturl',
      optionsPage: 'settings/server-room.html'
    }
  };

  var HOST_PATTERN = 'https://forms.cloud.microsoft/*';
  var CONTENT_VERSION = 'template-final-v8';

  function list() {
    return [TARGETS.ups, TARGETS.serverroom];
  }

  function get(key) {
    return Object.prototype.hasOwnProperty.call(TARGETS, key) ? TARGETS[key] : null;
  }

  function isFormsHost(input) {
    var text = String(input == null ? '' : input);
    try {
      var hostname = text.indexOf('://') !== -1
        ? String(new URL(text).hostname).toLowerCase()
        : text.toLowerCase();
      return hostname === 'forms.cloud.microsoft' || hostname.endsWith('.forms.cloud.microsoft');
    } catch (error) {
      return /(^|\/\/)forms\.cloud\.microsoft(\/|$)/i.test(text);
    }
  }

  function formIdFromUrl(url) {
    var text = String(url == null ? '' : url);
    var marker = text.indexOf('?');
    if (marker === -1) return '';
    var query = text.slice(marker + 1).split('#')[0];
    var parts = query.split('&');
    for (var i = 0; i < parts.length; i += 1) {
      var pair = parts[i].split('=');
      var name = pair[0];
      try { name = decodeURIComponent(name); } catch (error) { name = pair[0]; }
      if (name !== 'id') continue;
      var value = pair.slice(1).join('=');
      try { value = decodeURIComponent(value); } catch (error) { value = pair.slice(1).join('='); }
      return value;
    }
    return '';
  }

  function detectForm(url) {
    var id = formIdFromUrl(url);
    if (!id) return null;
    var found = list().filter(function (target) { return target.id === id; })[0];
    return found || null;
  }

  function detectFormKey(url) {
    var target = detectForm(url);
    return target ? target.key : '';
  }

  function urlFor(key) {
    var target = get(key);
    return target ? target.url : '';
  }

  function nameFor(key) {
    var target = get(key);
    return target ? target.name : 'Formulir tidak dikenali';
  }

  function isTargetUrl(url, key) {
    return detectFormKey(url) === key;
  }

  NS.Forms = {
    HOST_PATTERN: HOST_PATTERN,
    CONTENT_VERSION: CONTENT_VERSION,
    TARGETS: TARGETS,
    list: list,
    get: get,
    isFormsHost: isFormsHost,
    formIdFromUrl: formIdFromUrl,
    detectForm: detectForm,
    detectFormKey: detectFormKey,
    urlFor: urlFor,
    nameFor: nameFor,
    isTargetUrl: isTargetUrl
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
