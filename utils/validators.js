(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});

  var PROFILE_FIELDS = [
    'tagId', 'branchName', 'branchCode', 'tier', 'location',
    'lastCheckDate', 'healthyCheck', 'panelCheck', 'fanCheck', 'temperature'
  ];

  var CHOICE_DEFAULTS = ['healthyCheck', 'panelCheck', 'fanCheck'];

  var LABELS = {
    tagId: 'Tag ID / Serial Number UPS',
    branchName: 'Nama Cabang',
    branchCode: 'Kode Cabang',
    tier: 'Cabang Tier',
    location: 'Lokasi UPS',
    lastCheckDate: 'Terakhir Pengecekan UPS',
    healthyCheck: 'Hasil Healthy Check',
    panelCheck: 'Kondisi Panel & Indikator UPS',
    fanCheck: 'Kondisi Fan UPS',
    temperature: 'Suhu Ruangan Server'
  };

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[\u2018\u2019\u201c\u201d]/g, '')
      .replace(/[^a-z0-9\s/().\-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function matchesText(text, keywords) {
    var normalized = normalizeText(text);
    if (!normalized) return false;
    return keywords.some(function (keyword) {
      var needle = normalizeText(keyword);
      if (!needle) return false;
      return normalized === needle || normalized.indexOf(needle) !== -1;
    });
  }

  function matchScore(text, keywords) {
    var normalized = normalizeText(text);
    var best = 0;
    keywords.forEach(function (keyword) {
      var needle = normalizeText(keyword);
      if (!needle || normalized.indexOf(needle) === -1) return;
      var score = needle.length / Math.max(normalized.length, 1);
      if (normalized === needle) score += 1;
      best = Math.max(best, score);
    });
    return best;
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function parseDateParts(value) {
    var text = String(value == null ? '' : value).trim();
    var us = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (us) {
      var first = Number(us[1]);
      var second = Number(us[2]);
      var month = first;
      var day = second;
      if (first > 12 && second <= 12) {
        month = second;
        day = first;
      }
      return { month: month, day: day, year: us[3] };
    }
    var iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) return { month: Number(iso[2]), day: Number(iso[3]), year: iso[1] };
    return null;
  }

  function toInputDate(value) {
    var parts = parseDateParts(value);
    return parts
      ? parts.year + '-' + pad2(parts.month) + '-' + pad2(parts.day)
      : String(value == null ? '' : value).trim();
  }

  function toDisplayDate(value) {
    var parts = parseDateParts(value);
    return parts
      ? parts.month + '/' + parts.day + '/' + parts.year
      : String(value == null ? '' : value).trim();
  }

  function sanitizeProfile(profile) {
    var source = profile || {};
    var result = {};
    PROFILE_FIELDS.forEach(function (field) {
      var value = source[field];
      result[field] = typeof value === 'string'
        ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
        : '';
    });
    CHOICE_DEFAULTS.forEach(function (field) {
      if (!result[field]) result[field] = 'Normal';
    });
    return result;
  }

  function validateProfile(profile) {
    var clean = sanitizeProfile(profile);
    var errors = {};
    PROFILE_FIELDS.forEach(function (field) {
      if (!clean[field]) errors[field] = LABELS[field] + ' wajib diisi.';
    });
    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: clean
    };
  }

  function isFilled(value) {
    if (typeof value === 'number') return !isNaN(value);
    return typeof value === 'string' && value.trim().length > 0;
  }

  var AREAS = ['DKI 1', 'DKI 2', 'JABAR', 'JATENG', 'JATIM', 'IBT', 'SUMATERA'];
  var TIERS = ['Tier 1', 'Tier 2', 'Tier 3'];

  var SR_PROFILE_FIELDS = ['area', 'branchName', 'branchCode', 'tier'];

  var SR_LABELS = {
    area: 'Area',
    branchName: 'Nama Cabang',
    branchCode: 'Kode Cabang',
    tier: 'Cabang Tier'
  };

  function matchChoice(value, options) {
    var needle = normalizeText(value);
    if (!needle) return '';
    for (var i = 0; i < options.length; i += 1) {
      if (normalizeText(options[i]) === needle) return options[i];
    }
    return '';
  }

  function sanitizeServerRoomProfile(profile) {
    var source = profile || {};
    var result = {};
    SR_PROFILE_FIELDS.forEach(function (field) {
      var value = source[field];
      result[field] = typeof value === 'string'
        ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
        : '';
    });
    result.area = matchChoice(result.area, AREAS);
    result.tier = matchChoice(result.tier, TIERS);
    return result;
  }

  function validateServerRoomProfile(profile) {
    var clean = sanitizeServerRoomProfile(profile);
    var errors = {};
    SR_PROFILE_FIELDS.forEach(function (field) {
      if (!clean[field]) errors[field] = SR_LABELS[field] + ' wajib diisi.';
    });
    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: clean
    };
  }

  var Validators = {
    PROFILE_FIELDS: PROFILE_FIELDS,
    CHOICE_DEFAULTS: CHOICE_DEFAULTS,
    LABELS: LABELS,
    toInputDate: toInputDate,
    toDisplayDate: toDisplayDate,
    normalizeText: normalizeText,
    matchesText: matchesText,
    matchScore: matchScore,
    sanitizeProfile: sanitizeProfile,
    validateProfile: validateProfile,
    AREAS: AREAS,
    TIERS: TIERS,
    SR_PROFILE_FIELDS: SR_PROFILE_FIELDS,
    SR_LABELS: SR_LABELS,
    sanitizeServerRoomProfile: sanitizeServerRoomProfile,
    validateServerRoomProfile: validateServerRoomProfile,
    isFilled: isFilled
  };

  NS.Validators = Validators;
})(typeof globalThis !== 'undefined' ? globalThis : this);
