(function () {
  'use strict';

  var NS = (window.UPSAutomation || {});
  var Validators = NS.Validators;
  var Storage = NS.Storage;
  var Logger = NS.Logger;

  var form = document.getElementById('profileForm');
  var status = document.getElementById('profileStatus');
  var editButton = document.getElementById('edit');
  var inputs = Array.prototype.slice.call(document.querySelectorAll('input, select'));
  var defaults = Validators.CHOICE_DEFAULTS.reduce(function (result, field) {
    result[field] = 'Normal';
    return result;
  }, {});

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'status status-' + (kind || 'empty');
  }

  function setDisabled(disabled) {
    inputs.forEach(function (input) { input.disabled = disabled; });
  }

  function clearErrors() {
    document.querySelectorAll('.error').forEach(function (node) { node.textContent = ''; });
    inputs.forEach(function (input) { input.classList.remove('invalid'); });
  }

  function showErrors(errors) {
    clearErrors();
    Object.keys(errors).forEach(function (field) {
      var target = document.querySelector('[data-error="' + field + '"]');
      var input = document.querySelector('[name="' + field + '"]');
      if (target) target.textContent = errors[field];
      if (input) input.classList.add('invalid');
    });
  }

  function fillForm(profile) {
    if (!profile) return;
    inputs.forEach(function (input) {
      var stored = profile[input.name];
      input.value = typeof stored === 'string' ? stored : (defaults[input.name] || '');
    });
  }

  function loadProfile(announce) {
    return Storage.getProfile().then(function (profile) {
      fillForm(profile);
      if (profile && profile.savedAt) {
        setStatus('Tersimpan · ' + new Date(profile.savedAt).toLocaleString('id-ID'), 'ok');
      } else if (profile) {
        setStatus('Profil tersimpan', 'ok');
      } else {
        setStatus('Belum disimpan', 'empty');
      }
      setDisabled(!!profile);
      if (announce && profile) Logger.info('Profil cabang dimuat.', 'settings');
      return profile;
    });
  }

  function saveProfile() {
    var raw = {};
    inputs.forEach(function (input) { raw[input.name] = input.value; });
    var validation = Validators.validateProfile(raw);
    if (!validation.valid) {
      showErrors(validation.errors);
      setStatus('Validasi gagal', 'error');
      return;
    }
    clearErrors();
    var profile = Object.assign({}, validation.value, { savedAt: Date.now() });
    Storage.saveProfile(profile).then(function () {
      setStatus('Tersimpan · ' + new Date(profile.savedAt).toLocaleString('id-ID'), 'ok');
      setDisabled(true);
      Logger.info('Profil cabang disimpan.', 'settings');
    }).catch(function () {
      setStatus('Gagal menyimpan', 'error');
    });
  }

  function enableEditing() {
    setDisabled(false);
    setStatus('Mode edit', 'empty');
    var first = inputs.find(function (input) { return !input.value; }) || inputs[0];
    first.focus();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    saveProfile();
  });

  var editCheck = document.getElementById('editCheck');
  var saveCheck = document.getElementById('saveCheck');
  editButton.addEventListener('click', enableEditing);
  if (editCheck) editCheck.addEventListener('click', enableEditing);
  if (saveCheck) saveCheck.addEventListener('click', saveProfile);

  document.getElementById('load').addEventListener('click', function () {
    loadProfile(true);
  });

  loadProfile(false);
})();
