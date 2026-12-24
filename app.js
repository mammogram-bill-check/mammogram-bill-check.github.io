/* Mammogram Bill Check — the page. All of this runs in the visitor's browser.
   Nothing is stored (no cookies, no localStorage) and nothing is sent anywhere. */
(function () {
  'use strict';
  var MBC = window.MBC;
  var root = document.getElementById('app');
  var answers = {};
  var booking = {};
  var callback = {};
  var places = [];
  var insurer = '';
  var mode = 'bill';
  var details = {};
  var view = 'home';
  var qIndex = 0;

  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else if (typeof c === 'string') el.appendChild(document.createTextNode(c));
    else el.appendChild(c);
  }
  function cites(list) {
    if (!list || !list.length) return null;
    var p = h('p', { class: 'cite' }, 'Source: ');
    list.forEach(function (c, i) {
      if (i) p.appendChild(document.createTextNode('; '));
      p.appendChild(c.u ? h('a', { href: c.u, target: '_blank', rel: 'noopener noreferrer', text: c.t }) : document.createTextNode(c.t));
    });
    return p;
  }
  function paras(text) {
    return String(text).split('\n\n').map(function (t) { return h('p', { text: t }); });
  }
  function show(node) {
    root.innerHTML = '';
    root.appendChild(node);
    window.scrollTo(0, 0);
    var focus = root.querySelector('h1, legend');
    if (focus) { focus.setAttribute('tabindex', '-1'); focus.focus({ preventScroll: true }); }
  }
  function cur() { return mode === 'book' ? booking : mode === 'callback' ? callback : answers; }
  function val(x) { return typeof x === 'function' ? x(cur()) : x; }
  function visible() {
    if (mode === 'book') return MBC.bookVisible(booking);
    if (mode === 'callback') return MBC.callbackVisible(callback);
    return MBC.QUESTIONS.filter(function (q) { return !q.show || q.show(answers); });
  }

  /* ---------- Home ---------- */
  function home() {
    view = 'home';
    /* The roles keep the statement a table for screen readers when very large text stacks its rows. */
    var line = function (service) {
      return h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader', text: service }),
        h('td', { role: 'cell', 'data-label': 'Plan pays', text: 'In full' }),
        h('td', { role: 'cell', class: 'owe', 'data-label': 'You owe' }, h('mark', {}, h('span', { text: '$0' }))));
    };
    show(h('div', { class: 'home' },
      h('h1', { text: 'The screening mammogram is already covered. Use it.' }),
      h('p', { class: 'lede', text: 'If you pay for health insurance, for yourself or your family, the yearly screening mammogram costs nothing more on most plans, and since 2026 the follow-up pictures should not either. Studies show that even a small charge leads people to put a mammogram off. This site is here so that cost is not the reason.' }),
      h('div', { class: 'statement' },
        h('table', { role: 'table' },
          h('caption', { text: 'What the statement should say' }),
          h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' },
            h('th', { scope: 'col', role: 'columnheader', text: 'Service' }),
            h('th', { scope: 'col', role: 'columnheader', text: 'Plan pays' }),
            h('th', { scope: 'col', role: 'columnheader', text: 'You owe' }))),
          h('tbody', { role: 'rowgroup' }, line('Screening mammogram'), line('Extra pictures after a callback'))),
        h('p', { class: 'small', text: 'For most job and individual plans, in network, for women 40 and over. A few questions check yours.' })),
      h('div', { class: 'starts' },
        h('div', {},
          h('button', { type: 'button', 'aria-describedby': 'start-book', onclick: function () { mode = 'book'; resetBooking(); qIndex = 0; question(); }, text: 'I’m about to book a mammogram' }),
          h('p', { id: 'start-book', text: 'See whether the place you choose changes what you pay.' })),
        h('div', {},
          h('button', { type: 'button', class: 'plain', 'aria-describedby': 'start-callback', onclick: function () { mode = 'callback'; callback = {}; qIndex = 0; question(); }, text: 'I’ve been called back for more pictures' }),
          h('p', { id: 'start-callback', text: 'Your mammogram was a routine screening and the imaging center wants more pictures. Get a one-page slip to hand them before the visit.' })),
        h('div', {},
          h('button', { type: 'button', class: 'plain', 'aria-describedby': 'start-bill', onclick: function () { mode = 'bill'; qIndex = 0; question(); }, text: 'I got a bill' }),
          h('p', { id: 'start-bill', text: 'Find out whether the charge was allowed, and print the letter that asks for it to be fixed.' }))),
      h('dl', { class: 'facts' },
        h('div', {}, h('dt', { text: 'Who it is for' }), h('dd', { text: 'Whoever carries the insurance, man or woman: your own mammogram, or one for anyone on your plan.' })),
        h('div', {}, h('dt', { text: 'What it costs' }), h('dd', { text: 'Nothing. No account and nothing to download.' })),
        h('div', {}, h('dt', { text: 'What it keeps' }), h('dd', { text: 'Nothing. What you type never leaves this page.' }))),
      h('p', { class: 'small', text: 'This is general information about insurance rules, not legal or medical advice. The law changes; every rule on this site links to its source and was last checked ' + MBC.LAST_CHECKED + '.' })
    ));
  }

  /* ---------- Questions ---------- */
  function question(errorText) {
    view = 'q';
    var qs = visible();
    if (qIndex >= qs.length) return mode === 'book' ? bookStatusView() : mode === 'callback' ? callbackView() : result();
    var q = qs[qIndex];
    var form = h('form', { novalidate: true });
    var field = h('fieldset', {}, h('legend', {}, h('h1', { text: val(q.title) })));
    if (q.help) add(field, h('div', { class: 'help' }, paras(val(q.help))));
    if (mode === 'bill' && qIndex === 0) add(field, h('p', { class: 'ready', text: 'It helps to have two things in front of you: the bill, and the “Explanation of Benefits” your insurance sent for the same visit. You can still start without them.' }));

    if (q.type === 'single' || q.type === 'multi') {
      var into = field, lastGroup = null;
      val(q.options).forEach(function (o) {
        var checked = q.type === 'single' ? cur()[q.id] === o.v : (cur()[q.id] || []).indexOf(o.v) >= 0;
        if ((o.group || null) !== lastGroup) {
          lastGroup = o.group || null;
          var g = lastGroup && q.groups && q.groups[lastGroup];
          into = g ? field.appendChild(h('fieldset', { class: 'sub codes' }, h('legend', { class: 'sub', text: g.title }), h('p', { class: 'group-help', text: g.help }))) : field;
        }
        into.appendChild(h('label', { class: 'opt' },
          h('input', { type: q.type === 'single' ? 'radio' : 'checkbox', name: q.id, value: o.v, checked: checked }),
          h('span', {}, h('span', { class: 't ui', text: o.t }), o.d ? h('span', { class: 'd', text: o.d }) : null)));
      });
    } else if (q.type === 'date') {
      field.appendChild(h('label', { class: 'field', for: 'f-' + q.id, text: 'Date' }));
      field.appendChild(h('input', { type: 'date', id: 'f-' + q.id, name: q.id, value: cur()[q.id] || '', min: '2010-01-01', max: MBC.todayISO() }));
    } else if (q.type === 'select') {
      field.appendChild(h('label', { class: 'field', for: 'f-' + q.id, text: q.label || 'Choose one' }));
      var sel = h('select', { id: 'f-' + q.id, name: q.id }, h('option', { value: '', text: 'Choose…' }));
      val(q.options).forEach(function (o) { sel.appendChild(h('option', { value: o.v, text: o.t, selected: cur()[q.id] === o.v })); });
      field.appendChild(sel);
    }
    form.appendChild(field);
    if (q.more) form.appendChild(h('details', {}, h('summary', { text: val(q.more.title) }), paras(val(q.more.text))));
    if (errorText) form.appendChild(h('p', { class: 'err', role: 'alert', text: errorText }));
    form.appendChild(h('div', { class: 'nav' },
      h('button', { type: 'submit', text: 'Next' }),
      h('button', { type: 'button', class: 'plain', text: 'Back', onclick: function () { if (qIndex === 0) home(); else { qIndex--; question(); } } })));

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v;
      if (q.type === 'single') { var r = form.querySelector('input:checked'); v = r ? r.value : ''; }
      else if (q.type === 'multi') {
        v = Array.prototype.map.call(form.querySelectorAll('input:checked'), function (i) { return i.value; });
        if (q.exclusive && v.indexOf(q.exclusive) >= 0) v = [q.exclusive];
      } else v = form.elements[q.id].value;
      var empty = !v || (Array.isArray(v) && !v.length);
      if (empty && !q.optional) return question(q.type === 'multi' ? 'Please tick at least one.' : 'Please choose an answer.' + ((val(q.options) || []).some(function (o) { return /not sure/i.test(o.t); }) ? ' If you are not sure, pick “Not sure”.' : ''));
      cur()[q.id] = v;
      var after = visible();
      qIndex = after.indexOf(q) + 1;
      question();
    });

    show(h('div', { class: 'card' },
      h('div', { class: 'progress ui', text: 'Question ' + (qIndex + 1) + ' of ' + qs.length }),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + Math.round(100 * qIndex / qs.length) + '%' })),
      form));
  }

  /* ---------- Result ---------- */
  function result() {
    view = 'result';
    var r = MBC.evaluate(answers);
    var card = h('div', { class: 'card' });
    card.appendChild(h('div', { class: 'verdict ' + r.verdict }, h('h1', { text: r.headline }), paras(r.summary)));

    if (r.items.length) {
      card.appendChild(h('h2', { text: 'What we found, charge by charge' }));
      r.items.forEach(function (it) {
        card.appendChild(h('div', { class: 'item' },
          h('h3', {}, h('span', { class: 'tag ' + it.verdict, text: it.tagText }), it.label),
          paras(it.text), cites(it.cites)));
      });
    }
    if (r.stateNote) {
      card.appendChild(h('h2', { text: 'Your state’s law' }));
      card.appendChild(h('div', {}, paras(r.stateNote.text), cites(r.stateNote.cites)));
    }
    if (r.eob.length) {
      card.appendChild(h('h2', { text: 'What your Explanation of Benefits shows' }));
      card.appendChild(h('ul', {}, r.eob.map(function (e) { return h('li', { text: e }); })));
    }
    r.notes.forEach(function (n) { card.appendChild(h('div', { class: 'note ' + (n.kind === 'warn' ? 'warn' : '') }, paras(n.text), cites(n.cites))); });

    card.appendChild(h('h2', { text: 'What to do now' }));
    card.appendChild(h('ol', { class: 'steps' }, r.steps.map(function (s) { return h('li', {}, paras(s)); })));

    var nav = h('div', { class: 'nav no-print' });
    if (r.letters.length) nav.appendChild(h('button', { type: 'button', text: r.letters.length > 1 ? 'Write my letters' : 'Write my letter', onclick: function () { letters(r); } }));
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Print this page', onclick: function () { document.body.classList.remove('printing-letter'); window.print(); } }));
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Change my answers', onclick: function () { qIndex = 0; question(); } }));
    card.appendChild(nav);
    card.appendChild(h('p', { class: 'small', text: 'General information, not legal advice. Rules last checked ' + MBC.LAST_CHECKED + '. If the amount is large or the plan refuses, your state insurance department or the U.S. Department of Labor can help at no cost.' }));
    show(card);
  }

  /* ---------- What a visit should cost: shared by the booking and callback answers ---------- */
  function statusVerdict(r) {
    return h('div', { class: 'verdict ' + (r.answer === 'free' || r.answer === 'probably-free' ? 'likely' : r.answer === 'matters' ? 'unsettled' : r.answer === 'probably-same' ? 'state' : 'outside') },
      h('h1', { text: r.headline }), paras(r.why), cites(r.cites));
  }
  function statusDetails(r) {
    return [r.lines.map(function (l) { return h('div', {}, paras(l.text), cites(l.cites)); }),
      r.find.length ? [h('h2', { text: 'What to find out' }), h('ul', {}, r.find.map(function (f) { return h('li', { text: f }); }))] : null];
  }
  function backToQuestions() { qIndex = visible().length - 1; question(); }
  function billButton() { return h('button', { type: 'button', class: 'plain', text: 'I got a bill for this', onclick: function () { mode = 'bill'; qIndex = 0; question(); } }); }

  /* ---------- Before you book: the answer ---------- */
  function bookStatusView() {
    view = 'bookStatus';
    var r = MBC.bookStatus(booking);
    var card = h('div', { class: 'card' });
    add(card, [statusVerdict(r), statusDetails(r)]);
    if (r.compare !== 'none' && r.optional) card.appendChild(h('p', { text: 'Comparing places is optional here. You can still do it if you want to see the numbers.' }));
    var nav = h('div', { class: 'nav no-print' });
    if (r.compare !== 'none') nav.appendChild(h('button', { type: 'button', text: 'Compare places', onclick: function () { placesView(); } }));
    if (MBC.pricesOffered(booking, window.MBC_PRICES, MBC.todayISO())) nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Booking in the Denver area? See published prices', onclick: function () { priceInsurerView(); } }));
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Back', onclick: backToQuestions }));
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Start over', onclick: startOver }));
    card.appendChild(nav);
    card.appendChild(h('p', { class: 'small', text: 'General information, not legal advice. Rules last checked ' + MBC.LAST_CHECKED + '.' }));
    show(card);
  }

  function resetBooking() { booking = {}; places = []; insurer = ''; }
  function startOver() { resetBooking(); callback = {}; home(); }

  /* ---------- Called back: the answer and the slip ---------- */
  function slipView(s) {
    return h('article', { class: 'slip' },
      h('h2', { text: s.heading }),
      h('p', { class: 'who', text: s.who }),
      h('p', { text: s.statement }),
      s.law.map(function (t) { return h('p', { text: t }); }),
      h('ol', {}, s.requests.map(function (t) { return h('li', { text: t }); })),
      s.list ? [h('p', { text: s.list.intro }),
        h('dl', { class: 'codes' }, s.list.groups.map(function (g) {
          return h('div', {}, h('dt', { text: g.label }), h('dd', { text: g.codes.join(', ') }));
        })),
        cites([s.list.source])] : h('p', { text: s.noList }),
      h('p', { text: s.closing }),
      h('p', { class: 'small', text: s.footer }));
  }

  function callbackView() {
    view = 'callback';
    var r = MBC.callbackResult(callback, window.MBC_POLICIES, MBC.todayISO());
    /* With a slip on screen, the print styles print the slip and nothing else. */
    var card = h('div', { class: r.slip ? 'card has-slip' : 'card' });
    add(card, [statusVerdict(r.status), r.notes.map(function (n) { return h('div', { class: 'note' }, h('p', { text: n })); }), statusDetails(r.status)]);
    if (r.say.length) add(card, [h('h2', { text: 'What to say when you schedule' }),
      h('ul', {}, r.say.map(function (t) { return h('li', { text: '“' + t + '”' }); }))]);
    if (r.slip) add(card, [slipView(r.slip),
      h('div', { class: 'nav no-print' }, h('button', { type: 'button', text: 'Print the slip', onclick: function () { window.print(); } }))]);
    if (r.after.length) add(card, [h('h2', { text: 'After the visit' }),
      h('ul', {}, r.after.map(function (t) { return h('li', { text: t }); }))]);
    add(card, [h('div', { class: 'nav no-print' }, billButton(),
      h('button', { type: 'button', class: 'plain', text: 'Back', onclick: backToQuestions }),
      h('button', { type: 'button', class: 'plain', text: 'Start over', onclick: startOver })),
      h('p', { class: 'small', text: 'General information, not legal advice. Rules last checked ' + MBC.LAST_CHECKED + '.' })]);
    show(card);
  }

  /* ---------- Before you book: the places ---------- */
  function blankPlace() { return { name: '', network: '', dx: '', dxNone: false, us: '', booked: '', hospital: '' }; }
  function placeId(i, k) { return 'p' + i + '-' + k; }

  /* Keep names and the hospital answer; clear any field the current answers no longer show. */
  function prunePlaces(st) {
    var hospOnly = st.compare === 'hospital-only';
    places.forEach(function (p) {
      if (hospOnly) { p.network = ''; p.dx = ''; p.dxNone = false; p.us = ''; }
      if (hospOnly || !st.askBooked) p.booked = '';
    });
  }

  /* The visitor's entries, turned into what compareBooking reads. */
  function placeData(st) {
    prunePlaces(st);
    var hospOnly = st.compare === 'hospital-only';
    var num = function (t) { return MBC.parseDollars(t); };
    return places.map(function (p) {
      return {
        name: p.name,
        network: p.network === 'yes' ? 'in' : p.network === 'no' ? 'out' : 'unsure',
        dx: hospOnly || p.dxNone ? null : num(p.dx),
        us: hospOnly ? null : num(p.us),
        booked: hospOnly || !st.askBooked ? null : num(p.booked),
        hospital: p.hospital === 'yes' || p.hospital === 'no' ? p.hospital : 'unsure'
      };
    });
  }

  function placesView(errors) {
    var st = MBC.bookStatus(booking);
    if (st.compare === 'none') return bookStatusView();
    view = 'places';
    errors = errors || {};
    prunePlaces(st);
    var hospOnly = st.compare === 'hospital-only';
    var advantage = booking.planType === 'medicare' && !hospOnly;
    /* The federal rule that makes plans offer an estimator (45 CFR § 147.211) does not govern these plans. */
    var noEstimatorRule = advantage || booking.planType === 'fehb';
    while (places.length < 2) places.push(blankPlace());
    var card = h('div', { class: 'card' });
    card.appendChild(h('h1', { text: 'The places you are choosing between' }));

    var how = h('div', { class: 'help' });
    if (hospOnly) {
      how.appendChild(h('p', { text: 'Original Medicare has no cost estimator, so there are no prices to enter. What you can find out is whether each place is billed as part of a hospital. Two ways to tell:' }));
      how.appendChild(h('ul', {},
        h('li', { text: 'The place says it is “a department of” a hospital, or has a hospital’s name.' }),
        h('li', { text: 'A past Medicare notice from that place shows an outpatient hospital charge.' })));
      how.appendChild(h('p', { text: 'If you can’t tell, ask the place how it bills a diagnostic mammogram. A place billed as part of a hospital can add a separate hospital fee.' }));
    } else {
      if (booking.grandfathered === 'yes') {
        how.appendChild(h('p', { text: 'Your plan is grandfathered, so it does not have to offer an online cost estimator. Start with a phone call: call the number on your card and ask for a cost estimate for a diagnostic mammogram at each place.' }));
        how.appendChild(h('p', { text: 'If your plan does have a website or app tool, you can use it instead:' }));
      }
      if (noEstimatorRule) how.appendChild(h('p', { text: advantage ? 'Your Medicare Advantage plan may offer a cost estimator.' : 'Your federal employee plan may offer a cost estimator.' }));
      how.appendChild(h('p', {}, 'Log in to your insurance plan’s website or app and look for “cost estimator”, “find care and costs” or “price a procedure”. Search for ',
        h('strong', { text: 'diagnostic mammogram' }), ', then choose the place by name. Write down “your estimated cost”. If you can, do the same for ',
        h('strong', { text: 'breast ultrasound' }), '.'));
      how.appendChild(h('p', { text: noEstimatorRule
        ? 'No website? Call the number on your card and ask for a cost estimate.'
        : 'No website? Call the number on your card and ask for a cost estimate; the plan must also mail one on request.' }));
      if (advantage) how.appendChild(h('p', { text: 'If you can’t get dollar amounts, leave them blank and answer the hospital question for each place.' }));
    }
    card.appendChild(how);

    var form = h('form', { novalidate: true });
    var choice = function (i, key, label, opts) {
      var fs = h('fieldset', { class: 'sub' }, h('legend', { class: 'sub', text: label }));
      var row = h('div', { class: 'choices' });
      opts.forEach(function (o) {
        row.appendChild(h('label', { class: 'pick' },
          h('input', { type: 'radio', name: placeId(i, key), value: o[0], checked: places[i][key === 'net' ? 'network' : 'hospital'] === o[0],
            onchange: function () { places[i][key === 'net' ? 'network' : 'hospital'] = o[0]; } }),
          h('span', { text: o[1] })));
      });
      fs.appendChild(row);
      return fs;
    };
    var money = function (i, key, label, hint) {
      var id = placeId(i, key), eid = id + '-err', hid = id + '-hint', bad = errors[id];
      return h('div', { class: 'money' },
        h('label', { class: 'field', for: id, text: label }),
        hint ? h('p', { class: 'small hint', id: hid, text: hint }) : null,
        h('input', { type: 'text', id: id, inputmode: 'decimal', autocomplete: 'off', value: places[i][key],
          'aria-invalid': bad ? 'true' : false, 'aria-describedby': (hint ? hid : '') + (hint && bad ? ' ' : '') + (bad ? eid : '') || false,
          oninput: function (e) { places[i][key] = e.target.value; } }),
        bad ? h('p', { class: 'field-error', id: eid, text: bad }) : null);
    };
    places.forEach(function (p, i) {
      var fs = h('fieldset', { class: 'place' }, h('legend', { class: 'place-name', text: 'Place ' + (i + 1) }));
      fs.appendChild(h('label', { class: 'field', for: placeId(i, 'name'), text: 'Name of the place' }));
      fs.appendChild(h('input', { type: 'text', id: placeId(i, 'name'), autocomplete: 'off', value: p.name, oninput: function (e) { p.name = e.target.value; } }));
      if (!hospOnly) {
        fs.appendChild(choice(i, 'net', 'In your network?', [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']]));
        fs.appendChild(money(i, 'dx', 'Estimated cost to you for a diagnostic mammogram', 'A dollar amount, like 140 or $1,200.'));
        fs.appendChild(h('label', { class: 'pick none' },
          h('input', { type: 'checkbox', checked: p.dxNone, onchange: function (e) { p.dxNone = e.target.checked; } }),
          h('span', { text: 'I couldn’t get one' })));
        fs.appendChild(money(i, 'us', 'Estimated cost to you for a breast ultrasound (optional)'));
        if (st.askBooked) fs.appendChild(money(i, 'booked', 'Estimated cost to you for the mammogram you are booking', 'Optional. Use the same kind of amount.'));
        fs.appendChild(choice(i, 'hosp', 'Did the estimate show a separate hospital or facility charge, or call the place “hospital outpatient”?', [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Couldn’t tell']]));
      } else {
        fs.appendChild(choice(i, 'hosp', 'Is this place billed as part of a hospital?', [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']]));
      }
      if (i === 2) fs.appendChild(h('div', { class: 'nav' }, h('button', { type: 'button', class: 'plain', text: 'Remove', onclick: function () { places.pop(); placesView(); } })));
      form.appendChild(fs);
    });
    if (places.length < 3) form.appendChild(h('div', { class: 'nav' }, h('button', { type: 'button', class: 'plain', text: 'Add a third place', onclick: function () { places.push(blankPlace()); placesView(); } })));
    form.appendChild(h('div', { class: 'nav' },
      h('button', { type: 'submit', text: 'Compare' }),
      h('button', { type: 'button', class: 'plain', text: 'Back', onclick: bookStatusView })));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var errs = {}, first = null;
      if (!hospOnly) places.forEach(function (p, i) {
        [['dx', p.dxNone], ['us', false], ['booked', !st.askBooked]].forEach(function (k) {
          var t = String(p[k[0]]).trim();
          if (!k[1] && t && MBC.parseDollars(t) === null) { errs[placeId(i, k[0])] = 'Enter one amount, like 140 or $1,200.'; first = first || placeId(i, k[0]); }
        });
      });
      if (first) { placesView(errs); var f = document.getElementById(first); if (f) f.focus(); return; }
      compareView();
    });
    card.appendChild(form);
    show(card);
  }

  /* ---------- Before you book: the comparison ---------- */
  function compareView() {
    var st = MBC.bookStatus(booking);
    if (st.compare === 'none') return bookStatusView();
    view = 'compare';
    var hospOnly = st.compare === 'hospital-only';
    var r = MBC.compareBooking(booking, placeData(st));
    var card = h('div', { class: 'card' });
    var block = h('div', { class: 'print-target cmp' });
    block.appendChild(h('h1', { text: 'Your comparison' }));
    r.lead.forEach(function (t) { block.appendChild(h('p', { class: 'lead', text: t })); });
    var head = h('tr', {}, h('td', { class: 'corner' }, h('span', { class: 'sr-only', text: 'What we compared' })),
      r.names.map(function (n) { return h('th', { scope: 'col', text: n }); }));
    var body = r.rows.map(function (row) {
      return h('tr', {}, h('th', { scope: 'row', text: row.label }),
        row.cells.map(function (c) { return h('td', { class: c.charAt(0) === '$' ? 'num' : false, text: c }); }));
    });
    block.appendChild(h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Comparison table, scrolls sideways if it does not fit' },
      h('table', { class: r.names.length > 2 ? 'cols3' : false }, h('caption', { text: hospOnly ? 'What you found out about each place' : 'Your plan’s estimates, place by place' }), h('thead', {}, head), h('tbody', {}, body))));
    if (r.reading.length) {
      block.appendChild(h('h2', { text: 'What this means' }));
      r.reading.forEach(function (t) { block.appendChild(h('p', { text: t })); });
    }
    block.appendChild(h('ul', { class: 'always' }, r.always.map(function (t) { return h('li', { text: t }); })));
    card.appendChild(block);

    var nav = h('div', { class: 'nav no-print' });
    nav.appendChild(h('button', { type: 'button', text: 'Print this comparison', onclick: function () {
      document.body.classList.add('printing-letter');
      window.print();
    } }));
    if (r.billLink) nav.appendChild(billButton());
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Change the places', onclick: function () { placesView(); } }));
    nav.appendChild(h('button', { type: 'button', class: 'plain', text: 'Start over', onclick: startOver }));
    card.appendChild(nav);
    card.appendChild(h('p', { class: 'small', text: 'General information, not legal advice. Rules last checked ' + MBC.LAST_CHECKED + '.' }));
    show(card);
  }

  /* ---------- Before you book: published prices ---------- */
  function ownCost() { if (MBC.bookStatus(booking).compare !== 'none') placesView(); else bookStatusView(); }
  function ownCostButton(cls) { return h('button', { type: 'button', class: cls, text: 'Get my own cost from my plan', onclick: ownCost }); }

  function priceInsurerView(errorText) {
    view = 'priceInsurer';
    var form = h('form', { novalidate: true });
    var field = h('fieldset', {}, h('legend', {}, h('h1', { text: 'Which company’s name is on your insurance card?' })));
    MBC.priceInsurers(window.MBC_PRICES).forEach(function (o) {
      field.appendChild(h('label', { class: 'opt' },
        h('input', { type: 'radio', name: 'insurer', value: o.v, checked: insurer === o.v }),
        h('span', {}, h('span', { class: 't ui', text: o.t }))));
    });
    form.appendChild(field);
    if (errorText) form.appendChild(h('p', { class: 'err', role: 'alert', text: errorText }));
    form.appendChild(h('div', { class: 'nav' },
      h('button', { type: 'submit', text: 'Continue' }),
      h('button', { type: 'button', class: 'plain', text: 'Back', onclick: bookStatusView })));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = form.querySelector('input:checked');
      if (!r) return priceInsurerView('Please choose an answer.');
      insurer = r.value;
      if (insurer === 'other') priceOtherView(); else priceTableView(insurer);
    });
    show(h('div', { class: 'card' }, form));
  }

  function priceOtherView() {
    view = 'priceOther';
    show(h('div', { class: 'card' },
      h('h1', { text: 'Another company' }),
      h('p', { text: 'We have published prices for only the companies listed. You can still compare places using your own plan’s cost estimator.' }),
      h('div', { class: 'nav' },
        ownCostButton(false),
        h('button', { type: 'button', class: 'plain', text: 'Back', onclick: function () { priceInsurerView(); } }),
        h('button', { type: 'button', class: 'plain', text: 'Start over', onclick: startOver }))));
  }

  /* The roles keep this a table for screen readers when a narrow screen stacks it into cards. */
  function priceTableView(insurerId) {
    var t = MBC.priceTable(booking, window.MBC_PRICES, insurerId);
    if (!t) return priceInsurerView();
    view = 'priceTable';
    var card = h('div', { class: 'card' });
    var block = h('div', { class: 'print-target cmp prices' });
    block.appendChild(h('h1', { text: t.heading }));
    t.sub.forEach(function (s) { block.appendChild(h('p', { text: s })); });

    var tr = function () { return h('tr', { role: 'row' }, Array.prototype.slice.call(arguments)); };
    var priceCells = function (cells) {
      return cells.map(function (c, i) { return h('td', { role: 'cell', class: c.charAt(0) === '$' ? 'num' : false, 'data-label': t.cols[i], text: c }); });
    };
    var rowHead = function () { return h('th', { scope: 'row', role: 'rowheader', 'data-label': 'Place' }, Array.prototype.slice.call(arguments)); };
    block.appendChild(h('table', { role: 'table' },
      h('caption', { text: t.heading }),
      h('thead', { role: 'rowgroup' }, tr(h('td', { class: 'corner', role: 'cell' }, h('span', { class: 'sr-only', text: 'Place' })),
        t.cols.map(function (c) { return h('th', { scope: 'col', role: 'columnheader', text: c }); }))),
      h('tbody', { role: 'rowgroup' }, t.rows.map(function (row) {
        return tr(rowHead(h('span', { class: 'who', text: row.name }), h('span', { class: 'about', text: row.address }), h('span', { class: 'about', text: row.kind })),
          priceCells(row.cells));
      })),
      h('tfoot', { role: 'rowgroup' }, tr(rowHead(h('span', { class: 'who', text: t.reading.label })), priceCells(t.reading.cells)))));

    block.appendChild(h('h2', { text: 'What these figures mean' }));
    t.notes.forEach(function (s) { block.appendChild(h('p', { text: s })); });
    if (t.sources.length) {
      block.appendChild(h('h2', { text: 'Where they come from' }));
      block.appendChild(h('ul', {}, t.sources.map(function (s) {
        /* With no page to open, the file is named without a link: the file itself can be gigabytes. */
        return h('li', {}, s.page ? h('a', { href: s.page, target: '_blank', rel: 'noopener noreferrer', text: s.text }) : s.text);
      })));
    }
    block.appendChild(h('ul', { class: 'always' }, t.always.map(function (s) { return h('li', { text: s }); })));
    card.appendChild(block);

    card.appendChild(h('div', { class: 'nav no-print' },
      h('button', { type: 'button', text: 'Print this table', onclick: function () {
        document.body.classList.add('printing-letter');
        window.print();
      } }),
      ownCostButton('plain'),
      h('button', { type: 'button', class: 'plain', text: 'Choose another company', onclick: function () { insurer = ''; priceInsurerView(); } }),
      h('button', { type: 'button', class: 'plain', text: 'Back', onclick: function () { priceInsurerView(); } }),
      h('button', { type: 'button', class: 'plain', text: 'Start over', onclick: startOver })));
    card.appendChild(h('p', { class: 'small', text: 'General information, not legal advice. Rules last checked ' + MBC.LAST_CHECKED + '.' }));
    show(card);
  }

  /* ---------- Letters ---------- */
  function letters(r) {
    view = 'letters';
    var card = h('div', { class: 'card' });
    card.appendChild(h('h1', { text: r.letters.length > 1 ? 'Your letters' : 'Your letter' }));
    card.appendChild(h('p', { text: 'Fill in what you can. The letters below update as you type. Anything you leave blank shows in [brackets] so you can write it in by hand. Nothing you type here is saved or sent; it disappears when you close the page.' }));

    var formBox = h('div', { class: 'no-print' });
    var grid = h('div', { class: 'grid2' });
    MBC.detailFields(answers).forEach(function (f) {
      var id = 'd-' + f.id;
      var typed = function (e) { details[f.id] = e.target.value; draw(); };
      if (f.long) {
        var box = h('textarea', { id: id, rows: '4', autocomplete: 'off', 'aria-describedby': f.hint ? id + '-hint' : false, oninput: typed });
        box.value = details[f.id] || '';
        grid.appendChild(h('div', { class: 'wide' },
          h('label', { class: 'field', for: id, text: f.label }),
          f.hint ? h('p', { class: 'small hint', id: id + '-hint', text: f.hint }) : null,
          box));
        return;
      }
      grid.appendChild(h('div', {},
        h('label', { class: 'field', for: id, text: f.label }),
        h('input', { type: 'text', id: id, value: details[f.id] || '', autocomplete: 'off', placeholder: f.hint || '',
          oninput: typed })));
    });
    formBox.appendChild(grid);
    card.appendChild(formBox);

    var out = h('div', {});
    card.appendChild(out);
    function draw() {
      out.innerHTML = '';
      MBC.buildLetters(answers, r, details).forEach(function (L) {
        var block = h('div', { class: 'letter-block' });
        block.appendChild(h('h2', { class: 'no-print', text: L.title }));
        block.appendChild(h('div', { class: 'no-print' }, paras(L.intro)));
        var body = h('div', { class: 'letter', text: L.body });
        block.appendChild(body);
        var status = h('span', { class: 'small', role: 'status' });
        block.appendChild(h('div', { class: 'nav no-print' },
          h('button', { type: 'button', text: 'Print this letter', onclick: function () {
            Array.prototype.forEach.call(document.querySelectorAll('.print-target'), function (n) { n.classList.remove('print-target'); });
            block.classList.add('print-target'); out.classList.add('print-target');
            document.body.classList.add('printing-letter');
            window.print();
          } }),
          h('button', { type: 'button', class: 'plain', text: 'Copy the text', onclick: function () {
            var done = function () { status.textContent = 'Copied.'; };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(L.body).then(done, function () { status.textContent = 'Could not copy. Select the letter and copy it by hand.'; });
            else { var range = document.createRange(); range.selectNodeContents(body); var s = window.getSelection(); s.removeAllRanges(); s.addRange(range); status.textContent = 'Letter selected. Press Ctrl+C (or ⌘C) to copy.'; }
          } }),
          status));
        out.appendChild(block);
      });
    }
    draw();
    card.appendChild(h('div', { class: 'nav no-print' },
      h('button', { type: 'button', class: 'plain', text: 'Back to my result', onclick: result })));
    show(card);
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('printing-letter'); });
  window.addEventListener('beforeunload', function (e) { if (view !== 'home') { e.preventDefault(); e.returnValue = ''; } });

  home();
})();
