const test = require('node:test');
const assert = require('node:assert');
const MBC = require('../logic.js');

const base = { who: 'me', sex: 'woman', age: '40to74', services: ['callback'], date: '2026-03-10',
  planType: 'job', funding: 'self', planMonth: '01', grandfathered: 'no', hdhp: 'yes', network: 'in', state: 'CO', eob: ['77065'] };
const ev = (o) => MBC.evaluate(Object.assign({}, base, o));

test('callback in a 2026 plan year is not allowed', () => {
  const r = ev({});
  assert.equal(r.verdict, 'not-allowed');
  assert.deepEqual(r.letters, ['appeal', 'hold', 'complaint']);
  assert.equal(r.regulator.id, 'ebsa');
});
test('callback before 2026: federal no; self-funded gets no state law', () => {
  assert.equal(ev({ date: '2025-11-03' }).verdict, 'allowed');
});
test('callback before 2026, insured Colorado plan: state law', () => {
  const r = ev({ date: '2025-11-03', funding: 'insured' });
  assert.equal(r.verdict, 'state');
  assert.equal(r.regulator.id, 'doi');
});
test('plan year that began July 2025 is not yet covered in March 2026', () => {
  assert.equal(MBC.followupInForce(Object.assign({}, base, { planMonth: '07' })), 'no');
  assert.equal(MBC.followupInForce(Object.assign({}, base, { planMonth: '07', date: '2026-08-01' })), 'yes');
  assert.equal(MBC.followupInForce(Object.assign({}, base, { planMonth: 'unsure' })), 'unsure');
  assert.equal(MBC.followupInForce(Object.assign({}, base, { planMonth: 'unsure', date: '2027-02-01' })), 'yes');
});
test('uncertain answers give "probably"', () => {
  assert.equal(ev({ grandfathered: 'unsure' }).verdict, 'likely');
  assert.equal(ev({ planMonth: 'unsure' }).verdict, 'likely');
  assert.equal(ev({ network: 'unsure' }).verdict, 'likely');
});
test('screening mammogram is free whatever the date', () => {
  assert.equal(ev({ services: ['screening'], date: '2023-05-01' }).verdict, 'not-allowed');
});
test('grandfathered, out-of-network, under 40 and symptoms are outside the federal rule', () => {
  for (const o of [{ grandfathered: 'yes' }, { network: 'out' }, { age: 'u40' }, { services: ['symptom'] }, { services: ['history'] }])
    assert.equal(ev(o).verdict, 'allowed', JSON.stringify(o));
});
test('symptom imaging on an insured Texas plan: state parity law', () => {
  assert.equal(ev({ services: ['symptom'], planType: 'individual', funding: undefined, state: 'TX' }).verdict, 'state');
});
test('supplemental imaging is unsettled federally; state law upgrades it', () => {
  assert.equal(ev({ services: ['supplemental'] }).verdict, 'unsettled');
  assert.equal(ev({ services: ['supplemental'], funding: 'insured' }).verdict, 'state');
  assert.equal(ev({ services: ['supplemental'], funding: 'insured', state: 'TX' }).verdict, 'unsettled');
});
test('a law not yet in force does not apply', () => {
  assert.equal(ev({ services: ['symptom'], funding: 'insured', state: 'AL' }).verdict, 'allowed');
  assert.equal(ev({ services: ['symptom'], funding: 'insured', state: 'AL', date: '2027-02-01' }).verdict, 'state');
});
test('men: federal rule never applies; state law may', () => {
  const r = ev({ sex: 'man', services: ['screening', 'callback'] });
  assert.equal(r.verdict, 'allowed');
  assert.deepEqual(r.letters, ['billing']);
  assert.match(r.notes[0].text, /written for women/);
  const s = ev({ sex: 'man', services: ['symptom'], funding: 'insured', state: 'WA' });
  assert.equal(s.verdict, 'state');
  assert.match(s.stateNote.text, /not limited to women/);
  const u = ev({ sex: 'man', services: ['symptom'], funding: 'insured', state: 'IL' });
  assert.match(u.stateNote.text, /not confirmed whether/);
});
test('someone on my plan: same verdict, letter names the patient and adds authorization', () => {
  const a = Object.assign({}, base, { who: 'other' });
  const r = MBC.evaluate(a);
  assert.equal(r.verdict, ev({}).verdict);
  const L = MBC.buildLetters(a, r, { yourName: 'Sam Doe', patientName: 'Ann Doe', relationship: 'wife' });
  assert.match(L[0].body, /The patient, Ann Doe, is covered under my plan as my wife/);
  assert.match(L[0].body, /Patient’s authorization/);
  const mine = MBC.buildLetters(base, ev({}), {});
  assert.doesNotMatch(mine[0].body, /Patient’s authorization/);
  assert.match(mine[0].body, /\[your name\]/);
});
test('appeal letter cites the right law', () => {
  const fed = MBC.buildLetters(base, ev({}), {})[0].body;
  assert.match(fed, /300gg-13/); assert.match(fed, /89 Fed\. Reg\. 106522/); assert.match(fed, /Notice 2024-75/);
  const a = Object.assign({}, base, { date: '2025-11-03', funding: 'insured' });
  const st = MBC.buildLetters(a, MBC.evaluate(a), {})[0].body;
  assert.match(st, /Colo\. Rev\. Stat/); assert.doesNotMatch(st, /300gg-13/);
});
test('mixed bill: each part judged on its own', () => {
  const r = ev({ services: ['screening', 'symptom'] });
  assert.equal(r.verdict, 'not-allowed');
  assert.deepEqual(r.items.map(i => i.verdict), ['not-allowed', 'allowed']);
  assert.match(MBC.buildLetters(base, r, {})[0].body, /which was for screening mammogram\./);
});
test('EOB: diagnostic code on a routine screening is flagged', () => {
  assert.match(ev({ services: ['screening'] }).eob.join(' '), /mismatch/);
  assert.match(ev({ eob: ['N63'] }).eob.join(' '), /did not tell us there was a symptom/);
  assert.match(ev({ eob: ['none'] }).eob[0], /itemized bill/);
});
test('other coverage is sent elsewhere, with no letters', () => {
  for (const p of ['medicare', 'medicaid', 'fehb', 'military', 'other']) {
    const r = MBC.evaluate({ who: 'me', sex: 'woman', age: '40to74', services: ['callback'], date: '2026-03-10', planType: p });
    assert.equal(r.verdict, 'outside'); assert.equal(r.letters.length, 0); assert.ok(r.steps.length);
  }
});
test('every state has a name; every law has a cite and link', () => {
  assert.equal(Object.keys(MBC.STATES).length, 51);
  for (const s of Object.values(MBC.STATES)) { assert.ok(s.name); if (s.law) { assert.ok(s.law.cite); assert.match(s.law.url, /^https:\/\//); } }
});
test('every state law row is well formed', () => {
  for (const [k, s] of Object.entries(MBC.STATES)) {
    if (!s.law) continue; const l = s.law;
    assert.ok(['diagnostic', 'supplemental', 'both'].includes(l.covers), k + ' covers');
    assert.match(l.effective, /^\d{4}-\d{2}-\d{2}$/, k + ' effective');
    assert.ok(['read', 'high', 'medium'].includes(l.confidence), k + ' confidence');
    assert.ok([true, false, null].includes(l.hsaCarveOut), k + ' hsaCarveOut');
    assert.ok([true, false, null].includes(l.sexNeutral), k + ' sexNeutral');
    assert.equal(typeof l.note, 'string', k + ' note');
    assert.ok([undefined, 'followup'].includes(l.scope), k + ' scope');
  }
});
test('every state: the note says truthfully how well that law was checked', () => {
  for (const [k, s] of Object.entries(MBC.STATES)) for (const sex of ['woman', 'man']) {
    const t = ev({ sex, services: ['symptom', 'supplemental'], funding: 'insured', state: k, date: '2026-12-01' }).stateNote.text;
    if (!s.law) { assert.match(t, /did not find/, k); continue; }
    if (s.law.confidence === 'read') { assert.match(t, /We read this law in full/, k); assert.doesNotMatch(t, /have not read/, k); }
    else { assert.match(t, /have not read this law in full/, k); assert.doesNotMatch(t, /We read this law in full/, k); }
  }
});
test('every combination of answers produces a result and letters without error', () => {
  let n = 0;
  for (const who of ['me', 'other']) for (const sex of ['woman', 'man', 'tgnb']) for (const age of ['u40', '40to74', '75plus'])
    for (const services of [['screening'], ['callback', 'biopsy'], ['supplemental'], ['symptom', 'history']])
      for (const date of ['2025-06-01', '2026-06-01']) for (const planType of ['job', 'govjob', 'individual'])
        for (const funding of ['insured', 'self', 'unsure']) for (const state of ['CO', 'TX', 'CA', 'LA', 'WI'])
          for (const hdhp of ['yes', 'no']) {
            const a = { who, sex, age, services, date, planType, funding, planMonth: 'unsure', grandfathered: 'unsure', hdhp, network: 'in', state, eob: ['77067', '77065', '19081', 'R92'] };
            const r = MBC.evaluate(a);
            assert.ok(r.headline && r.steps.length && r.letters.length);
            for (const L of MBC.buildLetters(a, r, {})) assert.doesNotMatch(L.body, /undefined|null|NaN/);
            n++;
          }
  assert.ok(n > 1000);

  // The booking path: every plan type, every state, each reason, a woman and a man.
  const places = [{ name: 'Riverside Imaging', network: 'in', dx: 140, us: 95, booked: null, hospital: 'no' },
    { name: 'St. Mary’s', network: 'in', dx: 410, us: 260, booked: null, hospital: 'yes' }];
  const bq = (id) => MBC.BOOK_QUESTIONS.find((q) => q.id === id);
  const states = bq('state').options().map((o) => o.v);
  let bn = 0;
  for (const planType of bq('planType').options.map((o) => o.v))
    for (const state of states) for (const reason of ['routine', 'history', 'symptom']) for (const sex of ['woman', 'man'])
      for (const medicareKind of planType === 'medicare' ? ['original', 'advantage'] : [undefined]) {
        const b = { who: 'me', sex, age: '40to74', reason, appt: '2027-03', planType, medicareKind, medigap: 'no',
          funding: 'insured', grandfathered: 'no', hdhp: 'no', state };
        const s = MBC.bookStatus(b);
        for (const t of [s.headline, s.why]) { assert.ok(typeof t === 'string' && t.length); assert.doesNotMatch(t, /undefined|NaN/); }
        if (s.compare !== 'none') {
          const c = MBC.compareBooking(b, places);
          assert.doesNotMatch(JSON.stringify(c), /undefined|NaN|null/);
        }
        bn++;
      }
  assert.ok(bn > 1000);
});
test('README counts match the state table', () => {
  const laws = Object.values(MBC.STATES).filter((s) => s.law), read = laws.filter((s) => s.law.confidence === 'read').length;
  const readme = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes(read + ' of the ' + laws.length), 'README should say ' + read + ' of the ' + laws.length);
  assert.ok(readme.includes('Of the ' + laws.length + ' states with a law, ' + read + ' were read in full'));
});
test('states with no law: bill research is shown with its source', () => {
  for (const k of ['MI', 'NC', 'SD', 'WV', 'WY', 'RI', 'HI', 'OH', 'NJ', 'FL']) {
    const st = MBC.STATES[k]; assert.equal(st.law, null, k); assert.ok(st.info, k); assert.match(st.infoUrl, /^https:\/\//, k);
    const n = ev({ services: ['symptom'], funding: 'insured', state: k }).stateNote;
    assert.ok(n.text.startsWith(st.info), k); assert.match(n.text, /did not find/, k); assert.equal(n.cites[0].u, st.infoUrl, k);
  }
});

const bk = { who: 'me', sex: 'woman', age: '40to74', reason: 'routine', appt: '2027-03',
  planType: 'job', funding: 'self', grandfathered: 'no', hdhp: 'no', state: 'CO' };
const B = (o) => Object.assign({}, bk, o);

test('booking questions: order, and what each answer hides or shows', () => {
  const ids = (b) => MBC.bookVisible(b).map((q) => q.id);
  assert.deepEqual(MBC.BOOK_QUESTIONS.map((q) => q.id), ['who', 'sex', 'age', 'reason', 'appt', 'planType',
    'medicareKind', 'medigap', 'funding', 'grandfathered', 'hdhp', 'state']);
  assert.ok(!ids(B({ appt: '2026-12' })).includes('planMonth'));
  assert.ok(!ids(B({ sex: 'man' })).includes('reason'));
  assert.ok(ids(B({ planType: 'medicare', medicareKind: 'original' })).includes('medigap'));
  assert.ok(!ids(B({ planType: 'medicare', medicareKind: 'advantage' })).includes('medigap'));
  for (const id of ['services', 'date', 'planMonth', 'network', 'eob']) assert.ok(!ids(B({})).includes(id));
  assert.equal(MBC.QUESTIONS.length, 13); // bill path untouched
});
test('booking: appointment months start this month and run 18 months', () => {
  const q = MBC.BOOK_QUESTIONS.find((x) => x.id === 'appt');
  const opts = typeof q.options === 'function' ? q.options({}) : q.options;
  assert.equal(opts.length, 18);
  assert.equal(opts[0].v, MBC.todayISO().slice(0, 7));
});
test('bookAnswers builds a bill-path answer set and drops stale answers', () => {
  const a = MBC.bookAnswers(B({ medigap: 'yes' }), 'callback');
  assert.deepEqual(a.services, ['callback']);
  assert.equal(a.date, '2027-03-01');
  assert.equal(a.network, 'in');
  assert.equal(a.medigap, undefined);
  const f = MBC.bookAnswers(B({ planType: 'fehb' }), 'callback');
  assert.equal(f.planType, 'job'); assert.equal(f.funding, 'insured'); assert.equal(f.planMonth, '01');
});

const st = (o) => MBC.bookStatus(B(o));

test('booking: the three answers', () => {
  const free = st({});
  assert.equal(free.answer, 'free'); assert.equal(free.basis, 'federal');
  assert.equal(free.headline, 'For your plan, a callback should cost you nothing at any in-network place.');
  assert.equal(free.screeningFree, true); assert.equal(free.optional, true); assert.equal(free.compare, 'dollars');
  assert.deepEqual(free.lines.map((l) => l.svc), ['symptom', 'supplemental']);
  const gf = st({ grandfathered: 'yes' });
  assert.equal(gf.answer, 'matters'); assert.equal(gf.screeningFree, false); assert.equal(gf.askBooked, true);
  assert.match(gf.why, /147\.211|cost estimator/);
  const q = st({ grandfathered: 'unsure' });
  assert.equal(q.answer, 'cant-tell'); assert.ok(q.find.some((x) => /grandfathered/i.test(x)));
});
test('booking: age 75 or older is "should probably", not "can\'t tell"', () => {
  const r = st({ age: '75plus' });
  assert.equal(r.answer, 'probably-free'); assert.match(r.headline, /should probably/);
});
test('booking: state law alone can protect a callback', () => {
  const r = st({ grandfathered: 'yes', funding: 'insured' }); // Colorado insured plan
  assert.equal(r.answer, 'free'); assert.equal(r.basis, 'state'); assert.match(r.why, /Colorado/);
  assert.equal(st({ grandfathered: 'yes', funding: 'unsure' }).answer, 'cant-tell');
});
test('booking: a January 2027 appointment gets a law that begins that month', () => {
  const o = { state: 'WI', planType: 'individual', grandfathered: 'yes' };
  assert.equal(st(Object.assign({ appt: '2026-12' }, o)).answer, 'matters');
  assert.equal(st(Object.assign({ appt: '2027-01' }, o)).answer, 'free');
});
test('booking: a December 2026 appointment is under the 2026 follow-up rule', () => {
  assert.equal(st({ appt: '2026-12' }).answer, 'free');
});
test('booking: diagnostic visits and men get no callback wording', () => {
  for (const o of [{ reason: 'symptom' }, { reason: 'history' }, { sex: 'man', reason: undefined }]) {
    const r = st(o);
    assert.equal(r.answer, 'matters'); assert.equal(r.screeningFree, false);
    assert.equal(r.askBooked, false); assert.deepEqual(r.lines, []);
    assert.doesNotMatch(r.headline + r.why, /callback|screening is free/i);
  }
});
test('booking: federal employee plan', () => {
  const r = st({ planType: 'fehb', funding: undefined });
  assert.equal(r.answer, 'free'); assert.ok(r.cites.some((c) => /OPM/i.test(c.t)));
});
test('booking: Medicare', () => {
  const m = (o) => st(Object.assign({ planType: 'medicare', age: '75plus' }, o));
  assert.equal(m({ medicareKind: 'original', medigap: 'yes' }).answer, 'probably-same');
  const orig = m({ medicareKind: 'original', medigap: 'no' });
  assert.equal(orig.answer, 'matters'); assert.equal(orig.compare, 'hospital-only'); assert.equal(orig.screeningFree, true);
  assert.ok(orig.cites.some((c) => /medicare\.gov/.test(c.u)));
  const adv = m({ medicareKind: 'advantage' });
  assert.equal(adv.compare, 'dollars'); assert.match(adv.why, /may offer/); assert.doesNotMatch(adv.why, /must/);
});
test('booking: coverage the site does not judge gets no comparison', () => {
  for (const p of ['medicaid', 'military', 'other']) {
    const r = st({ planType: p });
    assert.equal(r.answer, 'outside'); assert.equal(r.compare, 'none'); assert.match(r.why, /self-pay/);
  }
});
test('booking: answers left over from an earlier choice are ignored', () => {
  assert.equal(st({ medicareKind: 'original', medigap: 'yes' }).answer, 'free'); // planType is still job
  assert.equal(st({ planType: 'medicaid', funding: 'self' }).answer, 'outside');
});
test('booking: a state law counts only where it really bars the charge', () => {
  const gfi = { grandfathered: 'yes', funding: 'insured' };
  // HSA exceptions: Maryland's lets an HSA plan charge the deductible.
  assert.equal(st(Object.assign({ state: 'MD', hdhp: 'yes' }, gfi)).answer, 'matters');
  const hu = st(Object.assign({ state: 'MD', hdhp: 'unsure' }, gfi));
  assert.equal(hu.answer, 'cant-tell'); assert.ok(hu.find.some((x) => /high-deductible/.test(x)));
  // Other HSA exceptions bite only for symptom or past-cancer imaging (as in the bill path's stateNote).
  const coh = st(Object.assign({ hdhp: 'yes' }, gfi));
  assert.equal(coh.answer, 'free'); assert.ok(coh.cites.some((c) => /2024-75/.test(c.t)));
  assert.notEqual(st(Object.assign({ hdhp: 'yes', reason: 'symptom' }, gfi)).answer, 'free');
  for (const k of ['CO', 'WA']) assert.doesNotMatch(st({ state: k, funding: 'insured', hdhp: 'unsure' }).lines[1].text, /only if/);
  assert.doesNotMatch(st(Object.assign({ state: 'MD', hdhp: 'yes' }, gfi)).why, /may let your plan/);
  // Coverage the site does not judge is explained in booking tense, not about a bill already received.
  for (const p of ['medicaid', 'military', 'other']) assert.doesNotMatch(st({ planType: p }).why, /\bbill\b|billed/);
  // Parity laws match the plan's routine mammogram, which a grandfathered plan may charge for.
  assert.equal(st(Object.assign({ state: 'TX' }, gfi)).answer, 'matters');
  const tx = st({ state: 'TX', funding: 'insured', reason: 'symptom' });
  assert.equal(tx.answer, 'free'); assert.equal(tx.basis, 'state');
  assert.doesNotMatch(tx.headline + tx.why, /callback|screening/i);
  // A law whose wording may not reach men.
  const ct = st({ sex: 'man', reason: undefined, state: 'CT', funding: 'insured' });
  assert.equal(ct.answer, 'cant-tell'); assert.ok(ct.find.some((x) => /Connecticut/.test(x)));
  assert.equal(st({ sex: 'man', reason: undefined, state: 'WA', funding: 'insured' }).answer, 'free');
  // State law never decides a federal employee plan, even where one would apply.
  assert.equal(st({ planType: 'fehb', reason: 'symptom', state: 'CO', funding: 'insured' }).answer, 'matters');
  // The lines under a free callback say what state law adds.
  const co = st({ funding: 'insured' });
  assert.match(co.lines[0].text, /Colorado/); assert.ok(co.lines[0].cites.some((c) => /Colo\./.test(c.t)));
  assert.match(st({}).lines[1].text, /not settled/);
  // Which state rows are parity laws comes from each row's `parity` field.
  const parity = Object.keys(MBC.STATES).filter((k) => MBC.STATES[k].law && st({ state: k, funding: 'insured', grandfathered: 'yes', reason: 'symptom' }).why.includes('no less favorably'));
  assert.deepEqual(parity.sort(), ['DE', 'GA', 'IA', 'LA', 'MA', 'TX']);
});
test('booking: the Medigap question counts any second coverage that pays the 20%', () => {
  const q = MBC.BOOK_QUESTIONS.find((x) => x.id === 'medigap');
  const words = q.title + ' ' + q.help + ' ' + q.options.map((o) => o.t + ' ' + (o.d || '')).join(' ');
  assert.match(words, /Medigap/); assert.match(words, /retiree/); assert.match(words, /Medicaid/); assert.match(words, /20%/);
});

test('dollar entry', () => {
  for (const [s, n] of [['$1,200', 1200], ['1200', 1200], ['1200.50', 1200.5], [' $0 ', 0], ['95.5', 95.5]]) assert.equal(MBC.parseDollars(s), n);
  for (const s of ['', '  ', 'free', '$140-$200', '140 dollars', '-5', '1.200', '12.345', '$']) assert.equal(MBC.parseDollars(s), null);
  assert.equal(MBC.money(1200), '$1,200'); assert.equal(MBC.money(1200.5), '$1,200.50'); assert.equal(MBC.money(0), '$0');
});

const P = (name, dx, o) => Object.assign({ name, network: 'in', dx, us: null, booked: null, hospital: 'no' }, o);
const all = (c) => c.lead.concat(c.reading, c.always).join(' ');

test('comparison: protected callback, the sketch in the design', () => {
  const c = MBC.compareBooking(B({}), [P('Riverside Imaging', 140, { us: 95 }), P('St. Mary’s', 410, { us: 260, hospital: 'yes' })]);
  assert.deepEqual(c.rows.map((r) => r.label), ['In your network', 'Diagnostic mammogram', 'Breast ultrasound', 'Separate hospital fee']);
  assert.deepEqual(c.rows[1].cells, ['$140', '$410']);
  assert.match(c.lead.join(' '), /screening mammogram is free/i);
  assert.match(all(c), /\$270 less at Riverside Imaging/);
  assert.doesNotMatch(all(c), /\$435|\$165/); // ultrasound is not added in
  assert.equal(c.billLink, true); assert.equal(c.weaker, false); assert.equal(c.always.length, 3);
});
test('comparison: out of network is said first and left out of the figure', () => {
  const c = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', 100, { network: 'out' }), P('B', 300), P('C', 350)]);
  assert.match(c.lead[0], /A\b.*not in your network|out of network/i);
  assert.match(all(c), /\$50 less at B/); assert.doesNotMatch(all(c), /less at A/);
  assert.doesNotMatch(all(c), /screening mammogram is free/i);
  assert.ok(c.rows.some((r) => r.label === 'The mammogram you are booking'));
});
test('comparison: no estimates falls back to the hospital answer', () => {
  const c = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', null), P('B', null, { hospital: 'yes' })]);
  assert.equal(c.weaker, true); assert.match(c.reading.join(' '), /\bB\b/);
  assert.deepEqual(c.rows.find((r) => r.label === 'Diagnostic mammogram').cells, ['No estimate', 'No estimate']);
  assert.doesNotMatch(all(c), /NaN|undefined|null/);
});
test('comparison: one place, a tie, and a blank name', () => {
  const one = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('', 100)]);
  assert.deepEqual(one.names, ['Place 1']); assert.match(one.reading.join(' '), /second place/);
  const tie = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', 200), P('B', 200)]);
  assert.match(tie.reading.join(' '), /same/); assert.doesNotMatch(all(tie), /less at/);
});
test('comparison: a man, and Original Medicare', () => {
  const man = MBC.compareBooking(B({ sex: 'man', reason: undefined }), [P('A', 100), P('B', 250)]);
  assert.match(all(man), /\$150 less at A/); assert.doesNotMatch(all(man), /callback|called back|screening/i);
  const mc = MBC.compareBooking(B({ planType: 'medicare', medicareKind: 'original', medigap: 'no', age: '75plus' }),
    [P('A', null), P('B', null, { hospital: 'yes' })]);
  assert.deepEqual(mc.rows.map((r) => r.label), ['Billed as part of a hospital']);
  assert.match(all(mc), /Medicare/);
});

test('comparison: a protected visit that is not a callback shows no price difference', () => {
  for (const o of [{ reason: 'symptom' }, { reason: 'history' }, { sex: 'man', reason: undefined }]) {
    const c = MBC.compareBooking(B(Object.assign({ funding: 'insured' }, o)), [P('A', 100), P('B', 300)]);
    assert.match(c.lead.join(' '), /should cost you nothing/);
    assert.match(c.reading.join(' '), /no price difference/); assert.doesNotMatch(all(c), /less at/);
  }
});
test('comparison: a protected callback whose symptom line is also protected shows no figure', () => {
  const co = MBC.compareBooking(B({ funding: 'insured' }), [P('A', 100), P('B', 300)]);
  assert.equal(co.billLink, true); assert.match(co.reading.join(' '), /no price difference/); assert.doesNotMatch(all(co), /less at/);
  const ca = MBC.compareBooking(B({ funding: 'insured', state: 'CA' }), [P('A', 100), P('B', 300)]);
  assert.match(ca.reading.join(' '), /symptom later.*\$200 less at A than at B/);
});
test('comparison: duplicate names are told apart', () => {
  const c = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', 100), P(' A ', 300), P('A (2)', 400)]);
  assert.deepEqual(c.names, ['A', 'A (2)', 'A (2) (2)']);
  assert.match(all(c), /\$200 less at A than at A \(2\)/);
});
test('comparison: every place out of network gives no figure', () => {
  const c = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', 100, { network: 'out' }), P('B', 300, { network: 'out' })]);
  assert.match(c.lead[0], /A is not in your network/); assert.match(c.lead[1], /B is not in your network/);
  assert.equal(c.weaker, true); assert.doesNotMatch(all(c), /less at|NaN|undefined/);
});
test('comparison: Original Medicare keeps the Medicare text, one place or two, and promises nothing about estimates', () => {
  const m = B({ planType: 'medicare', medicareKind: 'original', medigap: 'no' });
  const one = MBC.compareBooking(m, [P('A', null)]);
  const two = MBC.compareBooking(m, [P('A', null), P('B', null, { hospital: 'yes' })]);
  assert.equal(one.weaker, false); assert.equal(two.weaker, false);
  assert.match(one.reading.join(' '), /type of facility/); assert.match(one.reading.join(' '), /second place/);
  assert.doesNotMatch(two.reading.join(' '), /second place/);
  assert.equal(two.always.length, 3); assert.doesNotMatch(two.always[0], /estimates/); assert.match(two.always[0], /not a promise/);
});

test('README describes the booking path and its limits', () => {
  const readme = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'README.md'), 'utf8');
  assert.match(readme, /## Before you book/);
  assert.match(readme, /147\.211/);
  assert.match(readme, /not promises|can be wrong/);
  assert.doesNotMatch(readme, /note for (me|the maintainer)/i);
});

/* Final review fixes: places where the booking path sounded more certain than the law allows. */
test('booking: a protected callback when the mammogram being booked is not free (1)', () => {
  for (const o of [{ age: 'u40', funding: 'insured' }, { grandfathered: 'yes', funding: 'insured' }]) {
    const r = st(o);
    assert.equal(r.answer, 'free', JSON.stringify(o)); assert.equal(r.askBooked, true);
    assert.equal(r.optional, false, JSON.stringify(o));
    assert.match(r.headline, /callback/);
    assert.match(r.why, /routine mammogram you are booking[^.]*\.[^.]*may cost you something/);
    assert.match(r.why, /price can differ from place to place/);
    const c = MBC.compareBooking(B(o), [P('A', 100, { booked: 50 }), P('B', 300, { booked: 400 })]);
    const text = c.lead.concat(c.reading).join(' ');
    assert.doesNotMatch(text, /symptom too, so the place should not change what you pay/);
    for (const s of text.split(/(?<=\.) /).filter((x) => /should not change what you pay/.test(x))) assert.match(s, /callback or imaging for a symptom/, s);
    assert.match(c.reading.join(' '), /mammogram you are booking.*about \$350 less at A than at B/);
    const none = MBC.compareBooking(B(o), [P('A', 100), P('B', 300)]);
    assert.match(none.reading.join(' '), /mammogram you are booking/); assert.match(none.reading.join(' '), /estimate/);
  }
  const nodx = MBC.compareBooking(B({ grandfathered: 'yes' }), [P('A', null, { booked: 50 }), P('B', null, { booked: 400 })]);
  assert.match(nodx.reading.join(' '), /\$350 less at A than at B/);
  assert.doesNotMatch(nodx.reading.join(' '), /cannot show a difference between these places/);
});
test('comparison: the reading agrees with the answer screen about extra screening (2)', () => {
  const tx = st({ state: 'TX', funding: 'insured' });
  assert.match(tx.lines[1].text, /not settled/);
  const c = MBC.compareBooking(B({ state: 'TX', funding: 'insured' }), [P('A', 100), P('B', 300)]);
  const r = c.reading.join(' ');
  assert.match(r, /For a callback or imaging for a symptom, the place should not change what you pay/);
  assert.match(r, /Texas law/); assert.match(r, /extra screening[^.]*can still/i);
  assert.doesNotMatch(r, /your plan should cover/i);
  const co = MBC.compareBooking(B({ funding: 'insured' }), [P('A', 100), P('B', 300)]).reading.join(' ');
  assert.doesNotMatch(co, /extra screening[^.]*can still/i); // Colorado covers supplemental imaging too
  const sym = MBC.compareBooking(B({ funding: 'insured', reason: 'symptom' }), [P('A', 100), P('B', 300)]).reading.join(' ');
  assert.match(sym, /Colorado law/); assert.doesNotMatch(sym, /your plan should cover/i);
});
test('booking: Medicare Advantage is not told about assignment (3)', () => {
  const b = B({ planType: 'medicare', medicareKind: 'advantage' });
  const s = MBC.bookStatus(b), c = MBC.compareBooking(b, [P('A', 100), P('B', 300)]);
  assert.doesNotMatch(s.why + all(c), /assignment/);
  assert.doesNotMatch(s.why + all(c), /screening mammogram is free/i);
  const o = MBC.compareBooking(B({ planType: 'medicare', medicareKind: 'original', medigap: 'no' }), [P('A', null), P('B', null)]);
  assert.match(o.lead.join(' '), /accepts assignment/);
});
test('booking: an HSA exception we have not confirmed is not read as "no exception" (4)', () => {
  for (const reason of ['symptom', 'history']) for (const hdhp of ['yes', 'unsure']) {
    const r = st({ state: 'NY', funding: 'insured', reason, hdhp });
    assert.equal(r.answer, 'cant-tell', reason + hdhp);
    assert.ok(r.find.some((x) => /not confirmed whether this law has an exception for HSA plans/.test(x)), reason + hdhp);
    assert.doesNotMatch(r.find.join(' ') + r.why, /law’s exception|the law has an exception/);
  }
  assert.equal(st({ state: 'NY', funding: 'insured', reason: 'symptom', hdhp: 'no' }).answer, 'free');
  assert.equal(st({ state: 'NY', funding: 'insured', grandfathered: 'yes', hdhp: 'yes' }).answer, 'free'); // callback unchanged
});
test('booking: Minnesota’s law is written for testing after a mammogram (5)', () => {
  assert.equal(MBC.STATES.MN.law.scope, 'followup');
  for (const o of [{ reason: 'symptom' }, { reason: 'history' }, { sex: 'man', reason: undefined }]) {
    const r = st(Object.assign({ state: 'MN', funding: 'insured' }, o));
    assert.equal(r.answer, 'cant-tell', JSON.stringify(o));
    assert.ok(r.find.some((x) => /written for testing a provider finds necessary after a mammogram/.test(x) && /cannot tell/.test(x)), JSON.stringify(o));
  }
  assert.equal(st({ state: 'MN', funding: 'insured', grandfathered: 'yes' }).answer, 'free'); // a callback is after a mammogram
  // The bill path reads Minnesota as before.
  assert.equal(ev({ services: ['symptom'], funding: 'insured', state: 'MN' }).verdict, 'state');
});
test('booking: a job plan in the first year of a state law depends on its plan year (6)', () => {
  const o = { state: 'WI', funding: 'insured', grandfathered: 'yes' };
  assert.equal(st(Object.assign({ appt: '2027-01', planType: 'individual', funding: undefined }, o)).answer, 'free');
  const j = st(Object.assign({ appt: '2027-02' }, o));
  assert.equal(j.answer, 'cant-tell');
  assert.ok(j.find.some((x) => /plan’s year began on or after January 1, 2027/.test(x)));
  assert.equal(st(Object.assign({ appt: '2027-02', planType: 'govjob' }, o)).answer, 'cant-tell');
  assert.equal(st(Object.assign({ appt: '2028-02' }, o)).answer, 'free');
});
test('booking: minor wording fixes (7, 8, 10, 11, 12)', () => {
  const mc = MBC.compareBooking(B({ planType: 'medicare', medicareKind: 'original', medigap: 'no' }), [P('A', null), P('B', null)]);
  assert.match(mc.reading.join(' '), /a separate hospital fee/); assert.doesNotMatch(mc.reading.join(' '), /facility charge/);
  const tx = st({ state: 'TX', funding: 'insured', reason: 'symptom' });
  assert.doesNotMatch(tx.why, /state-regulated/); assert.match(tx.why, /insurance company pays the claims/);
  const fq = MBC.BOOK_QUESTIONS.find((q) => q.id === 'funding'), bill = MBC.QUESTIONS.find((q) => q.id === 'funding');
  assert.match(bill.help, /the place to complain are different/); // bill path unchanged
  for (const planType of ['job', 'govjob']) {
    const h = typeof fq.help === 'function' ? fq.help(B({ planType })) : fq.help;
    assert.doesNotMatch(h, /complain/); assert.match(h, /self-funded/); assert.match(h, /insurance company pays the claims/);
  }
  const tg = MBC.compareBooking(B({ sex: 'tgnb' }), [P('A', 100), P('B', 300)]);
  assert.match(tg.lead.join(' '), /screening mammogram is free at any in-network place if you were assigned female at birth/);
  const tgo = MBC.compareBooking(B({ sex: 'tgnb', who: 'other' }), [P('A', 100), P('B', 300)]);
  assert.match(tgo.lead.join(' '), /if the person having it was assigned female at birth/);
  assert.equal(MBC.compareBooking(B({}), [P('A', 100), P('B', 300)]).always[2], 'If you change places, ask the old one to send your earlier pictures to the new one, so the new place can compare them.');
});
test('booking never says free where the bill path would allow the charge (13)', () => {
  let n = 0, nFree = 0;
  const states = Object.keys(MBC.STATES);
  for (const planType of ['job', 'govjob', 'individual', 'fehb']) for (const state of states)
    for (const sex of ['woman', 'man', 'tgnb']) for (const age of ['u40', '40to74', '75plus']) for (const reason of ['routine', 'history', 'symptom'])
      for (const funding of ['insured', 'self', 'unsure']) for (const grandfathered of ['no', 'yes', 'unsure']) for (const hdhp of ['yes', 'no', 'unsure']) {
        const b = { who: 'me', sex, age, reason, appt: '2027-03', planType, funding, grandfathered, hdhp, state };
        const s = MBC.bookStatus(b);
        if (s.answer === 'free' || s.answer === 'probably-free') {
          nFree++;
          assert.notEqual(MBC.evaluate(MBC.bookAnswers(b, s.visit)).verdict, 'allowed', JSON.stringify(b));
        }
        if (s.answer === 'free' && s.askBooked) assert.equal(s.optional, false, JSON.stringify(b));
        n++;
      }
  assert.ok(n > 100000 && nFree > 1000);
});

test('EOB codes: every code is marked as a procedure code or a diagnosis code', () => {
  const q = MBC.QUESTIONS.find(x => x.id === 'eob');
  const opts = q.options;
  for (const o of opts) if (o.v !== 'none') assert.ok(o.group === 'cpt' || o.group === 'icd', o.v);
  assert.match(q.groups.cpt.title, /procedure codes/);
  assert.match(q.groups.cpt.help, /CPT/);
  assert.match(q.groups.icd.title, /diagnosis codes/);
  assert.match(q.groups.icd.help, /ICD-10/);
  const groups = opts.map(o => o.group || 'none');
  assert.deepEqual(groups.filter((g, i) => g !== groups[i - 1]), ['cpt', 'icd', 'none']);
  for (const v of ['N64.89', 'N64.4', 'N64.52', 'N60', 'Z12.39', 'Z80.3', 'Z15.01', 'Z85.3', '88305'])
    assert.ok(opts.some(o => o.v === v), v);
  for (const o of opts) assert.doesNotMatch(o.d || '', /^Diagnosis code:/);
});
test('EOB: N64.89 on a visit with no symptom is questioned, and matches when there was one', () => {
  const none = ev({ services: ['screening'], eob: ['77067', 'N64.89'] }).eob.join(' ');
  assert.match(none, /N64\.89 tells the plan the imaging was ordered for a breast problem/);
  assert.match(none, /did not tell us there was a symptom/);
  assert.match(none, /corrected claim/);
  assert.match(ev({ services: ['symptom'], eob: ['N64.89'] }).eob.join(' '), /matches what you told us/);
  assert.match(ev({ eob: ['N60'] }).eob.join(' '), /diagnosis code starting N60 tells/);
});
test('EOB: screening, risk, history and pathology codes each say what they tell the plan', () => {
  assert.match(ev({ eob: ['Z12.39'] }).eob.join(' '), /screening code, not a symptom code/);
  assert.match(ev({ eob: ['Z80.3'] }).eob.join(' '), /Z80\.3 says the imaging was done because of a higher risk of breast cancer \(family history\)/);
  assert.match(ev({ eob: ['Z80.3', 'Z15.01'] }).eob.join(' '), /family history and an inherited gene/);
  assert.match(ev({ eob: ['Z85.3'] }).eob.join(' '), /You did not tell us that/);
  assert.match(ev({ eob: ['88305'] }).eob.join(' '), /biopsy or pathology code/);
  assert.doesNotMatch(ev({ eob: ['88305'] }).eob.join(' '), /ticked only diagnosis codes/);
});
test('EOB: a breast-condition code (N60/N64) on a callback is explained, and fits a symptom visit', () => {
  const codes = MBC.CODES.map((c) => c.v);
  assert.ok(codes.includes('N64.89') && codes.includes('N60') && !codes.includes('N6x'), 'N60 and N64 codes are listed one by one');
  assert.ok(MBC.CODES.find((c) => c.v === 'G0279').t.includes('77061'), '77061/77062 are named');
  const cb = ev({ eob: ['77065', 'N64.89', 'N60'] }).eob;
  assert.match(cb.join(' '), /N64\.89 tells the plan/); assert.match(cb.join(' '), /R92\.2/); assert.match(cb.join(' '), /whatever the code/);
  assert.equal(cb.filter((x) => /R92\.2/.test(x)).length, 1, 'the explanation appears once, however many problem codes');
  const sx = ev({ services: ['symptom'], eob: ['77065', 'N64.89'] }).eob.join(' ');
  assert.match(sx, /matches what you told us/); assert.doesNotMatch(sx, /R92\.2/);
});
test('appeal letter: a problem code with no symptom is answered in the letter', () => {
  const a = Object.assign({}, base, { eob: ['77065', 'N64.89'] });
  const body = MBC.buildLetters(a, MBC.evaluate(a), {})[0].body;
  assert.match(body, /The claim carries the diagnosis code N64\.89\. I had no symptom/);
  assert.match(body, /does not depend on which diagnosis code/);
  const s = Object.assign({}, base, { services: ['symptom'], eob: ['77065', 'N64.89'] });
  const ls = MBC.buildLetters(s, MBC.evaluate(s), {});
  assert.ok(ls.every((l) => !/I had no symptom/.test(l.body)));
  assert.doesNotMatch(MBC.buildLetters(base, MBC.evaluate(base), {})[0].body, /The claim carries the diagnosis code/);
});
const appeal = (o, details) => {
  const a = Object.assign({}, base, o);
  const l = MBC.buildLetters(a, MBC.evaluate(a), details || {}).find((x) => x.id === 'appeal');
  return l ? l.body : null;
};
test('appeal letter: the code paragraph speaks of the patient when the writer is someone else', () => {
  const body = appeal({ who: 'other', eob: ['N64.89'] });
  assert.match(body, /N64\.89\. The patient had no symptom; the imaging was not ordered because of one\./);
  assert.doesNotMatch(body, /I had no symptom/);
});
test('appeal letter: one code, several codes and an N60 code all read as sentences', () => {
  [[['N64.89'], 'the diagnosis code N64.89. '], [['N64.4', 'N64.89'], 'the diagnosis codes N64.4 and N64.89. '],
    [['N64.4', 'N64.52', 'N64.89'], 'the diagnosis codes N64.4, N64.52 and N64.89. '], [['N60'], 'a diagnosis code starting N60. '],
    [['N64.89', 'N60'], 'the diagnosis code N64.89 and a code starting N60. '],
    [['N64.4', 'N64.89', 'N60'], 'the diagnosis codes N64.4 and N64.89 and a code starting N60. ']].forEach(([eob, words]) => {
    assert.ok(appeal({ eob: eob }).includes('The claim carries ' + words + 'I had no symptom'), words);
  });
  assert.match(appeal({ eob: ['N64.89'] }), /If that code is the reason/);
  assert.match(appeal({ eob: ['N64.89', 'N60'] }), /If those codes are the reason/);
});
test('appeal letter: a state-law appeal answers the code too, without calling the scan preventive', () => {
  const o = { grandfathered: 'yes', funding: 'insured', eob: ['77065', 'N64.89'] };
  const body = appeal(o);
  assert.match(body, /had no symptom; the imaging was not ordered because of one\. If that code is the reason/);
  assert.doesNotMatch(body, /law does not depend on which diagnosis code/);
  assert.doesNotMatch(body, /Coverage of a preventive service/);
  assert.match(appeal({ eob: ['N64.89'] }), /Coverage of a preventive service does not depend/);
});
test('EOB: the finding points to the appeal letter only when there is one that answers the code', () => {
  const says = /The appeal letter here does both\./;
  const answered = (o) => {
    const found = says.test(ev(o).eob.join(' '));
    assert.equal(found, /The claim carries/.test(appeal(o) || ''), JSON.stringify(o));
    return found;
  };
  assert.equal(answered({ eob: ['N64.89'] }), true);
  assert.equal(answered({ grandfathered: 'yes', funding: 'insured', eob: ['N64.89'] }), true);
  const none = { services: ['history'], eob: ['N64.89'] };
  assert.equal(ev(none).verdict, 'allowed');
  assert.equal(answered(none), false);
  assert.doesNotMatch(ev(none).eob.join(' '), /say in the appeal|Two things to do/);
  assert.match(ev(none).eob.join(' '), /Ask the imaging center what the screening report called the finding/);
});
test('EOB: two risk codes are "codes"', () => {
  assert.match(ev({ eob: ['Z80.3', 'Z15.01'] }).eob.join(' '), /The diagnosis codes Z80\.3 and Z15\.01 say/);
  assert.match(ev({ eob: ['Z80.3'] }).eob.join(' '), /The diagnosis code Z80\.3 says/);
});
test('steps: receipt, written confirmation, the deadline, deemed exhaustion, several billers, collections', () => {
  const s = ev({}).steps.join('\n');
  assert.match(s, /gives you a receipt/);
  assert.match(s, /confirmed in writing that it received the appeal/);
  assert.match(s, /2560\.503-1\(l\)/);
  assert.match(s, /do not file a “new” appeal/);
  assert.match(s, /two or three bills/);
  assert.match(s, /supervisor’s review/);
  assert.match(s, /1692g/);
  // an individual plan is not ERISA: the exhaustion cite is the ACA rule
  assert.match(ev({ planType: 'individual' }).steps.join('\n'), /147\.136/);
  assert.doesNotMatch(ev({ planType: 'individual' }).steps.join('\n'), /2560\.503-1\(l\)/);
  // a bill the plan was allowed to charge gets none of this
  assert.doesNotMatch(ev({ date: '2025-11-03' }).steps.join('\n'), /receipt|1692g/);
});
test('notes: ask for the plan booklet (job plans), and keep a log', () => {
  const n = ev({}).notes.map((x) => x.text).join('\n');
  assert.match(n, /Summary Plan Description/); assert.match(n, /30 days/); assert.match(n, /may not stay there/); assert.doesNotMatch(n, /90 days|\$0 estimate/);
  assert.ok(ev({}).notes.some((x) => (x.cites || []).some((c) => /1024/.test(c.t))));
  assert.doesNotMatch(ev({ planType: 'individual' }).notes.map((x) => x.text).join('\n'), /Summary Plan Description/);
  assert.doesNotMatch(ev({ date: '2025-11-03' }).notes.map((x) => x.text).join('\n'), /Summary Plan Description|keep everything/i);
});
test('letters: plan-terms quote, receipt request, coding policy and its versions, exhaustion, several billers', () => {
  const r = ev({});
  const fields = MBC.detailFields(base).map((f) => f.id);
  assert.ok(fields.includes('planPage'));
  const L = MBC.buildLetters(base, r, { planPage: 'page 12: preventive care is paid in full' });
  assert.match(L[0].body, /It says: “page 12: preventive care is paid in full”/);
  assert.match(L[0].body, /plan’s terms govern over any coding table/);
  assert.match(L[0].body, /confirm in writing within ten business days/);
  assert.match(L[0].body, /coding policy and code list applied to this claim, and any later version/);
  assert.match(L[0].body, /2560\.503-1\(l\)/);
  assert.match(L[0].intro, /receipt/);
  assert.match(L[1].intro, /radiologist usually bill separately/);
  assert.match(L[2].intro, /supervisor’s review/);
  assert.match(L[2].body, /proof of sending it/); assert.match(L[2].body, /2560\.503-1\(l\)/);
  // no quote given: no quote paragraph, and no stray brackets for it
  const none = MBC.buildLetters(base, r, {})[0].body;
  assert.doesNotMatch(none, /The plan’s own document covers/); assert.doesNotMatch(none, /\[planPage\]/);
  // individual plan: the ACA exhaustion rule, not ERISA’s
  const ia = Object.assign({}, base, { planType: 'individual' });
  const il = MBC.buildLetters(ia, MBC.evaluate(ia), {});
  assert.match(il[0].body, /147\.136\(b\)/); assert.doesNotMatch(il[0].body, /2560\.503-1\(l\)/);
});

test('letters: the plan-booklet quote is a long field, and line breaks in it become spaces', () => {
  const f = MBC.detailFields(base).find((x) => x.id === 'planPage');
  assert.equal(f.long, true);
  assert.equal(MBC.detailFields(base).filter((x) => x.long).length, 1);
  const body = MBC.buildLetters(base, MBC.evaluate(base), { planPage: 'Page 12:\n  preventive care is\npaid in full  ' })[0].body;
  assert.match(body, /It says: “Page 12: preventive care is paid in full”/);
});

test('Nebraska: the dense-tissue MRI is not described as free', () => {
  const ne = MBC.STATES.NE;
  assert.equal(ne.law, null);
  assert.match(ne.info, /dense breast tissue, the plan may still apply a deductible or copay/);
  assert.match(ne.info, /44-785/);
  assert.equal(ne.infoUrl, 'https://nebraskalegislature.gov/laws/statutes.php?statute=44-785');
});

test('public files carry no personal story or case details', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.join(__dirname, '..');
  for (const f of ['README.md', 'index.html', 'logic.js', 'app.js', 'policies.js']) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    assert.doesNotMatch(t, /Who made this|who made it|hundred hours|page 37|\$0 estimate|I live in/i, f);
  }
});

test('booking path wording: no unclear “it”, no “and … or”, and “for you” when the reason is age', () => {
  const b = { who: 'me', sex: 'woman', age: '40to74', reason: 'symptom', date: '2026-12-28', planType: 'job',
    funding: 'unsure', grandfathered: 'no', hdhp: 'unsure', state: 'NY', network: 'in' };
  const why = (o) => MBC.bookStatus(Object.assign({}, b, o)).why;
  const ny = why({});
  assert.match(ny, /But that law helps you only if an insurance company pays the claims and the law does not let your plan charge/);
  const mn = why({ state: 'MN' });
  assert.match(mn, /only if all of these are true: an insurance company pays the claims; your plan does not charge the deductible under the law’s exception for HSA-type high-deductible plans; and the law reaches this imaging\./);
  for (const t of [ny, mn]) {
    assert.doesNotMatch(t, /But it helps you only if/);
    assert.doesNotMatch(t, /only if[^.]*, or /);
    assert.doesNotMatch(t, /only if[^.]* and it /);
  }
  const young = why({ age: 'u40', reason: 'routine', funding: 'insured', hdhp: 'no', state: 'CO' });
  assert.match(young, /Federal law does not make it free for you, so/);
  const gf = why({ reason: 'routine', grandfathered: 'yes', funding: 'insured', hdhp: 'no', state: 'CO' });
  if (/separate question/.test(gf)) assert.match(gf, /does not make it free for your plan/);
});

test('state rows: parity laws, Maryland’s HSA rule and callback-only notes are fields, not wording', () => {
  const S = MBC.STATES, withLaw = Object.keys(S).filter((k) => S[k].law);
  const having = (f) => withLaw.filter((k) => S[k].law[f] === true).sort();
  assert.deepEqual(having('parity'), ['DE', 'GA', 'IA', 'LA', 'MA', 'TX']);
  assert.deepEqual(having('hsaAlways'), ['MD']);
  assert.deepEqual(having('noteCallbackOnly'), ['DE', 'GA', 'IA', 'ID', 'LA', 'MA', 'NY', 'PA', 'TX']);
  withLaw.forEach((k) => ['parity', 'hsaAlways', 'noteCallbackOnly'].forEach((f) => {
    assert.ok(S[k].law[f] === undefined || S[k].law[f] === true, k + ' ' + f);
  }));
  // The rules no longer read the note's wording: blanking a note must not change the answer.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'logic.js'), 'utf8');
  assert.doesNotMatch(src, /\.test\(law\.note/);
  const b = { state: 'TX', funding: 'insured', grandfathered: 'yes', reason: 'symptom' };
  const before = st(b).answer, keep = S.TX.law.note;
  S.TX.law.note = '';
  try { assert.equal(st(b).answer, before); assert.match(st(b).why, /no less favorably/); } finally { S.TX.law.note = keep; }
});

const policies = () => require('../policies.js');
const insurerCodes = (id) => policies().insurers.find((i) => i.id === id).groups.reduce((all, g) => all.concat(g.codes), []);

test('policies: every list has a policy name, number, effective date, link and read date', () => {
  assert.ok(policies().insurers.length);
  for (const i of policies().insurers) {
    for (const k of ['id', 'name', 'policy', 'number', 'effective', 'url', 'read']) assert.ok(i[k], i.id + ' ' + k);
    assert.equal(typeof i.firstPosition, 'boolean', i.id);
    assert.match(i.url, /^https:\/\//, i.id);
    assert.match(i.effective, /^\d{4}-\d{2}-\d{2}$/, i.id);
    assert.match(i.read, /^\d{4}-\d{2}-\d{2}$/, i.id);
    assert.ok(i.groups.length, i.id);
    for (const g of i.groups) assert.ok(g.label && g.codes.length, i.id);
    const codes = insurerCodes(i.id);
    for (const c of codes) assert.match(c, /^[A-Z][A-Z0-9]{2}(\.[A-Z0-9]{1,4})?$/, i.id);
    assert.equal(new Set(codes).size, codes.length, i.id + ' repeats a code');
  }
});

test('policies: code counts', () => {
  const uhc = insurerCodes('uhc'), cigna = insurerCodes('cigna');
  assert.equal(uhc.length, 44);
  assert.equal(cigna.length, 63);
  assert.ok(!uhc.includes('N64.89'));
  assert.ok(!uhc.some((c) => c.startsWith('N63')));
  assert.ok(cigna.includes('N64.89'));
});

test('policyFor: a list is shown for six months after it was read, then not', () => {
  const POLICIES = policies();
  const uhc = POLICIES.insurers.find((i) => i.id === 'uhc');
  assert.equal(MBC.policyFor('uhc', POLICIES, '2027-06-24'), uhc);
  assert.equal(MBC.policyFor('uhc', POLICIES, '2027-06-25'), null);
  assert.equal(MBC.policyFor('aetna', POLICIES, '2026-12-24'), null);
});

/* ---------------- Callback slip ---------------- */
const ck = { who: 'me', sex: 'woman', age: '40to74', symptom: 'no', told: 'finding', screenDate: '2026-12-10',
  planType: 'job', funding: 'self', grandfathered: 'no', hdhp: 'no', state: 'CO', insurer: 'uhc' };
const C = (o) => Object.assign({}, ck, o);
const cr = (o, today) => MBC.callbackResult(C(o), policies(), today || '2026-12-24');
const BLANK = '____________';
const SYMPTOM_NOTE = 'With a symptom, the visit is usually billed as diagnostic care rather than as part of the screening, so there is no slip to print. What your plan may charge is above.';
const MAN_NOTE = 'There is no slip for this case. The federal rule the slip relies on is written for women.';
const PLAN_NOTE = 'There is no slip for this kind of coverage. The slip is written for job plans, plans you buy yourself and federal-employee plans that follow the federal screening rule.';
/* Every string anywhere inside a value. */
const strings = (v) => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.keys(v).reduce((all, k) => all.concat(strings(v[k])), []) : [];

test('callback questions: order, reuse of booking questions, wording', () => {
  assert.deepEqual(MBC.CALLBACK_QUESTIONS.map((q) => q.id), ['who', 'sex', 'age', 'symptom', 'told', 'screenDate',
    'planType', 'medicareKind', 'medigap', 'funding', 'grandfathered', 'hdhp', 'state', 'insurer']);
  const q = (id) => MBC.CALLBACK_QUESTIONS.find((x) => x.id === id);
  for (const id of ['who', 'sex', 'planType', 'medicareKind', 'medigap', 'funding', 'grandfathered', 'hdhp', 'state'])
    assert.equal(q(id), MBC.BOOK_QUESTIONS.find((x) => x.id === id), id);
  assert.equal(q('symptom').type, 'single');
  assert.deepEqual(q('symptom').options, [{ v: 'yes', t: 'Yes' }, { v: 'no', t: 'No' }, { v: 'unsure', t: 'Not sure' }]);
  assert.equal(q('symptom').title({ who: 'me' }), 'Do you have any breast symptom, such as a lump, pain or nipple discharge?');
  assert.match(q('symptom').title({ who: 'other' }), /^Does the person have any breast symptom/);
  assert.deepEqual(q('told').options({ who: 'me' }), [
    { v: 'finding', t: 'They saw something on the mammogram and want more pictures' },
    { v: 'dense', t: 'The mammogram was normal, but I have dense breasts and more screening was suggested' },
    { v: 'unsure', t: 'Not sure' }]);
  assert.equal(q('told').options({ who: 'other' })[1].t, 'The mammogram was normal, but the person has dense breasts and more screening was suggested');
  assert.deepEqual(q('told').options({ who: 'other' }).map((o) => o.v), ['finding', 'dense', 'unsure']);
  const bookAge = MBC.BOOK_QUESTIONS.find((x) => x.id === 'age');
  assert.equal(q('age').title({ who: 'me' }), 'How old were you on the day of the screening mammogram?');
  assert.equal(q('age').title({ who: 'other' }), 'How old was the person on the day of the screening mammogram?');
  assert.equal(q('age').options, bookAge.options);
  assert.equal(bookAge.title({ who: 'me' }), 'How old will you be on the day of the mammogram?');
  assert.equal(q('screenDate').type, 'date');
  assert.equal(q('screenDate').optional, true);
  assert.equal(q('screenDate').title, 'When was the screening mammogram?');
  assert.equal(q('screenDate').help, 'Leave blank if you don’t remember.');
  assert.equal(q('insurer').options, MBC.CALLBACK_INSURERS);
  assert.equal(q('insurer').title({ who: 'me' }), 'Which company’s name is on your insurance card?');
  assert.equal(q('insurer').title({ who: 'other' }), 'Which company’s name is on the insurance card?');
});

test('callback questions: what each plan type shows', () => {
  const ids = (c) => MBC.callbackVisible(c).map((q) => q.id);
  for (const planType of ['job', 'govjob', 'individual', 'fehb']) assert.ok(ids(C({ planType })).includes('insurer'), planType);
  for (const planType of ['medicare', 'medicaid', 'military', 'other']) assert.ok(!ids(C({ planType })).includes('insurer'), planType);
  assert.ok(ids(C({})).includes('funding'));
  assert.ok(!ids(C({ planType: 'individual' })).includes('funding'));
  assert.ok(ids(C({ planType: 'medicare' })).includes('medicareKind'));
  assert.ok(ids(C({ planType: 'medicare', medicareKind: 'original' })).includes('medigap'));
  assert.ok(!ids(C({ planType: 'fehb' })).includes('state'));
});

test('callback kind: symptom first, then no-slip plans and men, then dense, else finding', () => {
  assert.equal(cr({}).kind, 'finding');
  assert.equal(cr({ told: 'unsure' }).kind, 'finding');
  assert.equal(cr({ told: 'dense' }).kind, 'dense');
  assert.equal(cr({ symptom: 'yes', sex: 'man', planType: 'medicare' }).kind, 'symptom');
  for (const o of [{ sex: 'man' }, { planType: 'medicare', medicareKind: 'original' }, { planType: 'medicaid' }, { planType: 'military' }, { planType: 'other' }]) {
    const r = cr(Object.assign({ told: 'dense' }, o));
    assert.equal(r.kind, 'none', JSON.stringify(o));
    assert.equal(r.slip, null);
    assert.deepEqual([r.say, r.after], [[], []]);
    assert.ok(r.status.headline && r.status.why);
  }
});

test('callback: a man, or coverage with no slip, is told why there is none', () => {
  for (const symptom of ['no', 'unsure', 'yes']) for (const told of ['finding', 'dense', 'unsure']) {
    assert.deepEqual(cr({ sex: 'man', symptom, told }).notes, [MAN_NOTE]);
    for (const o of [{ planType: 'medicare', medicareKind: 'original', medigap: 'no' }, { planType: 'medicaid' }, { planType: 'military' }, { planType: 'other' }])
      assert.deepEqual(cr(Object.assign({ symptom, told }, o)).notes, [PLAN_NOTE], o.planType);
  }
  /* The plans the note names are the plans that get a slip. */
  assert.deepEqual(MBC.BOOK_QUESTIONS.find((q) => q.id === 'planType').options.map((o) => o.v).filter((planType) => cr({ planType }).slip),
    ['job', 'govjob', 'individual', 'fehb']);
});

test('callback: a symptom, or not sure, never gets a slip that says there is none', () => {
  const yes = cr({ symptom: 'yes' });
  assert.equal(yes.kind, 'symptom'); assert.equal(yes.slip, null); assert.deepEqual(yes.notes, [SYMPTOM_NOTE]);
  assert.equal(yes.status.visit, 'symptom');
  for (const told of ['finding', 'dense']) {
    const u = cr({ symptom: 'unsure', told });
    assert.equal(u.slip, null);
    assert.deepEqual(u.notes, ['The answer above assumes you have no breast symptom. If you have one, the visit is diagnostic care, your plan may charge for it, and the slip does not apply. If you have none, press Back until you reach that question and answer No to get the slip.']);
    assert.deepEqual([u.say, u.after], [[], []]);
  }
  assert.equal(cr({ symptom: undefined }).slip, null);
  for (const r of [yes, cr({ symptom: 'unsure' })]) assert.doesNotMatch(strings([r.say, r.slip, r.after]).join(' '), /no (breast )?symptoms/i);
});

test('callback status is the booking answer for the matching visit', () => {
  const book = (o) => MBC.bookStatus(Object.assign(C(o), { reason: 'routine', appt: '2027-02', calledBack: true }));
  assert.deepEqual(cr({}, '2027-02-15').status, book({}));
  assert.equal(cr({}).status.answer, 'free');
  assert.deepEqual(cr({ sex: 'tgnb' }, '2027-02-15').status, book({ sex: 'tgnb' }));
  assert.ok(cr({ sex: 'tgnb' }).slip);
  assert.deepEqual(cr({ symptom: 'yes' }, '2027-02-15').status,
    MBC.bookStatus(C({ reason: 'symptom', appt: '2027-02', calledBack: true })));
});

test('callback status, dense: the supplemental line of the booking path', () => {
  const line = (o) => MBC.bookStatus(Object.assign(C(o), { reason: 'routine', appt: '2026-12' })).lines.find((l) => l.svc === 'supplemental');
  for (const o of [{ funding: 'self' }, { funding: 'insured' }]) {
    const s = cr(Object.assign({ told: 'dense' }, o)).status;
    assert.deepEqual(s.cites, line(o).cites); assert.equal(s.visit, 'supplemental');
  }
  assert.equal(cr({ told: 'dense', funding: 'self' }).status.why, line({ funding: 'self' }).text);
  /* Where state law covers it, the line stands alone here, so its opening and its “too” go. */
  assert.equal(line({ funding: 'insured' }).text, 'Extra screening for dense breasts or higher risk: Colorado law covers this too (' + MBC.STATES.CO.law.cite + '), so it should cost you nothing at any in-network place, as long as it meets the law’s conditions.');
  assert.equal(cr({ told: 'dense', funding: 'insured' }).status.why, 'Colorado law covers this (' + MBC.STATES.CO.law.cite + '), so it should cost you nothing at any in-network place, as long as it meets the law’s conditions.');
  const yes = cr({ told: 'dense', funding: 'insured' }).status;
  assert.equal(yes.answer, 'free'); assert.equal(yes.basis, 'state');
  assert.match(yes.headline, /extra screening should cost you nothing .* if it meets your state law’s conditions/);
  assert.equal(cr({ told: 'dense' }).status.answer, 'matters');
  const unsure = cr({ told: 'dense', funding: 'unsure' }).status;
  assert.equal(unsure.answer, 'cant-tell'); assert.equal(unsure.headline, 'We can’t tell yet.'); assert.ok(unsure.find.length);
});

test('callback slip, finding: fixed wording', () => {
  const s = cr({}).slip;
  assert.equal(s.heading, 'For scheduling and billing staff');
  assert.equal(s.statement, 'I was called back after a screening mammogram on December 10, 2026. I have no breast symptoms.');
  assert.equal(s.law.length, 2);
  assert.equal(s.law[0], 'Since plan years that began in 2026, federal law requires most health plans to pay in full for the imaging and pathology needed to complete a screening mammogram, with no deductible, copay or coinsurance (HRSA Women’s Preventive Services Guidelines, updated December 2024; 45 CFR § 147.130(a)(1)(iv)).');
  assert.match(s.law[1], /^The guideline says: “Women may require additional imaging .* screening process for malignancies\.”$/);
  assert.deepEqual(s.requests, [
    'Please ask the ordering provider to note on the order that this imaging is to complete the screening mammogram.',
    'Please check that the diagnosis code on the claim describes what the imaging found. I have no symptom, so no symptom code should be needed.',
    'Please tell me which diagnosis code will be on the claim.']);
  assert.equal(s.closing, 'You choose the code that fits the record. I am asking only that you check it before the claim goes out.');
  assert.equal(s.who, 'Name ____________________   Date of birth ____________');
  assert.equal(s.footer, 'From Mammogram Bill Check (mammogram-bill-check.github.io). This is general information, not legal or coding advice.');
  assert.deepEqual(cr({}).say, [
    'This is a callback from my screening mammogram on December 10, 2026. I have no symptoms.',
    'Which diagnosis code will be on the claim? My plan pays this in full only with certain codes.']);
  const after = cr({}).after;
  assert.equal(after.length, 3);
  assert.match(after[0], /Explanation of Benefits.*diagnosis code/);
  assert.match(after[1], /billing office.*corrected claim/);
  assert.match(after[2], /“I got a bill”/);
});

const CO_LINE = 'Colorado law also limits what a plan may charge for this imaging (Colo. Rev. Stat. § 10-16-104(18)(b.5)).';
const CO_ALONE = CO_LINE.replace('law also limits', 'law limits');

test('callback slip: a short state law line only where state law stops the charge', () => {
  const law = cr({ funding: 'insured' }).slip.law;
  assert.equal(law.length, 3); assert.equal(law[2], CO_LINE);
  assert.equal(cr({ funding: 'self' }).slip.law.length, 2);
  assert.equal(cr({ funding: 'unsure' }).slip.law.length, 2);
});

test('callback slip, dense', () => {
  const r = cr({ told: 'dense', funding: 'insured' }), s = r.slip;
  assert.equal(s.statement, 'My screening mammogram on December 10, 2026 was normal. I have dense breast tissue and more screening was recommended. I have no breast symptoms.');
  assert.equal(s.law.length, 3);
  assert.equal(s.law[0], 'Federal law is not settled on extra screening done only because of dense breast tissue.');
  assert.equal(s.law[1], CO_DENSE);
  assert.equal(s.law[2], 'UnitedHealthcare’s own policy lists breast-density codes among those it pays as part of a screening.');
  assert.equal(s.requests[0], 'Please ask the ordering provider to note on the order that this imaging is supplemental screening for dense breast tissue.');
  assert.equal(s.requests.length, 3);
  assert.equal(cr({ told: 'dense' }).slip.law.length, 2);
  assert.deepEqual(cr({ told: 'dense', insurer: 'aetna' }).slip.law, [s.law[0]]);
  assert.deepEqual(cr({ told: 'dense' }, '2027-06-25').slip.law, [s.law[0]]);
  assert.deepEqual(r.say, [
    'This is extra screening for dense breast tissue. My screening mammogram on December 10, 2026 was normal. I have no symptoms.',
    'Which diagnosis code will be on the claim? Please check it before the claim goes out.']);
});

test('callback slip: federal law lines only where the federal rule reaches the patient', () => {
  const none = Object.keys(MBC.STATES).find((k) => !MBC.STATES[k].law);
  for (const o of [{ grandfathered: 'yes' }, { age: 'u40' }])
    for (const told of ['finding', 'dense']) {
      const bare = cr(Object.assign({ told, state: none, funding: 'insured' }, o)).slip;
      assert.ok(bare && bare.list, JSON.stringify(o));
      assert.equal(bare.law.filter((t) => !/code/.test(t)).length, 0, JSON.stringify(bare.law));
      assert.doesNotMatch(strings(bare).join(' '), /federal law/i);
    }
  assert.equal(cr({ grandfathered: 'yes', state: none, funding: 'insured' }).slip.law.length, 0);
  assert.deepEqual(cr({ grandfathered: 'yes', funding: 'insured' }).slip.law, [CO_ALONE]);
  assert.deepEqual(cr({ grandfathered: 'yes', funding: 'insured', told: 'dense' }).slip.law,
    [CO_DENSE, 'UnitedHealthcare’s own policy lists breast-density codes among those it pays as part of a screening. Please check whether that policy applies to my plan.']);
  for (const o of [{}, { grandfathered: 'unsure' }, { age: '75plus' }, { planType: 'fehb' }]) {
    assert.match(cr(o).slip.law[0], /federal law requires most health plans/, JSON.stringify(o));
    assert.match(cr(Object.assign({ told: 'dense' }, o)).slip.law[0], /^Federal law is not settled/, JSON.stringify(o));
  }
});

test('callback slip for someone else: no first person', () => {
  for (const told of ['finding', 'dense']) {
    const r = cr({ who: 'other', told, funding: 'self' });
    const s = r.slip;
    const spoken = [s.statement, s.closing].concat(s.requests, r.say);
    for (const t of spoken) assert.doesNotMatch(t, /\b(I|I’m|me|my|My|we|us)\b/, t);
    assert.match(s.statement, /The patient has no breast symptoms\.$/);
    assert.equal(s.requests[2], 'Please tell the patient which diagnosis code will be on the claim.');
    assert.equal(s.closing, 'You choose the code that fits the record. The patient is asking only that you check it before the claim goes out.');
  }
  assert.match(cr({ who: 'other' }).slip.statement, /^The patient was called back after a screening mammogram on December 10, 2026\./);
  assert.match(cr({ who: 'other', told: 'dense' }).slip.statement, /^The patient’s screening mammogram on December 10, 2026 was normal\. The patient has dense breast tissue/);
});

test('callback: a blank or broken screening date prints a fill-in line', () => {
  for (const screenDate of [undefined, '', 'soon'])
    for (const told of ['finding', 'dense'])
      for (const who of ['me', 'other']) {
        const r = cr({ screenDate, told, who });
        assert.ok(r.slip.statement.includes('on ' + BLANK), r.slip.statement);
        assert.ok(r.say[0].includes('on ' + BLANK), r.say[0]);
        assert.doesNotMatch(strings(r).join(' '), /undefined|Invalid|NaN/);
      }
});

test('callback slip: the insurer’s list, or why there is none', () => {
  const uhc = cr({}).slip;
  assert.equal(uhc.noList, null);
  assert.equal(uhc.list.intro, 'UnitedHealthcare pays these services as part of a screening when the claim carries one of these diagnosis codes (Preventive Care Services, MP.016.60, effective October 1, 2026; read December 24, 2026).');
  assert.equal(uhc.list.groups.length, 6);
  assert.deepEqual(uhc.list.groups, policies().insurers[0].groups);
  assert.equal(uhc.list.source.u, policies().insurers[0].url);
  assert.equal(uhc.list.source.t, 'UnitedHealthcare, Preventive Care Services (MP.016.60)');
  assert.equal(uhc.list.read, 'December 24, 2026');
  assert.match(cr({ insurer: 'cigna' }).slip.list.intro, /A004.* This policy asks for the listed code to be first on the claim\.$/);
  const none = (o, today) => { const s = cr(o, today).slip; assert.equal(s.list, null); return s.noList; };
  assert.equal(none({ insurer: 'aetna' }), 'Mammogram Bill Check did not find a published Aetna code list. Aetna tells providers these claims “should be submitted with a preventive diagnosis code” (OfficeLink Updates, December 2025). Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({ insurer: 'anthem' }), 'Mammogram Bill Check did not find a published code list for Anthem. Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({ insurer: 'kaiser' }), 'Mammogram Bill Check did not find a published code list for Kaiser Permanente. Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({}, '2027-06-25'), 'We read UnitedHealthcare’s code list on December 24, 2026, and it may have changed since. Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({ insurer: 'cigna' }, '2027-06-25'), 'We read Cigna’s code list on December 24, 2026, and it may have changed since. Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({ insurer: 'other' }), 'Please check with the plan which diagnosis codes it pays as part of a screening.');
  assert.equal(none({ insurer: undefined }), 'Please check with the plan which diagnosis codes it pays as part of a screening.');
});

test('callback slip: every slip without a list asks the staff to check with the plan', () => {
  let n = 0;
  for (const insurer of MBC.CALLBACK_INSURERS.map((i) => i.v).concat(undefined)) for (const today of ['2026-12-24', '2027-06-25'])
    for (const told of ['finding', 'dense']) for (const who of ['me', 'other']) {
      const s = cr({ insurer, told, who }, today).slip;
      if (s.list) { assert.equal(s.noList, null); continue; }
      assert.ok(s.noList.includes('Please check with the plan which diagnosis codes it pays as part of a screening.'), insurer + ' ' + today);
      n++;
    }
  assert.equal(n, 48);
});

test('callback: no slip anywhere tells the provider which code to use', () => {
  const states = Object.keys(MBC.STATES);
  let slips = 0;
  for (const state of states) for (const insurer of MBC.CALLBACK_INSURERS.map((i) => i.v))
    for (const told of ['finding', 'dense']) for (const who of ['me', 'other']) for (const planType of ['job', 'individual', 'fehb']) {
      const r = cr({ state, insurer, told, who, planType, funding: 'insured' });
      if (r.slip) slips++;
      for (const t of strings([r.say, r.slip, r.after]))
        assert.doesNotMatch(t, /use code|bill it as|code it as|should be coded/i, state + ' ' + insurer);
    }
  assert.ok(slips > 3000);
});

test('callback result depends only on its arguments', () => {
  const c = Object.freeze(C({}));
  assert.deepEqual(MBC.callbackResult(c, policies(), '2026-12-24'), MBC.callbackResult(c, policies(), '2026-12-24'));
  assert.equal(MBC.callbackResult(c, policies(), '2027-06-25').slip.list, null);
});

const NEUTRAL_SAY = 'Which diagnosis code will be on the claim? Please check it before the claim goes out.';
const CODES_SAY = 'My plan pays this in full only with certain codes.';

test('callback say: “pays this in full” only for a free answer and a list we can show', () => {
  assert.match(cr({}).say[1], new RegExp(CODES_SAY));
  assert.equal(cr({ age: '75plus' }).status.answer, 'probably-free');
  assert.match(cr({ age: '75plus' }).say[1], new RegExp(CODES_SAY));
  const young = cr({ age: 'u40' });
  assert.equal(young.status.answer, 'matters');
  assert.equal(young.say[1], NEUTRAL_SAY);
  for (const o of [{ insurer: 'aetna' }, { insurer: 'other' }, { insurer: 'anthem' }, { age: 'u40', who: 'other' }])
    assert.equal(cr(o).say[1], NEUTRAL_SAY, JSON.stringify(o));
  assert.equal(cr({}, '2027-06-25').say[1], NEUTRAL_SAY);
});

test('callback status never talks about a mammogram being booked', () => {
  let n = 0;
  for (const planType of ['job', 'govjob', 'individual', 'fehb', 'medicare', 'medicaid', 'military', 'other'])
    for (const age of ['u40', '40to74', '75plus']) for (const grandfathered of ['no', 'yes', 'unsure'])
      for (const state of ['CO', 'TX', 'WI']) for (const sex of ['woman', 'man', 'tgnb']) for (const symptom of ['no', 'yes', 'unsure'])
        for (const told of ['finding', 'dense']) {
          const s = cr({ planType, age, grandfathered, state, sex, symptom, told, funding: 'insured', medicareKind: 'original', medigap: 'no' }).status;
          assert.doesNotMatch(s.why, /you are booking/, planType + age + grandfathered);
          assert.equal(s.askBooked, false, planType + age + grandfathered);
          n++;
        }
  assert.ok(n > 3000);
  /* The booking path keeps its question. */
  const b = st({ grandfathered: 'yes' });
  assert.equal(b.askBooked, true); assert.match(b.why, /you are booking/);
});

test('callback list intro: no promise of payment where the federal rule does not reach', () => {
  const uhc = 'UnitedHealthcare’s preventive care policy lists these diagnosis codes for services it pays as part of a screening (Preventive Care Services, MP.016.60, effective October 1, 2026; read December 24, 2026). Please check whether that policy applies to my plan.';
  for (const o of [{ age: 'u40' }, { grandfathered: 'yes' }])
    for (const told of ['finding', 'dense']) assert.equal(cr(Object.assign({ told }, o)).slip.list.intro, uhc);
  /* Dense: never “pays these services”, even where the federal rule reaches. */
  const plain = uhc.replace(' Please check whether that policy applies to my plan.', '');
  for (const o of [{}, { who: 'other' }, { age: '75plus' }]) assert.equal(cr(Object.assign({ told: 'dense' }, o)).slip.list.intro, plain);
  assert.match(cr({ told: 'dense', insurer: 'cigna' }).slip.list.intro, /^Cigna’s preventive care policy lists these .* read December 24, 2026\)\. This policy asks for the listed code to be first on the claim\.$/);
  assert.equal(cr({ age: 'u40', who: 'other' }).slip.list.intro, uhc.replace('to my plan', 'to the patient’s plan'));
  assert.match(cr({ age: 'u40', insurer: 'cigna' }).slip.list.intro, /^Cigna’s preventive care policy lists .* applies to my plan\. This policy asks for the listed code to be first on the claim\.$/);
  assert.match(cr({}).slip.list.intro, /^UnitedHealthcare pays these services/);
});

test('callback: “Not sure” what was said keeps the finding slip and says what it assumes', () => {
  const note = 'This assumes they saw something on the mammogram. If the mammogram was normal and only dense breasts were mentioned, press Back until you reach that question and change your answer.';
  const r = cr({ told: 'unsure' });
  assert.equal(r.kind, 'finding'); assert.ok(r.slip); assert.deepEqual(r.notes, [note]);
  assert.deepEqual(cr({}).notes, []);
  assert.deepEqual(cr({ told: 'unsure', symptom: 'yes' }).notes, [SYMPTOM_NOTE]);
  assert.equal(cr({ told: 'unsure', symptom: 'unsure' }).notes.length, 1);
  assert.deepEqual(cr({ told: 'unsure', sex: 'man' }).notes, [MAN_NOTE]);
});

test('callback: only a real date, not after today, is printed', () => {
  for (const screenDate of ['2026-13-45', '2026-02-30', '2026-12-25', '2027-01-04']) {
    const r = cr({ screenDate });
    assert.ok(r.slip.statement.includes('on ' + BLANK), screenDate + ' ' + r.slip.statement);
    assert.ok(r.say[0].includes('on ' + BLANK), screenDate);
  }
  assert.match(cr({ screenDate: '2026-12-24' }).slip.statement, /December 24, 2026/);
  assert.match(cr({ screenDate: '2024-02-29' }).slip.statement, /February 29, 2024/);
});

test('callback: a state law line drops “also” when it stands alone, and an unread law is flagged', () => {
  assert.equal(cr({ grandfathered: 'yes', funding: 'insured' }).slip.law[0],
    'Colorado law limits what a plan may charge for this imaging (' + MBC.STATES.CO.law.cite + ').');
  const unread = Object.keys(MBC.STATES).find((k) => {
    const l = MBC.STATES[k].law;
    return l && l.confidence !== 'read' && cr({ state: k, funding: 'insured' }).slip.law.length === 3;
  });
  assert.ok(unread);
  const note = 'We have not read ' + MBC.STATES[unread].name + '’s law in full. Read it before you rely on it.';
  assert.deepEqual(cr({ state: unread, funding: 'insured' }).notes, [note]);
  assert.deepEqual(cr({ state: unread, funding: 'self' }).notes, []);
  assert.equal(MBC.STATES.CO.law.confidence, 'read');
  assert.deepEqual(cr({ funding: 'insured' }).notes, []);
});

test('callback say: no “pays this in full” where the federal rule does not reach, even if state law does', () => {
  for (const o of [{ age: 'u40' }, { grandfathered: 'yes' }]) {
    const r = cr(Object.assign({ funding: 'insured', state: 'CO' }, o));
    assert.equal(r.status.answer, 'free', JSON.stringify(o));
    assert.ok(r.slip.list);
    assert.equal(r.say[1], NEUTRAL_SAY, JSON.stringify(o));
  }
});

test('callback slip, dense: the insurer’s own-policy line asks for a check where the federal rule does not reach', () => {
  const own = 'UnitedHealthcare’s own policy lists breast-density codes among those it pays as part of a screening.';
  const line = (o) => cr(Object.assign({ told: 'dense' }, o)).slip.law.find((t) => t.startsWith(own));
  for (const o of [{ age: 'u40' }, { grandfathered: 'yes', funding: 'insured' }]) {
    assert.equal(line(o), own + ' Please check whether that policy applies to my plan.');
    assert.equal(line(Object.assign({ who: 'other' }, o)), own + ' Please check whether that policy applies to the patient’s plan.');
  }
  assert.equal(line({}), own);
});

/* ---------------- Dense tissue, state by state ---------------- */
const CO_DENSE = 'Colorado law limits what a plan may charge for extra screening for dense breast tissue: “Based on personal or family medical history or additional factors that increase the individual\'s risk of breast cancer, including heterogeneously or extremely dense breasts” (' + MBC.STATES.CO.law.cite + '). The exam must be medically necessary.';
const DENSE = { yes: ['AL', 'AR', 'AZ', 'CO', 'OK', 'VT'], partly: ['CT', 'DE', 'GA', 'ID', 'MA', 'PA'],
  risk: ['AK', 'KY', 'MD', 'ME', 'MS', 'MT', 'NM', 'NV', 'OR', 'VA', 'WA'],
  unclear: ['IA', 'IL', 'MO', 'NH', 'NY', 'TN', 'WI'] };

test('state rows: every supplemental law says whether dense tissue alone qualifies', () => {
  const got = { yes: [], partly: [], risk: [], unclear: [] };
  for (const [k, st] of Object.entries(MBC.STATES)) {
    const law = st.law;
    if (!law || (law.covers !== 'both' && law.covers !== 'supplemental')) {
      for (const f of ['dense', 'denseQuote', 'denseNote']) assert.ok(!law || !(f in law), k + ' ' + f);
      continue;
    }
    assert.ok(got[law.dense], k + ' ' + law.dense);
    got[law.dense].push(k);
    assert.equal('denseQuote' in law, law.dense === 'yes' || law.dense === 'risk', k + ' quote');
    if ('denseQuote' in law) assert.ok(law.denseQuote.length > 0 && law.denseQuote.length <= 300, k);
    assert.equal('denseNote' in law, law.dense === 'partly', k + ' note');
  }
  for (const v of Object.keys(DENSE)) assert.deepEqual(got[v].sort(), DENSE[v], v);
  assert.deepEqual(Object.values(got).map((l) => l.length), [6, 6, 11, 7]);
});

/* Far enough past every effective date that each law reaches the plan. */
const denseSlip = (state, o) => MBC.callbackResult(C(Object.assign({ told: 'dense', funding: 'insured', planType: 'individual', state }, o)), policies(), '2028-03-01');

test('callback status, dense: no promise of “nothing” where the state law may not cover dense tissue alone', () => {
  const why = (st, middle) => st.name + ' has a law that limits what a plan may charge for extra breast screening (' + st.law.cite + '), and it reaches your plan. ' + middle +
    ' Ask the plan before the visit whether it will apply this law to the exam, and what you would owe if it does not.';
  const MIDDLE = { partly: 'But it may not cover screening done only because of dense breast tissue.',
    risk: 'But it may not cover screening done only because of dense breast tissue.',
    unclear: 'We have not confirmed whether it covers screening done only because of dense breast tissue.' };
  let n = 0;
  for (const [k, st] of Object.entries(MBC.STATES)) {
    if (!st.law || !st.law.dense) continue;
    const r = denseSlip(k), s = r.status;
    if (st.law.dense === 'yes') {
      assert.equal(s.answer, 'free', k); assert.equal(s.basis, 'state', k);
      assert.match(s.headline, /cost you nothing .* if it meets your state law’s conditions/, k);
      assert.ok(s.why.startsWith(st.name + ' law covers this (' + st.law.cite + '), so it should cost you nothing at any in-network place, as long as it meets the law’s conditions.'), k + ' ' + s.why);
      continue;
    }
    assert.notEqual(s.answer, 'free', k); assert.doesNotMatch(s.headline, /cost you nothing/, k);
    assert.equal(s.answer, 'cant-tell', k); assert.equal(s.headline, 'We can’t tell yet.', k); assert.equal(s.basis, null, k);
    assert.equal(s.why, why(st, MIDDLE[st.law.dense]), k);
    assert.ok(s.cites.some((c) => c.u === st.law.url), k);
    assert.doesNotMatch(r.say.join(' '), /pays this in full/, k);
    n++;
  }
  assert.equal(n, 24);
});

test('callback slip, dense: one sentence for each answer about dense tissue', () => {
  const line = (k) => denseSlip(k).slip.law[1];
  const S = MBC.STATES;
  assert.equal(line('CO'), CO_DENSE);
  assert.equal(line('MD'), 'Maryland law limits what a plan may charge for extra screening when its conditions are met: “there is a personal or family medical history or additional factors that may increase an individual’s risk of breast cancer” (' + S.MD.law.cite + '). Dense tissue alone may not be enough.');
  assert.equal(line('CT'), 'Connecticut law covers an ultrasound when a mammogram shows dense breast tissue. An MRI is covered on other terms. See ' + S.CT.law.cite + '.');
  assert.equal(line('ID'), 'Idaho law covers extra screening when breast tissue is extremely dense. Heterogeneously dense tissue qualifies only with another listed risk factor. See ' + S.ID.law.cite + '.');
  assert.equal(line('PA'), 'Pennsylvania’s 2025 law covers extra screening for a person at average risk or higher, and it treats dense breast tissue as above average risk. A plan the 2025 law has not reached yet follows the 2023 law, where only extremely dense tissue qualifies by itself. See ' + S.PA.law.cite + '.');
  assert.equal(line('MA'), 'Massachusetts law covers a screening MRI or ultrasound that is medically necessary, on terms no less favorable than a screening mammogram. It does not name dense breast tissue. See ' + S.MA.law.cite + '.');
  assert.equal(line('DE'), 'Delaware law covers an extra breast exam that is medically necessary, either to screen when nothing abnormal is seen or because of higher risk, on terms no less favorable than a screening mammogram. It does not name dense breast tissue.' + ' See ' + S.DE.law.cite + '.');
  assert.equal(line('GA'), 'Georgia law covers an extra breast exam that is medically necessary, either to screen when nothing abnormal is seen or because of higher risk, on terms no less favorable than a screening mammogram. It does not name dense breast tissue.' + ' See ' + S.GA.law.cite + '.');
  assert.equal(line('IL'), 'Illinois has a law on extra breast screening (' + S.IL.law.cite + '). We have not confirmed whether dense tissue alone qualifies.');
});

test('callback slip, dense: every state gets its sentence only where the law applies, never “at no cost” or “also”', () => {
  let lines = 0;
  for (const state of Object.keys(MBC.STATES)) {
    const law = MBC.STATES[state].law;
    for (const insurer of MBC.CALLBACK_INSURERS.map((i) => i.v)) for (const who of ['me', 'other'])
      for (const grandfathered of ['no', 'yes']) for (const funding of ['insured', 'self']) {
        const s = denseSlip(state, { insurer, who, grandfathered, funding, planType: 'job' }).slip;
        for (const t of strings(s)) assert.doesNotMatch(t, /at no cost| also /, state + ' ' + insurer);
      }
    const cited = law && denseSlip(state).slip.law.filter((t) => t.includes(law.cite));
    if (law && law.dense) { assert.equal(cited.length, 1, state); lines++; }
    else if (law) assert.equal(cited.length, 0, state);
    if (law && law.dense) assert.ok(!strings(denseSlip(state, { planType: 'job', funding: 'self' }).slip).join(' ').includes(law.cite), state);
  }
  assert.equal(lines, 30);
  /* Before the law takes effect there is no state line. */
  assert.equal(cr({ told: 'dense', funding: 'insured', state: 'AL' }).slip.law.length, 2);
});

test('state rows: Idaho’s note does not count every dense breast', () => {
  const note = MBC.STATES.ID.law.note;
  assert.ok(note.includes('a lifetime risk above 20 percent, or extremely dense breast tissue (heterogeneously dense tissue only with another listed risk factor). The exam'), note);
  assert.doesNotMatch(note, /or dense breasts/);
});

test('callback slip, dense: the code request asks why the imaging was ordered', () => {
  assert.equal(cr({ told: 'dense' }).slip.requests[1], 'Please check that the diagnosis code on the claim describes why this imaging was ordered. I have no symptom, so no symptom code should be needed.');
  assert.equal(cr({ told: 'dense', who: 'other' }).slip.requests[1], 'Please check that the diagnosis code on the claim describes why this imaging was ordered. The patient has no symptom, so no symptom code should be needed.');
  assert.match(cr({}).slip.requests[1], /describes what the imaging found\./);
});

test('callback: a symptom says why there is no slip; a man or other coverage gets its own reason', () => {
  for (const told of ['finding', 'dense', 'unsure']) {
    const r = cr({ symptom: 'yes', told });
    assert.equal(r.slip, null);
    assert.deepEqual(r.notes, [SYMPTOM_NOTE], told);
  }
  /* Someone who would never have had a slip is told that, not that the symptom took it away. */
  assert.deepEqual(cr({ symptom: 'yes', sex: 'man' }).notes, [MAN_NOTE]);
  for (const o of [{ planType: 'medicare', medicareKind: 'original', medigap: 'no' }, { planType: 'medicaid' }, { planType: 'military' }, { planType: 'other' }])
    assert.deepEqual(cr(Object.assign({ symptom: 'yes' }, o)).notes, [PLAN_NOTE], JSON.stringify(o));
});

test('callback, dense: a note says when the state law may not cover dense tissue alone', () => {
  const NOTE = {
    risk: (n) => n + ' law may not cover extra screening for dense tissue alone. The slip gives the law’s own terms.',
    partly: (n) => n + ' law may not cover extra screening for dense tissue alone. The slip says what the law covers.',
    unclear: (n) => 'We have not confirmed whether ' + n + ' law covers extra screening for dense tissue alone.' };
  assert.ok(denseSlip('MD').notes.includes(NOTE.risk('Maryland')));
  assert.ok(denseSlip('CT').notes.includes(NOTE.partly('Connecticut')));
  assert.ok(denseSlip('IL').notes.includes(NOTE.unclear('Illinois')));
  for (const [k, st] of Object.entries(MBC.STATES)) {
    const got = denseSlip(k).notes.filter((t) => /dense tissue alone/.test(t));
    const v = st.law && st.law.dense;
    assert.deepEqual(got, v && v !== 'yes' ? [NOTE[v](st.name)] : [], k);
  }
  /* No state line on the slip, no note. */
  assert.ok(!denseSlip('MD', { planType: 'job', funding: 'self' }).notes.includes(NOTE.risk('Maryland')));
  assert.ok(!denseSlip('MD', { told: 'finding' }).notes.includes(NOTE.risk('Maryland')));
  assert.ok(!denseSlip('MD', { symptom: 'yes' }).notes.includes(NOTE.risk('Maryland')));
});

/* The statutes’ own words, pinned: a change here means the law was read again. */
const DENSE_QUOTES = {
  AL: "based on personal or family medical history or additional factors that increase the risk of breast cancer, including dense tissue, on the recommendation of a physician",
  AK: "based on (A) the insured's personal or family medical history of breast cancer; or (B) other factors that may increase the insured's risk of breast cancer",
  AZ: "Based on a personal or family medical history or additional factors that increase an individual's risk of breast cancer, including heterogenous or extremely dense breasts.",
  AR: "Based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts.",
  CO: "Based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts.",
  KY: "Based on personal or family medical history, or additional factors, that may increase the individual's risk of breast cancer.",
  ME: "to screen for breast cancer when there is no abnormality seen or suspected, but, based on personal or family medical history or other additional factors, the individual has an increased risk of breast cancer.",
  MD: "there is a personal or family medical history or additional factors that may increase an individual’s risk of breast cancer.",
  MS: "Based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer.",
  MT: "is based on personal or family medical history or other factors that may increase a person's risk of breast cancer.",
  NV: "as recommended by the insured’s provider of health care based on personal or family medical history or additional factors that may increase the risk of breast cancer for the insured.",
  NM: "based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer",
  OK: "based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts",
  OR: "Based on personal or family medical history or other factors that increase an individual’s risk of breast cancer.",
  VT: "screening by ultrasound or another appropriate imaging service for a covered individual for whom the results of a screening mammogram were inconclusive or who has dense breast tissue, or both",
  VA: "based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer",
  WA: "Based on personal or family medical history, or additional factors that may increase the individual's risk of breast cancer."
};

test('state rows: every dense quote is the statute’s words, unchanged', () => {
  const got = {};
  for (const [k, st] of Object.entries(MBC.STATES)) if (st.law && st.law.denseQuote) got[k] = st.law.denseQuote;
  assert.deepEqual(got, DENSE_QUOTES);
});

test('state rows: medical necessity is marked on exactly AL, AR, AZ, CO and OK', () => {
  const got = Object.keys(MBC.STATES).filter((k) => MBC.STATES[k].law && 'denseNecessary' in MBC.STATES[k].law);
  assert.deepEqual(got.sort(), ['AL', 'AR', 'AZ', 'CO', 'OK']);
  for (const k of got) assert.equal(MBC.STATES[k].law.denseNecessary, true, k);
});

test('callback slip, dense: the medical necessity sentence and the punctuation after a quote', () => {
  for (const [k, st] of Object.entries(MBC.STATES)) {
    if (!st.law || !st.law.dense) continue;
    const line = denseSlip(k).slip.law[1];
    assert.equal(/ The exam must be medically necessary\.$/.test(line), ['AL', 'AR', 'AZ', 'CO', 'OK'].includes(k), k);
    assert.doesNotMatch(line, /\.” \(/, k);
    if (st.law.denseQuote) assert.ok(line.includes('“' + st.law.denseQuote.replace(/\.$/, '') + '” (' + st.law.cite + ').'), k);
  }
});

test('callback, dense: the caution is also shown when it is not known whether the state law reaches the plan', () => {
  const md = cr({ told: 'dense', state: 'MD', funding: 'unsure' });
  assert.notEqual(md.status.answer, 'free');
  assert.ok(md.notes.includes('Maryland law may not cover extra screening for dense tissue alone, even where it reaches your plan.'), md.notes.join(' | '));
  const il = cr({ told: 'dense', state: 'IL', funding: 'unsure' });
  assert.ok(il.notes.includes('We have not confirmed whether Illinois law covers extra screening for dense tissue alone.'), il.notes.join(' | '));
  assert.ok(!cr({ told: 'dense', state: 'CO', funding: 'unsure' }).notes.some((n) => /dense tissue alone/.test(n)));
  assert.ok(!cr({ told: 'finding', state: 'MD', funding: 'unsure' }).notes.some((n) => /dense tissue alone/.test(n)));
});

test('callback status, dense: where the state law may not cover dense tissue alone, no IRS source without a sentence about it', () => {
  let seen = 0;
  for (const state of Object.keys(MBC.STATES)) for (const hdhp of ['yes', 'unsure', 'no']) {
    const st = cr({ told: 'dense', state, hdhp, planType: 'individual' }, '2028-03-01').status;
    if (!/may not cover|have not confirmed/.test(st.why)) continue;
    seen++;
    assert.ok(!st.cites.some((c) => /IRS/.test(c.t)), state + ' ' + hdhp);
    assert.ok(st.cites.length > 0, state + ' ' + hdhp);
  }
  assert.ok(seen > 40);
});
