(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var YES_LABELS = ['ya', 'iya', 'yes'];
  var NO_LABELS = ['tidak', 'no'];
  var SUFFIX_PATTERN = /\b(this question is required|pertanyaan ini wajib|wajib diisi|required)\b/gi;

  function contains(parent, child) {
    var current = child;
    while (current) {
      if (current === parent) return true;
      current = current.parentElement;
    }
    return false;
  }

  function cleanOptionLabel(label) {
    return V.normalizeText(label)
      .replace(SUFFIX_PATTERN, '')
      .replace(/\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function questionLabel(element, origin, fallback) {
    var current = element;
    for (var depth = 0; depth < 10 && current && current !== origin; depth += 1) {
      var text = R.textOf(current);
      if (/^\s*\d+\s*[\.\)]/.test(text) && text.length > fallback.length) {
        return text.slice(0, 500);
      }
      current = current.parentElement;
    }
    return fallback;
  }

  function collect(doc, scope) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    if (!target || !target.body || !target.createTreeWalker) return [];
    var origin = scope || target.body;
    var walker = target.createTreeWalker(origin, root.NodeFilter.SHOW_TEXT, null, false);
    var candidates = [];
    var seen = [];
    var node;

    while ((node = walker.nextNode())) {
      var raw = R.textOf(node);
      if (!raw || raw.length < 3 || raw.length > 300) continue;
      var parent = node.parentElement;
      if (!parent || R.isHidden(parent)) continue;
      var element = parent;
      for (var depth = 0; depth < 12 && element && element !== origin; depth += 1) {
        var controls = R.controlsIn(element);
        var ownText = R.textOf(element);
        var optionLike = controls.length === 1 &&
          R.isChoiceControl(controls[0]) && ownText.length <= 80;
        if (!controls.length || optionLike) {
          element = element.parentElement;
          continue;
        }
        var meaningful = controls.filter(function (control) {
          return !R.isButton(control) && !R.isFileControl(control);
        });
        if (!meaningful.length) break;
        if (seen.indexOf(element) === -1) {
          seen.push(element);
          candidates.push({
            element: element,
            labelText: questionLabel(element, origin, ownText).slice(0, 500),
            controls: meaningful,
            depth: depth
          });
        }
        break;
      }
    }

    candidates.sort(function (a, b) { return a.depth - b.depth; });
    return candidates.filter(function (item) {
      return !candidates.some(function (other) {
        return other !== item && contains(item.element, other.element);
      });
    });
  }

  function cleanGroup(group) {
    if (!group) return null;
    return {
      element: group.element,
      labelText: group.labelText,
      type: group.type,
      groupName: group.groupName,
      options: group.options.map(function (option) {
        return {
          element: option.element,
          label: cleanOptionLabel(option.label),
          checked: option.checked
        };
      })
    };
  }

  function classify(question) {
    var group = R.identifyRadioGroup(question);
    var control = group ? null : R.findTextControl(question);
    if (group) {
      var labels = group.options.map(function (option) { return cleanOptionLabel(option.label); });
      var yes = labels.filter(function (label) { return YES_LABELS.indexOf(label) !== -1; }).length;
      var no = labels.filter(function (label) { return NO_LABELS.indexOf(label) !== -1; }).length;
      var plainYes = yes === 1 && (labels.length === 1 || (group.type === 'checkbox' && no === 0));
      var simplePair = labels.length === 2 && yes === 1 && no === 1;
      if (plainYes || simplePair) {
        var answered = group.options.some(function (option) {
          return !!option.checked;
        });
        return {
          kind: 'auto',
          answer: 'Ya',
          answered: answered,
          reason: answered ? 'sudah dijawab' : '',
          group: cleanGroup(group),
          originalGroup: group,
          control: null,
          options: labels
        };
      }
      return {
        kind: 'manual',
        reason: 'pilihan tidak sederhana',
        group: cleanGroup(group),
        originalGroup: group,
        control: null,
        options: labels
      };
    }
    if (control) {
      return { kind: 'manual', reason: 'jawaban teks', group: null, control: control, options: [] };
    }
    return { kind: 'manual', reason: 'kontrol tidak dikenali', group: null, control: null, options: [] };
  }

  function isAnswered(question) {
    var finding = classify(question);
    if (finding.group) {
      return finding.group.options.some(function (option) {
        return !!(option.element && (
          option.element.checked === true ||
          option.element.getAttribute('aria-checked') === 'true'
        ));
      });
    }
    if (finding.control) return V.isFilled(R.readValue(finding.control));
    return false;
  }

  function report(question, finding) {
    var resolved = finding || classify(question);
    return {
      label: question.labelText,
      kind: resolved.kind,
      reason: resolved.reason || '',
      controlType: resolved.control
        ? String(resolved.control.type || resolved.control.tagName.toLowerCase())
        : (resolved.group ? resolved.group.type : 'unknown'),
      options: resolved.options
    };
  }

  NS.QuestionScanner = {
    YES_LABELS: YES_LABELS,
    NO_LABELS: NO_LABELS,
    cleanOptionLabel: cleanOptionLabel,
    collect: collect,
    classify: classify,
    isAnswered: isAnswered,
    report: report
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
