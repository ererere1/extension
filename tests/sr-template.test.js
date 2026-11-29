const fs = require('fs');
const vm = require('vm');
const nodePath = require('path');
const base = nodePath.resolve(__dirname, '..') + '/';
let store = {};

const context = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  NodeFilter: { SHOW_TEXT: 4 },
  Event: function Event() {},
  chrome: {
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((key) => {
            if (Object.prototype.hasOwnProperty.call(store, key)) out[key] = store[key];
          });
          cb(out);
        },
        set(values, cb) {
          store = Object.assign({}, store, values);
          if (cb) cb();
        }
      },
      onChanged: { addListener() {} }
    }
  }
};
context.globalThis = context;
vm.createContext(context);
['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/sr-template.js'].forEach((file) => {
  vm.runInContext(fs.readFileSync(base + file, 'utf8'), context, { filename: file });
});

const NS = context.UPSAutomation;
let failures = 0;
function assert(condition, name) {
  if (condition) console.log('PASS', name);
  else { failures++; console.log('FAIL', name); }
}

const seed = NS.ServerRoomTemplate.create('D350');
assert(seed.branchCode === 'd350', 'branch code normalized');
assert(seed.pages.length === 6, 'template has 6 pages');
assert(seed.pages.every((page, index) => page.page === index + 1), 'pages numbered 1 to 6');
assert(seed.pages.every((page) => page.questions.length > 0), 'every page has questions');
assert(seed.pages[1].questions.some((question) => question.id === 'q5'), 'page 2 contains q5');
assert(seed.pages[0].questions[0].label === '1. Area', 'page 1 identity has number');
assert(seed.pages[1].questions[0].label.indexOf('5. ') === 0, 'questions carry form number');
assert(seed.pages[5].questions.some((question) => question.id === 'q36'), 'page 6 contains q36');

seed.profile.area = 'DKI 1';
seed.profile.branchName = 'dso-majapahit';
seed.profile.tier = 'Tier 2';
seed.pages[1].questions[0].answer = 'Tidak';
seed.pages[1].questions[0].answerIndex = 1;
const restored = NS.ServerRoomTemplate.normalize(JSON.parse(JSON.stringify(seed)));
assert(restored.pages[1].questions[0].answer === 'Tidak', 'answer preserved');
assert(restored.pages[1].questions[1].answer === 'Ya', 'default template answer is preserved');
assert(restored.profile.area === 'DKI 1' && restored.profile.tier === 'Tier 2', 'page 1 profile preserved');
const invalid = JSON.parse(JSON.stringify(seed));
invalid.pages[1].questions[0].answer = 'Tidak ada';
invalid.pages[1].questions[0].answerIndex = -1;
assert(NS.ServerRoomTemplate.normalize(invalid).pages[1].questions[0].answer === 'Ya', 'invalid answer falls back to default');

const legacy = NS.ServerRoomTemplate.create('d350');
legacy.pages[1].questions[2].answer = 'Tidak Ada Rak Server  UPS';
legacy.pages[1].questions[2].answerIndex = -1;
legacy.pages[1].questions[0].label = 'Apakah UPS berfungsi dalam keadaan normal dan terpasang kabel RS232/USB ke server VM?';
const recovered = NS.ServerRoomTemplate.normalize(legacy);
assert(recovered.pages[1].questions[2].answer === 'Tidak Ada Rak Server & UPS', 'legacy answer recovered to exact option');
assert(recovered.pages[1].questions[0].label.indexOf('5. ') === 0, 'legacy label gets form number');
assert(NS.ServerRoomTemplate.normalizeTemplates([seed, seed]).length === 1, 'duplicate branch codes removed');
assert(!NS.ServerRoomTemplate.validate({ branchCode: '' }).valid, 'empty branch code rejected');

NS.Storage.saveServerRoomTemplates([seed])
  .then(() => NS.Storage.saveServerRoomActiveTemplate('D350'))
  .then(() => Promise.all([
    NS.Storage.getServerRoomTemplates(),
    NS.Storage.getServerRoomActiveTemplate()
  ]))
  .then((values) => {
    const stored = values[0];
    assert(!!stored && stored.length === 1, 'templates persisted in storage');
    assert(stored[0].pages.length === 6, 'stored template keeps 6 pages');
    assert(values[1] === 'D350', 'active template code persisted');
    console.log(failures === 0 ? 'ALL TEMPLATE TESTS PASSED' : failures + ' TEMPLATE TESTS FAILED');
    process.exit(failures === 0 ? 0 : 1);
  }).catch((error) => {
  console.log('FAIL template storage threw: ' + (error && error.stack ? error.stack : error));
  process.exit(1);
});
