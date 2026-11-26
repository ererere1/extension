const fs = require('fs');
const vm = require('vm');
const nodePath = require('path');
const base = nodePath.resolve(__dirname, '..') + '/';
const UPS_URL = 'https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UNUNQR0ZZSFNSTjExTEJUQ1lNTU9YTFlYNy4u&route=shorturl';

const assert = {
  ok(value, message) {
    if (!value) throw new Error('FAIL ' + message);
    console.log('PASS ' + message);
  }
};

let listener = null;
const received = [];
const ctx = {
  console,
  Promise,
  setTimeout,
  document: { location: { href: UPS_URL, hostname: 'forms.cloud.microsoft' } },
  chrome: {
    runtime: {
      lastError: null,
      sendMessage() {},
      onMessage: { addListener(fn) { listener = fn; } }
    },
    storage: {
      local: {
        get(keys, callback) { callback({}); },
        set(values, callback) { if (callback) callback(); }
      }
    }
  }
};
ctx.globalThis = ctx;
vm.createContext(ctx);
['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/forms.js'].forEach((file) => {
  vm.runInContext(fs.readFileSync(base + file, 'utf8'), ctx, { filename: file });
});
ctx.UPSAutomation.PageController = function PageController() {
  this.doc = ctx.document;
  this.busy = false;
  this.init = function () {};
  this.start = function (profile) {
    received.push(profile);
    return Promise.resolve({ ok: true, form: 'ups' });
  };
  this.scan = function () { return {}; };
  this.continueToPage3 = function () { return Promise.resolve({ ok: true }); };
  this.setPaused = function () {};
  this.stop = function () {};
};

vm.runInContext(fs.readFileSync(base + 'content/index.js', 'utf8'), ctx, {
  filename: 'content/index.js'
});

function send(message) {
  return new Promise((resolve) => {
    listener(message, {}, resolve);
  });
}

const profile = {
  branchName: 'Cabang Uji',
  branchCode: 'UPS-001',
 alamat: 'Jalan Uji'
};

send({
  type: 'UPS_COMMAND',
  payload: {
    command: 'START',
    payload: { profile, form: 'ups' }
  }
}).then((result) => {
  assert.ok(result && result.ok, 'START melalui UPS_COMMAND berhasil');
  assert.ok(received.length === 1, 'START diterima tepat sekali');
  assert.ok(received[0] === profile, 'profil diteruskan ke controller tanpa kehilangan field');
  return send({
    type: 'UPS_COMMAND',
    payload: {
      command: 'START',
      payload: { profile, form: 'serverroom' }
    }
  });
}).then((result) => {
  assert.ok(result && result.ok === false, 'perintah form lain ditolak');
  assert.ok(received.length === 1, 'perintah form lain tidak memanggil controller UPS');
  console.log('ALL CONTENT ENVELOPE TESTS PASSED');
}).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
