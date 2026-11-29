const fs = require('fs');
const vm = require('vm');
const nodePath = require('path');
const path = nodePath.resolve(__dirname, '..') + '/';

const context = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  NodeFilter: { SHOW_TEXT: 4 },
  Event: function Event() {},
  HTMLInputElement: function HTMLInputElement() {},
  HTMLTextAreaElement: function HTMLTextAreaElement() {},
  chrome: { storage: { local: { get(k, cb) { cb({}); }, set(v, cb) { cb && cb(); } } } }
};
context.globalThis = context;
vm.createContext(context);

['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/forms.js', 'content/detector.js', 'content/recognizer.js', 'content/checklist-engine.js', 'content/date-guard.js'].forEach((file) => {
  vm.runInContext(fs.readFileSync(path + file, 'utf8'), context, { filename: file });
});

const NS = context.UPSAutomation;
let failures = 0;
function assert(condition, name) {
  if (condition) console.log('PASS', name);
  else { failures++; console.log('FAIL', name); }
}

assert(NS.Validators.normalizeText('TIDÁK NORMÁL') === 'tidak normal', 'normalize accents/case');
assert(NS.Validators.matchesText('Kode Cabang (D350)', ['kode cabang', 'branch code']), 'keyword match');
assert(!NS.Validators.matchesText('Cabang Tier', ['kode cabang']), 'keyword negative');

const validation = NS.Validators.validateProfile({
  branchName: 'DSO-Majapahit', branchCode: 'D350', tier: 'Tier 1',
  tagId: 'IT000123123/S31214LNUM13312', location: 'Ruang Server',
  lastCheckDate: '11/23/2026', temperature: '24'
});
assert(validation.valid, 'profile validation valid');
assert(!NS.Validators.validateProfile({}).valid, 'profile validation rejects empty');
assert(NS.Validators.PROFILE_FIELDS.indexOf('area') === -1, 'area field removed');
assert(NS.Validators.LABELS.tagId === 'Tag ID / Serial Number UPS', 'tag id label used');
assert(validation.value.healthyCheck === 'Normal' && validation.value.panelCheck === 'Normal' && validation.value.fanCheck === 'Normal', 'page 2 checks default to Normal');
assert(NS.Validators.toInputDate('11/23/2026') === '2026-11-23', 'date converted to input value');
assert(NS.Validators.toInputDate('2026-11-23') === '2026-11-23', 'iso date unchanged');
assert(NS.Validators.toDisplayDate('2026-11-23') === '11/23/2026', 'date converted to M/d/yyyy');
assert(NS.Validators.toDisplayDate('23/11/2026') === '11/23/2026', 'D/M/yyyy swapped to M/d/yyyy');

function group(labels, selectedIndex) {
  return { options: labels.map((label, i) => ({ label, checked: i === selectedIndex })) };
}
let g1 = group(['Normal', 'Tidak Normal'], 0);
let g2 = group(['Tidak Normal', 'Normal'], 1);
assert(NS.Recognizer.findOptionByLabel(g1, 'Normal').label === 'Normal', 'option Normal first order');
assert(NS.Recognizer.findOptionByLabel(g1, 'Tidak Normal').label === 'Tidak Normal', 'option Tidak Normal first order');
assert(NS.Recognizer.findOptionByLabel(g2, 'Normal').label === 'Normal', 'option Normal reversed order');
assert(NS.Recognizer.findOptionByLabel(g2, 'Tidak Normal').label === 'Tidak Normal', 'option Tidak Normal reversed order');
assert(NS.Recognizer.verifySelectedOption(g1, 'Tidak Normal').selected === false, 'verify unselected');
assert(NS.Recognizer.verifySelectedOption(group(['Normal', 'Tidak Normal'], 1), 'Tidak Normal').selected === true, 'verify selected reversed');

const doc = {
  body: { innerText: 'Page 1 of 3  Tag ID / Serial Number UPS  Nama Cabang' },
  querySelectorAll() { return []; },
  location: { hostname: 'forms.cloud.microsoft' }
};
assert(NS.Detector.detectPage(doc).page === 1, 'detect page indicator');
const uploadDoc = {
  body: { innerText: 'Page 2 of 2  Unggah bukti pengecekan UPS  Submit' },
  querySelectorAll() { return []; },
  location: { hostname: 'forms.cloud.microsoft' }
};
assert(NS.Detector.detectPage(uploadDoc).page === 3, 'upload view overrides page 2 marker');
assert(NS.Detector.isFormsHost(doc), 'forms host check');

const sanitized = NS.Logger.sanitize('cookie=abc password=xyz token=123');
assert(sanitized === '[redacted]', 'logger redaction');

const ups = NS.Forms.TARGETS.ups;
const serverRoom = NS.Forms.TARGETS.serverroom;
assert(ups.id !== serverRoom.id, 'two forms use different form ids');
assert(NS.Forms.detectFormKey(ups.url) === 'ups', 'ups url detected by id');
assert(NS.Forms.detectFormKey(serverRoom.url) === 'serverroom', 'server room url detected by id');
assert(NS.Forms.detectFormKey('https://forms.cloud.microsoft/pages/responsepage.aspx?id=unknown') === '', 'unknown form id rejected');
assert(NS.Forms.isFormsHost('https://forms.cloud.microsoft/pages/responsepage.aspx?id=unknown'), 'forms host recognized');
assert(!NS.Forms.isFormsHost('https://example.com/'), 'external host rejected');

const srValidation = NS.Validators.validateServerRoomProfile({
  area: 'dki 1', branchName: 'dso-majapahit', branchCode: 'd350', tier: 'tier 2'
});
assert(srValidation.valid, 'server room profile validation valid');
assert(srValidation.value.area === 'DKI 1' && srValidation.value.tier === 'Tier 2', 'area and tier canonicalized');
assert(NS.Validators.validateServerRoomProfile({
  area: 'JATIM', branchName: 'x', branchCode: 'y', tier: 'Tier 1'
}).value.area === 'JATIM+', 'JATIM+ option canonicalized');
assert(!NS.Validators.validateServerRoomProfile({
  area: 'IBT', branchName: 'x', branchCode: 'y', tier: 'Tier 1'
}).valid, 'IBT removed from area options');
assert(!NS.Validators.validateServerRoomProfile({ area: 'Unknown', branchName: 'x', branchCode: 'y', tier: 'Tier 1' }).valid, 'invalid area rejected');
assert(!NS.Validators.validateServerRoomProfile({ area: 'JABAR' }).valid, 'server room profile rejects empty fields');

const workerContext = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  chrome: {
    runtime: { onInstalled: { addListener() {} }, onMessage: { addListener() {} } },
    tabs: { query(q, cb) { cb([]); }, create(u, cb) { cb({ id: 1 }); }, sendMessage() {}, update() {} },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    storage: { local: { get(k, cb) { cb({}); }, set(v, cb) { cb && cb(); } } }
  },
  importScripts() {
    ['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/sr-template.js', 'utils/forms.js'].forEach((file) => {
      vm.runInContext(fs.readFileSync(path + file, 'utf8'), workerContext, { filename: file });
    });
  }
};
workerContext.globalThis = workerContext;
vm.createContext(workerContext);
vm.runInContext(fs.readFileSync(path + 'background/service-worker.js', 'utf8'), workerContext, { filename: 'background/service-worker.js' });
assert(!!workerContext.UPSAutomation.Storage, 'service worker loads storage util');
assert(!!workerContext.UPSAutomation.Logger, 'service worker loads logger util');
assert(!!workerContext.UPSAutomation.Validators, 'service worker loads validators util');
assert(!!workerContext.UPSAutomation.ServerRoomTemplate, 'service worker loads server room template util');
assert(!!workerContext.UPSAutomation.Forms, 'service worker loads forms registry');

console.log(failures === 0 ? 'ALL TESTS PASSED' : failures + ' TESTS FAILED');
process.exit(failures === 0 ? 0 : 1);
