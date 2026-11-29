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
['utils/logger.js', 'utils/storage.js', 'utils/validators.js', 'utils/sr-template.js', 'utils/forms.js',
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
let autoOptions = [];
let templateNoOption = null;
let panelOption = null;
let finalPanelOption = null;
let areaInput = null;
let tierInputs = null;

function renderIdentity() {
  reset();
  const area = addQuestion('1. Area *', new Input('text'));
  areaInput = area.children.filter((child) => child.tagName === 'INPUT')[0];
  areaInput.value = 'DKI 2';
  addQuestion('2. Nama Cabang *', new Input('text'));
  addQuestion('3. Kode Cabang *', new Input('text'));
  const tier = addChoice('4. Cabang Tier *', ['Tier 1 *', 'Tier 2 *', 'Tier 3 *'], 'tier');
  tierInputs = tier.inputs;
  tierInputs[0].checked = true;
  addButton('Next', function () { renderQuestionPage(2); });
}
function renderQuestionPage(page) {
  reset();
  addQuestion('Page ' + page + ' of 7', null);
  const number = page === 2 ? 5 : page + 17;
  const ups = addChoice(number + '. Apakah UPS berfungsi normal di halaman ' + page + '?', ['Ya', 'Tidak'], 'ups-normal-' + page, 'checkbox');
  autoOptions.push(ups.inputs[0]);
  if (page === 2) {
    ups.inputs[0].checked = true;
    templateNoOption = ups.inputs[1];
  }
  if (page === 2) {
    const panel = addChoice('Apakah panel kiri dan kanan rak server terkunci?', [
      'Ya, panel kiri dan kanan terkunci',
      'Hanya panel kiri yang terkunci',
      'Hanya panel kanan yang terkunci',
      'Kedua panel tidak terkunci'
    ], 'panel');
    panelOption = panel.inputs[0];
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
  const finalPanel = addChoice('Apakah pintu depan dan belakang rak server terkunci?', [
    'Ya, pintu depan dan belakang terkunci',
    'Hanya pintu depan yang terkunci',
    'Hanya pintu belakang yang terkunci',
    'Kedua pintu tidak terkunci'
  ], 'final-panel');
  finalPanelOption = finalPanel.inputs[0];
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

let failures = 0;
function assert(condition, name) {
  if (condition) console.log('PASS', name);
  else { failures++; console.log('FAIL', name); }
}

renderIdentity();
controller.dryRun = false;
const template = NS.ServerRoomTemplate.create('d350');
function setTemplateAnswer(questionId, answer) {
  template.pages.forEach((page) => {
    page.questions.forEach((question) => {
      if (question.id === questionId) {
        question.answer = answer;
        question.answerIndex = question.options.indexOf(answer);
      }
    });
  });
}
setTemplateAnswer('q5', 'Tidak');
setTemplateAnswer('q12', 'Ya, pintu depan dan belakang terkunci');

setTemplateAnswer('q14', 'Ya');
setTemplateAnswer('q20', 'Ya');
setTemplateAnswer('q21', 'Ya');
setTemplateAnswer('q22', 'Ya');
setTemplateAnswer('q23', 'Ya');
controller.start({
  area: 'DKI 1',
  branchName: 'dso-majapahit',
  branchCode: 'd350',
  tier: 'Tier 2'
}, template).then((result) => {
  assert(result && result.ok, 'server room start succeeds');
  assert(controller.profile.area === 'DKI 1' && controller.profile.tier === 'Tier 2', 'page 1 profile applied from template');
  assert(areaInput.value === 'DKI 1', 'existing area value overwritten from template');
  assert(tierInputs[1].checked === true && tierInputs[0].checked === false, 'existing tier choice overwritten from template');
  assert(result && result.final === true, 'automation reaches final page without manual stop');
  assert(result && result.waitingManual !== true, 'no manual wait when template answers are complete');
  assert(autoOptions[0] && autoOptions[0].checked === false, 'page 2 Ya not selected when template says Tidak');
  assert(templateNoOption && templateNoOption.checked === true, 'wrong pre-filled answer overwritten one by one');
  assert(templateNoOption && templateNoOption.checked === true, 'template answer Tidak selected on page 2');
  assert(panelOption && panelOption.checked === true, 'panel answer filled from default template');
  assert(finalPanelOption && finalPanelOption.checked === true, 'final panel answer matched by label from template');
  assert(autoOptions.length === 6, 'template answers recognized on all auto pages');
  assert(autoOptions.every((option, index) => index === 0 || (option && option.checked === true)), 'template answers selected on every auto page');
  assert(controller.finished === true, 'final state reached automatically');
  assert(events.some((e) => e.indexOf('SR_FINAL_MANUAL') === 0), 'SR_FINAL_MANUAL emitted');
  assert(submitClicked === false, 'submit never clicked');
  console.log(failures === 0 ? 'ALL SERVER ROOM FLOW TESTS PASSED' : failures + ' FLOW TESTS FAILED');
  process.exit(failures === 0 ? 0 : 1);
}).catch((error) => {
  console.log('FAIL flow threw: ' + (error && error.stack ? error.stack : error));
  process.exit(1);
});
