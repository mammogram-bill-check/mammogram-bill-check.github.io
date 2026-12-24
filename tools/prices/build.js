/* The publishing rules: turns the rows taken from the public price files into prices.js,
   and records why each missing figure was left out. A missing figure is acceptable;
   a wrong figure against a named place is not.
     node tools/prices/build.js <rows.json> [more rows.json ...] [today] */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const SCANS = ['screening', 'diagnostic', 'ultrasound'];
const CODES = {
  screening: { base: '77067', addOn: '77063' },
  diagnostic: { base: '77066', addOn: 'G0279' },
  ultrasound: { base: '76642', addOn: null }
};
const KINDS = ['centre', 'hospital'];
/* The billing classes the rules know: the doctor's side and the hospital's side. */
const CLASSES = ['professional', 'institutional'];
/* Months a source file may be old, by the "last updated" date inside it. */
const HOSPITAL_MONTHS = 12;
const INSURER_MONTHS = 6;
/* How far the scan and reading halves of an all-in rate may be from it, in dollars. */
const PARTS_TOLERANCE = 0.02;

/* ---------------- Checking the input ---------------- */

function unique(list, what) {
  const seen = new Set();
  list.forEach((x) => {
    if (seen.has(x.id)) throw new Error('duplicate ' + what + ' id "' + x.id + '"');
    seen.add(x.id);
  });
}

function check(input) {
  if (!isDate(input.today)) throw new Error('today must be a date written YYYY-MM-DD, not "' + input.today + '"');
  input.places.forEach((p) => {
    if (!KINDS.includes(p.kind)) throw new Error('place "' + p.id + '" has kind "' + p.kind + '"; it must be centre or hospital');
  });
  unique(input.places, 'place');
  unique(input.insurers, 'insurer');
  input.insurers.forEach((i) => unique(i.sources, 'source'));
  (input.skipped || []).forEach((x) => {
    if (!input.insurers.some((i) => i.sources.some((s) => s.id === x.source))) {
      throw new Error('skipped names source "' + x.source + '", which no insurer lists');
    }
  });
  const sources = new Map(input.insurers.map((i) => [i.id, new Map(i.sources.map((s) => [s.id, s.kind]))]));
  [['rows', 'insurer'], ['hospitalRows', 'hospital'], ['readingRows', 'insurer']].forEach(([list, kind]) => {
    input[list].forEach((r, n) => {
      if (!sources.has(r.insurer)) throw new Error(list + ' names insurer "' + r.insurer + '", which is not listed');
      if (!sources.get(r.insurer).has(r.source)) {
        throw new Error(list + ' names source "' + r.source + '", which insurer "' + r.insurer + '" does not list');
      }
      const where = list + ' row ' + (n + 1) + ' (npi ' + r.npi + ', code ' + r.code + ')';
      if (sources.get(r.insurer).get(r.source) !== kind) {
        throw new Error(where + ' names source "' + r.source + '", which must be of kind ' + kind);
      }
      /* A list price that is there but cannot be read would silently switch off the check against it. */
      if (list === 'hospitalRows' && r.gross !== null && r.gross !== undefined && !(Number.isFinite(r.gross) && r.gross > 0)) {
        throw new Error(where + ' has a list price that is not a positive number: ' + JSON.stringify(r.gross));
      }
    });
  });
}

/* The prices a person has decided to withhold (withheld.json), by insurer, place and scan. An entry
   that matches nothing is refused, so one left behind by a renamed place or insurer is noticed. */
const cellKey = (insurer, place, scan) => [insurer, place, scan].join(' ');
function withheldCells(input) {
  const held = new Map();
  (input.withheld || []).forEach((w, n) => {
    const stop = (why) => { throw new Error('withheld.json entry ' + (n + 1) + ' ' + why); };
    if (!input.insurers.some((i) => i.id === w.insurer)) stop('names insurer "' + w.insurer + '", which is not in this build');
    if (!input.places.some((p) => p.id === w.place)) stop('names place "' + w.place + '", which is not in this build');
    if (!SCANS.includes(w.scan)) stop('names scan "' + w.scan + '"; it must be one of ' + SCANS.join(', '));
    ['reason', 'detail'].forEach((k) => { if (typeof w[k] !== 'string' || !w[k].trim()) stop('has no ' + k); });
    const key = cellKey(w.insurer, w.place, w.scan);
    if (held.has(key)) stop('lists ' + key + ' twice');
    held.set(key, { reason: w.reason, detail: w.detail });
  });
  return held;
}

/* ---------------- Dates ---------------- */

function isDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(s + 'T00:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/* The same day of the month, some months on. Compared as text, as the site does. */
function monthsAfter(iso, months) {
  const count = Number(iso.slice(5, 7)) - 1 + months;
  const year = Number(iso.slice(0, 4)) + Math.floor(count / 12);
  return year + '-' + String(count % 12 + 1).padStart(2, '0') + iso.slice(7);
}

function inDate(source, today) {
  const months = source.kind === 'hospital' ? HOSPITAL_MONTHS : INSURER_MONTHS;
  return isDate(source.date) && today <= monthsAfter(source.date, months);
}

/* ---------------- Figures ---------------- */

/* Lowest and highest of some rates. One rate that is not a number spoils both:
   Math.min would read null as 0 and "150" as 150. */
function span(rows) {
  const rates = rows.map((r) => r.rate);
  if (!rates.every(Number.isFinite)) return { lo: NaN, hi: NaN };
  return { lo: Math.min(...rates), hi: Math.max(...rates) };
}

/* Base plus add-on, in whole dollars. Without an add-on row the base stands alone. */
function sum(baseRows, addOnRows) {
  const base = span(baseRows);
  const addOn = addOnRows.length ? span(addOnRows) : { lo: 0, hi: 0 };
  return { lo: Math.round(base.lo + addOn.lo), hi: Math.round(base.hi + addOn.hi) };
}

/* Why a figure made from these rows cannot be published, or null if it can. */
function fault(figure, rows) {
  if (!Number.isFinite(figure.lo) || !Number.isFinite(figure.hi)) {
    return { reason: 'not a number', detail: 'A rate for this scan is missing or is not a number.' };
  }
  if (rows.some((r) => r.rate <= 0) || figure.lo <= 0) {
    return { reason: 'not a positive amount', detail: 'A rate for this scan is zero or below, or the figure rounds to zero.' };
  }
  return null;
}

/* A figure names one source: where its rows come from several, the oldest, so it never looks newer than it is. */
function oldestSource(rows, sources) {
  return rows.map((r) => sources.get(r.source))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0].id;
}

/* Some files list a centre under the hospital-style (institutional) label. Such a rate is all-in only
   when the same file also splits it for that place and code: a scan part (TC) and a reading part (26)
   that add up to it. rows are the insurer's rows for the place. */
function splitsIntoParts(total, rows) {
  const parts = (mod) => rows.filter((r) => r.source === total.source && String(r.code) === String(total.code) &&
    r.cls === 'institutional' && r.type === 'negotiated' && Array.isArray(r.mod) && r.mod.length === 1 && r.mod[0] === mod &&
    Number.isFinite(r.rate) && r.rate > 0);
  const reading = parts('26');
  /* The last term only absorbs binary rounding of cents. */
  return Number.isFinite(total.rate) && parts('TC').some((scan) =>
    reading.some((read) => Math.abs(scan.rate + read.rate - total.rate) <= PARTS_TOLERANCE + 1e-9));
}

/* Why the insurer's dollar rates for a hospital cannot be read as its facility fee, or null.
   used: the dollar rows behind the figure. atPlace: all the insurer's rows for the hospital. */
function notFacilityFee(used, atPlace) {
  const whole = used.find((r) => splitsIntoParts(r, atPlace));
  if (whole) {
    return { reason: 'all-in rate, not a facility fee',
      detail: 'Code ' + whole.code + ': the rate ' + whole.rate + ' equals the scan part plus the reading part, so it is not the hospital’s own charge.' };
  }
  const beside = (r) => atPlace.find((x) => x.source === r.source && String(x.code) === String(r.code) &&
    x.type === 'percentage' && x.cls === 'institutional' && Array.isArray(x.mod) && x.mod.length === 0);
  const r = used.find(beside);
  return r ? { reason: 'both dollars and a percentage', detail: 'Code ' + r.code + ': the file gives the rate ' + r.rate +
    ' and also ' + beside(r).rate + ' percent of charges, and does not say when each applies.' } : null;
}

const hasCode = (code) => (r) => String(r.code) === code;
const hasRate = (r) => r.rate !== null && r.rate !== undefined;

/* The lowest list price the hospital publishes for a code. Any file counts, however old:
   it is only ever used to leave a figure out. */
function listPrice(place, code, hospitalRows) {
  const prices = hospitalRows.filter((r) => place.npis.includes(String(r.npi)) && String(r.code) === code)
    .map((r) => r.gross).filter((g) => Number.isFinite(g) && g > 0);
  return prices.length ? Math.min(...prices) : null;
}

/* A code for which the hospital's own file gives one plan several different rates, or null. Nothing in
   the file says what each is for (one may be a reading fee), so none of its rates for the plan is used. */
function unexplained(own, first) {
  const codes = SCANS.flatMap((scan) => [CODES[scan].base, CODES[scan].addOn]).filter(Boolean);
  for (const code of new Set([first].concat(codes))) {
    const plans = new Map();
    own.filter(hasCode(code)).forEach((r) => {
      const plan = JSON.stringify([r.source, r.label]);
      plans.set(plan, (plans.get(plan) || new Set()).add(r.rate));
    });
    const several = [...plans.values()].find((rates) => rates.size > 1);
    if (several) return { code: code, rates: [...several].sort((a, b) => a - b) };
  }
  return null;
}

/* One place, one insurer, one scan: either { cell, from: every source its rows came from } or { reason, detail }.
   unread is the insurer's own files that could not be read. With any, the hospital's file may not stand in,
   and whatever the other files do not publish is put down to them. */
function figureFor(place, scan, ins, input, sources, unread) {
  const got = figureFromRows(place, scan, ins, input, sources, unread.length > 0);
  if (got.cell || !unread.length) return got;
  return { reason: 'source not read', detail: 'The file "' + unread.map((s) => s.title).join('" and "') + '" could not be read.' };
}

function figureFromRows(place, scan, ins, input, sources, noFallback) {
  const { base, addOn } = CODES[scan];
  const hospital = place.kind === 'hospital';
  const here = (r) => r.insurer === ins.id && place.npis.includes(String(r.npi));
  const current = (r) => inDate(sources.get(r.source), input.today);

  /* The rows from the insurer's file that are of the right sort for this kind of place. */
  const atPlace = input.rows.filter(here);
  const whole = atPlace.filter((r) => Array.isArray(r.mod) && r.mod.length === 0);
  const theirs = whole.filter((r) => hospital ? r.cls === 'institutional' : r.cls === 'professional' && r.office === true);
  let dollars = theirs.filter((r) => r.type === 'negotiated' && current(r));
  /* For a centre, code by code: with no office rate, a hospital-style rate shown to be all-in will do. */
  const labelled = hospital ? [] : whole.filter((r) => r.cls === 'institutional' && r.type === 'negotiated');
  let unconfirmed = false;
  [base, addOn].forEach((code) => {
    if (dollars.some(hasCode(code))) return;
    const candidates = labelled.filter((r) => hasCode(code)(r) && current(r));
    const confirmed = candidates.filter((r) => splitsIntoParts(r, atPlace));
    dollars = dollars.concat(confirmed);
    if (code === base) unconfirmed = candidates.length > 0 && !confirmed.length;
  });
  const theirOwn = hospital ? input.hospitalRows.filter(here) : [];
  const own = theirOwn.filter(hasRate);
  const ownPercent = theirOwn.filter((r) => r.percent === true && current(r));

  /* Dollar or percentage rows dropped for age. With no current dollar row, they also rule out the
     hospital's own file: the table says a figure from it means the company's file gives no dollar price. */
  const dropped = theirs.concat(labelled).filter((r) => hasCode(base)(r) && !current(r));

  /* Rows with neither a centre's label nor a hospital's. They are not read, but the file does list the
     place, and a dollar rate among them also rules out the hospital's own file. */
  const unclear = atPlace.filter((r) => hasCode(base)(r) && !CLASSES.includes(r.cls));

  let used = dollars;
  let fromHospital = false;
  if (!used.some(hasCode(base)) && !dropped.length && !noFallback &&
      !unclear.some((r) => r.type === 'negotiated')) {
    used = own.filter(current);
    fromHospital = true;
  }
  const baseRows = used.filter(hasCode(base));
  const figureCodes = [base, addOn].filter((code) => code && used.some(hasCode(code)));

  if (!baseRows.length) {
    if (unconfirmed) {
      return { reason: 'hospital-style rate not confirmed as all-in',
        detail: 'Code ' + base + ': the file gives a hospital-style rate with no matching scan and reading parts.' };
    }
    const found = theirs.concat(labelled, own).filter(hasCode(base));
    const old = dropped.concat(found.filter((r) => !current(r)));
    if (old.length) {
      const s = sources.get(old[0].source);
      return { reason: 'source too old', detail: 'The file "' + s.title + '" is dated ' + s.date + ', past its age limit.' };
    }
    if (found.some((r) => r.type === 'percentage')) {
      return { reason: 'percent', detail: 'The contract pays a percentage of charges, not a dollar price.' };
    }
    if (unclear.length) {
      const s = sources.get(unclear[0].source);
      const now = unclear.filter(current);
      if (!now.length) {
        return { reason: 'source too old', detail: 'The file "' + s.title + '" is dated ' + s.date + ', past its age limit.' };
      }
      if (now.every((r) => r.type === 'percentage')) {
        return { reason: 'percent', detail: 'Code ' + base + ': the file gives only a percentage, not a dollar price.' };
      }
      return { reason: 'billing class not read', detail: 'Code ' + base + ': the file gives its rates under the billing class "' + now[0].cls +
        '", which this tool does not read' + (ins.localNetwork
        ? ', and they have not been confirmed for ' + ins.name + '’s ' + ins.localNetwork + ' network.' : '.') };
    }
    if (!noFallback && ownPercent.some(hasCode(base))) {
      return { reason: 'percent', detail: 'The hospital’s own file gives a percentage of charges, not a dollar price.' };
    }
    return { reason: 'absent', detail: 'No price for code ' + base + ' was found for this place.' };
  }

  const mixed = fromHospital && figureCodes.find((code) => ownPercent.some(hasCode(code)));
  if (mixed) {
    return { reason: 'both dollars and a percentage', detail: 'Code ' + mixed +
      ': the hospital’s file gives a dollar rate and also a percentage of charges, and does not say when each applies.' };
  }
  const several = fromHospital ? unexplained(used, base) : null;
  if (several) {
    return { reason: 'several unexplained rates', detail: 'The hospital’s file gives several rates for code ' + several.code +
      ' under one plan (' + several.rates.join(', ') + ') and does not say what each is for' +
      (several.code === base ? '.' : ', so its other rates for that plan are in doubt too.') };
  }

  const addOnRows = addOn ? used.filter(hasCode(addOn)) : [];
  const figureRows = baseRows.concat(addOnRows);
  const figure = sum(baseRows, addOnRows);
  const wrong = fault(figure, figureRows);
  if (wrong) return wrong;
  if (hospital) {
    const other = fromHospital ? null : notFacilityFee(figureRows, atPlace);
    if (other) return other;
    for (const code of addOnRows.length ? [base, addOn] : [base]) {
      const list = listPrice(place, code, input.hospitalRows);
      const highest = span(used.filter(hasCode(code))).hi;
      if (list !== null && highest > list) {
        return { reason: 'above list price', detail: 'Code ' + code + ': the rate ' + highest + ' is above the hospital’s list price ' + list + '.' };
      }
    }
  }

  if (addOnRows.length) {
    /* An add-on that costs as much as the scan is more likely one flat price, or the price of a 3D scan
       on its own, and adding it would overstate the figure. */
    const scanRates = span(baseRows);
    const addOnRates = span(addOnRows);
    if (addOnRates.lo >= scanRates.lo || addOnRates.hi >= scanRates.hi) {
      const range = (x) => x.lo === x.hi ? String(x.lo) : x.lo + ' to ' + x.hi;
      return { reason: 'add-on not below the scan', detail: 'The 3D add-on, code ' + addOn + ' (' + range(addOnRates) +
        '), is not cheaper than the scan, code ' + base + ' (' + range(scanRates) + '), so it may be a full price and not an extra to add.' };
    }
  }

  const cell = { lo: figure.lo, hi: figure.hi, src: oldestSource(figureRows, sources) };
  if (addOn && !addOnRows.length) cell.no3d = true;
  if (fromHospital) cell.own = true;
  return { cell: cell, from: figureRows.map((r) => r.source) };
}

/* The radiologists' reading fee across the area: { range: [low, high] or null, from: the sources it used }. */
function readingFor(scan, ins, input, sources) {
  const { base, addOn } = CODES[scan];
  const rows = input.readingRows.filter((r) => r.insurer === ins.id && inDate(sources.get(r.source), input.today));
  const baseRows = rows.filter(hasCode(base));
  const none = { range: null, from: [] };
  if (!baseRows.length) return none;
  const addOnRows = addOn ? rows.filter(hasCode(addOn)) : [];
  const figure = sum(baseRows, addOnRows);
  const figureRows = baseRows.concat(addOnRows);
  if (fault(figure, figureRows)) return none;
  return { range: [figure.lo, figure.hi], from: figureRows.map((r) => r.source) };
}

function buildPrices(input) {
  check(input);
  const withheld = withheldCells(input);
  const skipped = input.skipped || [];
  const notRead = new Set(skipped.map((x) => x.source));
  /* Nothing from a file that could not be read is used, not even as a list price. */
  const wasRead = (r) => !notRead.has(r.source);
  const read = Object.assign({}, input, { rows: input.rows.filter(wasRead),
    hospitalRows: input.hospitalRows.filter(wasRead), readingRows: input.readingRows.filter(wasRead) });
  const leftOut = [];
  const insurers = input.insurers.map((ins) => {
    const sources = new Map(ins.sources.map((s) => [s.id, s]));
    const reading = {};
    const usedSources = new Set();
    SCANS.forEach((scan) => {
      const fee = readingFor(scan, ins, read, sources);
      reading[scan] = fee.range;
      fee.from.forEach((id) => usedSources.add(id));
    });
    const unread = ins.sources.filter((s) => s.kind === 'insurer' && notRead.has(s.id));
    const prices = {};
    input.places.forEach((place) => {
      prices[place.id] = {};
      SCANS.forEach((scan) => {
        const got = withheld.get(cellKey(ins.id, place.id, scan)) || figureFor(place, scan, ins, read, sources, unread);
        if (got.cell) {
          prices[place.id][scan] = got.cell;
          got.from.forEach((id) => usedSources.add(id));
          return;
        }
        const none = got.reason === 'percent' || got.reason === 'absent' ? got.reason : 'check';
        prices[place.id][scan] = { none: none };
        leftOut.push({ insurer: ins.id, place: place.id, scan: scan, reason: got.reason, detail: got.detail });
      });
    });
    const out = { id: ins.id, name: ins.name, network: ins.network };
    if (ins.note) out.note = ins.note;
    out.sources = ins.sources.filter((s) => usedSources.has(s.id)).map((s) =>
      Object.assign({ id: s.id, title: s.title, date: s.date, url: s.url }, s.page ? { page: s.page } : {}));
    out.reading = reading;
    out.prices = prices;
    return out;
  });
  const places = input.places.map((p) => ({ id: p.id, name: p.name, address: p.address, kind: p.kind }));
  const prices = { built: input.today, area: input.area, places: places, insurers: insurers };
  return { prices: prices, leftOut: leftOut, skipped: skipped };
}

/* ---------------- Writing the file ---------------- */

/* Written by hand, not by JSON.stringify on the whole, so that each cell has its own line and
   the order never depends on how the object was put together. A changed figure is a one-line diff. */
function renderPricesFile(prices) {
  const q = JSON.stringify;
  const pick = (o, keys) => keys.filter((k) => o[k] !== undefined).map((k) => q(k) + ': ' + q(o[k]));
  const inline = (o, keys) => '{ ' + pick(o, keys).join(', ') + ' }';
  /* The items of a list or object, one to a line. */
  const block = (open, items, close, pad) =>
    items.length ? open + '\n' + items.map((x) => pad + '  ' + x).join(',\n') + '\n' + pad + close : open + close;

  const insurer = (ins) => block('{', pick(ins, ['id', 'name', 'network', 'note']).concat(
    '"sources": ' + block('[', ins.sources.map((s) => inline(s, ['id', 'title', 'date', 'url', 'page'])), ']', '        '),
    '"reading": ' + block('{', SCANS.map((scan) => q(scan) + ': ' + q(ins.reading[scan])), '}', '        '),
    '"prices": ' + block('{', prices.places.map((p) => q(p.id) + ': ' + block('{', SCANS.map((scan) =>
      q(scan) + ': ' + inline(ins.prices[p.id][scan], ['lo', 'hi', 'src', 'no3d', 'own', 'none'])), '}', '          ')), '}', '        ')
  ), '}', '      ');

  const data = block('{', pick(prices, ['built', 'area']).concat(
    '"places": ' + block('[', prices.places.map((p) => inline(p, ['id', 'name', 'address', 'kind'])), ']', '    '),
    '"insurers": ' + block('[', prices.insurers.map(insurer), ']', '    ')
  ), '}', '  ');

  return [
    '/* Published prices for Denver-area places, shown inside "Before you book".',
    '   This file is written by tools/prices/build.js. Do not edit it by hand.',
    '     built:    the date the file was made, YYYY-MM-DD; blank means nothing is offered',
    '     places:   the named places, one per building',
    '     insurers: one entry per company, with its network, sources and figures */',
    '(function (global) {',
    '  var PRICES = ' + data + ';',
    '  global.MBC_PRICES = PRICES;',
    "  if (typeof module !== 'undefined' && module.exports) module.exports = PRICES;",
    "})(typeof window !== 'undefined' ? window : globalThis);",
    ''
  ].join('\n');
}

/* ---------------- Command line ---------------- */

/* Joins the outputs of several runs of extract.py, such as one for each insurer. The insurers keep the
   order the runs are given in. names: what to call the runs in a message. */
function joinRuns(runs, names) {
  const called = (n) => names ? names[n] : 'run ' + (n + 1);
  runs.forEach((run, n) => ['today', 'area', 'places'].forEach((key) => {
    if (JSON.stringify(run[key]) !== JSON.stringify(runs[0][key])) {
      throw new Error(called(n) + ' and ' + called(0) + ' do not agree on ' + key + '; run extract.py again for one of them');
    }
  }));
  const joined = Object.assign({}, runs[0]);
  ['insurers', 'rows', 'hospitalRows', 'readingRows', 'skipped', 'warnings'].forEach((key) => {
    joined[key] = runs.flatMap((run) => run[key] || []);
  });
  /* Two runs that could not read the same file each say so. */
  const seen = new Set();
  joined.skipped = joined.skipped.filter((x) => !seen.has(JSON.stringify(x)) && seen.add(JSON.stringify(x)));
  return joined;
}

/* The publisher's web page for each source, from networks.json as it is now, so that adding a page
   does not mean reading the price files again. */
function addPages(input, networks) {
  input.insurers.forEach((ins) => {
    const known = networks.find((n) => n.id === ins.id);
    ins.sources.forEach((s) => {
      const file = known && known.files.find((f) => f.id === s.id);
      if (file && file.page) s.page = file.page;
      else delete s.page;
    });
  });
}

function main(args) {
  const files = args.slice();
  const today = files.length && isDate(files[files.length - 1]) ? files.pop() : null;
  if (!files.length) throw new Error('usage: node tools/prices/build.js <rows.json> [more rows.json ...] [today]');
  const input = joinRuns(files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), files);
  if (today) input.today = today;
  input.withheld = JSON.parse(fs.readFileSync(path.join(__dirname, 'withheld.json'), 'utf8'));
  addPages(input, JSON.parse(fs.readFileSync(path.join(__dirname, 'networks.json'), 'utf8')));
  const { prices, leftOut, skipped } = buildPrices(input);
  fs.writeFileSync(path.join(__dirname, '..', '..', 'prices.js'), renderPricesFile(prices));
  fs.writeFileSync(path.join(__dirname, 'left-out.json'), JSON.stringify({ leftOut: leftOut, skipped: skipped }, null, 2) + '\n');
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { buildPrices: buildPrices, joinRuns: joinRuns, renderPricesFile: renderPricesFile };
