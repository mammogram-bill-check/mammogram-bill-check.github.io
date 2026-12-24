const test = require('node:test');
const assert = require('node:assert');
const MBC = require('../logic.js');

const cell = (lo, hi, extra) => Object.assign({ lo: lo, hi: hi === undefined ? lo : hi, src: 's1' }, extra || {});
const FIX = { built: '2026-12-22', area: 'Denver area',
  places: [
    { id: 'aspen', name: 'Aspen Imaging', address: '1 Main St, Denver', kind: 'centre' },
    { id: 'cedar', name: 'Cedar Radiology', address: '2 Oak Ave, Lakewood', kind: 'centre' },
    { id: 'maple', name: 'Maple Hospital', address: '3 Elm Rd, Aurora', kind: 'hospital' },
    { id: 'pine', name: 'Pine Hospital', address: '4 Ash Ln, Denver', kind: 'hospital' },
    { id: 'birch', name: 'Birch Imaging', address: '5 Fir Ct, Boulder', kind: 'centre' }],
  insurers: [{ id: 'anthem', name: 'Anthem', network: 'Example PPO',
    sources: [{ id: 's1', title: 'Anthem in-network file, Example PPO', date: '2026-12-01', url: 'https://example.org/a' }],
    reading: { screening: [57, 117], diagnostic: [75, 153], ultrasound: null },
    prices: {
      aspen: { screening: cell(176), diagnostic: cell(207), ultrasound: cell(225) },
      cedar: { screening: cell(201, 240), diagnostic: cell(150, 400), ultrasound: cell(132) },
      maple: { screening: cell(658), diagnostic: cell(816, 816, { own: true }), ultrasound: cell(433) },
      pine: { screening: { none: 'percent' }, diagnostic: { none: 'percent' }, ultrasound: cell(277) },
      birch: { screening: cell(90, 90, { no3d: true }), diagnostic: cell(100, 100, { no3d: true }), ultrasound: { none: 'absent' } } } },
    { id: 'kaiser', name: 'Kaiser Permanente', network: 'Example HMO', note: 'Kaiser usually sends its members to its own clinics.',
      sources: [], reading: { screening: null, diagnostic: null, ultrasound: null }, prices: {} }] };

const woman = { who: 'me', sex: 'woman', age: '40to74', reason: 'routine', appt: '2027-02', planType: 'job', funding: 'self', grandfathered: 'no', hdhp: 'no', state: 'CO' };
const but = (o) => Object.assign({}, woman, o);

test('offered to private plans only, and only while the file is fresh', () => {
  assert.equal(MBC.pricesOffered(woman, FIX, '2026-12-22'), true);
  assert.equal(MBC.pricesOffered(but({ planType: 'fehb' }), FIX, '2026-12-22'), true);
  assert.equal(MBC.pricesOffered(but({ planType: 'medicare', medicareKind: 'original', medigap: 'no' }), FIX, '2026-12-22'), false);
  assert.equal(MBC.pricesOffered(but({ planType: 'medicaid' }), FIX, '2026-12-22'), false);
  assert.equal(MBC.pricesOffered(woman, FIX, '2027-06-22'), true);
  assert.equal(MBC.pricesOffered(woman, FIX, '2027-06-23'), false);
});
test('not offered when the price file is empty or malformed', () => {
  ['2026-12-22'].forEach((d) => {
    assert.equal(MBC.pricesOffered(woman, { built: '', area: 'Denver area', places: [], insurers: [] }, d), false);
    assert.equal(MBC.pricesOffered(woman, { built: '2026-12-22' }, d), false);
    assert.equal(MBC.pricesOffered(woman, undefined, d), false);
    assert.equal(MBC.pricesOffered(woman, Object.assign({}, FIX, { built: 'soon' }), d), false);
  });
});
test('insurer choices end with "Another company"', () => {
  assert.deepEqual(MBC.priceInsurers(FIX), [{ v: 'anthem', t: 'Anthem' }, { v: 'kaiser', t: 'Kaiser Permanente' }, { v: 'other', t: 'Another company' }]);
});
test('table: heading, network line, columns', () => {
  const t = MBC.priceTable(woman, FIX, 'anthem');
  assert.equal(t.heading, 'Published prices, Denver area');
  assert.equal(t.sub[0], 'Anthem, “Example PPO” network.');
  assert.equal(t.sub[1], 'Check that your card names this network. Other networks can differ.');
  assert.deepEqual(t.cols, ['Screening mammogram', 'Diagnostic mammogram', 'Breast ultrasound']);
});
test('table: ordered by the diagnostic column, ranges by low end, "without 3D" below priced, unpublished last', () => {
  const t = MBC.priceTable(woman, FIX, 'anthem');
  assert.equal(t.sortedBy, 'diagnostic');
  assert.deepEqual(t.rows.map((r) => r.name), ['Cedar Radiology', 'Aspen Imaging', 'Maple Hospital', 'Birch Imaging', 'Pine Hospital']);
});
test('table: ordered by the screening column when this person’s screening is not free', () => {
  const t = MBC.priceTable(but({ grandfathered: 'yes' }), FIX, 'anthem');
  assert.equal(t.sortedBy, 'screening');
  assert.deepEqual(t.rows.map((r) => r.name), ['Aspen Imaging', 'Cedar Radiology', 'Maple Hospital', 'Birch Imaging', 'Pine Hospital']);
});
test('table: cell wording', () => {
  const rows = {}; MBC.priceTable(woman, FIX, 'anthem').rows.forEach((r) => { rows[r.name] = r; });
  assert.deepEqual(rows['Aspen Imaging'].cells, ['$176', '$207', '$225']);
  assert.equal(rows['Cedar Radiology'].cells[0], '$201–$240');
  assert.equal(rows['Maple Hospital'].cells[1], '$816*');
  assert.deepEqual(rows['Pine Hospital'].cells, ['Price not published', 'Price not published', '$277']);
  assert.deepEqual(rows['Birch Imaging'].cells, ['$90 (without 3D)', '$100 (without 3D)', 'Price not published']);
  assert.equal(rows['Aspen Imaging'].kind, 'Imaging center, one bill');
  assert.equal(rows['Maple Hospital'].kind, 'Hospital: facility fee. A reading fee is billed on top.');
  assert.equal(rows['Aspen Imaging'].address, '1 Main St, Denver');
});
test('table: the reading-fee row', () => {
  const t = MBC.priceTable(woman, FIX, 'anthem');
  assert.equal(t.reading.label, 'Reading fee, billed on top at hospitals');
  assert.deepEqual(t.reading.cells, ['$57–$117', '$75–$153', 'Billed separately']);
});
test('table: a listed place the insurer has no entry for is unpublished and last', () => {
  const t = MBC.priceTable(woman, FIX, 'kaiser');
  assert.equal(t.rows.length, 5);
  t.rows.forEach((r) => assert.deepEqual(r.cells, ['Price not published', 'Price not published', 'Price not published']));
  assert.deepEqual(t.sub.slice(2), ['We could not publish any Kaiser Permanente prices yet. Ask Kaiser Permanente what you would pay.']);
  assert.deepEqual(t.reading.cells, ['Billed separately', 'Billed separately', 'Billed separately']);
});
test('table: a company’s own note is shown once it has a published price, whichever company it is', () => {
  const P = structuredClone(FIX);
  P.insurers[1].prices = { aspen: { screening: cell(100), diagnostic: { none: 'check' }, ultrasound: { none: 'check' } } };
  assert.deepEqual(MBC.priceTable(woman, P, 'kaiser').sub.slice(2), ['Kaiser usually sends its members to its own clinics.']);   // its one price is not in the sorted column
  SCAN_KEYS.forEach((scan) => Object.keys(P.insurers[0].prices).forEach((id) => { P.insurers[0].prices[id][scan] = { none: 'check' }; }));
  assert.deepEqual(MBC.priceTable(woman, P, 'anthem').sub.slice(2), ['We could not publish any Anthem prices yet. Ask Anthem what you would pay.']);
  assert.equal(MBC.priceTable(woman, FIX, 'anthem').sub.length, 3);
});
test('table: it says which column it is sorted by, when that column has a price', () => {
  const order = (b, id) => MBC.priceTable(b, FIX, id).sub.filter((s) => /sorted/.test(s));
  assert.deepEqual(order(woman, 'anthem'), ['The places are sorted by the “Diagnostic mammogram” column, lowest price first. Prices without 3D come after the others, and places with no published price come last.']);
  assert.ok(order(but({ grandfathered: 'yes' }), 'anthem')[0].includes('“Screening mammogram”'));
  assert.deepEqual(order(woman, 'kaiser'), []);
});
test('notes: 3D and the reading fee are explained only where the table shows them', () => {
  const notes = (P, id) => MBC.priceTable(woman, P, id).notes;
  const threeD = 'A mammogram figure includes 3D pictures unless it says “without 3D.” There the file gives no price for the 3D part, so the total may be higher.';
  const row = 'the last row shows what this company pays Denver-area radiologists for that';
  assert.equal(notes(FIX, 'anthem').filter((n) => n === threeD).length, 1);
  assert.ok(notes(FIX, 'anthem').join(' ').includes(row));
  assert.ok(!notes(FIX, 'kaiser').join(' ').includes('3D'));
  assert.ok(!notes(FIX, 'kaiser').join(' ').includes('last row'));
  assert.ok(notes(FIX, 'kaiser').includes('A hospital’s figure is its facility fee. The doctor who reads the pictures bills separately.'));
  const P = structuredClone(FIX);
  P.insurers[0].reading = { screening: [57], diagnostic: null, ultrasound: null };
  assert.ok(!notes(P, 'anthem').join(' ').includes('last row'));
  P.insurers[0].reading.ultrasound = [30, 60];
  assert.ok(notes(P, 'anthem').join(' ').includes('last row'));
});
test('sources: only the publisher’s page is linked, never the price file itself', () => {
  const P = structuredClone(FIX);
  P.insurers[0].sources[0].url = 'https://example.org/huge.json.gz';
  assert.deepEqual(MBC.priceTable(woman, P, 'anthem').sources, [{ text: 'Anthem in-network file, Example PPO, dated December 1, 2026', page: null }]);
  P.insurers[0].sources[0].page = 'https://example.org/files';
  assert.equal(MBC.priceTable(woman, P, 'anthem').sources[0].page, 'https://example.org/files');
  const app = readFile('app.js');
  assert.ok(app.includes('href: s.page') && !app.includes('href: s.url'));
});
test('visitors read American spelling', () => {
  ['logic.js', 'app.js', 'index.html', 'README.md'].forEach((f) => assert.doesNotMatch(readFile(f), /imaging centres?\b/i, f));
});
test('the home page does not promise a free mammogram on every plan', () => {
  assert.ok(readFile('app.js').includes('the yearly screening mammogram costs nothing more on most plans'));
});
test('notes: what the figure means follows the answer the path already gave', () => {
  const free = MBC.priceTable(woman, FIX, 'anthem').notes.join('\n');
  assert.ok(free.includes(MBC.bookStatus(woman).headline));
  assert.ok(free.includes('Where the law makes a scan free for you, you should pay $0 and the figure is what your plan pays.'));
  assert.ok(free.includes('If you have not met your deductible, it can be the whole figure.'));
  const gf = but({ grandfathered: 'yes' });
  const paid = MBC.priceTable(gf, FIX, 'anthem').notes.join('\n');
  assert.ok(paid.includes(MBC.bookStatus(gf).headline));
  assert.ok(!paid.includes('you should pay $0'));
  assert.ok(paid.includes('If you have not met your deductible, it can be the whole figure.'));
});
test('notes, sources and the lines always printed', () => {
  const t = MBC.priceTable(woman, FIX, 'anthem');
  const n = t.notes.join('\n');
  assert.ok(n.includes('A hospital’s figure is its facility fee. The doctor who reads the pictures bills separately; the last row shows what this company pays Denver-area radiologists for that.'));
  assert.ok(n.includes('“Price not published” means the contract pays a percentage of the hospital’s charges, the file does not list this place, the figure failed a check, or we could not be sure what the figure covers.'));
  assert.ok(n.includes('* This figure is from the hospital’s own price file, because the company’s file gives no dollar price for it.'));
  assert.deepEqual(t.sources, [{ text: 'Anthem in-network file, Example PPO, dated December 1, 2026', page: null }]);
  assert.equal(t.always[0], 'These are published prices, not promises. The bill can still differ.');
  assert.equal(t.always[1], 'Do not delay your mammogram over this.');
  assert.ok(t.always[2].startsWith('If you change places, ask the old one to send your earlier pictures'));
  assert.ok(!MBC.priceTable(woman, FIX, 'kaiser').notes.join('\n').includes('* This figure'));
});
test('an unknown insurer id gives null', () => { assert.equal(MBC.priceTable(woman, FIX, 'nobody'), null); });

test('a figure missing either end, or not a finite number, reads "Price not published" and sorts last', () => {
  const bad = [{ lo: 5 }, { hi: 5 }, { lo: 5, hi: null }, { lo: 5, hi: '9' }, { lo: NaN, hi: 9 }, { lo: 5, hi: Infinity }];
  bad.forEach((c) => {
    const P = structuredClone(FIX);
    P.insurers[0].prices.aspen.diagnostic = Object.assign({ src: 's1' }, c);
    const rows = MBC.priceTable(woman, P, 'anthem').rows;
    const aspen = rows.findIndex((r) => r.name === 'Aspen Imaging');
    assert.equal(rows[aspen].cells[1], 'Price not published', JSON.stringify(c));
    assert.ok(aspen > rows.findIndex((r) => r.name === 'Birch Imaging'), JSON.stringify(c));
  });
});
test('a reading fee that is not a pair of numbers reads "Billed separately"', () => {
  [[57], [57, 117, 200], [57, null], ['57', '117'], [NaN, 117], {}, 57, '57'].forEach((fee) => {
    const P = structuredClone(FIX);
    P.insurers[0].reading.screening = fee;
    assert.equal(MBC.priceTable(woman, P, 'anthem').reading.cells[0], 'Billed separately', String(JSON.stringify(fee)));
  });
});
test('not offered when there are no places to list', () => {
  [[], undefined, {}].forEach((places) => {
    assert.equal(MBC.pricesOffered(woman, Object.assign({}, FIX, { places: places }), '2026-12-22'), false);
  });
});
test('the shipped price file has the agreed shape and loads without the browser', () => {
  const P = require('../prices.js');
  assert.ok(typeof P.built === 'string' && Array.isArray(P.places) && Array.isArray(P.insurers));
  assert.equal(P.area, 'Denver area');
});
test('the page loads the data files before the rules, and no other new file', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['states.js', 'prices.js', 'policies.js', 'logic.js', 'app.js']);
});
test('the look: no berry, no tinted page, one highlighter', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(!/#7a1f4b|#f7e9ef|#f6f4ef/i.test(css));
  assert.ok(/--mark:\s*#ffe45c/i.test(css));
  assert.ok(!/text-transform:\s*uppercase/i.test(css));
  assert.ok(!/gradient\(/i.test(css) && !/box-shadow/i.test(css));
  assert.ok(!/@import|url\(/i.test(css));
});
test('the price table: a column heading never breaks inside a word, and it stacks into cards before it runs out of room', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'styles.css'), 'utf8');
  const own = css.indexOf('.prices thead th { overflow-wrap: normal; }');
  assert.ok(own > css.indexOf('.cmp thead th {'), 'it comes after the rule it overrides');
  const stack = css.slice(0, css.indexOf('.prices table, .prices caption')).match(/@media screen and \(max-width: (\d+)rem\)[^@]*$/);
  assert.ok(stack && Number(stack[1]) >= 40, 'the whole headings need about 630 px');
});
test('the home page speaks to whoever pays for the insurance, and booking comes first', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(js.includes('The screening mammogram is already covered. Use it.'));
  assert.ok(js.includes('Whoever carries the insurance, man or woman'));
  assert.ok(js.indexOf('I’m about to book a mammogram') < js.indexOf("text: 'I got a bill'"));
  assert.ok(!js.includes('Were you billed for a mammogram that was supposed to be free?'));
});

/* ---------------- The real price file ---------------- */

const readFile = (...parts) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', ...parts), 'utf8');
const REAL = require('../prices.js');
const NETWORKS = JSON.parse(readFile('tools', 'prices', 'networks.json'));
const SCAN_KEYS = ['screening', 'diagnostic', 'ultrasound'];
/* The same day, some months before; compared as text, as the site and the tool do. */
const monthsBefore = (iso, months) => {
  const count = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 - months;
  return Math.floor(count / 12) + '-' + String(count % 12 + 1).padStart(2, '0') + iso.slice(7);
};
const realCells = () => REAL.insurers.flatMap((ins) => REAL.places.flatMap((p) => SCAN_KEYS.map((scan) =>
  ({ ins: ins, scan: scan, place: p.id, cell: ins.prices[p.id][scan], where: [ins.id, p.id, scan].join(' ') }))));

test('real prices: the five approved networks and every approved place', () => {
  const approved = JSON.parse(readFile('tools', 'prices', 'places.json'));
  assert.match(REAL.built, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(REAL.insurers.length, 5);
  assert.deepEqual(REAL.insurers.map((i) => [i.id, i.name, i.network]), NETWORKS.map((i) => [i.id, i.name, i.network]));
  assert.deepEqual(REAL.places, approved.map((p) => ({ id: p.id, name: p.name, address: p.address, kind: p.kind })));
  REAL.insurers.forEach((i) => assert.deepEqual(Object.keys(i.prices), approved.map((p) => p.id)));
});
test('real prices: every published figure names a source of that insurer and is a plausible amount', () => {
  const published = realCells().filter((c) => !c.cell.none);
  assert.ok(published.length > 0);
  published.forEach(({ ins, cell: c, where }) => {
    assert.ok(ins.sources.some((s) => s.id === c.src), where);
    assert.ok(Number.isInteger(c.lo) && Number.isInteger(c.hi), where);
    assert.ok(c.lo <= c.hi && c.lo >= 20 && c.hi <= 5000, where);
  });
});
test('real prices: every source has an https page, no private link, and a date within its age limit', () => {
  REAL.insurers.forEach((ins) => ins.sources.forEach((s) => {
    const file = NETWORKS.find((n) => n.id === ins.id).files.find((f) => f.id === s.id);
    const where = ins.id + ' ' + s.id;
    assert.ok(s.url.startsWith('https://') && !s.url.includes('?'), where);
    assert.equal(s.page, file.page, where);
    assert.match(s.date, /^\d{4}-\d{2}-\d{2}$/, where);
    assert.ok(s.date <= REAL.built && s.date >= monthsBefore(REAL.built, file.kind === 'hospital' ? 12 : 6), where);
  }));
});
test('real prices: every missing figure has exactly one reason on record, and nothing else does', () => {
  const { leftOut } = JSON.parse(readFile('tools', 'prices', 'left-out.json'));
  const key = (x) => [x.insurer, x.place, x.scan].join(' ');
  assert.deepEqual(leftOut.map(key).sort(), realCells().filter((c) => c.cell.none).map((c) => c.where).sort());
  leftOut.forEach((x) => assert.ok(x.reason && x.detail, key(x)));
});
test('real prices: every price withheld after review is unpublished, with that review’s reason', () => {
  const { leftOut } = JSON.parse(readFile('tools', 'prices', 'left-out.json'));
  const withheld = JSON.parse(readFile('tools', 'prices', 'withheld.json'));
  withheld.forEach((w) => {
    const where = [w.insurer, w.place, w.scan].join(' ');
    assert.deepEqual(REAL.insurers.find((i) => i.id === w.insurer).prices[w.place][w.scan], { none: 'check' }, where);
    assert.deepEqual(leftOut.filter((x) => [x.insurer, x.place, x.scan].join(' ') === where), [w], where);
  });
});
test('README gives the number of prices published', () => {
  const cells = realCells();
  const published = cells.filter((c) => !c.cell.none);
  assert.ok(readFile('README.md').includes(published.length + ' of the ' + cells.length + ' possible figures are published'));
  assert.ok(readFile('README.md').includes('none of them for Kaiser') === !published.some((c) => c.ins.id === 'kaiser'));
});
test('README describes the published prices, their limits and the six files', () => {
  const readme = readFile('README.md');
  const section = (title) => readme.split('\n## ').find((s) => s.startsWith(title + '\n')) || '';
  assert.ok(section('Before you book').includes('published prices'));
  assert.ok(!readme.includes('The site holds no price data of its own.'));
  assert.ok(section('Privacy').includes('six small files'));
});

test('Cigna table: a dated note about the HCA HealthONE contract, the same in the tool’s input and the built file', () => {
  const built = require('../prices.js').insurers.find((i) => i.id === 'cigna');
  const input = require('../tools/prices/networks.json').find((i) => i.id === 'cigna');
  assert.equal(built.note, input.note);
  assert.match(built.note, /^As of December 24, 2026, /);
  assert.match(built.note, /ask Cigna whether the place will still be in your network\.$/);
  const woman50 = { who: 'me', sex: 'female', age: '40to74', reason: 'routine', appt: '2027-01', planType: 'employer', funding: 'insured', grandfathered: 'no', hdhp: 'no', state: 'CO' };
  assert.ok(MBC.priceTable(woman50, require('../prices.js'), 'cigna').sub.includes(built.note));
});
