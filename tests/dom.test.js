const fs = require('fs');
const vm = require('vm');
const nodePath = require('path');
const base = nodePath.resolve(__dirname, '..') + '/';
const NSFormsUrl = 'https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UNUNQR0ZZSFNSTjExTEJUQ1lNTU9YTFlYNy4u&route=shorturl';

function makeContext() {
  function Node(kind, text) {
    this.nodeType = kind === 'text' ? 3 : 1;
    this.nodeValue = text || '';
    this.children = [];
    this.attributes = {};
    this.parentElement = null;
    this.tagName = kind === 'text' ? '#text' : (kind || 'DIV').toUpperCase();
    this.ownerDocument = null;
    this._text = '';
  }
  Node.prototype.appendChild = function (child) {
    child.parentElement = this;
    if (this.nodeType === 3) this.nodeValue += child.nodeValue || '';
    else this.children.push(child);
    return child;
  };
  Node.prototype.setAttribute = function (name, value) { this.attributes[name] = String(value); };
  Node.prototype.getAttribute = function (name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; };
  Node.prototype.getClientRects = function () { return [{}]; };
  Node.prototype.click = function () { this._clicked = true; };
  Object.defineProperty(Node.prototype, 'textContent', {
    get() {
      if (this.nodeType === 3) return this.nodeValue;
      return this.children.map((c) => c.textContent).join(' ') + (this._text ? ' ' + this._text : '');
    }
  });
  Object.defineProperty(Node.prototype, 'innerText', { get() { return undefined; } });

  function Input(type) {
    Node.call(this, 'input');
    this.type = type;
    this.name = '';
    this.checked = false;
    this._v = '';
    this.isContentEditable = false;
  }
  Input.prototype = Object.create(Node.prototype);
  Input.prototype.constructor = Input;
  Object.defineProperty(Input.prototype, 'value', {
    get() { return this._v; },
    set(value) { this._v = String(value); },
    configurable: true
  });

  function matchesSelector(el, selector) {
    return selector.split(',').some((part) => {
      const s = part.trim();
      if (s === '*') return true;
      if (['input', 'textarea', 'button', 'select', 'option', 'div', 'span', 'td', 'a'].indexOf(s) !== -1) {
        return el.tagName === s.toUpperCase();
      }
      if (s === '[role]') return !!el.getAttribute('role');
      if (s.indexOf('[role="') === 0) return el.getAttribute('role') === s.slice(7, -1);
      if (s === '[contenteditable="true"]') return el.getAttribute('contenteditable') === 'true';
      if (s === '[role="button"]') return el.getAttribute('role') === 'button';
      if (s === 'input[type="file"]') return el.tagName === 'INPUT' && el.type === 'file';
      if (s === 'input[type="button"]') return el.tagName === 'INPUT' && el.type === 'button';
      if (s === 'a') return el.tagName === 'A';
      return false;
    });
  }
  Node.prototype.querySelectorAll = function (selector) {
    const out = [];
    (function walk(node) {
      node.children.forEach((child) => {
        if (matchesSelector(child, selector)) out.push(child);
        walk(child);
      });
    })(this);
    return out;
  };

  function textNode(text) {
    const node = new Node('text', text);
    node.nodeValue = text;
    return node;
  }

  const listeners = {};
  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    NodeFilter: { SHOW_TEXT: 4 },
    getComputedStyle() { return { display: 'block', visibility: 'visible' }; },
    Event: function Event() {},
    HTMLInputElement: Input,
    HTMLTextAreaElement: function HTMLTextAreaElement() {},
    MutationObserver: function MutationObserver() { this.observe = function () {}; },
    chrome: {
      runtime: {
        onMessage: { addListener(fn) { listeners.UPS = fn; } },
        sendMessage() {}
      },
      storage: { local: { get(k, cb) { cb({}); }, set(o, cb) { cb && cb(); } } }
    }
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/forms.js', 'content/detector.js', 'content/recognizer.js', 'content/date-picker.js', 'content/profile-filler.js', 'content/checklist-engine.js', 'content/date-guard.js', 'content/navigation.js', 'content/serverroom/detector.js', 'content/serverroom/question-scanner.js', 'content/serverroom/profile-filler.js', 'content/serverroom/controller.js'].forEach((file) => {
    vm.runInContext(fs.readFileSync(base + file, 'utf8'), ctx, { filename: file });
  });

  const doc = {
    body: new Node('body'),
    location: {
      hostname: 'forms.cloud.microsoft',
      href: NSFormsUrl
    },
    getElementById() { return null; },
    createTreeWalker(origin) {
      const nodes = [];
      (function walk(node) {
        node.children.forEach((child) => {
          if (child.nodeType === 3) nodes.push(child);
          else walk(child);
        });
      })(origin);
      let index = -1;
      return { nextNode() { index += 1; return index < nodes.length ? nodes[index] : null; } };
    },
    querySelectorAll(selector) { return doc.body.querySelectorAll(selector); }
  };
  doc.body.ownerDocument = doc;
  ctx.document = doc;
  ['content/page-controller.js', 'content/index.js'].forEach((file) => {
    vm.runInContext(fs.readFileSync(base + file, 'utf8'), ctx, { filename: file });
  });
  return { ctx, doc, Node, Input, textNode, listeners };
}

const { ctx, doc, Node, Input, textNode, listeners } = makeContext();
const NS = ctx.UPSAutomation;
let failures = 0;
function assert(condition, name) {
  if (condition) console.log('PASS', name);
  else { failures++; console.log('FAIL', name); }
}
function question(label, control) {
  const div = new Node('div');
  const span = new Node('span');
  span.appendChild(textNode(label));
  div.appendChild(span);
  if (control) div.appendChild(control);
  doc.body.appendChild(div);
  return div;
}
function choiceGroup(label, options, name, type) {
  const div = new Node('div');
  const span = new Node('span');
  span.appendChild(textNode(label));
  div.appendChild(span);
  options.forEach((opt) => {
    const wrapper = new Node('label');
    wrapper.appendChild(textNode(opt.label));
    const input = new Input(type || 'radio');
    input.name = name || 'q';
    input.checked = !!opt.checked;
    wrapper.appendChild(input);
    div.appendChild(wrapper);
  });
  doc.body.appendChild(div);
  return div;
}

const tagInput = new Input('text');
question('Tag ID / Serial Number UPS', tagInput);
const branchInput = new Input('text');
question('Nama Cabang DSO', branchInput);
const codeInput = new Input('text');
question('Kode Cabang D350', codeInput);
const locationInput = new Input('text');
question('Lokasi UPS Ruang Server', locationInput);
const tierGroup = choiceGroup('Cabang Tier', [
  { label: 'Tier 1', checked: false },
  { label: 'Tier 2', checked: false },
  { label: 'Tier 3', checked: false }
], 'tier', 'checkbox');
const normalInput = new Input('radio');
const optionWrappers = choiceGroup('Kondisi fan UPS berputar / normal', [
  { label: 'Tidak Normal', checked: true },
  { label: 'Normal', checked: false }
], 'fan', 'checkbox');
const dateInput = new Input('date');
question('Terakhir Pengecekan UPS', dateInput);
const tempInput = new Input('text');
question('Suhu ruangan server', tempInput);
const healthyInput = new Input('radio');
const healthyGroup = choiceGroup('Hasil Healthy Check', [
  { label: 'Normal', checked: false }, { label: 'Tidak Normal', checked: true }
], 'healthy', 'checkbox');
const panelGroup = choiceGroup('Check kondisi panel UPS dan indikator UPS dalam keadaan normal', [
  { label: 'Normal', checked: false }, { label: 'Tidak Normal', checked: true }
], 'panel', 'checkbox');

const ctxRec = { doc, scope: doc.body, dryRun: false, used: [], navLocked: false, log() {} };
const qBranch = NS.Recognizer.findQuestionByLabel(['nama cabang'], doc, doc.body);
assert(!!qBranch, 'findQuestionByLabel by text label');
assert(qBranch && NS.Recognizer.findTextControl(qBranch) === branchInput, 'text control bound to question');

const setOk = NS.Recognizer.setValue(NS.Recognizer.findTextControl(qBranch), 'DSO-Majapahit');
assert(setOk && NS.Recognizer.readValue(branchInput) === 'DSO-Majapahit', 'setValue + readValue');

const g = NS.Recognizer.identifyRadioGroup(NS.Recognizer.findQuestionByLabel(['kondisi fan ups'], doc, doc.body));
assert(!!g && g.options.length === 2, 'identifyRadioGroup finds reversed options');
assert(NS.Recognizer.findOptionByLabel(g, 'Normal').label === 'Normal', 'findOptionByLabel ignores position');
assert(NS.Recognizer.verifySelectedOption(g, 'Tidak Normal').selected === true, 'verifySelectedOption detects user choice');

const report = NS.ChecklistEngine.inspect(ctxRec);
assert(report.fan && report.fan.complete, 'checklist recognizes selected fan option');
assert(report.healthy && report.healthy.complete, 'checklist recognizes healthy check');
assert(report.temperature && !report.temperature.complete, 'temperature detected as empty manual field');
assert(report.date && !report.date.complete, 'date detected as empty manual field');

dateInput.value = '2026-11-19';
tempInput.value = '24';
const validated = NS.ChecklistEngine.validateManual(ctxRec);
assert(validated.complete === true, 'manual validation completes after date and temperature');
assert(validated.missing.length === 0, 'no missing manual fields');
assert(NS.DateGuard.checkDate(ctxRec).filled === true, 'date guard accepts manual date');

const fillResults = NS.ProfileFiller.fillPage1({
  tagId: 'IT000123123/S31214LNUM13312',
  branchName: 'DSO-Majapahit',
  branchCode: 'D350',
  location: 'Ruang Server',
  tier: 'Tier 1'
}, ctxRec);
assert(fillResults.length === 5, 'page 1 has five fixed fields');
assert(fillResults.every((item) => item.found && item.verified), 'page 1 fields recognized and verified');
assert(tagInput.value === 'IT000123123/S31214LNUM13312', 'tag id / serial number written');
assert(locationInput.value === 'Ruang Server', 'location written');
const tierQuestion = NS.Recognizer.findQuestionByLabel(['cabang tier'], doc, doc.body);
assert(NS.Recognizer.verifySelectedOption(NS.Recognizer.identifyRadioGroup(tierQuestion), 'Tier 1').selected, 'tier checkbox selected from profile');

const page2Profile = {
  lastCheckDate: '11/23/2026',
  healthyCheck: 'Normal',
  panelCheck: 'Normal',
  fanCheck: 'Normal',
  temperature: '24'
};
const ctxFill = { doc, scope: doc.body, dryRun: false, used: [], navLocked: false, log() {} };
const page2Results = NS.ProfileFiller.fillPage2Auto(page2Profile, ctxFill);
assert(page2Results.length === 5 && page2Results.every((item) => item.found), 'page 2 fields recognized');
assert(page2Results.filter((item) => item.verified || item.picker).length === 5, 'page 2 fields queued for verification');
assert(page2Results.some((item) => item.field === 'lastCheckDate' && item.picker), 'date field uses calendar picker');
assert(tempInput.value === '24', 'page 2 temperature written');
assert(NS.Recognizer.verifySelectedOption(NS.Recognizer.identifyRadioGroup(NS.Recognizer.findQuestionByLabel(['healthy check'], doc, doc.body)), 'Normal').selected, 'healthy check set to Normal');
assert(NS.Recognizer.verifySelectedOption(NS.Recognizer.identifyRadioGroup(NS.Recognizer.findQuestionByLabel(['panel ups'], doc, doc.body)), 'Normal').selected, 'panel check set to Normal');
assert(NS.Recognizer.verifySelectedOption(NS.Recognizer.identifyRadioGroup(NS.Recognizer.findQuestionByLabel(['fan ups'], doc, doc.body)), 'Normal').selected, 'fan check set to Normal');

const textDateScope = new Node('div');
const textDateQuestion = new Node('div');
const textDateLabel = new Node('span');
textDateLabel.appendChild(textNode('Tanggal pengecekan ups cadangan'));
textDateQuestion.appendChild(textDateLabel);
const textDateInput = new Input('text');
textDateQuestion.appendChild(textDateInput);
textDateScope.appendChild(textDateQuestion);
doc.body.appendChild(textDateScope);
const ctxTextDate = { doc, scope: textDateScope, dryRun: false, used: [], navLocked: false, log() {} };
const textDateResult = NS.ProfileFiller.applyField('lastCheckDate', '11/23/2026', ctxTextDate);
assert(textDateResult.picker && textDateResult.found, 'text date routed to calendar picker');

const splitScope = new Node('div');
const splitQuestion = new Node('div');
const splitPart1 = new Node('span');
splitPart1.appendChild(textNode('Check kondisi suhu ruangan'));
const splitPart2 = new Node('span');
splitPart2.appendChild(textNode(' server'));
splitQuestion.appendChild(splitPart1);
splitQuestion.appendChild(splitPart2);
const splitInput = new Input('text');
splitQuestion.appendChild(splitInput);
splitScope.appendChild(splitQuestion);
doc.body.appendChild(splitScope);
const splitResult = NS.ProfileFiller.applyField('temperature', '24', {
  doc, scope: splitScope, dryRun: false, used: [], navLocked: false, log() {}
});
assert(splitResult.verified && splitInput.value === '24', 'split suhu label recognized as text field');

const tagFallbackScope = new Node('div');
const tagFallbackInput = new Input('text');
tagFallbackInput.setAttribute('placeholder', 'Tag ID / Serial Number UPS');
tagFallbackScope.appendChild(tagFallbackInput);
doc.body.appendChild(tagFallbackScope);
const tagFallbackResult = NS.ProfileFiller.applyField('tagId', 'IT000999', {
  doc, scope: tagFallbackScope, dryRun: false, used: [], navLocked: false, log() {}
});
assert(tagFallbackResult.verified && tagFallbackInput.value === 'IT000999', 'tag id recognized via placeholder fallback');

const deepScope = new Node('div');
let deepParent = deepScope;
for (let level = 0; level < 8; level += 1) {
  const wrap = new Node('div');
  deepParent.appendChild(wrap);
  deepParent = wrap;
}
const deepLabel = new Node('span');
deepLabel.appendChild(textNode('Pengecekan UPS Terakhir Pengecekan UPS Untuk Tier 2 dan 3 Pengecekan Terakhir yang di lakukan pada tanggal/bulan/tahun ? Please input date (M/d/yyyy) This question is required.'));
deepParent.appendChild(deepLabel);
const deepInput = new Input('text');
deepInput.setAttribute('placeholder', 'Please input date (M/d/yyyy)');
deepParent.appendChild(deepInput);
doc.body.appendChild(deepScope);
const deepResult = NS.ProfileFiller.applyField('lastCheckDate', '11/24/2026', {
  doc, scope: deepScope, dryRun: false, used: [], navLocked: false, log() {}
});
assert(deepResult.picker && deepResult.found, 'multi-line date question recognized for calendar');

const calQuestion = new Node('div');
const calLabel = new Node('span');
calLabel.appendChild(textNode('Terakhir Pengecekan UPS Please input date (M/d/yyyy)'));
calQuestion.appendChild(calLabel);
const calInput = new Input('text');
calInput.setAttribute('placeholder', 'Please input date');
calQuestion.appendChild(calInput);
const calPopup = new Node('div');
const calHeader = new Node('div');
calHeader.appendChild(textNode('November 2026'));
calPopup.appendChild(calHeader);
const calPrev = new Node('button');
calPrev.setAttribute('aria-label', 'Previous month');
calPopup.appendChild(calPrev);
const calNext = new Node('button');
calNext.setAttribute('aria-label', 'Next month');
calPopup.appendChild(calNext);
let calDay23 = null;
for (let day = 1; day <= 30; day += 1) {
  const cell = new Node('button');
  cell.appendChild(textNode(String(day)));
  if (day === 23) {
    calDay23 = cell;
    cell.click = function () {
      this._clicked = true;
      calInput.value = '11/23/2026';
      cell.setAttribute('aria-selected', 'true');
    };
  }
  calPopup.appendChild(cell);
}
doc.body.appendChild(calQuestion);
doc.body.appendChild(calPopup);
const calendarDescriptor = NS.DatePicker.detect(calQuestion, doc, true);
assert(calendarDescriptor && calendarDescriptor.root === calPopup, 'calendar detected by month header');
const calendarPromise = NS.DatePicker.setDate(calendarDescriptor, '11/23/2026', { doc, log() {} })
  .then((ok) => {
    assert(ok && calDay23._clicked && calInput.value === '11/23/2026', 'calendar day clicked from profile date');
  });

const noteQuestion = new Node('div');
const noteTitle = new Node('span');
noteTitle.setAttribute('role', 'note');
noteTitle.appendChild(textNode('Cabang Tier'));
noteQuestion.appendChild(noteTitle);
const noteOption = new Node('label');
noteOption.appendChild(textNode('Tier 1'));
const noteCheckbox = new Input('checkbox');
noteCheckbox.name = 'tier-note';
noteOption.appendChild(noteCheckbox);
noteQuestion.appendChild(noteOption);
doc.body.appendChild(noteQuestion);
const noteLookup = NS.Recognizer.findQuestionByLabel(['cabang tier'], doc, doc.body);
assert(noteLookup && noteLookup.element === noteQuestion, 'role=note does not truncate question lookup');
assert(noteLookup && noteLookup.controls.some((item) => item.type === 'checkbox'), 'checkbox inside question is found');

choiceGroup('Apakah UPS berfungsi dalam keadaan normal?', [
  { label: 'Ya' }, { label: 'Tidak' }
], 'sr-ups-normal', 'radio');
choiceGroup('Apakah panel kiri dan kanan rak server terkunci?', [
  { label: 'Ya, panel kiri dan kanan terkunci.' },
  { label: 'Hanya panel kiri yang terkunci.' },
  { label: 'Hanya panel kanan yang terkunci.' },
  { label: 'Kedua panel tidak terkunci.' }
], 'sr-panel', 'radio');
choiceGroup('Apakah tersedia UPS di ruang server?', [
  { label: 'Ya' }, { label: 'Tidak' }, { label: 'Tidak Ada UPS' }
], 'sr-ups-available', 'radio');
choiceGroup('Centang Ya bila tersedia', [
  { label: 'Ya' }, { label: 'Panel kiri saja' }, { label: 'Panel kanan saja' }
], 'sr-checkbox-ya', 'checkbox');

const numberedOuter = new Node('div');
const numberedPrefix = new Node('span');
numberedPrefix.appendChild(textNode('5. '));
numberedOuter.appendChild(numberedPrefix);
const numberedGroup = new Node('div');
numberedOuter.appendChild(numberedGroup);
['Ya', 'Tidak', 'Tidak ada UPS'].forEach((label) => {
  const wrapper = new Node('label');
  wrapper.appendChild(textNode(label));
  const input = new Input('radio');
  input.name = 'sr-numbered';
  wrapper.appendChild(input);
  numberedGroup.appendChild(wrapper);
});
doc.body.appendChild(numberedOuter);

const srQuestions = NS.QuestionScanner.collect(doc, doc.body);
const srSimple = srQuestions.filter((q) => q.labelText.indexOf('Apakah UPS berfungsi') === 0)[0];
const srPanel = srQuestions.filter((q) => q.labelText.indexOf('Apakah panel kiri') === 0)[0];
const srSpecial = srQuestions.filter((q) => q.labelText.indexOf('Apakah tersedia UPS') === 0)[0];
const srNumbered = srQuestions.filter((q) => q.labelText.indexOf('5. ') === 0)[0];
assert(!!srSimple && NS.QuestionScanner.classify(srSimple).kind === 'auto', 'Ya/Tidak question classified as auto');
assert(!!srNumbered, 'numbered question label includes text outside options container');
assert(!!srPanel && NS.QuestionScanner.classify(srPanel).kind === 'manual', 'specific conditions classified as manual');
assert(!!srSpecial && NS.QuestionScanner.classify(srSpecial).kind === 'manual', 'special Tidak Ada UPS option stays manual');
const srCheckbox = srQuestions.filter((q) => q.labelText.indexOf('Centang Ya bila tersedia') === 0)[0];
assert(!!srCheckbox && NS.QuestionScanner.classify(srCheckbox).kind === 'auto', 'checkbox Ya among options classified as auto');
assert(NS.ServerRoomDetector.pageMarker('Page 6 of 7').total === 7, '7-page marker detected');
assert(NS.ServerRoomDetector.pageMarker('Langkah 6 dari 7').page === 6, 'langkah page marker detected');
if (srSimple) {
  const srFinding = NS.QuestionScanner.classify(srSimple);
  assert(NS.Recognizer.selectOption(srFinding.group, 'Ya', doc), 'auto question selects Ya');
  assert(NS.QuestionScanner.isAnswered(srSimple), 'auto question detected as answered');
}

calendarPromise.then(() => new Promise((resolve) => {
  listeners.UPS({ type: 'UPS_COMMAND', payload: { command: 'SCAN', payload: {} } }, {}, resolve);
})).then((response) => {
  assert(response && !response.reason, 'UPS_COMMAND routes nested payload');
  return new Promise((resolve) => {
    listeners.UPS({ type: 'UPS_COMMAND', payload: { command: 'SCAN', payload: { form: 'serverroom' } } }, {}, resolve);
  });
}).then((response) => {
  assert(response && response.ok === false && /formulir lain/.test(response.reason), 'content script rejects command for other form');
  console.log(failures === 0 ? 'ALL DOM TESTS PASSED' : failures + ' DOM TESTS FAILED');
  process.exit(failures === 0 ? 0 : 1);
});
