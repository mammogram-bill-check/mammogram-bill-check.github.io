const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { buildPrices, joinRuns, renderPricesFile } = require('../tools/prices/build.js');

const SCANS = ['screening', 'diagnostic', 'ultrasound'];
/* Made-up rows. A centre row is professional and office; a hospital row is institutional. */
const row = (npi, code, rate, extra) => Object.assign({ insurer: 'ins', source: 's1', npi: String(npi), code: code, rate: rate,
  type: 'negotiated', cls: 'professional', mod: [], office: true }, extra || {});
const inst = (npi, code, rate, extra) => row(npi, code, rate, Object.assign({ cls: 'institutional', office: false }, extra || {}));
const hosp = (npi, code, rate, gross) => ({ insurer: 'ins', source: 'h1', npi: String(npi), code: code, rate: rate, gross: gross });
const read = (code, rate) => ({ insurer: 'ins', source: 's1', npi: '900', code: code, rate: rate });
const place = (id, npi, kind) => ({ id: id, name: 'Name ' + id, address: npi + ' Main St, Denver', kind: kind, npis: [String(npi)] });

function input(changes) {
  return Object.assign({ today: '2026-12-22', area: 'Denver area',
    places: [place('c1', 1, 'centre'), place('c2', 2, 'centre'), place('h-pct', 3, 'hospital'),
      place('h-own', 4, 'hospital'), place('h-bad', 5, 'hospital'), place('h-ins', 6, 'hospital')],
    insurers: [{ id: 'ins', name: 'Insurer', network: 'Example PPO', note: 'A note.', sources: [
      { id: 's1', title: 'Insurer file', date: '2026-12-01', url: 'https://example.org/s1', kind: 'insurer' },
      { id: 'h1', title: 'Hospital file', date: '2026-03-01', url: 'https://example.org/h1', kind: 'hospital' }] }],
    rows: [
      row(1, '77067', 150), row(1, '77067', 170), row(1, '77063', 50), row(1, '77066', 200), row(1, 'G0279', 60), row(1, '76642', 120),
      row(2, '77067', 150.4), row(2, '77067', 999, { mod: ['TC'] }), row(2, '77067', 999, { mod: ['26'] }), row(2, '77067', 999, { office: false }),
      inst(3, '77066', 37, { type: 'percentage' }),
      inst(5, '77066', 1989),
      inst(6, '77067', 300), row(6, '77067', 100)],
    hospitalRows: [hosp(4, '77066', 400, 900), hosp(4, 'G0279', 80, 200), hosp(5, '77066', null, 204)],
    readingRows: [read('77067', 60), read('77067', 90), read('77063', 10), read('77066', 80)] }, changes || {});
}
const built = (changes) => {
  const out = buildPrices(input(changes));
  return { out: out, ins: out.prices.insurers[0], p: out.prices.insurers[0].prices, leftOut: out.leftOut };
};
const entries = (leftOut, id, scan) => leftOut.filter((x) => x.place === id && x.scan === scan);
/* One place, one scan: what comes out for the given rows. */
function one(kind, rows, hospitalRows, scan) {
  const b = built({ places: [place('x', 1, kind)], rows: rows, hospitalRows: hospitalRows || [], readingRows: [] });
  return { cell: b.p.x[scan || 'diagnostic'], why: entries(b.leftOut, 'x', scan || 'diagnostic').map((x) => x.reason) };
}

test('a centre figure is the office rate, base plus 3D add-on', () => {
  const { p } = built();
  assert.deepEqual(p.c1.screening, { lo: 200, hi: 220, src: 's1' });
  assert.deepEqual(p.c1.diagnostic, { lo: 260, hi: 260, src: 's1' });
  assert.deepEqual(p.c1.ultrasound, { lo: 120, hi: 120, src: 's1' });
});
test('without the add-on it is marked; modified and non-office rows are ignored', () => {
  const { p } = built();
  assert.deepEqual(p.c2.screening, { lo: 150, hi: 150, src: 's1', no3d: true });
  assert.deepEqual(p.c2.diagnostic, { none: 'absent' });
});
test('a percent-of-charges contract is never a dollar figure', () => {
  assert.deepEqual(built().p['h-pct'].diagnostic, { none: 'percent' });
});
test('the hospital’s own file fills in when the insurer’s has no dollar figure', () => {
  assert.deepEqual(built().p['h-own'].diagnostic, { lo: 480, hi: 480, src: 'h1', own: true });
});
test('a rate above the hospital’s list price is left out', () => {
  const { p, leftOut } = built();
  assert.deepEqual(p['h-bad'].diagnostic, { none: 'check' });
  assert.ok(leftOut.some((x) => x.place === 'h-bad' && x.scan === 'diagnostic' && x.reason === 'above list price'));
});
test('the list-price check also covers the hospital’s own file, and takes the lowest list price', () => {
  assert.deepEqual(one('hospital', [], [hosp(1, '77066', 500, 400)]), { cell: { none: 'check' }, why: ['above list price'] });
  assert.deepEqual(one('hospital', [inst(1, '77066', 300)], [hosp(1, '77066', null, 900), hosp(1, '77066', null, 204)]).why, ['above list price']);
  assert.deepEqual(one('hospital', [inst(1, '77066', 204)], [hosp(1, '77066', null, 204)]).why, []);
});
test('a hospital’s own file with several unexplained rates for one plan is not used', () => {
  const own = (code, rate, label) => Object.assign(hosp(1, code, rate, 1469), { label: label || 'Anthem | HMO/PPO/BP' });
  const unclear = { cell: { none: 'check' }, why: ['several unexplained rates'] };
  assert.deepEqual(one('hospital', [], [own('77066', 245.01), own('77066', 98.77)]), unclear);
  assert.deepEqual(one('hospital', [], [own('77066', 245.01), own('G0279', 34.42), own('G0279', 59.9)]), unclear);
  // The same rate twice is one rate, and two plans that are each named make a range.
  assert.deepEqual(one('hospital', [], [own('77066', 245.01), own('77066', 245.01)]).cell, { lo: 245, hi: 245, src: 'h1', no3d: true, own: true });
  assert.deepEqual(one('hospital', [], [own('77066', 245), own('77066', 260, 'Anthem | PPO')]).cell, { lo: 245, hi: 260, src: 'h1', no3d: true, own: true });
  // What the file means by its rates for this plan is then in doubt for every scan.
  assert.deepEqual(one('hospital', [], [own('77066', 245.01), own('77066', 98.77), own('76642', 444)], 'ultrasound'), unclear);
  // The insurer's own file is not touched by it.
  assert.equal(one('hospital', [inst(1, '77066', 300)], [own('77066', 245.01), own('77066', 98.77)]).cell.lo, 300);
});
test('rates under a billing class the tool does not read are not used, and the reason says so', () => {
  const both = (code, rate, extra) => row(1, code, rate, Object.assign({ cls: 'both' }, extra || {}));
  const unread = { cell: { none: 'check' }, why: ['billing class not read'] };
  const onlyPercent = { cell: { none: 'percent' }, why: ['percent'] };
  ['centre', 'hospital'].forEach((kind) => {
    assert.deepEqual(one(kind, [both('77066', 222.73)]), unread, kind);
    assert.deepEqual(one(kind, [both('77066', 100, { type: 'percentage' })]), onlyPercent, kind);
    assert.deepEqual(one(kind, [both('77066', 100, { type: 'percentage' }), both('77066', 222.73)]), unread, kind);
    // Only for the scan's own code, and only where nothing readable was found.
    assert.deepEqual(one(kind, [both('77067', 222.73)]).why, ['absent'], kind);
  });
  assert.equal(one('centre', [both('77066', 222.73), row(1, '77066', 200)]).cell.lo, 200);
  // The hospital's own file stands in only where the company's gives no dollar price at all.
  assert.deepEqual(one('hospital', [both('77066', 222.73)], [hosp(1, '77066', 400, 900)]), unread);
  assert.equal(one('hospital', [both('77066', 100, { type: 'percentage' })], [hosp(1, '77066', 400, 900)]).cell.lo, 400);
  const late = built({ today: '2027-06-02', places: [place('x', 1, 'centre')], rows: [both('77066', 222.73)], hospitalRows: [], readingRows: [] });
  assert.deepEqual(entries(late.leftOut, 'x', 'diagnostic').map((e) => e.reason), ['source too old']);
});
test('the reason for unread rates claims only what the file shows', () => {
  const x = (rows, local) => {
    const i = input({ places: [place('x', 1, 'centre')], rows: rows, hospitalRows: [], readingRows: [] });
    if (local) i.insurers[0].localNetwork = local;
    return entries(buildPrices(i).leftOut, 'x', 'diagnostic')[0].detail;
  };
  // Even where the parts add up, the rates are simply not read.
  const both = ['77066', 'TC', '26'].map((m, n) => row(1, '77066', [100, 60, 40][n], { cls: 'both', mod: n ? [m] : [] }));
  assert.equal(x(both), 'Code 77066: the file gives its rates under the billing class "both", which this tool does not read.');
  assert.equal(x(both, 'Denver–Boulder'), 'Code 77066: the file gives its rates under the billing class "both", which this tool does not read, ' +
    'and they have not been confirmed for Insurer’s Denver–Boulder network.');
  assert.equal(x([row(1, '77066', 100, { cls: 'both', type: 'percentage' })], 'Denver–Boulder'), 'Code 77066: the file gives only a percentage, not a dollar price.');
});
test('an add-on as dear as its scan is not added to it', () => {
  const doubled = { cell: { none: 'check' }, why: ['add-on not below the scan'] };
  assert.deepEqual(one('centre', [row(1, '77066', 289), row(1, 'G0279', 289)]), doubled);
  assert.deepEqual(one('hospital', [inst(1, '77067', 206), inst(1, '77063', 243)], [], 'screening'), doubled);
  assert.deepEqual(one('hospital', [], [hosp(1, '77066', 200, 900), hosp(1, 'G0279', 200, 900)]), doubled);
  assert.equal(one('centre', [row(1, '77066', 289), row(1, 'G0279', 288.99)]).cell.lo, 578);
  // With several rates, lowest is set against lowest and highest against highest.
  const several = (...addOns) => one('centre', [row(1, '77066', 150), row(1, '77066', 400)].concat(addOns.map((a) => row(1, 'G0279', a))));
  assert.deepEqual(several(60, 160).cell, { lo: 210, hi: 560, src: 's1' });
  assert.deepEqual(several(60, 400), doubled);
  assert.deepEqual(several(150, 160), doubled);
});
test('a percentage in the hospital’s own file is recorded as one', () => {
  const pct = (code) => Object.assign(hosp(1, code, null, 1469), { percent: true });
  assert.deepEqual(one('hospital', [], [pct('77066')]), { cell: { none: 'percent' }, why: ['percent'] });
  assert.deepEqual(one('hospital', [], [pct('77067')]).why, ['absent']);
  assert.deepEqual(one('hospital', [], [hosp(1, '77066', 400, 900), pct('77066')]).why, ['both dollars and a percentage']);
  assert.equal(one('hospital', [inst(1, '77066', 300)], [pct('77066')]).cell.lo, 300);
});
test('the list-price check covers the add-on as well as the base code', () => {
  const over = { cell: { none: 'check' }, why: ['above list price'] };
  const lists = [hosp(1, '77066', null, 900), hosp(1, 'G0279', null, 50)];
  assert.deepEqual(one('hospital', [inst(1, '77066', 300), inst(1, 'G0279', 40), inst(1, 'G0279', 80)], lists), over);
  assert.deepEqual(one('hospital', [], [hosp(1, '77066', 400, 900), hosp(1, 'G0279', 80, 50)]), over);
  assert.deepEqual(one('hospital', [inst(1, '77066', 300), inst(1, 'G0279', 50)], lists).why, []);
});
test('a centre takes no hospital-style rate on its own word', () => {
  assert.deepEqual(one('centre', [inst(1, '77066', 900, { office: true })]).cell, { none: 'check' });
  assert.deepEqual(one('centre', [row(1, '77066', 200), inst(1, '77066', 900, { office: true })]).cell, { lo: 200, hi: 200, src: 's1', no3d: true });
});
/* A rate under the hospital-style label, with its two halves: the scan (TC) and the reading (26). */
const total = (code, rate, extra) => inst(1, code, rate, extra);
const part = (code, mod, rate, extra) => inst(1, code, rate, Object.assign({ mod: [mod] }, extra || {}));
const allIn = (code, rate, tc, pc) => [total(code, rate), part(code, 'TC', tc), part(code, '26', pc)];
const UNCONFIRMED = { cell: { none: 'check' }, why: ['hospital-style rate not confirmed as all-in'] };

test('a centre’s hospital-style rate counts when its two halves add up to it', () => {
  assert.deepEqual(one('centre', allIn('77066', 266.89, 193.02, 73.86)), { cell: { lo: 267, hi: 267, src: 's1', no3d: true }, why: [] });
  assert.deepEqual(one('centre', allIn('77066', 266.89, 193.02, 73.86).concat(allIn('G0279', 60, 40, 20))).cell, { lo: 327, hi: 327, src: 's1' });
  assert.deepEqual(one('centre', allIn('76642', 100, 60, 40), [], 'ultrasound').cell, { lo: 100, hi: 100, src: 's1' });
  // Within two cents.
  assert.equal(one('centre', allIn('77066', 100, 60, 40.02)).cell.lo, 100);
});
test('a professional office rate still comes first', () => {
  const rows = allIn('77066', 266.89, 193.02, 73.86).concat(row(1, '77066', 200));
  assert.deepEqual(one('centre', rows).cell, { lo: 200, hi: 200, src: 's1', no3d: true });
  // Base and add-on are decided on their own.
  assert.deepEqual(one('centre', [row(1, '77066', 200)].concat(allIn('G0279', 60, 40, 20))).cell, { lo: 260, hi: 260, src: 's1' });
});
test('a total with one half missing is not confirmed', () => {
  assert.deepEqual(one('centre', [total('77066', 266.89), part('77066', '26', 73.86)]), UNCONFIRMED);
  assert.deepEqual(one('centre', [total('77066', 266.89), part('77066', 'TC', 266.89)]), UNCONFIRMED);
});
test('halves that do not add up, or are not positive negotiated dollars, confirm nothing', () => {
  assert.deepEqual(one('centre', allIn('77066', 266.89, 193.02, 73.9)), UNCONFIRMED);
  assert.deepEqual(one('centre', allIn('77066', 100, 100, 0)), UNCONFIRMED);
  assert.deepEqual(one('centre', allIn('77066', 100, '60', 40)), UNCONFIRMED);
  assert.deepEqual(one('centre', [total('77066', 100), part('77066', 'TC', 60, { type: 'derived' }), part('77066', '26', 40)]), UNCONFIRMED);
  assert.deepEqual(one('centre', [total('77066', 100), part('77066', 'TC', 60, { cls: 'professional' }), part('77066', '26', 40)]), UNCONFIRMED);
});
test('where there are several totals, only those with their own halves are used', () => {
  const rows = allIn('77066', 100, 60, 40).concat(total('77066', 500), allIn('77066', 150, 90, 60).slice(0, 3));
  assert.deepEqual(one('centre', rows).cell, { lo: 100, hi: 150, src: 's1', no3d: true });
});
test('an add-on that is not confirmed leaves the base alone', () => {
  const rows = allIn('77066', 266.89, 193.02, 73.86).concat(total('G0279', 60), part('G0279', '26', 20));
  assert.deepEqual(one('centre', rows), { cell: { lo: 267, hi: 267, src: 's1', no3d: true }, why: [] });
});
const ALL_IN = { cell: { none: 'check' }, why: ['all-in rate, not a facility fee'] };
const BOTH_KINDS = { cell: { none: 'check' }, why: ['both dollars and a percentage'] };

test('a hospital’s rate that equals its two halves includes the reading, so it is not its facility fee', () => {
  assert.deepEqual(one('hospital', allIn('77066', 266.89, 193.02, 73.86)), ALL_IN);
  assert.deepEqual(one('hospital', allIn('76642', 100, 60, 40.02), [], 'ultrasound'), ALL_IN);
  assert.deepEqual(one('hospital', allIn('77066', 266.89, 193.02, 73.86).concat(total('77066', 500))), ALL_IN);
  assert.deepEqual(one('hospital', [total('77066', 300)].concat(allIn('G0279', 60, 40, 20))), ALL_IN);
  // The hospital's own file does not stand in for it.
  assert.deepEqual(one('hospital', allIn('77066', 100, 60, 40), [hosp(1, '77066', 400, 900)]), ALL_IN);
  // Halves that are missing or do not add up say nothing.
  assert.equal(one('hospital', [total('77066', 266.89), part('77066', '26', 73.86)]).cell.lo, 267);
  assert.equal(one('hospital', allIn('77066', 266.89, 193.02, 73.9)).cell.lo, 267);
});
test('a hospital’s dollar rate beside a percentage for the same code is left out', () => {
  const pct = (code, extra) => inst(1, code, 39, Object.assign({ type: 'percentage' }, extra || {}));
  assert.deepEqual(one('hospital', [total('77066', 413), pct('77066')]), BOTH_KINDS);
  assert.deepEqual(one('hospital', [total('77066', 413), total('G0279', 60), pct('G0279')]), BOTH_KINDS);
  // Another code, or the doctor's side, is not the same charge.
  assert.equal(one('hospital', [total('77066', 413), pct('76642')]).cell.lo, 413);
  assert.equal(one('hospital', [total('77066', 413), pct('77066', { cls: 'professional' })]).cell.lo, 413);
  // A centre has no facility fee to mistake it for.
  assert.equal(one('centre', [row(1, '77066', 200), pct('77066')]).cell.lo, 200);
});
test('the halves must come from the same file as the total', () => {
  const x = input({ places: [place('x', 1, 'centre')], hospitalRows: [], readingRows: [],
    rows: [total('77066', 266.89), part('77066', 'TC', 193.02, { source: 's2' }), part('77066', '26', 73.86, { source: 's2' })] });
  x.insurers[0].sources.push({ id: 's2', title: 'Second file', date: '2026-12-10', url: 'https://example.org/s2', kind: 'insurer' });
  assert.deepEqual(buildPrices(x).prices.insurers[0].prices.x.diagnostic, { none: 'check' });
});
test('a hospital-style rate in a file that is too old is recorded as too old', () => {
  const b = built({ today: '2027-06-02', places: [place('x', 1, 'centre')], rows: allIn('77066', 100, 60, 40), hospitalRows: [], readingRows: [] });
  assert.deepEqual(entries(b.leftOut, 'x', 'diagnostic').map((e) => e.reason), ['source too old']);
});
test('the insurer’s file comes before the hospital’s own', () => {
  assert.deepEqual(one('hospital', [inst(1, '77066', 300)], [hosp(1, '77066', 400, 900)]).cell, { lo: 300, hi: 300, src: 's1', no3d: true });
});
test('only negotiated dollar rates count', () => {
  const derived = inst(1, '77066', 50, { type: 'derived' });
  assert.deepEqual(one('hospital', [derived]).cell, { none: 'absent' });
  assert.deepEqual(one('hospital', [derived, inst(1, '77066', 300)]).cell, { lo: 300, hi: 300, src: 's1', no3d: true });
});
test('a hospital uses institutional rows only', () => {
  assert.deepEqual(built().p['h-ins'].screening, { lo: 300, hi: 300, src: 's1', no3d: true });
});
test('ultrasound is never marked "without 3D", and the two files are not mixed in one figure', () => {
  assert.deepEqual(one('centre', [row(1, '76642', 120)], [], 'ultrasound').cell, { lo: 120, hi: 120, src: 's1' });
  assert.deepEqual(one('hospital', [inst(1, '77066', 300)], [hosp(1, 'G0279', 80, 200)]).cell, { lo: 300, hi: 300, src: 's1', no3d: true });
});
test('every unpublished cell has exactly one reason; published cells have none', () => {
  const { out, p, leftOut } = built();
  const reasons = ['percent', 'absent', 'above list price', 'source too old', 'not a number', 'not a positive amount', 'source not read',
    'hospital-style rate not confirmed as all-in', 'several unexplained rates',
    'all-in rate, not a facility fee', 'both dollars and a percentage', 'billing class not read', 'add-on not below the scan'];
  let unpublished = 0;
  out.prices.places.forEach((pl) => SCANS.forEach((scan) => {
    const c = p[pl.id][scan];
    if (c.none) unpublished += 1;
    assert.equal(entries(leftOut, pl.id, scan).length, c.none ? 1 : 0, pl.id + ' ' + scan);
  }));
  assert.equal(leftOut.length, unpublished);
  leftOut.forEach((x) => {
    assert.equal(x.insurer, 'ins');
    assert.ok(reasons.includes(x.reason) && typeof x.detail === 'string' && x.detail.length > 0);
  });
});
test('reading fees: base plus add-on, or nothing', () => {
  assert.deepEqual(built().ins.reading, { screening: [70, 100], diagnostic: [80, 80], ultrasound: null });
});
test('the emitted shape is the one the site reads', () => {
  const { out, ins } = built();
  assert.deepEqual(out.prices.places[0], { id: 'c1', name: 'Name c1', address: '1 Main St, Denver', kind: 'centre' });
  assert.deepEqual(Object.keys(ins), ['id', 'name', 'network', 'note', 'sources', 'reading', 'prices']);
  assert.deepEqual(ins.sources[0], { id: 's1', title: 'Insurer file', date: '2026-12-01', url: 'https://example.org/s1' });
});

test('only the sources behind a published figure or a reading fee are listed', () => {
  const ids = (changes) => built(changes).ins.sources.map((s) => s.id);
  assert.deepEqual(ids(), ['s1', 'h1']);
  assert.deepEqual(ids({ hospitalRows: [] }), ['s1']);
  assert.deepEqual(ids({ rows: [], readingRows: [] }), ['h1']);
  assert.deepEqual(ids({ rows: [], hospitalRows: [] }), ['s1']); // the reading fees alone
  assert.deepEqual(ids({ rows: [], hospitalRows: [], readingRows: [read('77067', 0)] }), []);
  assert.deepEqual(ids({ today: '2027-06-02' }), []);
  assert.deepEqual(Object.keys(built().ins.reading), SCANS);
});

test('every source that went into a figure is listed, not only the one the cell names', () => {
  const x = input({ places: [place('x', 1, 'centre')], hospitalRows: [], readingRows: [],
    rows: [row(1, '77066', 300), row(1, 'G0279', 50, { source: 's2' })] });
  x.insurers[0].sources.push({ id: 's2', title: 'Second file', date: '2026-12-10', url: 'https://example.org/s2', kind: 'insurer' });
  const ins = buildPrices(x).prices.insurers[0];
  assert.deepEqual(ins.prices.x.diagnostic, { lo: 350, hi: 350, src: 's1' });
  assert.deepEqual(ins.sources.map((s) => s.id), ['s1', 's2']);
});

test('a list price that cannot be read stops the build, naming the row', () => {
  ['204', 0, -1, NaN, Infinity, ''].forEach((gross) => {
    assert.throws(() => built({ hospitalRows: [hosp(1, '77066', null, 900), hosp(5, '77066', null, gross)] }),
      /hospitalRows row 2 \(npi 5, code 77066\).*list price/, String(gross));
  });
  [null, undefined].forEach((gross) => built({ hospitalRows: [hosp(4, '77066', 400, gross)] }));
});
test('a source id used twice by one insurer is refused', () => {
  const x = input();
  x.insurers[0].sources.push(Object.assign({}, x.insurers[0].sources[0]));
  assert.throws(() => buildPrices(x), /duplicate source id "s1"/);
});
test('each list of rows must name its own kind of source', () => {
  assert.throws(() => built({ rows: [row(1, '77067', 1, { source: 'h1' })] }), /rows row 1.*"h1".*kind insurer/);
  assert.throws(() => built({ readingRows: [Object.assign(read('77067', 1), { source: 'h1' })] }), /readingRows row 1.*"h1".*kind insurer/);
  assert.throws(() => built({ hospitalRows: [Object.assign(hosp(4, '77066', 1, 9), { source: 's1' })] }), /hospitalRows row 1.*"s1".*kind hospital/);
});

test('a source past its age limit is ignored and recorded', () => {
  const late = built({ today: '2027-06-02' });
  [['c1', 'screening'], ['c1', 'diagnostic'], ['c1', 'ultrasound'], ['c2', 'screening'], ['h-pct', 'diagnostic'],
    ['h-bad', 'diagnostic'], ['h-ins', 'screening']].forEach(([id, scan]) => {
    assert.deepEqual(late.p[id][scan], { none: 'check' }, id);
    assert.deepEqual(entries(late.leftOut, id, scan).map((x) => x.reason), ['source too old'], id);
  });
  assert.deepEqual(late.ins.reading, { screening: null, diagnostic: null, ultrasound: null });
  const own = built({ today: '2027-03-02' });
  assert.deepEqual(own.p['h-own'].diagnostic, { none: 'check' });
  assert.deepEqual(entries(own.leftOut, 'h-own', 'diagnostic').map((x) => x.reason), ['source too old']);
  // An out-of-date list price still counts against a rate.
  assert.deepEqual(entries(own.leftOut, 'h-bad', 'diagnostic').map((x) => x.reason), ['above list price']);
});
test('an insurer file that is too old is not replaced by the hospital’s own file', () => {
  const inp = (rows) => {
    const x = input({ places: [place('x', 1, 'hospital')], rows: rows, hospitalRows: [hosp(1, '77066', 400, 900)], readingRows: [] });
    x.insurers[0].sources[0].date = '2026-01-01';
    return buildPrices(x);
  };
  [inst(1, '77066', 300), inst(1, '77066', 37, { type: 'percentage' })].forEach((r) => {
    const out = inp([r]);
    assert.deepEqual(out.prices.insurers[0].prices.x.diagnostic, { none: 'check' }, r.type);
    assert.deepEqual(entries(out.leftOut, 'x', 'diagnostic').map((e) => e.reason), ['source too old'], r.type);
  });
  // The company's file has no row for this hospital at all, so nothing was dropped.
  assert.deepEqual(inp([]).prices.insurers[0].prices.x.diagnostic, { lo: 400, hi: 400, src: 'h1', no3d: true, own: true });
});
test('a source exactly at its age limit is still used, and an unreadable date is not', () => {
  assert.equal(built({ today: '2027-06-01' }).p.c1.screening.lo, 200);
  assert.equal(built({ today: '2027-03-01' }).p['h-own'].diagnostic.lo, 480);
  const bad = input();
  bad.insurers[0].sources[0].date = 'December 2026';
  assert.deepEqual(buildPrices(bad).prices.insurers[0].prices.c1.screening, { none: 'check' });
});

test('a figure that is not a finite number is never published', () => {
  [NaN, Infinity, null, undefined, '150'].forEach((rate) => {
    const why = String(rate);
    assert.deepEqual(one('centre', [row(1, '77066', rate)]), { cell: { none: 'check' }, why: ['not a number'] }, why);
    assert.deepEqual(one('centre', [row(1, '77066', 100), row(1, '77066', rate)]).why, ['not a number'], why);
  });
  assert.deepEqual(one('centre', [row(1, '77066', 100), row(1, 'G0279', NaN)]).why, ['not a number']);
  assert.deepEqual(one('hospital', [], [hosp(1, '77066', NaN, 900)]).why, ['not a number']);
  assert.deepEqual(built({ readingRows: [read('77066', '80')] }).ins.reading.diagnostic, null);
});

test('a rate of zero or below is never published, and says so', () => {
  [0, -5].forEach((rate) => {
    const why = String(rate);
    assert.deepEqual(one('centre', [row(1, '77066', rate)]), { cell: { none: 'check' }, why: ['not a positive amount'] }, why);
    assert.deepEqual(one('centre', [row(1, '77066', 100), row(1, '77066', rate)]).why, ['not a positive amount'], why);
    assert.deepEqual(one('centre', [row(1, '77066', 100), row(1, 'G0279', rate)]).why, ['not a positive amount'], why);
  });
  // Rounds to nothing.
  assert.deepEqual(one('centre', [row(1, '77066', 0.2)]).why, ['not a positive amount']);
});

test('bad input is refused with a clear message', () => {
  assert.throws(() => built({ places: [place('x', 1, 'clinic')] }), /place "x".*kind "clinic"/);
  assert.throws(() => built({ places: [place('x', 1, 'centre'), place('x', 2, 'centre')] }), /duplicate place id "x"/);
  const twice = input().insurers;
  assert.throws(() => built({ insurers: [twice[0], twice[0]] }), /duplicate insurer id "ins"/);
  ['rows', 'hospitalRows', 'readingRows'].forEach((list) => {
    assert.throws(() => built({ [list]: [Object.assign(row(1, '77067', 1), { source: 'nope' })] }), /source "nope"/, list);
    assert.throws(() => built({ [list]: [Object.assign(row(1, '77067', 1), { insurer: 'who' })] }), /insurer "who"/, list);
  });
  assert.throws(() => built({ today: 'today' }), /today/);
});

test('the written file round-trips, the same every time, one cell per line', () => {
  const prices = built().out.prices;
  const text = renderPricesFile(prices);
  assert.ok(text.startsWith('/*'));
  assert.ok(text.slice(0, text.indexOf('*/')).includes('written by tools/prices/build.js'));
  const box = {};
  vm.runInNewContext(text, box);
  assert.deepEqual(JSON.parse(JSON.stringify(box.MBC_PRICES)), prices);
  const mod = { exports: {} };
  vm.runInNewContext(text, { module: mod });
  assert.deepEqual(JSON.parse(JSON.stringify(mod.exports)), prices);
  assert.equal(renderPricesFile(prices), text);

  const lines = text.split('\n');
  assert.equal(lines.filter((l) => /^\s*"(screening|diagnostic|ultrasound)": \{.*\},?$/.test(l)).length, 6 * 3);
  const changed = structuredClone(prices);
  changed.insurers[0].prices.c1.diagnostic.hi = 999;
  const after = renderPricesFile(changed).split('\n');
  assert.equal(after.length, lines.length);
  assert.equal(after.filter((l, i) => l !== lines[i]).length, 1);

  // The order comes from the places list and the scan list, not from how the object was put together.
  const shuffled = structuredClone(prices);
  const flip = (o) => Object.fromEntries(Object.entries(o).reverse());
  const s = shuffled.insurers[0];
  s.prices = flip(s.prices);
  Object.keys(s.prices).forEach((id) => { s.prices[id] = flip(s.prices[id]); SCANS.forEach((k) => { s.prices[id][k] = flip(s.prices[id][k]); }); });
  assert.equal(renderPricesFile(shuffled), text);
});

const skip = (...ids) => ids.map((id) => ({ source: id, reason: 'could not be read' }));
const why = (b, id, scan) => entries(b.leftOut, id, scan).map((x) => x.reason);

test('an insurer file that was not read blocks every cell and the hospital-file fallback', () => {
  const b = built({ skipped: skip('s1') });
  b.out.prices.places.forEach((pl) => SCANS.forEach((scan) => {
    assert.deepEqual(b.p[pl.id][scan], { none: 'check' }, pl.id + ' ' + scan);
    assert.deepEqual(why(b, pl.id, scan), ['source not read'], pl.id + ' ' + scan);
  }));
  assert.equal(b.leftOut.length, 6 * 3);
  assert.deepEqual(b.ins.reading, { screening: null, diagnostic: null, ultrasound: null });
  assert.deepEqual(b.ins.sources, []);
});
test('an unread source may be listed with no date', () => {
  const x = input({ skipped: skip('s1'), rows: [], readingRows: [] });
  x.insurers[0].sources[0].date = '';
  assert.deepEqual(buildPrices(x).prices.insurers[0].prices['h-own'].diagnostic, { none: 'check' });
});
test('with a second insurer file that was read, its figures still publish', () => {
  const x = input({ places: [place('x', 1, 'centre'), place('h', 4, 'hospital')], skipped: skip('s1'),
    rows: [row(1, '77066', 200, { source: 's2' }), row(1, '76642', 999), inst(4, '76642', 250, { source: 's2' })],
    hospitalRows: [hosp(4, '77066', 400, 900)],
    readingRows: [read('77067', 60), Object.assign(read('77066', 80), { source: 's2' })] });
  x.insurers[0].sources.push({ id: 's2', title: 'Second file', date: '2026-12-10', url: 'https://example.org/s2', kind: 'insurer' });
  const out = buildPrices(x);
  const ins = out.prices.insurers[0];
  assert.deepEqual(ins.prices.x.diagnostic, { lo: 200, hi: 200, src: 's2', no3d: true });
  assert.deepEqual(ins.prices.x.ultrasound, { none: 'check' });
  assert.deepEqual(ins.prices.h.ultrasound, { lo: 250, hi: 250, src: 's2' });
  assert.deepEqual(ins.prices.h.diagnostic, { none: 'check' });
  assert.deepEqual(why(out, 'h', 'diagnostic'), ['source not read']);
  assert.deepEqual(ins.reading, { screening: null, diagnostic: [80, 80], ultrasound: null });
  assert.deepEqual(ins.sources.map((s) => s.id), ['s2']);
});
test('a hospital file that was not read gives no figure and no list price', () => {
  const b = built({ skipped: skip('h1') });
  assert.deepEqual(b.p['h-own'].diagnostic, { none: 'absent' });
  assert.deepEqual(why(b, 'h-own', 'diagnostic'), ['absent']);
  assert.equal(b.p['h-bad'].diagnostic.lo, 1989);
  assert.deepEqual(b.p.c1.screening, { lo: 200, hi: 220, src: 's1' });
  assert.deepEqual(b.leftOut, built({ hospitalRows: [] }).leftOut);
});
test('a skipped source applies to every insurer that lists it', () => {
  const first = input().insurers[0];
  const second = Object.assign({}, first, { id: 'two' });
  const out = buildPrices(input({ insurers: [first, second], skipped: skip('s1') }));
  out.prices.insurers.forEach((i) => assert.deepEqual(i.prices.c1.screening, { none: 'check' }, i.id));
});
test('the skipped list comes back as given, and an unknown id is refused', () => {
  assert.deepEqual(built().out.skipped, []);
  assert.deepEqual(built({ skipped: skip('h1') }).out.skipped, skip('h1'));
  assert.throws(() => built({ skipped: skip('nope') }), /skipped.*"nope"/);
});
test('labels on hospital rows and warnings change nothing', () => {
  const x = input({ warnings: ['something to read'] });
  x.hospitalRows.forEach((r) => { r.label = 'Example PPO'; });
  assert.deepEqual(buildPrices(x), buildPrices(input()));
});

test('built is today, and a place with no rows is still listed', () => {
  const b = built({ today: '2026-12-23', places: input().places.concat(place('empty', 7, 'centre')) });
  assert.equal(b.out.prices.built, '2026-12-23');
  assert.equal(b.out.prices.area, 'Denver area');
  assert.ok(b.out.prices.places.some((x) => x.id === 'empty'));
  SCANS.forEach((scan) => assert.deepEqual(b.p.empty[scan], { none: 'absent' }));
});

test('the command writes the price file and the left-out record', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prices-build-'));
  try {
    const tool = path.join(root, 'tools', 'prices', 'build.js');
    fs.mkdirSync(path.dirname(tool), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', 'tools', 'prices', 'build.js'), tool);
    fs.writeFileSync(path.join(root, 'rows.json'), JSON.stringify(input()));
    // Without the list, prices that were withheld would come back unnoticed.
    assert.throws(() => execFileSync(process.execPath, [tool, path.join(root, 'rows.json')], { stdio: 'pipe' }), /withheld\.json/);
    assert.ok(!fs.existsSync(path.join(root, 'prices.js')));
    const withheld = [hold('c1', 'screening')];
    fs.writeFileSync(path.join(root, 'tools', 'prices', 'withheld.json'), JSON.stringify(withheld));
    fs.writeFileSync(path.join(root, 'tools', 'prices', 'networks.json'), JSON.stringify(
      [{ id: 'ins', files: [{ id: 's1', page: 'https://example.org/page' }, { id: 'h1' }] }, { id: 'elsewhere', files: [{ id: 'h1', page: 'https://example.org/no' }] }]));
    execFileSync(process.execPath, [tool, path.join(root, 'rows.json'), '2026-12-23'], { stdio: 'pipe' });
    const want = buildPrices(input({ today: '2026-12-23', withheld: withheld }));
    want.prices.insurers[0].sources[0].page = 'https://example.org/page';
    assert.equal(fs.readFileSync(path.join(root, 'prices.js'), 'utf8'), renderPricesFile(want.prices));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'tools', 'prices', 'left-out.json'), 'utf8')),
      { leftOut: want.leftOut, skipped: [] });
    const skipped = [{ source: 'h1', reason: 'download failed' }];
    fs.writeFileSync(path.join(root, 'rows.json'), JSON.stringify(input({ skipped: skipped })));
    execFileSync(process.execPath, [tool, path.join(root, 'rows.json')], { stdio: 'pipe' });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'tools', 'prices', 'left-out.json'), 'utf8')),
      { leftOut: buildPrices(input({ skipped: skipped, withheld: withheld })).leftOut, skipped: skipped });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/* ---------------- Several runs of extract.py ---------------- */

/* One run for each insurer, as extract.py --only gives them. */
const run = (id, changes) => Object.assign(input({
  insurers: [Object.assign({}, input().insurers[0], { id: id })], skipped: [], warnings: [] }),
  Object.fromEntries(['rows', 'hospitalRows', 'readingRows'].map((k) => [k, input()[k].map((r) => Object.assign({}, r, { insurer: id }))])), changes || {});

test('runs for different insurers are joined in the order given', () => {
  const joined = joinRuns([run('a'), run('b')]);
  assert.deepEqual(joined.insurers.map((i) => i.id), ['a', 'b']);
  assert.equal(joined.rows.length, 2 * input().rows.length);
  assert.equal(joined.hospitalRows.length, 2 * input().hospitalRows.length);
  assert.equal(joined.readingRows.length, 2 * input().readingRows.length);
  const out = buildPrices(joined);
  assert.deepEqual(out.prices.insurers[1], buildPrices(run('b')).prices.insurers[0]);
  assert.deepEqual(joinRuns([run('a')]), run('a'));
});
test('skipped files and warnings are joined, each listed once', () => {
  const joined = joinRuns([run('a', { skipped: skip('h1'), warnings: ['w1'] }), run('b', { skipped: skip('h1', 's1'), warnings: ['w2'] })]);
  assert.deepEqual(joined.skipped, skip('h1', 's1'));
  assert.deepEqual(joined.warnings, ['w1', 'w2']);
});
test('runs that differ in date, area or places are refused, naming the file', () => {
  [['today', '2026-12-23'], ['area', 'Elsewhere'], ['places', input().places.slice(1)]].forEach(([key, value]) => {
    assert.throws(() => joinRuns([run('a'), run('b', { [key]: value })], ['a.json', 'b.json']), new RegExp('b\\.json.*a\\.json.*' + key));
  });
  assert.throws(() => buildPrices(joinRuns([run('a'), run('a')])), /duplicate insurer id "a"/);
});
test('the command joins several files, with or without a date', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prices-build-'));
  try {
    const tool = path.join(root, 'tools', 'prices', 'build.js');
    fs.mkdirSync(path.dirname(tool), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', 'tools', 'prices', 'build.js'), tool);
    ['withheld.json', 'networks.json'].forEach((f) => fs.writeFileSync(path.join(root, 'tools', 'prices', f), '[]'));
    const files = ['a', 'b'].map((id) => { const f = path.join(root, id + '.json'); fs.writeFileSync(f, JSON.stringify(run(id))); return f; });
    const go = (args) => execFileSync(process.execPath, [tool].concat(args), { stdio: 'pipe' });
    const written = () => fs.readFileSync(path.join(root, 'prices.js'), 'utf8');
    go(files);
    assert.equal(written(), renderPricesFile(buildPrices(joinRuns([run('a'), run('b')])).prices));
    go(files.concat('2026-12-24'));
    assert.ok(written().includes('"built": "2026-12-24"'));
    assert.throws(() => go([]), /usage/);
    assert.throws(() => go(['2026-12-24']), /usage/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/* ---------------- Prices withheld after review ---------------- */

const hold = (id, scan, extra) => Object.assign({ insurer: 'ins', place: id, scan: scan, reason: 'It looks doubled.', detail: '77067 = 150' }, extra || {});

test('a withheld price is not published, and its reason is on record', () => {
  const b = built({ withheld: [hold('c1', 'screening')] });
  assert.deepEqual(b.p.c1.screening, { none: 'check' });
  assert.deepEqual(entries(b.leftOut, 'c1', 'screening'), [{ insurer: 'ins', place: 'c1', scan: 'screening', reason: 'It looks doubled.', detail: '77067 = 150' }]);
  // Nothing else changes, and the reason stands even where a rule would leave the price out as well.
  assert.deepEqual(b.p.c1.diagnostic, built().p.c1.diagnostic);
  assert.equal(b.leftOut.length, built().leftOut.length + 1);
  assert.deepEqual(entries(built({ withheld: [hold('h-bad', 'diagnostic')] }).leftOut, 'h-bad', 'diagnostic').map((x) => x.reason), ['It looks doubled.']);
});
test('a source used only for a withheld price is not listed', () => {
  const only = { places: [place('x', 1, 'centre')], rows: [row(1, '77066', 200)], hospitalRows: [], readingRows: [] };
  assert.deepEqual(built(only).ins.sources.map((s) => s.id), ['s1']);
  assert.deepEqual(built(Object.assign({ withheld: [hold('x', 'diagnostic')] }, only)).ins.sources, []);
});
test('a withheld entry that matches nothing, is repeated or gives no reason stops the build', () => {
  assert.throws(() => built({ withheld: [hold('gone', 'screening')] }), /withheld.json entry 1 .*place "gone"/);
  assert.throws(() => built({ withheld: [hold('c1', 'screening'), hold('c1', 'mri')] }), /withheld.json entry 2 .*scan "mri"/);
  assert.throws(() => built({ withheld: [hold('c1', 'screening', { insurer: 'who' })] }), /withheld.json entry 1 .*insurer "who"/);
  assert.throws(() => built({ withheld: [hold('c1', 'screening'), hold('c1', 'screening')] }), /withheld.json entry 2 .*twice/);
  ['reason', 'detail'].forEach((k) => assert.throws(() => built({ withheld: [hold('c1', 'screening', { [k]: ' ' })] }), new RegExp('withheld.json entry 1 .*' + k)));
});

/* ---------------- The places and the networks ---------------- */

const listed = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'prices', name), 'utf8'));

test('the list of places has 10 to 15 entries, each a building with an address and a provider number', () => {
  const places = listed('places.json');
  assert.ok(places.length >= 10 && places.length <= 15, places.length + ' places');
  assert.equal(new Set(places.map((p) => p.id)).size, places.length, 'ids are unique');
  assert.equal(new Set(places.map((p) => p.address)).size, places.length, 'one row per building');
  places.forEach((p) => {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(typeof p.name === 'string' && p.name.trim(), p.id + ' has a name');
    assert.match(p.address, /^\d+ [^,]+,(?: [^,]+,)* [A-Z][A-Za-z ]+, CO 80\d{3}$/, p.id + ' has a street address in Colorado');
    assert.ok(['centre', 'hospital'].includes(p.kind), p.id + ' is a centre or a hospital');
    assert.ok(Array.isArray(p.npis) && p.npis.length > 0, p.id + ' has a provider number');
    p.npis.forEach((n) => assert.match(n, /^\d{10}$/, p.id));
  });
});

test('the list of networks has one network for each of the five insurers, with its files', () => {
  const networks = listed('networks.json');
  const places = new Map(listed('places.json').map((p) => [p.id, p]));
  assert.deepEqual(networks.map((n) => n.id).sort(), ['aetna', 'anthem', 'cigna', 'kaiser', 'uhc']);
  networks.forEach((n) => {
    assert.ok(typeof n.name === 'string' && n.name.trim(), n.id + ' has a name');
    assert.ok(typeof n.network === 'string' && n.network.trim(), n.id + ' has a network');
    assert.ok(n.files.some((f) => f.kind === 'insurer'), n.id + ' has a file from the insurer');
    assert.equal(new Set(n.files.map((f) => f.id)).size, n.files.length, n.id + ' file ids are unique');
    n.files.forEach((f) => {
      assert.ok(f.id && f.title, n.id + ' files have an id and a title');
      assert.match(f.url, /^https:\/\/\S+$/, n.id + ' ' + f.id);
      assert.ok(['insurer', 'hospital'].includes(f.kind), n.id + ' ' + f.id);
      if (f.kind === 'insurer') return assert.ok(!f.for || !f.for.length, f.id + ' is not tied to a place');
      assert.ok(f.for.length > 0, f.id + ' names the places it is for');
      f.for.forEach((id) => assert.equal(places.get(id) && places.get(id).kind, 'hospital', f.id + ' is for ' + id));
    });
  });
});

test('Kaiser carries the note about its own clinics', () => {
  assert.equal(listed('networks.json').find((n) => n.id === 'kaiser').note,
    'Kaiser usually sends its members to its own clinics. These are the prices Kaiser has agreed with other places, ' +
    'which apply when Kaiser sends you to one of them. Ask Kaiser where you can be seen before you choose.');
});

test('every file link is a plain https address, with no query string or fragment', () => {
  listed('networks.json').forEach((n) => n.files.forEach((f) => {
    assert.ok(f.url.startsWith('https://'), n.id + ' ' + f.id + ' is https');
    assert.ok(!/[?#]/.test(f.url), n.id + ' ' + f.id + ' has no query string or fragment');
    if (f.page === undefined) return;
    assert.match(f.page, /^https:\/\/[^?#\s]+$/, n.id + ' ' + f.id);
    assert.doesNotMatch(f.page, /\.(gz|zip|json|csv)$/, n.id + ' ' + f.id + ' links a page, not a download');
  }));
});

test('every withheld price names a listed insurer, place and scan, and says why', () => {
  const list = listed('withheld.json');
  const insurers = listed('networks.json').map((n) => n.id);
  const places = listed('places.json').map((p) => p.id);
  assert.equal(new Set(list.map((w) => [w.insurer, w.place, w.scan].join(' '))).size, list.length);
  list.forEach((w) => {
    const where = [w.insurer, w.place, w.scan].join(' ');
    assert.deepEqual(Object.keys(w), ['insurer', 'place', 'scan', 'reason', 'detail'], where);
    assert.ok(insurers.includes(w.insurer) && places.includes(w.place) && SCANS.includes(w.scan), where);
    assert.match(w.reason, /^[A-Z][^.]*\.$/, where + ' gives its reason in one sentence');
    assert.match(w.detail, /\d/, where + ' gives the raw figures');
  });
});
