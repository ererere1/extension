const fs = require('fs');
const vm = require('vm');
const nodePath = require('path');
const base = nodePath.resolve(__dirname, '..') + '/';
const SR_URL = 'https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UME5KQklBUlBHQUcyQ1BESVE5TDFEWUtLUC4u&route=shorturl';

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

function matches(el, selector) {
  return selector.split(',').some((part) => {
    const s = part.trim();
    if (s === '*') return true;
    if (['input', 'textarea', 'button', 'select', 'div', 'span', 'label', 'a'].indexOf(s) !== -1) {
      return el.tagName === s.toUpperCase();
    }
    if (s === '[role]') return !!el.getAttribute('role');
    if (s.indexOf('[role="') === 0) return el.getAttribute('role') === s.slice(7, -1);
    if (s === '[contenteditable="true"]') return el.getAttribute('contenteditable') === 'true';
    if (s === 'input[type="file"]') return el.tagName === 'INPUT' && el.type === 'file';
    if (s === 'input[type="button"]') return el.tagName === 'INPUT' && el.type === 'button';
    return false;
  });
}
Node.prototype.querySelectorAll = function (selector) {
  const out = [];
  (function walk(node) {
    node.children.forEach((child) => {
      if (matches(child, selector)) out.push(child);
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
  MutationObserver: function MutationObserver() { this.observe = function () {}; this.disconnect = function () {}; },
  chrome: {
    runtime: { sendMessage() {}, lastError: null },
    storage: { local: { get(k, cb) { cb({}); }, set(o, cb) { cb && cb(); } } }
  }
};
ctx.globalThis = ctx;
vm.createContext(ctx);
['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/forms.js',
  'content/recognizer.js', 'content/navigation.js',
  'content/serverroom/detector.js', 'content/serverroom/question-scanner.js',
  'content/serverroom/profile-filler.js', 'content/serverroom/controller.js'
].forEach((file) => {
  vm.runInContext(fs.readFileSync(base + file, 'utf8'), ctx, { filename: file });
});

const doc = {
  body: new Node('body'),
  location: { hostname: 'forms.cloud.microsoft', href: SR_URL },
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

function addQuestion(label, control) {
  const div = new Node('div');
  const span = new Node('span');
  span.appendChild(textNode(label));
  div.appendChild(span);
  if (control) div.appendChild(control);
  doc.body.appendChild(div);
  return div;
}
function addChoice(label, options, name, type) {
  const div = new Node('div');
  const span = new Node('span');
  span.appendChild(textNode(label));
  div.appendChild(span);
  const inputs = [];
  options.forEach((text) => {
    const wrapper = new Node('label');
    wrapper.appendChild(textNode(text));
    const input = new Input(type || 'radio');
    input.name = name;
    wrapper.appendChild(input);
    div.appendChild(wrapper);
    inputs.push(input);
  });
  doc.body.appendChild(div);
  return { div, inputs };
}
function addButton(label, onClick) {
  const button = new Node('button');
  button.appendChild(textNode(label));
  button.click = onClick;
  doc.body.appendChild(button);
  return button;
}
function reset() {
  doc.body.children = [];
}

let submitClicked = false;
let manualOption = null;
let finalManualOption = null;
let autoOptions = [];

function renderIdentity() {
  reset();
  addQuestion('Area', new Input('text'));
  addQuestion('Nama Cabang', new Input('text'));
  addQuestion('Kode Cabang', new Input('text'));
  addChoice('Cabang Tier', ['Tier 1', 'Tier 2', 'Tier 3'], 'tier');
  const ready = addChoice('Data identitas sudah benar', ['Ya', 'Tidak'], 'identity-ok', 'checkbox');
  autoOptions.push(ready.inputs[0]);
  addButton('Next', function () { renderQuestionPage(2); });
}
function renderQuestionPage(page) {
  reset();
  addQuestion('Page ' + page + ' of 7', null);
  const ups = addChoice('Apakah UPS berfungsi normal di halaman ' + page + '?', ['Ya', 'Tidak'], 'ups-normal-' + page, 'checkbox');
  autoOptions.push(ups.inputs[0]);
  if (page === 2) {
    const panel = addChoice('Apakah panel kiri dan kanan rak server terkunci?', [
      'Ya, panel kiri dan kanan terkunci.',
      'Hanya panel kiri yang terkunci.',
      'Hanya panel kanan yang terkunci.',
      'Kedua panel tidak terkunci.'
    ], 'panel');
    manualOption = panel.inputs[0];
  }
  addButton('Next', function () {
    if (page < 6) renderQuestionPage(page + 1);
    else renderFinal();
  });
}
function renderFinal() {
  reset();
  addQuestion('Page 7 of 7', null);
  const locked = addChoice('Apakah area ruang server terkunci?', ['Ya', 'Tidak'], 'locked', 'checkbox');
  autoOptions.push(locked.inputs[0]);
  const finalPanel = addChoice('Pemeriksaan akhir rak server', [
    'Ya, panel kiri dan kanan terkunci.',
    'Hanya panel kiri yang terkunci.',
    'Hanya panel kanan yang terkunci.',
    'Kedua panel tidak terkunci.'
  ], 'final-panel');
  finalManualOption = finalPanel.inputs[0];
  addButton('Submit', function () { submitClicked = true; });
}

const NS = ctx.UPSAutomation;
const controller = new NS.ServerRoomController();
const events = [];
const originalSend = controller.emitState;
controller.emitState = function (state, detail) {
  events.push(state + ': ' + (detail || ''));
  originalSend.call(this, state, detail);
};
controller.log = function () {};
const autoResults = [];
function trackAuto(name) {
  const original = controller[name];
  controller[name] = function () {
    const promise = original.apply(this, arguments);
    autoResults.push(promise);
    return promise;
  };
}
trackAuto('resumeAfterManual');
trackAuto('finishAfterManual');

let failures = 0;
function assert(condition, name) {
  if (condition) console.log('PASS', name);
  else { failures++; console.log('FAIL', name); }
}

renderIdentity();
controller.dryRun = false;
controller.start({
  area: 'DKI 1',
  branchName: 'dso-majapahit',
  branchCode: 'd350',
  tier: 'Tier 2'
}).then((result) => {
  assert(result && result.ok, 'server room start succeeds');
  assert(result && result.waitingManual === true, 'stops at manual page');
  assert(result && result.autoResume === true, 'auto resume advertised');
  assert(events.some((e) => e.indexOf('SR_WAITING_MANUAL') === 0), 'SR_WAITING_MANUAL emitted');
  assert(autoOptions[0] && autoOptions[0].checked === true, 'page 1 checkbox Ya selected automatically');
  assert(autoOptions[1] && autoOptions[1].checked === true, 'page 2 checkbox Ya selected automatically');
  const detection = NS.ServerRoomDetector.detect(doc);
  assert(detection.kind === 'questions' && detection.total === 7, 'question page 2 of 7 detected');
  manualOption.checked = true;
  return new Promise((resolve) => setTimeout(resolve, 900)).then(() => autoResults[0]);
}).then((result) => {
  assert(!!result, 'auto resume triggered without manual continue');
  assert(result && result.ok, 'auto resume succeeds');
  assert(result && result.waitingManual === true && result.final === true, 'final page reached and waiting manual');
  assert(autoOptions.length === 7, 'checkbox Ya recognized on all 7 pages');
  assert(autoOptions.every((option) => option && option.checked === true), 'checkbox Ya selected on all 7 pages');
  assert(!!finalManualOption, 'final manual question present');
  finalManualOption.checked = true;
  return new Promise((resolve) => setTimeout(resolve, 900)).then(() => autoResults[1]);
}).then((result) => {
  assert(!!result, 'final auto finish triggered without continue');
  assert(result && result.final === true, 'final result reported');
  assert(controller.finished === true, 'final state reached automatically');
  assert(events.some((e) => e.indexOf('SR_FINAL_MANUAL') === 0), 'SR_FINAL_MANUAL emitted');
  assert(submitClicked === false, 'submit never clicked');
  console.log(failures === 0 ? 'ALL SERVER ROOM FLOW TESTS PASSED' : failures + ' FLOW TESTS FAILED');
  process.exit(failures === 0 ? 0 : 1);
}).catch((error) => {
  console.log('FAIL flow threw: ' + (error && error.stack ? error.stack : error));
  process.exit(1);
});
