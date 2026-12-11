/* Egyptian licence plates: parse / normalise (browser + Node), render, and an editable plate field.
   Canonical form (what is stored): up to 3 Arabic letters, a space, up to 4 Latin digits  →  "ص ع د 1234".
   Display: a light plate with a black border, "مصر" on top, letters on the right, Arabic-Indic digits on the left. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EEPlate = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The 17 letters used on Egyptian plates (the plate shows ى, never ي).
  var LETTERS = ['أ', 'ب', 'ج', 'د', 'ر', 'س', 'ص', 'ط', 'ع', 'ف', 'ق', 'ل', 'م', 'ن', 'ه', 'و', 'ى'];
  var MAP = {
    'ا': 'أ', 'أ': 'أ', 'إ': 'أ', 'آ': 'أ', 'ٱ': 'أ',
    'ب': 'ب', 'ج': 'ج', 'د': 'د', 'ر': 'ر', 'س': 'س', 'ص': 'ص', 'ط': 'ط', 'ع': 'ع', 'ف': 'ف', 'ق': 'ق',
    'ل': 'ل', 'م': 'م', 'ن': 'ن', 'ه': 'ه', 'ة': 'ه', 'ہ': 'ه', 'و': 'و', 'ي': 'ى', 'ى': 'ى', 'ئ': 'ى',
    // Latin keyboard: the usual transliteration used for Egyptian plates
    A: 'أ', B: 'ب', G: 'ج', J: 'ج', D: 'د', R: 'ر', S: 'س', X: 'ص', T: 'ط', E: 'ع', F: 'ف', K: 'ق', Q: 'ق',
    L: 'ل', M: 'م', N: 'ن', H: 'ه', W: 'و', Y: 'ى', I: 'ى'
  };
  var INDIC = '٠١٢٣٤٥٦٧٨٩';
  var PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

  function digitOf(ch) {
    var i = INDIC.indexOf(ch);
    if (i < 0) i = PERSIAN.indexOf(ch);
    if (i >= 0) return String(i);
    return ch >= '0' && ch <= '9' ? ch : '';
  }
  function toIndic(s) { return String(s).replace(/[0-9]/g, function (d) { return INDIC[Number(d)]; }); }

  // Lenient tokenizer: pulls letters and digits out of anything (Latin or Arabic typing, spaces, dashes).
  function scan(raw) {
    var letters = [], digits = '';
    var s = String(raw == null ? '' : raw);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var d = digitOf(ch);
      if (d) { digits += d; continue; }
      var l = MAP[ch] || MAP[ch.toUpperCase()];
      if (l) letters.push(l);
    }
    return { letters: letters, digits: digits };
  }

  // → { canonical, letters:[...], digits, error } ; empty input is valid and gives ''.
  function parse(raw) {
    var t = scan(raw);
    if (!t.letters.length && !t.digits) return { canonical: '', letters: [], digits: '', error: '' };
    var error = '';
    if (t.letters.length > 3) error = 'اللوحة المصرية فيها 3 حروف كحد أقصى.';
    else if (t.digits.length > 4) error = 'اللوحة المصرية فيها 4 أرقام كحد أقصى.';
    else if (!t.digits) error = 'أضف أرقام اللوحة.';
    return { canonical: (t.letters.join(' ') + ' ' + t.digits).trim(), letters: t.letters, digits: t.digits, error: error };
  }
  // Same rule used for "is this the same plate?": letters + digits only, so "ص ع د 1234" == "صعد١٢٣٤".
  function key(raw) { var t = scan(raw); return t.letters.join('') + '|' + t.digits; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Read-only plate. Text that is not a valid Egyptian plate (old free-text entries) is shown as a plain chip, never lost.
  function show(raw, opts) {
    opts = opts || {};
    var cls = 'eep' + (opts.size ? ' eep-' + opts.size : '');
    var p = parse(raw);
    if (!String(raw || '').trim()) return opts.empty === false ? '' : '<span class="' + cls + ' eep-empty">بدون لوحة</span>';
    if (p.error || !p.canonical) return '<span class="eep-legacy" dir="auto">' + esc(raw) + '</span>';
    return '<span class="' + cls + '" dir="rtl" role="img" aria-label="لوحة ' + esc(p.canonical) + '" title="' + esc(p.canonical) + '">' +
      '<span class="eep-top">مصر</span>' +
      '<span class="eep-row"><span class="eep-l">' + (p.letters.length ? esc(p.letters.join(' ')) : '') + '</span>' +
      (p.letters.length ? '<span class="eep-sep"></span>' : '') +
      '<span class="eep-d">' + toIndic(p.digits) + '</span></span></span>';
  }

  // Editable plate: two inputs drawn on the plate itself + a hidden input carrying the canonical value.
  // `attrs` goes on the hidden input (e.g. data-uf="plate"), which fires a bubbling "input" event on every change.
  function field(raw, attrs, opts) {
    opts = opts || {};
    var p = parse(raw);
    var legacy = String(raw || '').trim() && (p.error || !p.canonical);
    return '<span class="eep-field' + (opts.disabled ? ' is-disabled' : '') + '" data-eep>' +
      '<span class="eep eep-edit" dir="rtl">' +
        '<span class="eep-top">مصر</span>' +
        '<span class="eep-row">' +
          '<input class="eep-in eep-in-l" data-eep-l inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="ص ع د" aria-label="حروف اللوحة" value="' + esc(p.letters.join(' ')) + '"' + (opts.disabled ? ' disabled' : '') + '>' +
          '<span class="eep-sep"></span>' +
          '<input class="eep-in eep-in-d" data-eep-d inputmode="numeric" autocomplete="off" maxlength="4" placeholder="١٢٣٤" aria-label="أرقام اللوحة" value="' + toIndic(p.digits) + '"' + (opts.disabled ? ' disabled' : '') + '>' +
        '</span></span>' +
      '<small class="eep-hint">اكتب بالعربي أو بالإنجليزي (مثال: XED 1234 ← ص ع د ١٢٣٤)</small>' +
      (legacy ? '<small class="eep-warn">اللوحة المسجلة سابقاً («' + esc(raw) + '») مو بصيغة مصرية، اكتبها من جديد.</small>' : '') +
      '<input type="hidden" ' + (attrs || '') + ' value="' + esc(legacy ? '' : p.canonical) + '">' +
      '</span>';
  }

  // One delegated listener makes every plate field live (works for HTML that is rendered later too).
  if (typeof document !== 'undefined') {
    document.addEventListener('input', function (e) {
      var inp = e.target;
      if (!inp || !inp.matches || !inp.matches('[data-eep-l],[data-eep-d]')) return;
      var wrap = inp.closest('[data-eep]');
      var L = wrap.querySelector('[data-eep-l]');
      var D = wrap.querySelector('[data-eep-d]');
      var hidden = wrap.querySelector('input[type="hidden"]');
      var t = scan(inp.hasAttribute('data-eep-l') ? inp.value : inp.value);
      if (inp === L) {
        // a Latin-typed "XED 1234" pasted in the letters box: send the digits to the digits box
        var letters = t.letters.slice(0, 3);
        L.value = letters.join(' ');
        if (t.digits && !D.value) D.value = toIndic(t.digits.slice(0, 4));
        if (letters.length >= 3 && e.inputType !== 'deleteContentBackward') D.focus();
      } else {
        D.value = toIndic(t.digits.slice(0, 4));
        if (t.letters.length && !L.value) L.value = t.letters.slice(0, 3).join(' ');
      }
      var p = parse(L.value + ' ' + D.value);
      var next = p.error && (L.value || D.value) ? '' : p.canonical;
      wrap.classList.toggle('is-bad', Boolean(p.error) && Boolean(L.value || D.value));
      if (hidden.value !== next) {
        hidden.value = next;
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, true);
    document.addEventListener('keydown', function (e) {
      // Backspace in an empty digits box goes back to the letters
      if (e.key === 'Backspace' && e.target.matches && e.target.matches('[data-eep-d]') && !e.target.value) {
        var L = e.target.closest('[data-eep]').querySelector('[data-eep-l]'); if (L) { e.preventDefault(); L.focus(); }
      }
    });
  }

  return { LETTERS: LETTERS, parse: parse, key: key, show: show, field: field, toIndic: toIndic };
}));
