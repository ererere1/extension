(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var V = NS.Validators;
  var NEGATIONS = ['tidak', 'non', 'not', 'un', 'abnormal', 'gagal', 'tidak normal'];

  function isHidden(element) {
    if (!element || element.nodeType !== 1) return false;
    if (element.getAttribute('aria-hidden') === 'true') return true;
    if (element.type === 'hidden') return true;
    if (element.getClientRects && element.getClientRects().length === 0) return true;
    var style = root.getComputedStyle ? root.getComputedStyle(element) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return true;
    return false;
  }

  function isVisible(element) {
    return !!element && !isHidden(element);
  }

  function textOf(element) {
    if (!element) return '';
    return String(element.innerText || element.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 500);
  }

  function accessibleName(element) {
    if (!element) return '';
    var labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      var names = labelledBy.split(/\s+/).map(function (id) {
        var target = element.ownerDocument.getElementById(id);
        return target ? textOf(target) : '';
      }).filter(Boolean);
      if (names.length) return names.join(' ');
    }
    var ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel) return ariaLabel;
    var labels = element.labels;
    if (labels && labels.length) {
      var labelText = Array.prototype.map.call(labels, textOf).filter(Boolean).join(' ');
      if (labelText) return labelText;
    }
    var parent = element.parentElement;
    if (parent && parent.tagName === 'LABEL') return textOf(parent);
    var previous = element.previousElementSibling;
    if (previous && /^(LABEL|SPAN|P|DIV|LEGEND)$/.test(previous.tagName)) {
      var previousText = textOf(previous);
      if (previousText) return previousText;
    }
    return element.getAttribute('title') || '';
  }

  function isChoiceControl(element) {
    if (!element || element.nodeType !== 1) return false;
    var type = String(element.type || '').toLowerCase();
    var role = String(element.getAttribute('role') || '').toLowerCase();
    return type === 'radio' || type === 'checkbox' || role === 'radio' || role === 'checkbox' || role === 'menuitemradio';
  }

  function isTextControl(element) {
    if (!element || element.nodeType !== 1) return false;
    var tag = element.tagName.toLowerCase();
    var type = String(element.type || '').toLowerCase();
    if (tag === 'textarea') return true;
    if (tag === 'input') {
      return ['text', 'date', 'datetime-local', 'email', 'number', 'tel', 'time', ''].indexOf(type) !== -1;
    }
    var role = String(element.getAttribute('role') || '').toLowerCase();
    if (role === 'textbox' || role === 'combobox' || role === 'spinbutton') return true;
    return element.isContentEditable === true || element.getAttribute('contenteditable') === 'true';
  }

  function isFileControl(element) {
    return !!element && String(element.type || '').toLowerCase() === 'file';
  }

  function isButton(element) {
    if (!element) return false;
    var tag = element.tagName.toLowerCase();
    var role = String(element.getAttribute('role') || '').toLowerCase();
    return tag === 'button' || tag === 'select' || role === 'button' ||
      ['submit', 'button', 'reset'].indexOf(String(element.type || '').toLowerCase()) !== -1;
  }

  function controlsIn(container) {
    if (!container) return [];
    var found = Array.prototype.slice.call(
      container.querySelectorAll(
        'input, textarea, [role="radio"], [role="checkbox"], [role="menuitemradio"], ' +
        '[role="textbox"], [role="combobox"], [role="spinbutton"], [role="button"], [contenteditable="true"]'
      )
    );
    if (isTextControl(container) || isChoiceControl(container)) found.unshift(container);
    return found.filter(function (control) {
      if (isChoiceControl(control)) return true;
      return isVisible(control);
    });
  }

  function isDescendantOf(node, ancestor) {
    var current = node;
    while (current) {
      if (current === ancestor) return true;
      current = current.parentElement;
    }
    return false;
  }

  function isOptionElement(element, controls) {
    if (!element) return false;
    if (isChoiceControl(element)) return true;
    var list = controls || controlsIn(element);
    return list.length === 1 &&
      isChoiceControl(list[0]) &&
      textOf(element).length <= 80;
  }

  function findQuestionByLabel(keywords, doc, scope) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    if (!target || !target.body) return null;
    var origin = scope || target.body;
    var walker = target.createTreeWalker(origin, root.NodeFilter.SHOW_TEXT, null, false);
    var candidates = [];
    var seen = [];
    var node;

    while ((node = walker.nextNode())) {
      var raw = textOf(node);
      if (!raw || raw.length > 300) continue;
      var parent = node.parentElement;
      if (!parent || isHidden(parent)) continue;

      var matchedText = '';
      var matchedLevel = null;
      var score = 0;
      var level = parent;
      for (var step = 0; step < 3 && level; step += 1) {
        var candidateText = textOf(level);
        if (candidateText && candidateText.length <= 300 &&
            V.matchesText(candidateText, keywords)) {
          var candidateScore = V.matchScore(candidateText, keywords);
          if (candidateScore > score) {
            matchedText = candidateText;
            matchedLevel = level;
            score = candidateScore;
          }
        }
        level = level.parentElement;
      }
      if (!matchedText) continue;

      var element = parent;
      for (var depth = 0; depth < 12 && element && element !== origin; depth += 1) {
        var contained = controlsIn(element);
        if (contained.length &&
            isOptionElement(element, contained) &&
            !(matchedLevel && isDescendantOf(matchedLevel, element))) {
          element = element.parentElement;
          continue;
        }
        if (contained.length) {
          var labelText = textOf(element);
          if (labelText.length <= 500 && seen.indexOf(element) === -1) {
            candidates.push({
              element: element,
              labelText: labelText,
              matchedText: matchedText,
              controls: contained,
              score: score,
              depth: depth
            });
            seen.push(element);
          }
          break;
        }
        element = element.parentElement;
      }
    }

    if (!candidates.length) return null;
    candidates.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.depth !== b.depth) return a.depth - b.depth;
      return a.labelText.length - b.labelText.length;
    });
    return candidates[0];
  }

  function findControlByKeywords(keywords, doc, scope) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    if (!target || !target.body) return null;
    var origin = scope || target.body;
    var controls = controlsIn(origin).filter(function (control) {
      return isTextControl(control) && !isFileControl(control) && !isButton(control) && isVisible(control);
    });
    var best = null;
    controls.forEach(function (control) {
      var parent = control.parentElement || control;
      var placeholder = control.getAttribute ? control.getAttribute('placeholder') : '';
      var title = control.getAttribute ? control.getAttribute('title') : '';
      var context = [accessibleName(control), placeholder, textOf(parent), title]
        .filter(Boolean).join(' ');
      if (!V.matchesText(context, keywords)) return;
      var score = V.matchScore(context, keywords);
      if (!best || score > best.score) {
        best = {
          element: parent,
          labelText: textOf(parent),
          matchedText: context,
          controls: [control],
          score: score,
          depth: 0
        };
      }
    });
    return best;
  }

  function findTextControl(question) {
    if (!question) return null;
    var options = question.controls.filter(function (control) {
      return isTextControl(control) && !isFileControl(control) && !isButton(control);
    });
    return options.length ? options[0] : null;
  }

  function readValue(control) {
    if (!control) return '';
    if (control.isContentEditable || control.getAttribute('contenteditable') === 'true') {
      return textOf(control);
    }
    return typeof control.value === 'string' ? control.value : '';
  }

  function setValue(control, value) {
    var target = control;
    if (!target) return false;
    var next = String(value == null ? '' : value);
    if (target.isContentEditable || target.getAttribute('contenteditable') === 'true') {
      target.textContent = next;
    } else {
      var proto = target.tagName.toLowerCase() === 'textarea'
        ? root.HTMLTextAreaElement.prototype
        : root.HTMLInputElement.prototype;
      var descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && descriptor.set) descriptor.set.call(target, next);
      else target.value = next;
    }
    try {
      if (typeof target.focus === 'function') target.focus();
      if (typeof target.select === 'function') target.select();
    } catch (error) {
      /* focus is best effort */
    }
    try {
      target.dispatchEvent(new root.Event('input', { bubbles: true }));
      target.dispatchEvent(new root.Event('change', { bubbles: true }));
      target.dispatchEvent(new root.Event('keydown', { bubbles: true }));
      target.dispatchEvent(new root.Event('keyup', { bubbles: true }));
      target.dispatchEvent(new root.Event('blur', { bubbles: true }));
    } catch (error) {
      /* event dispatch is best effort */
    }
    return verifyValue(target, next);
  }

  function verifyValue(control, expected) {
    return V.normalizeText(readValue(control)) === V.normalizeText(expected);
  }

  function optionLabel(option) {
    var own = String(textOf(option)).trim();
    if (own && own.length <= 60) return own;
    var name = accessibleName(option);
    if (!name && option && option.getAttribute) {
      name = option.getAttribute('value') ||
        option.getAttribute('title') ||
        option.getAttribute('aria-label') || '';
    }
    return String(name).trim();
  }

  function identifyRadioGroup(question, doc) {
    if (!question) return null;
    var choices = question.controls.filter(isChoiceControl);
    if (!choices.length) return null;
    var type = choices.some(function (choice) {
      return String(choice.type || choice.getAttribute('role') || '').toLowerCase().indexOf('radio') !== -1;
    }) ? 'radio' : 'checkbox';
    var groupName = '';
    for (var i = 0; i < choices.length; i += 1) {
      groupName = choices[i].name || '';
      if (groupName) break;
    }
    return {
      element: question.element,
      labelText: question.labelText,
      type: type,
      groupName: groupName,
      options: choices.map(function (choice) {
        return {
          element: choice,
          label: optionLabel(choice),
          checked: choice.checked === true || choice.getAttribute('aria-checked') === 'true'
        };
      })
    };
  }

  function identifyCheckbox(question, doc) {
    var group = identifyRadioGroup(question, doc);
    if (!group || group.type !== 'checkbox') return null;
    return group;
  }

  function findOptionByLabel(group, label) {
    if (!group || !group.options) return null;
    var wanted = V.normalizeText(label);
    if (!wanted) return null;
    var exact = group.options.filter(function (option) {
      return V.normalizeText(option.label) === wanted;
    });
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null;

    var negation = NEGATIONS.some(function (word) {
      return wanted.indexOf(V.normalizeText(word)) !== -1;
    });

    var partial = group.options.filter(function (option) {
      var normalized = V.normalizeText(option.label);
      if (normalized.indexOf(wanted) === -1) return false;
      if (!negation && NEGATIONS.some(function (word) {
        return normalized.indexOf(V.normalizeText(word)) !== -1;
      })) return false;
      return true;
    });
    if (partial.length === 1) return partial[0];
    return null;
  }

  function verifySelectedOption(group, label) {
    var option = findOptionByLabel(group, label);
    if (!option) return { found: false, selected: false, label: label };
    return { found: true, selected: !!option.checked, label: option.label };
  }

  function setChecked(node, checked) {
    if (!node) return;
    if ('checked' in node) node.checked = checked;
    else if (node.setAttribute) node.setAttribute('aria-checked', checked ? 'true' : 'false');
  }

  function activateOption(group, option, doc) {
    if (!group || !option) return false;
    var element = option.element;
    group.options.forEach(function (item) {
      if (item.element && item.element !== element) setChecked(item.element, false);
    });
    try {
      if (element && typeof element.click === 'function') element.click();
      else if (element && typeof element.dispatchEvent === 'function') {
        element.dispatchEvent(new root.Event('click', { bubbles: true }));
        element.dispatchEvent(new root.Event('change', { bubbles: true }));
      }
    } catch (error) {
      /* event dispatch is best effort */
    }
    setChecked(element, true);
    group.options.forEach(function (item) {
      var node = item.element;
      if (!node) return;
      item.checked = ('checked' in node)
        ? !!node.checked
        : node.getAttribute('aria-checked') === 'true';
    });
    return verifySelectedOption(group, option.label).selected;
  }

  function selectOption(group, label, doc) {
    return activateOption(group, findOptionByLabel(group, label), doc);
  }

  function selectOptionByIndex(group, index, doc) {
    if (!group || !group.options || !Number.isInteger(index)) return false;
    return activateOption(group, group.options[index], doc);
  }

  function verifySelectedOptionByIndex(group, index) {
    if (!group || !group.options || !Number.isInteger(index)) return false;
    var option = group.options[index];
    return !!option && !!option.checked;
  }

  function selectByText(question, label, doc) {
    if (!question || !question.element || !question.element.querySelectorAll) return false;
    var wanted = V.normalizeText(label);
    if (!wanted) return false;
    var candidates = [];
    var nodes = question.element.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      if (V.normalizeText(textOf(node)) !== wanted || isHidden(node)) continue;
      candidates.push(node);
    }
    if (!candidates.length) {
      for (var j = 0; j < nodes.length; j += 1) {
        var partialNode = nodes[j];
        if (V.normalizeText(textOf(partialNode)).indexOf(wanted) === -1 || isHidden(partialNode)) continue;
        candidates.push(partialNode);
      }
    }
    if (!candidates.length) return false;
    candidates.sort(function (a, b) {
      return a.querySelectorAll('*').length - b.querySelectorAll('*').length;
    });
    var target = candidates[0];
    try {
      if (typeof target.click === 'function') target.click();
      else if (typeof target.dispatchEvent === 'function') target.dispatchEvent(new root.Event('click', { bubbles: true }));
      else return false;
    } catch (error) {
      return false;
    }
    return true;
  }

  function flash(element, delay) {
    if (!element || !element.classList) return;
    var doc = element.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.createElement || !doc.head || !doc.getElementById) return;
    if (!doc.getElementById('upsAnimStyle')) {
      var style = doc.createElement('style');
      style.id = 'upsAnimStyle';
      style.textContent = '@keyframes upsFillPulse{' +
        '0%{box-shadow:0 0 0 0 rgba(37,99,235,0);background-color:transparent}' +
        '40%{box-shadow:0 0 0 3px rgba(37,99,235,.35);background-color:rgba(37,99,235,.08)}' +
        '100%{box-shadow:0 0 0 0 rgba(37,99,235,0);background-color:transparent}}' +
        '.ups-filling{animation:upsFillPulse .9s ease-out;border-radius:6px}';
      doc.head.appendChild(style);
    }
    setTimeout(function () {
      element.classList.add('ups-filling');
      setTimeout(function () { element.classList.remove('ups-filling'); }, 1000);
    }, delay || 0);
  }

  function reportQuestion(question) {
    if (!question) return null;
    var control = findTextControl(question);
    var group = identifyRadioGroup(question);
    return {
      label: question.labelText,
      controlType: control ? String(control.type || control.tagName.toLowerCase()) : (group ? group.type : 'unknown'),
      hasTextControl: !!control,
      options: group ? group.options.map(function (option) {
        return option.label;
      }) : []
    };
  }

  NS.Recognizer = {
    isVisible: isVisible,
    isHidden: isHidden,
    textOf: textOf,
    accessibleName: accessibleName,
    isChoiceControl: isChoiceControl,
    isTextControl: isTextControl,
    isFileControl: isFileControl,
    isButton: isButton,
    controlsIn: controlsIn,
    findQuestionByLabel: findQuestionByLabel,
    findControlByKeywords: findControlByKeywords,
    findTextControl: findTextControl,
    readValue: readValue,
    setValue: setValue,
    verifyValue: verifyValue,
    identifyRadioGroup: identifyRadioGroup,
    identifyCheckbox: identifyCheckbox,
    findOptionByLabel: findOptionByLabel,
    verifySelectedOption: verifySelectedOption,
    selectOption: selectOption,
    selectOptionByIndex: selectOptionByIndex,
    verifySelectedOptionByIndex: verifySelectedOptionByIndex,
    selectByText: selectByText,
    flash: flash,
    reportQuestion: reportQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
