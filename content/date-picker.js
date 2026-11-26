(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});
  var R = NS.Recognizer;
  var V = NS.Validators;

  var MONTHS = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  var MONTH_PATTERN = MONTHS.join('|');
  var WEEKDAYS = /^(sun|mon|tue|wed|thu|fri|sat|sunday|monday|tuesday|wednesday|thursday|friday|saturday|minggu|senin|selasa|rabu|kamis|jumat|sabtu)$/i;

  function clean(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[^a-z0-9\s\/-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function list(nodes) {
    return Array.prototype.slice.call(nodes || []);
  }

  function allElements(node) {
    return node && typeof node.querySelectorAll === 'function'
      ? list(node.querySelectorAll('*')).filter(function (element) {
          return element && element.nodeType === 1;
        })
      : [];
  }

  function visible(element) {
    return !!element && (!R || !R.isVisible || R.isVisible(element));
  }

  function monthNumber(name) {
    var text = clean(name).slice(0, 3);
    var index = MONTHS.map(function (item) { return item.slice(0, 3); }).indexOf(text);
    return index === -1 ? 0 : index + 1;
  }

  function headerInfo(text) {
    var value = clean(text);
    var named = value.match(new RegExp('\\b(' + MONTH_PATTERN + ')\\s+(\\d{4})\\b'));
    if (named) return { month: monthNumber(named[1]), year: Number(named[2]) };
    var numeric = value.match(/\b(\d{1,2})\s*[\/-]\s*(\d{4})\b/);
    if (numeric) return { month: Number(numeric[1]), year: Number(numeric[2]) };
    return null;
  }

  function dayNumber(element) {
    var text = clean(R ? R.textOf(element) : element && element.textContent);
    return /^\d{1,2}$/.test(text) ? Number(text) : 0;
  }

  function dayCells(container) {
    return allElements(container).filter(function (element) {
      return dayNumber(element) > 0 && visible(element);
    });
  }

  function findCalendar(origin, doc) {
    if (!origin) return null;
    var elements = allElements(origin);
    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      var text = R ? R.textOf(element) : element.textContent;
      if (!text || text.length > 80) continue;
      var info = headerInfo(text);
      if (!info) continue;
      var node = element.parentElement;
      for (var depth = 0; depth < 15 && node; depth += 1) {
        if (dayCells(node).length >= 20) {
          return {
            root: node,
            header: element,
            month: info.month,
            year: info.year
          };
        }
        node = node.parentElement;
      }
    }
    return null;
  }

  function detect(questionElement, doc, allowPending) {
    var target = doc || (typeof document !== 'undefined' ? document : null);
    var element = questionElement && questionElement.element ? questionElement.element : questionElement;
    var questionObject = questionElement && questionElement.controls
      ? questionElement
      : { element: element, controls: element ? [element] : [] };
    var calendar = findCalendar(element, target) ||
      findCalendar(target && target.body, target);
    if (calendar) {
      calendar.question = element || null;
      calendar.control = R ? R.findTextControl(questionObject) : null;
      return calendar;
    }
    if (allowPending && element) {
      return {
        pending: true,
        question: element,
        control: R ? R.findTextControl(questionObject) : null
      };
    }
    return null;
  }

  function labelOf(element) {
    var parts = [];
    if (element.getAttribute) {
      parts.push(element.getAttribute('aria-label'));
      parts.push(element.getAttribute('title'));
    }
    parts.push(R ? R.textOf(element) : element.textContent);
    return clean(parts.join(' '));
  }

  function clickElement(element) {
    if (!element) return false;
    try {
      if (typeof element.click === 'function') {
        element.click();
      } else if (element.dispatchEvent && root.Event) {
        element.dispatchEvent(new root.Event('click', { bubbles: true }));
      } else {
        return false;
      }
      return true;
    } catch (error) {
      return false;
    }
  }

  function dispatch(element, type) {
    try {
      if (element.dispatchEvent && root.Event) {
        element.dispatchEvent(new root.Event(type, { bubbles: true }));
      }
    } catch (error) {
      /* best effort */
    }
  }

  function navCandidates(calendar) {
    return allElements(calendar.root).filter(function (element) {
      var text = clean(R ? R.textOf(element) : element.textContent);
      if (!text || WEEKDAYS.test(text) || dayNumber(element) > 0) return false;
      if (element === calendar.header || element === calendar.root) return false;
      var tag = String(element.tagName || '').toLowerCase();
      var role = element.getAttribute ? element.getAttribute('role') : '';
      return visible(element) &&
        (tag === 'button' || tag === 'a' || role === 'button' || role === 'gridcell');
    });
  }

  function navigationButtons(calendar) {
    var previous = null;
    var next = null;
    navCandidates(calendar).forEach(function (element) {
      var label = labelOf(element);
      if (!previous && /prev|previous|sebelum|mundur|left|back|last/i.test(label)) previous = element;
      if (!next && /next|berikut|maju|right|forward/i.test(label)) next = element;
    });
    var remaining = navCandidates(calendar).filter(function (element) {
      return element !== previous && element !== next;
    });
    if (!previous && remaining.length) previous = remaining[0];
    if (!next && remaining.length > 1) next = remaining[1];
    return { previous: previous, next: next };
  }

  function setSelects(calendar, month, year) {
    var selects = allElements(calendar.root).filter(function (element) {
      return String(element.tagName || '').toLowerCase() === 'select';
    });
    selects.forEach(function (select) {
      var options = list(select.options || select.querySelectorAll('option'));
      var isYear = options.some(function (option) {
        return /^\d{4}$/.test(clean(R ? R.textOf(option) : option.textContent));
      });
      var wanted = isYear ? String(year) : MONTHS[month - 1];
      var match = options.filter(function (option) {
        var text = clean(R ? R.textOf(option) : option.textContent);
        var value = clean(option.value);
        return text.indexOf(wanted.slice(0, 3)) === 0 || value.indexOf(wanted) === 0;
      })[0];
      if (!match) return;
      try {
        select.value = match.value || (R ? R.textOf(match) : match.textContent);
        dispatch(select, 'change');
      } catch (error) {
        /* best effort */
      }
    });
  }

  function readHeader(calendar) {
    if (!calendar.header) return null;
    return headerInfo(R ? R.textOf(calendar.header) : calendar.header.textContent);
  }

  function wait(milliseconds) {
    return new Promise(function (resolve) { setTimeout(resolve, milliseconds); });
  }

  function dayScore(element, month, year) {
    var score = 0;
    var label = labelOf(element);
    var className = String(element.className || '');
    if (label.indexOf(MONTHS[month - 1]) !== -1) score += 4;
    if (label.indexOf(String(year)) !== -1) score += 2;
    if (/selected|active|current/i.test(className)) score += 2;
    if (/other|muted|adjacent|disabled|outside/i.test(className)) score -= 5;
    if (element.getAttribute && element.getAttribute('aria-disabled') === 'true') score -= 5;
    return score;
  }

  function selectDay(calendar, day, month, year) {
    var cells = dayCells(calendar.root).filter(function (element) {
      return dayNumber(element) === day &&
        (!element.getAttribute || element.getAttribute('aria-disabled') !== 'true');
    });
    if (!cells.length) return false;
    cells.sort(function (a, b) { return dayScore(b, month, year) - dayScore(a, month, year); });
    return clickElement(cells[0]);
  }

  function isVerified(calendar, value) {
    var input = V.toInputDate(value);
    var display = V.toDisplayDate(value);
    if (calendar.control && R) {
      var current = R.readValue(calendar.control);
      if (current === input || current === display) return true;
    }
    return dayCells(calendar.root).some(function (element) {
      return dayNumber(element) === Number(input.slice(8, 10)) &&
        element.getAttribute && element.getAttribute('aria-selected') === 'true';
    });
  }

  function setDate(descriptor, value, ctx) {
    if (!descriptor || !V.isFilled(value)) return Promise.resolve(false);
    var input = V.toInputDate(value);
    var target = {
      year: Number(input.slice(0, 4)),
      month: Number(input.slice(5, 7)),
      day: Number(input.slice(8, 10))
    };
    var doc = ctx && ctx.doc;
    var calendar = descriptor.pending ? null : descriptor;

    function open() {
      var trigger = descriptor.control || descriptor.question;
      if (trigger) clickElement(trigger);
      return wait(120);
    }

    function resolveCalendar() {
      if (calendar) return Promise.resolve(calendar);
      calendar = findCalendar(doc && doc.body, doc) ||
        findCalendar(descriptor.question, doc);
      return Promise.resolve(calendar);
    }

    function navigate(attempt) {
      if (!calendar) return Promise.resolve(false);
      var current = readHeader(calendar) || { month: calendar.month, year: calendar.year };
      var delta = (target.year * 12 + target.month) - (current.year * 12 + current.month);
      if (delta === 0) return Promise.resolve(true);
      if (Math.abs(delta) > 24 || attempt >= 24) return Promise.resolve(false);
      setSelects(calendar, target.month, target.year);
      var buttons = navigationButtons(calendar);
      if (!clickElement(delta > 0 ? buttons.next : buttons.previous)) return Promise.resolve(false);
      return wait(120).then(function () { return navigate(attempt + 1); });
    }

    return Promise.resolve()
      .then(function () { return descriptor.pending ? open() : null; })
      .then(resolveCalendar)
      .then(function () { return navigate(0); })
      .then(function (ok) {
        if (!ok || !calendar) return false;
        if (!selectDay(calendar, target.day, target.month, target.year)) return false;
        return wait(120).then(function () { return isVerified(calendar, value); });
      });
  }

  NS.DatePicker = {
    MONTHS: MONTHS,
    detect: detect,
    setDate: setDate
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
