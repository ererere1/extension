(function () {
  'use strict';

  var NS = (window.UPSAutomation = window.UPSAutomation || {});
  var Validators = NS.Validators;
  var Storage = NS.Storage;
  var Logger = NS.Logger;

  var form = document.getElementById('profileForm');
  var status = document.getElementById('profileStatus');
  var editButton = document.getElementById('edit');
  var inputs = Array.prototype.slice.call(document.querySelectorAll('input, select'));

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
      input.value = typeof profile[input.name] === 'string' ? profile[input.name] : '';
    });
  }

  function loadProfile(announce) {
    return Storage.getServerRoomProfile().then(function (profile) {
      fillForm(profile);
      if (profile && profile.savedAt) {
        setStatus('Tersimpan · ' + new Date(profile.savedAt).toLocaleString('id-ID'), 'ok');
      } else if (profile) {
        setStatus('Profil tersimpan', 'ok');
      } else {
        setStatus('Belum disimpan', 'empty');
      }
      setDisabled(!!profile);
      if (announce && profile) Logger.info('Profil Server Room dimuat.', 'settings');
      return profile;
    });
  }

  function saveProfile() {
    var raw = {};
    inputs.forEach(function (input) { raw[input.name] = input.value; });
    var validation = Validators.validateServerRoomProfile(raw);
    if (!validation.valid) {
      showErrors(validation.errors);
      setStatus('Validasi gagal', 'error');
      return;
    }
    clearErrors();
    var profile = Object.assign({}, validation.value, { savedAt: Date.now() });
    Storage.saveServerRoomProfile(profile).then(function () {
      setStatus('Tersimpan · ' + new Date(profile.savedAt).toLocaleString('id-ID'), 'ok');
      setDisabled(true);
      Logger.info('Profil Server Room disimpan.', 'settings');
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
  editButton.addEventListener('click', enableEditing);
  document.getElementById('load').addEventListener('click', function () { loadProfile(true); });

  loadProfile(false);
})();
