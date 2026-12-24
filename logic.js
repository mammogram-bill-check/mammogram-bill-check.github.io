/* Mammogram Bill Check — the rules.
   This file holds every question, every rule and every letter. It has no
   network code and touches no storage. It runs in the browser and, for the
   tests, in Node (node --test).

   Every legal statement here carries a source in SRC below. If a rule
   changes, change it here and update LAST_CHECKED. */
(function (global) {
  'use strict';

  var LAST_CHECKED = 'December 19, 2026';
  var STATES = global.MBC_STATES || (typeof require === 'function' ? require('./states.js') : {});

  /* The HRSA Administrator accepted the update on December 20, 2024 (89 FR 106522),
     and it applies to plan years that begin one year after that date. Plan years
     start on the first of a month, so January 1, 2026 is the first that counts. */
  var FOLLOWUP_FROM = '2026-01-01';

  var SRC = {
    statute: { t: '42 U.S.C. § 300gg-13(a)(4)', u: 'https://www.law.cornell.edu/uscode/text/42/300gg-13' },
    reg: { t: '45 CFR § 147.130', u: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-147/section-147.130' },
    hrsa: { t: 'HRSA Women’s Preventive Services Guidelines', u: 'https://www.hrsa.gov/womens-guidelines' },
    fr: { t: '89 Fed. Reg. 106522 (Dec. 30, 2024)', u: 'https://www.govinfo.gov/content/pkg/FR-2024-12-30/html/2024-31228.htm' },
    uspstf: { t: 'U.S. Preventive Services Task Force, Breast Cancer: Screening (2024)', u: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/breast-cancer-screening' },
    irs: { t: 'IRS Notice 2024-75', u: 'https://www.irs.gov/pub/irs-drop/n-24-75.pdf' },
    faq68: { t: 'Departments of Labor, HHS and Treasury, ACA FAQs Part 68 (Oct. 21, 2024)', u: 'https://www.cms.gov/files/document/faqs-implementation-part-68.pdf' },
    medicare: { t: 'Medicare.gov, Mammograms', u: 'https://www.medicare.gov/coverage/mammograms' },
    claims: { t: '29 CFR § 2560.503-1', u: 'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XXV/subchapter-G/part-2560/section-2560.503-1' },
    external: { t: '45 CFR § 147.136', u: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-147/section-147.136' },
    naic: { t: 'Find your state insurance department (NAIC)', u: 'https://content.naic.org/state-insurance-departments' },
    ebsa: { t: 'U.S. Department of Labor, Employee Benefits Security Administration', u: 'https://www.dol.gov/agencies/ebsa/about-ebsa/ask-a-question/ask-ebsa' },
    opm: { t: 'OPM FEHB Program Carrier Letter 2025-01 (Jan. 15, 2025)', u: 'https://www.opm.gov/healthcare-insurance/carriers/fehb/2025/2025-01.pdf' },
    estimator: { t: '45 CFR § 147.211', u: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-147/section-147.211' },
    deemed: { t: '29 CFR § 2560.503-1(l)', u: 'https://www.ecfr.gov/current/title-29/section-2560.503-1#p-2560.503-1(l)' },
    spd: { t: '29 U.S.C. § 1024(b)(4)', u: 'https://www.law.cornell.edu/uscode/text/29/1024' },
    fdcpa: { t: '15 U.S.C. § 1692g', u: 'https://www.law.cornell.edu/uscode/text/15/1692g' }
  };

  var HRSA_QUOTE = 'Women may require additional imaging to complete the screening process or to address findings on the initial screening mammography. If additional imaging (e.g., magnetic resonance imaging (MRI), ultrasound, mammography) and pathology evaluation are indicated, these services also are recommended to complete the screening process for malignancies.';

  var SERVICES = {
    screening: { label: 'The routine screening mammogram', short: 'screening mammogram', stateKind: 'screening' },
    callback: { label: 'Extra pictures after a callback', short: 'follow-up imaging after the screening mammogram', stateKind: 'diagnostic' },
    biopsy: { label: 'Biopsy or lab work after a callback', short: 'biopsy and pathology after the screening mammogram', stateKind: 'diagnostic' },
    supplemental: { label: 'Extra screening for dense breasts or higher risk', short: 'supplemental breast imaging', stateKind: 'supplemental' },
    symptom: { label: 'Imaging because of a symptom', short: 'diagnostic breast imaging', stateKind: 'diagnostic' },
    history: { label: 'Imaging after a past breast cancer', short: 'breast imaging', stateKind: 'diagnostic' }
  };

  // group 'cpt' = what was done (procedure codes); group 'icd' = why (diagnosis codes).
  var CODES = [
    { v: '77067', t: '77067', d: 'Screening mammogram', kind: 'screen', group: 'cpt' },
    { v: '77063', t: '77063', d: '3D (tomosynthesis) screening mammogram', kind: 'screen', group: 'cpt' },
    { v: '77065', t: '77065 or 77066', d: 'Diagnostic mammogram, one or both breasts', kind: 'dx', group: 'cpt' },
    { v: 'G0279', t: '77061, 77062 or G0279', d: '3D (tomosynthesis) diagnostic mammogram, one or both breasts', kind: 'dx', group: 'cpt' },
    { v: '76641', t: '76641 or 76642', d: 'Breast ultrasound', kind: 'dx', group: 'cpt' },
    { v: '77046', t: '77046, 77047, 77048 or 77049', d: 'Breast MRI', kind: 'dx', group: 'cpt' },
    { v: '19081', t: '19081 through 19086', d: 'Breast biopsy guided by imaging', kind: 'bx', group: 'cpt' },
    { v: '88305', t: '88305 or 88307', d: 'Lab examination of biopsy tissue (pathology)', kind: 'bx', group: 'cpt' },
    { v: 'Z12.31', t: 'Z12.31', d: 'Visit for a screening mammogram', kind: 'icd', group: 'icd' },
    { v: 'Z12.39', t: 'Z12.39', d: 'Other screening for breast cancer, such as a screening ultrasound or MRI', kind: 'icd', group: 'icd' },
    { v: 'R92', t: 'A code starting R92', d: 'Unclear or abnormal finding on breast imaging, or dense breasts', kind: 'icd', group: 'icd' },
    { v: 'N63', t: 'A code starting N63', d: 'Lump in the breast', kind: 'icd', group: 'icd' },
    { v: 'N64.4', t: 'N64.4', d: 'Breast pain', kind: 'icd', group: 'icd', problem: 'breast pain' },
    { v: 'N64.52', t: 'N64.52', d: 'Nipple discharge', kind: 'icd', group: 'icd', problem: 'nipple discharge' },
    { v: 'N64.89', t: 'N64.89', d: 'Other specified disorder of the breast. A catch-all: it does not say what the problem was', kind: 'icd', group: 'icd', problem: 'a breast disorder the code does not name' },
    { v: 'N60', t: 'A code starting N60', d: 'Cysts or other breast changes that are not cancer', kind: 'icd', group: 'icd', problem: 'cysts or other breast changes that are not cancer' },
    { v: 'Z80.3', t: 'Z80.3', d: 'Family history of breast cancer', kind: 'icd', group: 'icd' },
    { v: 'Z15.01', t: 'Z15.01', d: 'An inherited gene that raises the risk of breast cancer', kind: 'icd', group: 'icd' },
    { v: 'Z85.3', t: 'Z85.3', d: 'A past breast cancer', kind: 'icd', group: 'icd' },
    { v: 'none', t: 'I can’t find any codes, or I don’t have the Explanation of Benefits', d: '', kind: 'none' }
  ];

  var CODE_GROUPS = {
    cpt: { title: 'What was done: procedure codes',
      help: 'Five characters, mostly numbers, such as 77067. A statement may call these CPT or HCPCS codes, or “procedure” or “service” codes.' },
    icd: { title: 'Why it was done: diagnosis codes',
      help: 'A letter, then numbers, usually with a dot, such as Z12.31. A statement may call these ICD-10 or “diagnosis” codes. Many statements leave them off; the imaging center’s billing office can read them to you.' }
  };

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function me(a) { return a.who !== 'other'; }
  function has(a, s) { return (a.services || []).indexOf(s) >= 0; }
  function needsFollowupDate(a) { return has(a, 'callback') || has(a, 'biopsy') || has(a, 'supplemental'); }
  function privatePlan(a) { return a.planType === 'job' || a.planType === 'govjob' || a.planType === 'individual'; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /* ---------------- Questions ---------------- */
  var QUESTIONS = [
    { id: 'who', type: 'single', title: 'Who had the imaging?',
      help: 'Either way the questions are the same, and the letters are written from the person who holds the insurance.',
      options: [
        { v: 'me', t: 'Me' },
        { v: 'other', t: 'Someone on my plan', d: 'A wife, husband, partner, daughter, or anyone else covered under your insurance.' }] },

    { id: 'sex', type: 'single',
      title: function (a) { return me(a) ? 'Are you a woman or a man?' : 'Is the person who had the imaging a woman or a man?'; },
      help: 'We ask because the federal free-screening rule is written for women. The answer changes which law applies, not whether we can help.',
      options: [
        { v: 'woman', t: 'A woman' },
        { v: 'man', t: 'A man' },
        { v: 'tgnb', t: 'A transgender or nonbinary person' }] },

    { id: 'age', type: 'single',
      title: function (a) { return me(a) ? 'How old were you on the day of the imaging?' : 'How old was she or he on the day of the imaging?'; },
      options: [{ v: 'u40', t: 'Under 40' }, { v: '40to74', t: '40 to 74' }, { v: '75plus', t: '75 or older' }] },

    { id: 'services', type: 'multi', title: 'What is the bill for?',
      help: 'Tick every one that applies. If you are not sure, the bill or the imaging center can tell you what was done.',
      options: [
        { v: 'screening', t: 'The routine mammogram', d: 'The regular check, every year or two, with no symptoms. Includes a 3D mammogram.' },
        { v: 'callback', t: 'Extra pictures after a callback', d: 'The routine mammogram was unclear or showed something, and the radiologist asked for more: another mammogram, an ultrasound, or an MRI.' },
        { v: 'biopsy', t: 'A biopsy, or lab work on a biopsy', d: 'A sample was taken after the mammogram or the extra pictures, and a lab examined it.' },
        { v: 'supplemental', t: 'Extra screening for dense breasts or higher risk', d: 'An ultrasound or MRI in addition to the mammogram, with no callback and no symptoms.' },
        { v: 'symptom', t: 'Imaging because of a symptom', d: 'A lump, pain, discharge or another change was noticed first, and the imaging was ordered to look at it.' },
        { v: 'history', t: 'Follow-up after a past breast cancer', d: 'Imaging to keep watch after an earlier breast cancer diagnosis.' }] },

    { id: 'date', type: 'date', title: 'On what date was the imaging done?',
      help: 'This is the “date of service” on the bill. If there were several visits, use the one you were charged for. The rule for follow-up pictures changed in 2026, so the date matters.' },

    { id: 'planType', type: 'single', title: 'What kind of insurance paid, or should have paid?',
      options: [
        { v: 'job', t: 'A plan through a job at a company or nonprofit', d: 'Yours or a family member’s. Includes COBRA.' },
        { v: 'govjob', t: 'A plan through a job with a state, city, county or public school' },
        { v: 'individual', t: 'A plan I bought myself', d: 'From HealthCare.gov, a state marketplace, or straight from an insurance company.' },
        { v: 'medicare', t: 'Medicare', d: 'Including Medicare Advantage.' },
        { v: 'medicaid', t: 'Medicaid' },
        { v: 'fehb', t: 'A federal or postal employee plan (FEHB or PSHB)' },
        { v: 'military', t: 'TRICARE or the VA' },
        { v: 'other', t: 'Something else', d: 'A short-term plan, a health care sharing ministry, a fixed-payment plan, or no insurance.' }] },

    { id: 'funding', type: 'single', show: function (a) { return a.planType === 'job' || a.planType === 'govjob'; },
      title: 'Who actually pays the claims: an insurance company, or the employer?',
      help: 'Many employers pay claims out of their own money and hire an insurance company only to run the paperwork. That is called a “self-funded” plan. The free-screening rule applies either way, but state laws and the place to complain are different.',
      options: [
        { v: 'insured', t: 'An insurance company', d: 'Often called “fully insured.”' },
        { v: 'self', t: 'The employer', d: 'Often called “self-funded” or “self-insured.”' },
        { v: 'unsure', t: 'Not sure' }],
      more: { title: 'How to find out', text: 'Ask the benefits or HR office: “Is our health plan self-funded or fully insured?” They must tell you. Clues: the plan booklet says the employer “is the plan sponsor and pays claims,” or the insurance card says “administered by.” Large employers are usually self-funded.' } },

    { id: 'planMonth', type: 'select', label: 'Month the plan year starts',
      show: function (a) { return privatePlan(a) && needsFollowupDate(a) && a.date >= '2026-01-01' && a.date < '2027-01-01'; },
      title: 'In what month does the plan’s year start?',
      help: 'The new rule for follow-up pictures applies to plan years that started in 2026. Most plans start in January. Some job plans start in another month, such as July; the plan booklet or HR can tell you.',
      options: MONTHS.map(function (m, i) { return { v: ('0' + (i + 1)).slice(-2), t: i === 0 ? 'January (most plans)' : m }; }).concat([{ v: 'unsure', t: 'Not sure' }]) },

    { id: 'grandfathered', type: 'single', show: privatePlan,
      title: 'Does the plan say it is a “grandfathered” plan?',
      help: 'A small number of plans that have barely changed since 2010 are exempt from the free-screening rule. A grandfathered plan has to say so in its booklet, in those words.',
      options: [{ v: 'no', t: 'No, or I’ve never seen that word' }, { v: 'yes', t: 'Yes, it says “grandfathered”' }, { v: 'unsure', t: 'Not sure' }] },

    { id: 'hdhp', type: 'single', show: privatePlan,
      title: 'Is it a high-deductible plan, the kind that goes with a Health Savings Account (HSA)?',
      options: [{ v: 'yes', t: 'Yes' }, { v: 'no', t: 'No' }, { v: 'unsure', t: 'Not sure' }] },

    { id: 'network', type: 'single', show: privatePlan,
      title: 'Was the imaging center in the plan’s network?',
      help: 'The Explanation of Benefits usually says “in-network” or “out-of-network.” The free-screening rule covers in-network care.',
      options: [{ v: 'in', t: 'Yes, in-network' }, { v: 'out', t: 'No, out-of-network' }, { v: 'unsure', t: 'Not sure' }] },

    { id: 'state', type: 'select', label: 'State', show: privatePlan,
      title: 'Which state is the plan from?',
      help: 'For a plan you bought yourself, the state you live in. For a job plan, usually the state where the employer is based, which can differ from where you live.',
      options: function () { return Object.keys(STATES).sort(function (x, y) { return STATES[x].name < STATES[y].name ? -1 : 1; }).map(function (k) { return { v: k, t: STATES[k].name }; }); } },

    { id: 'eob', type: 'multi', exclusive: 'none', show: privatePlan,
      title: 'Look at the Explanation of Benefits. Which of these codes appear?',
      help: 'The Explanation of Benefits (EOB) is the statement the insurance sent for this visit. It is not the bill. Codes are short strings of numbers and letters next to each charge. There are two kinds: one says what was done, the other says why. Tick any you see. They tell us how the claim was labeled, which is usually where things went wrong.',
      groups: CODE_GROUPS,
      options: CODES.map(function (c) { return { v: c.v, t: c.t, d: c.d, group: c.group }; }) }
  ];

  /* ---------------- Booking questions ---------------- */
  function questionById(id) { return QUESTIONS.filter(function (q) { return q.id === id; })[0]; }
  function reword(id, over) {
    var q = questionById(id), out = {};
    Object.keys(q).forEach(function (k) { out[k] = q[k]; });
    Object.keys(over).forEach(function (k) { out[k] = over[k]; });
    return out;
  }
  function apptMonths() {
    var t = todayISO(), y = +t.slice(0, 4), m = +t.slice(5, 7) - 1, out = [];
    for (var i = 0; i < 18; i++) {
      var yy = y + Math.floor((m + i) / 12), mm = (m + i) % 12;
      out.push({ v: yy + '-' + ('0' + (mm + 1)).slice(-2), t: MONTHS[mm] + ' ' + yy });
    }
    return out;
  }

  var BOOK_QUESTIONS = [
    reword('who', { title: 'Who is the mammogram for?',
      help: 'Either way the questions are the same. They are about the person who will have the mammogram and the plan that will pay for it.',
      options: [
        { v: 'me', t: 'Me' },
        { v: 'other', t: 'Someone on my plan', d: 'A wife, husband, partner, daughter, or anyone else covered under your insurance.' }] }),
    reword('sex', { title: function (b) { return me(b) ? 'Are you a woman or a man?' : 'Is the person having the mammogram a woman or a man?'; } }),
    reword('age', { title: function (b) { return me(b) ? 'How old will you be on the day of the mammogram?' : 'How old will she or he be on the day of the mammogram?'; } }),
    { id: 'reason', type: 'single', show: function (b) { return b.sex !== 'man'; },
      title: 'Why is the mammogram being done?',
      help: 'This decides whether the free-screening rule is the one that applies.',
      options: [
        { v: 'routine', t: 'A routine check', d: 'The regular check, every year or two, with no symptoms.' },
        { v: 'history', t: 'Follow-up after a past breast cancer', d: 'Imaging to keep watch after an earlier breast cancer diagnosis.' },
        { v: 'symptom', t: 'Because of a symptom', d: 'A lump, pain, discharge or another change was noticed first.' }] },
    { id: 'appt', type: 'select', label: 'Month of the appointment',
      title: 'In what month will the mammogram be?',
      help: 'If your plan changes on January 1, answer the remaining questions for the plan you will have on the appointment date.',
      options: apptMonths },
    reword('planType', { title: 'What kind of insurance will pay for it?' }),
    { id: 'medicareKind', type: 'single', show: function (b) { return b.planType === 'medicare'; },
      title: 'Which kind of Medicare will pay?',
      options: [
        { v: 'original', t: 'Original Medicare', d: 'Parts A and B, with a red, white and blue card.' },
        { v: 'advantage', t: 'A Medicare Advantage plan', d: 'Run by a private insurance company, also called Part C.' }] },
    { id: 'medigap', type: 'single', show: function (b) { return b.medicareKind === 'original'; },
      title: 'Do you also have other coverage that pays your 20% share?',
      help: 'Under Original Medicare you usually pay 20% of the Medicare-approved amount for a diagnostic mammogram. Some people have a second coverage that pays that 20%: a Medicare Supplement (Medigap) policy, a retiree plan from a former job, or Medicaid.',
      options: [
        { v: 'yes', t: 'Yes', d: 'A Medigap policy, a retiree plan, Medicaid, or other coverage that pays after Medicare.' },
        { v: 'no', t: 'No' },
        { v: 'unsure', t: 'Not sure' }] },
    reword('funding', { help: function (b) {
      return 'Many employers pay claims out of their own money and hire an insurance company only to run the paperwork. That is called a “self-funded” plan. The free-screening rule applies either way. State laws on breast imaging costs reach a plan only when an insurance company pays the claims' +
        (b.planType === 'govjob' ? ', or when the state chooses to apply them to its public employee plans.' : '.');
    } }),
    reword('grandfathered', {}),
    reword('hdhp', { title: 'Is it a high-deductible plan, the kind that goes with a Health Savings Account (HSA)?' }),
    reword('state', {})
  ];

  function bookVisible(b) { return BOOK_QUESTIONS.filter(function (q) { return !q.show || q.show(b); }); }

  function bookAnswers(b, svc) {
    var a = {};
    bookVisible(b).forEach(function (q) { if (b[q.id] !== undefined) a[q.id] = b[q.id]; });
    a.services = [svc];
    a.date = b.appt + '-01';
    a.planMonth = '01';
    a.network = 'in';
    a.eob = [];
    if (b.planType === 'fehb') { a.planType = 'job'; a.funding = 'insured'; a.grandfathered = 'no'; }
    return a;
  }

  /* ---------------- Evaluation ---------------- */
  function planYearStart(a) {
    if (!a.date) return null;
    var m = a.planMonth && a.planMonth !== 'unsure' ? a.planMonth : '01';
    var y = +a.date.slice(0, 4);
    var start = y + '-' + m + '-01';
    if (start > a.date) start = (y - 1) + '-' + m + '-01';
    return start;
  }
  /* 'yes' | 'no' | 'unsure' : was the 2026 follow-up rule in force for this plan on this date? */
  function followupInForce(a) {
    if (!a.date || a.date < FOLLOWUP_FROM) return 'no';
    if (a.date >= '2027-01-01') return 'yes';
    if (!a.planMonth || a.planMonth === 'unsure') return 'unsure';
    return planYearStart(a) >= FOLLOWUP_FROM ? 'yes' : 'no';
  }
  function stateRegulated(a) {
    if (a.planType === 'individual') return 'yes';
    if (a.planType === 'job') return a.funding === 'insured' ? 'yes' : a.funding === 'self' ? 'no' : 'unsure';
    if (a.planType === 'govjob') return a.funding === 'insured' ? 'yes' : 'unsure';
    return 'no';
  }

  var TAGS = { 'not-allowed': 'Not allowed', likely: 'Probably not allowed', state: 'State law may cover', unsettled: 'Unsettled', allowed: 'Probably allowed', outside: 'Outside this tool' };
  var RANK = ['not-allowed', 'likely', 'state', 'unsettled', 'allowed'];

  function federal(a, svc) {
    var who = me(a) ? 'you' : 'the patient';
    var doubts = [];
    if (a.sex === 'man') return { v: 'allowed', why: 'The federal free-screening rule is written for women. Under federal law a man’s breast imaging is diagnostic care, so the plan may apply the deductible, copay or coinsurance. That is true even when the imaging is a mammogram.', cites: [SRC.statute, SRC.hrsa] };
    if (a.grandfathered === 'yes') return { v: 'allowed', why: 'A grandfathered plan is exempt from the federal free-screening rule. Ask for the page of the plan booklet that says “grandfathered”; if the plan cannot show it, the plan is not grandfathered and this answer changes.', cites: [SRC.reg] };
    if (a.age === 'u40') return { v: 'allowed', why: 'The federal rule covers screening for women at average risk starting at age 40. Under 40, federal law does not require the plan to pay in full.', cites: [SRC.hrsa] };
    if (svc === 'symptom') return { v: 'allowed', why: 'Imaging ordered because of a symptom is diagnostic care under federal law, not screening. Federal law lets the plan apply the deductible, copay or coinsurance.', cites: [SRC.hrsa] };
    if (svc === 'history') return { v: 'allowed', why: 'The federal rule covers screening for women at average risk. Imaging to keep watch after a past breast cancer is outside it, so federal law lets the plan apply cost sharing.', cites: [SRC.hrsa] };
    if (a.network === 'out') return { v: 'allowed', why: 'The federal rule lets a plan charge for preventive care from an out-of-network provider. The exception: if the plan had no in-network imaging center able to do this, it must cover it out-of-network at no cost. If that was your situation, say so in an appeal.', cites: [SRC.reg] };

    if (a.grandfathered === 'unsure') doubts.push('you were not sure whether the plan is grandfathered (most are not)');
    if (a.network === 'unsure') doubts.push('you were not sure the imaging center was in-network');
    if (a.age === '75plus') doubts.push('the guideline covers screening “through at least age 74” and says “age alone should not be the basis for discontinuing screening,” which leaves a plan some room to argue after 75');

    var tg = a.sex === 'tgnb' ? '\n\nThe task-force recommendation that plans must follow covers “cisgender women and all other persons assigned female at birth (including transgender men and nonbinary persons).” If that describes ' + who + ', the rule applies exactly as it does for any woman, and this result stands. If it does not, federal law treats the imaging as diagnostic; read the result as you would for a man.' : '';
    var tgc = a.sex === 'tgnb' ? [SRC.uspstf] : [];

    if (svc === 'screening') {
      return finish('Federal law requires the plan to pay for a routine screening mammogram in full: no deductible, no copay, no coinsurance. The guideline allows screening “at least biennially and as frequently as annually,” so a yearly mammogram counts.' + tg, [SRC.statute, SRC.reg, SRC.hrsa].concat(tgc));
    }
    var force = followupInForce(a);
    if (force === 'no') {
      return { v: 'allowed', why: a.date < FOLLOWUP_FROM
        ? 'Federal law began treating follow-up imaging as part of the free screening for plan years starting in 2026. This imaging was done before that, so the federal rule did not yet reach it.'
        : 'Federal law treats follow-up imaging as part of the free screening for plan years that started in 2026. This plan’s year started ' + pretty(planYearStart(a)) + ', before the rule took effect for it, so the federal rule did not yet reach this bill. It will from the plan’s next year.', cites: [SRC.fr, SRC.reg] };
    }
    if (force === 'unsure') doubts.push('you were not sure when the plan year starts; if it started in January 2026 or later, the rule applies');
    if (svc === 'supplemental') {
      return { v: 'unsettled', why: 'Since 2026 the federal guideline says women “may require additional imaging to complete the screening process.” Whether that reaches an extra ultrasound or MRI done only because of dense breasts or higher risk, with no finding on the mammogram, is not settled. When the government adopted the rule it declined to write a separate recommendation for dense breasts, but said the update “supports additional testing to complete initial screening, if needed, which may be more common for women with dense breasts.” That is a fair argument for you, and an appeal costs you a stamp.' + tg, cites: [SRC.hrsa, SRC.fr].concat(tgc) };
    }
    var what = svc === 'biopsy' ? 'A biopsy and the lab work on it' : 'Extra imaging after a screening callback';
    return finish(what + ' has been part of the free screening since plan years starting in 2026. The federal guideline says: “' + HRSA_QUOTE + '” The plan must pay in full, with no deductible, copay or coinsurance. It does not matter that the bill calls the imaging “diagnostic.”' + tg, [SRC.statute, SRC.hrsa, SRC.fr].concat(tgc));

    function finish(why, cites) {
      if (!doubts.length) return { v: 'not-allowed', why: why, cites: cites };
      return { v: 'likely', why: why + '\n\nWe say “probably” because ' + doubts.join('; and ') + '.', cites: cites };
    }
  }

  function stateCheck(a, svc) {
    var st = STATES[a.state];
    if (!st || !st.law) return null;
    var law = st.law, kind = SERVICES[svc].stateKind;
    if (kind === 'screening') return null;
    if (law.covers !== 'both' && law.covers !== kind) return null;
    if (law.effective && a.date && a.date < law.effective) return null;
    var reg = stateRegulated(a);
    if (reg === 'no') return null;
    if (a.sex === 'man' && law.sexNeutral === false) return null;
    return { law: law, st: st, reg: reg };
  }

  function stateNote(a) {
    if (!privatePlan(a) || !a.state || !STATES[a.state]) return null;
    var st = STATES[a.state], reg = stateRegulated(a);
    if (reg === 'no') return { text: 'State insurance laws do not apply to a self-funded employer plan; federal law overrides them. Only the federal rule above decides this bill.', cites: [] };
    if (!st.law) return { text: (st.info ? st.info + ' ' : '') + 'We did not find a ' + st.name + ' law that bars cost sharing for follow-up or supplemental breast imaging on ordinary insurance plans. That may have changed since ' + LAST_CHECKED + '; the state insurance department can tell you.', cites: (st.infoUrl ? [{ t: st.name + ' Legislature: the bill or law mentioned above', u: st.infoUrl }] : []).concat([SRC.naic]) };
    var law = st.law;
    var covers = law.covers === 'both' ? 'diagnostic and supplemental breast imaging' : law.covers + ' breast imaging';
    var t = st.name + ' has a law limiting what a state-regulated plan may charge for ' + covers + ' (' + law.cite + ').';
    if (law.effective) t += ' It applies to plans issued or renewed on or after ' + pretty(law.effective) + '.';
    if (law.note) t += ' ' + law.note;
    if (reg === 'unsure') t += '\n\nState law applies only if an insurance company pays the claims' + (a.planType === 'govjob' ? ', or if the state has chosen to apply it to its public employee plans' : '') + '. You were not sure, so find that out first; it decides whether this law helps you.';
    var dxOnly = (a.services || []).every(function (x) { return x === 'symptom' || x === 'history'; });
    if (a.hdhp !== 'no' && law.hsaCarveOut && dxOnly) t += '\n\nThis law has an exception for HSA-type high-deductible plans: it lets the plan apply the deductible first where federal tax rules require that. For imaging ordered because of a symptom or a past cancer, that exception may let a high-deductible plan charge the deductible. Ask the plan to show you where its booklet says so.';
    else if (a.hdhp !== 'no' && law.hsaCarveOut) t += '\n\nThis law has an exception for HSA-type high-deductible plans: it lets the plan apply the deductible first where federal tax rules require that. The IRS has since said breast cancer screening for people not diagnosed with breast cancer, including MRI and ultrasound, counts as preventive care that a high-deductible plan may pay before the deductible, so say that in your appeal.';
    if (a.sex === 'man') t += law.sexNeutral === true
      ? '\n\nThe law’s wording is not limited to women, so it should reach a man’s breast imaging.'
      : law.sexNeutral === false ? '\n\nThe law’s wording is limited to women, so it does not reach a man’s breast imaging.'
      : '\n\nWe have not confirmed whether this law’s wording reaches men. Some state laws say “insured” or “individual”; some say “women.” Read the section, or ask the state insurance department, before relying on it.';
    t += law.confidence === 'read'
      ? '\n\nWe read this law in full on the state’s own website on ' + LAST_CHECKED + '. Laws change, so follow the link to see it for yourself; your state insurance department will also confirm it by phone.'
      : law.confidence === 'high'
      ? '\n\nWe have not read this law in full. We saw its key wording on an official source, but not the whole section. Follow the link and read it before you rely on it; your state insurance department will also confirm it by phone.'
      : '\n\nWe have not read this law in full. What we say about it comes from a secondary source, not the state’s own text. Follow the link and read it before you rely on it; your state insurance department will also confirm it by phone.';
    var c = [{ t: law.cite, u: law.url }, SRC.naic];
    if (a.hdhp !== 'no' && law.hsaCarveOut && !dxOnly) c.push(SRC.irs);
    return { text: t, cites: c };
  }

  /* Codes that name a breast problem, on a claim where no symptom was reported. */
  function oddCodes(a) {
    return has(a, 'symptom') ? [] : CODES.filter(function (c) { return c.problem && (a.eob || []).indexOf(c.v) >= 0; });
  }
  /* appeal: whether an appeal letter will be written. It answers the odd codes; the billing letter does not. */
  function eobFindings(a, appeal) {
    var e = a.eob || [], out = [];
    if (!e.length) return out;
    var got = function (v) { return e.indexOf(v) >= 0; };
    if (got('none')) {
      out.push('No codes to check. Call the number on the insurance card and ask for the Explanation of Benefits for this date, and ask the imaging center for an “itemized bill with procedure and diagnosis codes.” You are entitled to see both.');
      return out;
    }
    var screen = got('77067') || got('77063');
    var dx = got('77065') || got('G0279') || got('76641') || got('77046');
    var onlyScreening = (a.services || []).length === 1 && has(a, 'screening');
    if (screen) out.push('The claim carries a screening mammogram code (77067 or 77063). Plans pay these in full almost automatically. If money was charged on that line, the usual causes are an out-of-network imaging center, a grandfathered plan, or a plan rule that the last mammogram was too recent. A yearly mammogram is within the federal guideline.');
    if (dx && onlyScreening) out.push('You told us this was a routine mammogram, but the claim carries a diagnostic code. That mismatch is very likely the whole problem. Ask the imaging center to check its records: if there were no symptoms and no earlier finding, the visit should be billed as a screening, and they can send the plan a corrected claim.');
    else if (dx) out.push('The claim carries diagnostic imaging codes (a diagnostic mammogram, ultrasound or MRI). That is the correct way to bill a callback; the word “diagnostic” describes the kind of picture, not the reason for it. Plan computers often charge the deductible on these codes without looking at why the imaging was done. Since 2026, the reason is what counts.');
    if (got('19081') || got('88305')) out.push('The claim carries a breast biopsy or pathology code. Since 2026 a biopsy and the lab work on it count as part of the screening when they follow a screening callback. The lab (pathology) usually sends a separate bill; the same rule covers it.');
    if (got('Z12.31')) out.push('The diagnosis code Z12.31 tells the plan this visit was a screening mammogram. That supports your case.');
    if (got('R92')) out.push('A diagnosis code starting R92 tells the plan the imaging was done because of an unclear finding or dense tissue on earlier imaging, not because of a symptom. For a callback, that is consistent with completing the screening.');
    if (got('N63')) out.push(has(a, 'symptom')
      ? 'The diagnosis code starting N63 says the imaging was for a lump, which matches what you told us.'
      : 'A diagnosis code starting N63 tells the plan the imaging was ordered for a lump. You did not tell us there was a symptom. If no lump was noticed before the mammogram, ask the imaging center to review the diagnosis code; with N63 on the claim the plan will treat this as symptom-driven care.');
    if (got('Z12.39')) out.push('The diagnosis code Z12.39 tells the plan this was screening for breast cancer by something other than a routine mammogram, such as a screening ultrasound or MRI. It is a screening code, not a symptom code.');
    CODES.forEach(function (c) {
      if (!c.problem || !got(c.v)) return;
      var name = c.t.replace(/^A code starting /, 'starting ');
      if (has(a, 'symptom')) out.push('The diagnosis code ' + name + ' says the imaging was for ' + c.problem + ', which matches what you told us.');
      else out.push('The diagnosis code ' + name + ' tells the plan the imaging was ordered for a breast problem (' + c.problem + '), not as a screening or to finish one. You did not tell us there was a symptom.');
    });
    if (oddCodes(a).length) out.push('A record system can attach a problem code like this when the order says “asymmetry” or “density,” words that belong under the imaging-finding codes (R92.2, inconclusive mammogram; R92.8, other abnormal finding on breast imaging). A plan’s list of preventive codes may not include N60 or N64 codes, and that alone can send the claim to the deductible. ' + (appeal ? 'Two things to do. ' : '') + 'Ask the imaging center what the screening report called the finding, or, if this was a routine mammogram with nothing wrong beforehand, why a problem code is on the claim at all; if the code is wrong, they can send the plan a corrected claim.' + (appeal ? ' And say in the appeal that the plan covers the service whatever the code, and ask the plan for the coding policy it applied. The appeal letter here does both.' : ''));
    if (got('Z80.3') || got('Z15.01')) out.push('The diagnosis ' + (got('Z80.3') && got('Z15.01') ? 'codes Z80.3 and Z15.01 say' : got('Z80.3') ? 'code Z80.3 says' : 'code Z15.01 says') + ' the imaging was done because of a higher risk of breast cancer (' + (got('Z80.3') ? 'family history' : '') + (got('Z80.3') && got('Z15.01') ? ' and ' : '') + (got('Z15.01') ? 'an inherited gene' : '') + '), not because of a symptom.');
    if (got('Z85.3')) out.push(has(a, 'history')
      ? 'The diagnosis code Z85.3 says there was a past breast cancer, which matches what you told us.'
      : 'The diagnosis code Z85.3 tells the plan there was a past breast cancer. You did not tell us that. If it is not true, ask the imaging center to review the diagnosis code.');
    if (!screen && !dx && !got('19081') && !got('88305')) out.push('You ticked only diagnosis codes. The procedure code (the five-character code for what was done) matters too; the itemized bill from the imaging center will show it.');
    return out;
  }

  function regulator(a) {
    var reg = stateRegulated(a);
    if (a.planType === 'job' && reg === 'no') return { id: 'ebsa', name: 'the U.S. Department of Labor, Employee Benefits Security Administration', how: 'call 1-866-444-3272 or use “Ask EBSA” online. The help is free.', cite: SRC.ebsa };
    if (a.planType === 'govjob' && reg !== 'yes') return { id: 'gov', name: 'your state insurance department', how: 'start there. If they say the plan is self-funded and outside their reach, ask them who oversees it; for self-funded state and local government plans the federal agency is the Centers for Medicare & Medicaid Services (CMS).', cite: SRC.naic };
    if (reg === 'unsure') return { id: 'unsure', name: 'your state insurance department or the U.S. Department of Labor', how: 'which one depends on who pays the claims. If an insurance company does, complain to your state insurance department. If the employer does (self-funded), call the U.S. Department of Labor at 1-866-444-3272.', cite: SRC.naic };
    return { id: 'doi', name: (STATES[a.state] ? 'the ' + STATES[a.state].name : 'your state') + ' insurance department', how: 'every state takes complaints online at no charge.', cite: SRC.naic };
  }

  function outside(a) {
    var m = {
      medicare: { s: 'Medicare follows its own rules, not the one this tool checks. Under Original Medicare a screening mammogram once every 12 months costs nothing if the provider accepts assignment. A diagnostic mammogram, which includes a callback, costs 20% of the Medicare-approved amount after the Part B deductible. So under Original Medicare a charge for callback pictures is normally allowed. A Medigap policy may pay that 20%. Medicare Advantage plans set their own amounts; check the plan’s Evidence of Coverage, and appeal using the instructions on the plan’s notice.', c: [SRC.medicare], steps: ['Compare the bill with your Medicare Summary Notice or your plan’s Explanation of Benefits. If they disagree, call the imaging center.', 'For free one-on-one help with a Medicare bill, call your State Health Insurance Assistance Program (SHIP) at 1-877-839-2675.', 'The yearly screening mammogram itself is still free under Medicare. Please keep going.'] },
      medicaid: { s: 'Medicaid rules are set state by state, and this tool does not cover them. Most Medicaid programs charge little or nothing for breast imaging. A bill may mean the claim was sent to the wrong place.', c: [], steps: ['Call the number on the Medicaid card and ask why this was billed. Tell the imaging center you have Medicaid; a provider that accepts Medicaid generally cannot bill you for a covered service.', 'If that does not fix it, ask your state Medicaid agency how to file a complaint or request a fair hearing.'] },
      fehb: { s: 'Federal employee (FEHB and PSHB) plans are overseen by the U.S. Office of Personnel Management (OPM). OPM requires these plans to cover “without cost-sharing” the “women’s health services specified in guidelines issued by the Health Resources and Services Administration,” which since 2026 include the extra imaging and biopsy needed to finish a screening mammogram. So a charge for a routine screening, or for callback imaging in 2026 or later, at an in-network provider, should not have happened. This tool does not write letters for these plans, because their appeal process is different.', c: [SRC.opm, SRC.fr], steps: ['Read the “Preventive care, adult” section of this year’s plan brochure for mammograms and follow-up imaging.', 'Ask the plan in writing to reconsider the claim. Say that OPM Carrier Letter 2025-01 requires coverage without cost-sharing of the HRSA women’s preventive services, and that the HRSA breast cancer screening guideline includes the additional imaging and pathology needed to complete the screening. The brochure’s “disputed claims process” section gives the deadline.', 'If the plan says no, the same section explains how to ask OPM to review the decision.'] },
      military: { s: 'TRICARE and VA care follow their own rules, which this tool does not cover.', c: [], steps: ['Call TRICARE or the VA billing office and ask why this was charged, and how to appeal.'] },
      other: { s: 'Short-term plans, health care sharing ministries and fixed-payment plans are not required to follow the federal free-screening rule, so they can usually charge for a mammogram or decline to pay. With no insurance, the imaging center sets the price.', c: [], steps: ['Ask the imaging center for an itemized bill, its self-pay price, and its financial assistance policy. Nonprofit hospitals must have one.', 'For future screenings, free or low-cost mammograms are available in every state through the CDC’s National Breast and Cervical Cancer Early Detection Program. Call 1-800-232-4636.'] }
    }[a.planType];
    return { verdict: 'outside', headline: 'This kind of coverage follows different rules.', summary: m.s, items: [], stateNote: null, eob: [], notes: m.c.length ? [{ kind: 'info', text: 'Where this comes from:', cites: m.c }] : [], steps: m.steps, letters: [], regulator: null };
  }

  function evaluate(a) {
    if (!privatePlan(a)) return outside(a);
    var items = (a.services || []).map(function (svc) {
      var f = federal(a, svc), v = f.v, text = f.why, cs = f.cites.slice(), basis = v === 'allowed' ? null : 'federal';
      if (v === 'allowed' || v === 'unsettled') {
        var s = stateCheck(a, svc);
        if (s) { v = 'state'; basis = f.v === 'unsettled' ? 'both' : 'state'; text += '\n\nBut ' + s.st.name + ' law may protect you here. See “Your state’s law” below.'; }
      }
      return { service: svc, label: SERVICES[svc].label, verdict: v, tagText: TAGS[v], text: text, cites: cs, basis: basis };
    });
    var best = RANK.filter(function (v) { return items.some(function (i) { return i.verdict === v; }); })[0] || 'allowed';
    var mixed = items.some(function (i) { return i.verdict !== best; });
    var who = me(a) ? 'you' : 'your family';
    var H = {
      'not-allowed': ['This charge was not allowed.', 'Federal law says the plan had to pay this in full. You should not owe a deductible, copay or coinsurance for it, and you have the right to make the plan fix it.'],
      likely: ['This charge was probably not allowed.', 'On what you told us, federal law says the plan had to pay this in full. One or two answers were uncertain; they are listed below. It is worth an appeal.'],
      state: ['Federal law does not stop this charge, but your state’s law may.', 'The federal free-screening rule does not reach this bill. Your state has its own law on breast imaging costs, and it may.'],
      unsettled: ['This one is unsettled, and worth challenging.', 'The rule is new and its edges have not been tested. There is a fair argument the plan had to pay in full.'],
      allowed: ['As far as we can tell, the plan was allowed to charge this.', 'We would rather tell you that plainly than send you into an appeal you are unlikely to win. There are still things worth doing, listed below. And the routine screening mammogram itself is free for women 40 and over on almost every plan, whatever happened with this bill.']
    }[best];
    var summary = H[1] + (mixed ? '\n\nThe answer is not the same for every part of the bill. Each part is set out below.' : '');

    var notes = [];
    if (a.sex === 'man') notes.push({ kind: 'info', text: 'About men: the federal screening rule is written for women. A man’s breast imaging is diagnostic under federal law, and the plan’s ordinary deductible and coinsurance apply unless a state law says otherwise. The checks on this page (your state’s law, and how the claim was coded) are the ones that can still change the bill.' });
    if (a.hdhp === 'yes' && best !== 'allowed') notes.push({ kind: 'info', text: 'About high-deductible plans: the plan may tell you it has to apply the deductible to keep the HSA legal. That is wrong for this. Preventive care is exempt from the deductible in an HSA plan, and the IRS has said that breast cancer screening for people not diagnosed with breast cancer, including MRI and ultrasound, counts as preventive care.', cites: [SRC.irs] });
    if (who && !me(a)) notes.push({ kind: 'info', text: 'Because the patient is someone else: if she or he is an adult, the plan may not discuss the claim with you, or accept your appeal, without written permission. The letters include a line for the patient to sign. A parent can act for a child under 18 without it.' });

    var winnable = best !== 'allowed';
    if (winnable && (a.planType === 'job' || a.planType === 'govjob')) notes.push({ kind: 'info', text: 'Get the plan’s own words. Ask the employer’s benefits office, in writing, for the Summary Plan Description (the plan booklet). For a job plan at a company or nonprofit, the plan administrator must send it within 30 days of a written request. Its first pages usually say whether the plan is self-funded, and its preventive-care section is what the appeal should quote: the appeal is a claim for a benefit the plan promised, and the plan’s own words outrank any coding table used to process claims. There is a space for that quote on the letters page.', cites: [SRC.spd] });
    if (winnable) notes.push({ kind: 'info', text: 'Keep everything, from today. Save the Explanation of Benefits, any cost estimate the plan gave you before the visit, and every message in the plan’s website as a PDF the day you get it, because messages on a website may not stay there. Keep a one-page log: the date, who you spoke to, what they said, and the reference number. Plans do lose appeals, and your log and receipts are what prove the dates.' });
    var reg = regulator(a);
    var exhausted = a.planType === 'job' ? SRC.deemed.t : SRC.external.t;
    var steps = winnable ? [
      'Ask the billing office to put the account on hold while you appeal. Most will, and a bill under appeal should not go to collections. There is a short letter for this. A callback usually produces two or three bills from different offices (the imaging center, the radiologist, sometimes a lab); send the note to each one, and list every claim number in the appeal.',
      'Send the appeal letter to the plan. You have at least 180 days from the date on the Explanation of Benefits. Send it a way that gives you a receipt: certified mail, a fax with its confirmation page, or the plan’s website with a screenshot of the upload and its date. Keep the receipt and a copy of the letter.',
      'Within two weeks, make sure the plan has confirmed in writing that it received the appeal and has given you an appeal reference number. If it has not, call, ask for both, and write down the date, the name and the number. The appeal letter asks for this confirmation.',
      'The plan must answer a written appeal within 60 days (30 days for each level if the plan has two levels). Put the deadline on your calendar. If it passes with no decision, the rules treat the appeal as finished (' + exhausted + '): write down the date. That opens the regulator, external review and court, and the plan cannot later say you skipped a step. If the plan says it has no record of your appeal after your 180 days have run, do not file a “new” appeal; send your receipt and insist on the original date.',
      'If the plan says no, or does not answer, complain to ' + reg.name + ': ' + reg.how + ' Expect an informal inquiry: the person assigned can question the plan but cannot order it to pay. Ask for copies of everything the plan sends them, and if they propose closing the file without a decision, ask in writing for a supervisor’s review. You may also have the right to an “external review” by an independent reviewer; you must ask within four months of the plan’s final answer, and the plan’s denial letter must tell you how.',
      'If the bill goes to collections anyway, dispute it in writing within 30 days of the collector’s first notice and ask the collector to verify the debt (' + SRC.fdcpa.t + '). Send a copy of the hold letter and the appeal receipt. Some states bar medical debt from credit reports; your state attorney general’s office can tell you.',
      a.sex === 'man' ? 'If a doctor orders more imaging, go. You now know how to deal with the bill.' : 'Book the next screening anyway. The mammogram itself is free, and now you know how to deal with what comes after.'
    ] : [
      'Ask the imaging center for an itemized bill with procedure and diagnosis codes, and check that it describes what really happened. A wrong code (for example, “lump” when there was none) can turn a free screening into a charge. There is a short letter for this.',
      'Ask the imaging center about financial assistance and interest-free payment plans. Nonprofit hospitals are required to have a financial assistance policy.',
      'If you have an HSA or FSA, this bill qualifies.',
      a.sex === 'man' ? 'If a doctor ordered this imaging to check a symptom, it was the right thing to do, and the cost should not put you off following up.' : 'Please do not skip the next routine mammogram over this. For women 40 and over that screening is free on almost every plan, and for plan years starting in 2026 so are the pictures needed to finish it.'
    ];
    var letters = winnable ? ['appeal', 'hold', 'complaint'] : ['billing'];
    return { verdict: best, headline: H[0], summary: summary, items: items, stateNote: stateNote(a), eob: eobFindings(a, winnable), notes: notes, steps: steps, letters: letters, regulator: reg };
  }

  /* ---------------- Booking: does the place matter? ----------------
     Every answer here comes from federal() and stateCheck() above, run on the
     answer set bookAnswers() builds for the appointment month. */
  var MAY_CHARGE = 'the plan may charge its deductible, copay or coinsurance';
  var SYMPTOM_LATER = 'Imaging for a symptom later, such as a lump: ';
  var SUPPLEMENTAL_LINE = 'Extra screening for dense breasts or higher risk: ';

  /* A "parity" law only matches what the plan charges for its routine mammogram. */
  function parityLaw(law) { return law.parity === true; }
  function dedupe(cites) {
    var seen = {};
    return cites.filter(function (c) { if (seen[c.u]) return false; seen[c.u] = true; return true; });
  }

  /* A law that never removes a deductible on an HSA plan (today Maryland). */
  function hsaAlways(law) { return law.hsaAlways === true; }
  /* Callback and supplemental imaging on an HSA plan: the law's HSA exception should not bite,
     because IRS Notice 2024-75 lets the plan pay for breast cancer screening before the deductible.
     This is how stateNote() reads these laws for the bill path. */
  function irsApplies(law, a, svc) {
    return (svc === 'callback' || svc === 'supplemental') && !!law.hsaCarveOut && !hsaAlways(law) && a.hdhp !== 'no';
  }
  function yearAfter(iso) { return (+iso.slice(0, 4) + 1) + iso.slice(4); }
  var IRS_SENTENCE = 'It has an exception for HSA-type high-deductible plans, but the IRS has said breast cancer screening for people not diagnosed with breast cancer, including MRI and ultrasound, counts as preventive care that a high-deductible plan may pay before the deductible.';

  /* Does a state law stop the plan charging for svc? v: 'yes' | 'no' | 'unsure'.
     'no' carries the reason it falls short; 'unsure' lists what to find out. */
  function stateBars(b, a, svc) {
    var s = b.planType === 'fehb' ? null : stateCheck(a, svc);
    if (!s) return { v: 'no', s: null };
    var law = s.law, no = null, unsure = [];
    if (a.sex === 'man' && law.sexNeutral === null) unsure.push('men');
    if (s.reg === 'unsure') unsure.push('reg');
    var dx = svc === 'symptom' || svc === 'history';
    if (a.hdhp !== 'no') {
      if (hsaAlways(law)) { if (a.hdhp === 'yes') no = 'hsa'; else unsure.push('hsa'); }
      /* For symptom or past-cancer imaging the exception may let an HSA plan charge the deductible.
         IRS Notice 2024-75 does not reach this imaging, so an exception we have not confirmed
         either way (hsaCarveOut null) is not read as "no exception". */
      else if (law.hsaCarveOut && dx) unsure.push(a.hdhp === 'yes' ? 'hsaUses' : 'hsaMaybe');
      else if (law.hsaCarveOut === null && dx) unsure.push(a.hdhp === 'yes' ? 'hsaUnknown' : 'hsaMaybeUnknown');
    }
    /* A law written for testing after a mammogram may not reach a symptom or past-cancer visit. */
    if (law.scope === 'followup' && dx) unsure.push('followup');
    /* A law reaches a job plan from the first plan year that begins on or after its start date,
       which can be up to a year later than the date itself. Plans bought yourself run by calendar year. */
    if ((a.planType === 'job' || a.planType === 'govjob') && law.effective && a.date < yearAfter(law.effective)) unsure.push('planYear');
    if (parityLaw(law)) {
      var fs = federal(bookAnswers(b, 'screening'), 'screening');
      if (fs.v === 'allowed') no = no || 'parity';
      else if (fs.v === 'likely' && a.grandfathered === 'unsure') unsure.push('grandfathered');
    }
    if (no) return { v: 'no', s: s, no: no };
    if (unsure.length) return { v: 'unsure', s: s, unsure: unsure };
    return { v: 'yes', s: s };
  }

  function lawText(s, a, visit) {
    var law = s.law;
    var covers = law.covers === 'both' ? 'diagnostic and supplemental breast imaging' : law.covers + ' breast imaging';
    var t = s.st.name + ' has a law that limits what a plan may charge for ' + covers + ' when an insurance company pays the claims (' + law.cite + ').';
    if (law.effective) t += ' It applies to plans issued or renewed on or after ' + pretty(law.effective) + '.';
    var note = law.note && (visit === 'callback' || !law.noteCallbackOnly);
    if (note) t += ' ' + law.note;
    else if (parityLaw(law)) t += ' It says this imaging must be covered no less favorably than the plan’s routine mammogram.';
    if (a.sex === 'man' && law.sexNeutral === true) t += ' Its wording is not limited to women, so it should reach a man’s breast imaging.';
    if (irsApplies(law, a, visit)) t += ' ' + IRS_SENTENCE;
    t += law.confidence === 'read' ? ' We read this law in full on the state’s own website on ' + LAST_CHECKED + '.'
      : ' We have not read this law in full. Follow the link and read it before you rely on it.';
    return t;
  }

  /* Why the federal rule does not settle this visit. Never says "callback" or
     "screening" unless the visit is a callback. */
  function fedShort(a, visit, f) {
    if (visit === 'callback') {
      if (f.v === 'likely') return 'If your plan is not grandfathered (most are not), federal law ' + (a.age === '75plus' ? 'should make' : 'makes') + ' extra pictures after a callback free at any in-network place. A grandfathered plan is exempt from that rule.';
      if (a.grandfathered === 'yes') return 'Your plan says it is grandfathered. A grandfathered plan is exempt from the federal rule that makes extra pictures after a callback free.';
      if (a.age === 'u40') return 'The federal rule that makes extra pictures after a callback free covers women 40 and older. Under 40, ' + MAY_CHARGE + ' for them.';
      return 'Federal law does not make extra pictures after a callback free for your plan.';
    }
    if (a.sex === 'man') return 'The federal rule that makes some breast imaging free is written for women. Under federal law a man’s mammogram is diagnostic care, so ' + MAY_CHARGE + '.';
    if (visit === 'history') return 'A mammogram to keep watch after a past breast cancer is not covered by the federal rule that makes routine mammograms free, so ' + MAY_CHARGE + '.';
    return 'A mammogram ordered because of a symptom is diagnostic care under federal law, so ' + MAY_CHARGE + '.';
  }

  /* What state law says when it does not protect this visit. */
  function stateShort(b, a, svc, sb) {
    if (b.planType === 'fehb') return 'State insurance laws do not apply to federal employee plans.';
    var st = STATES[a.state];
    if (sb.s) {
      var t = lawText(sb.s, a, svc);
      if (sb.no === 'hsa') return /HSA/.test(t) ? t : t + ' It lets an HSA-type high-deductible plan charge the deductible first.';
      if (sb.no === 'parity') return t + ' Your plan does not have to make its routine mammogram free for you, so this law may not stop a charge here.';
      return t;
    }
    if (!st) return '';
    if (stateRegulated(a) === 'no') return 'State laws on breast imaging costs do not apply to a plan the employer pays for itself (self-funded). Only federal law decides this.';
    var law = st.law, date = a.date;
    if (!law) return 'We did not find a ' + st.name + ' law that limits this charge.';
    if (law.effective && date < law.effective) return st.name + ' has a law on this (' + law.cite + '), but it does not take effect until ' + pretty(law.effective) + ', after your appointment.';
    if (a.sex === 'man' && law.sexNeutral === false) return 'The ' + st.name + ' law on breast imaging costs is written for women, so it does not reach a man’s mammogram.';
    return 'The ' + st.name + ' law on breast imaging costs (' + law.cite + ') does not cover this kind of imaging.';
  }

  var FIND = {
    grandfathered: function () { return 'Whether your plan is grandfathered. A grandfathered plan has to say so in its booklet, in that word. The plan or HR can tell you.'; },
    reg: function (a, s) {
      if (a.planType === 'govjob' && a.funding === 'self') return 'Whether ' + s.st.name + ' applies its breast imaging law to public employee plans. The state insurance department can tell you.';
      return 'Whether an insurance company or the employer pays the claims. Ask HR or the benefits office: “Is our health plan self-funded or fully insured?”' + (a.planType === 'govjob' ? ' If the employer pays, ask the ' + s.st.name + ' insurance department whether the state applies its breast imaging law to public employee plans.' : '');
    },
    hsa: function () { return 'Whether your plan is a high-deductible plan, the kind that goes with a Health Savings Account (HSA). The plan booklet or the insurance card usually says.'; },
    hsaMaybe: function () { return FIND.hsa(); },
    hsaUses: function (a, s) { return 'Whether your plan charges the deductible for this imaging under the ' + s.st.name + ' law’s exception for HSA-type high-deductible plans. Ask the plan to show you where its booklet says so.'; },
    men: function (a, s) { return 'Whether the ' + s.st.name + ' law reaches a man’s breast imaging. The state insurance department can tell you.'; },
    hsaUnknown: function (a, s) { return 'Whether the ' + s.st.name + ' law lets an HSA-type high-deductible plan charge the deductible for this imaging. We have not confirmed whether this law has an exception for HSA plans. The plan or the state insurance department can tell you.'; },
    hsaMaybeUnknown: function (a, s) { return FIND.hsa() + ' If it is, ask the plan or the ' + s.st.name + ' insurance department whether the law lets the plan charge the deductible for this imaging. We have not confirmed whether this law has an exception for HSA plans.'; },
    followup: function (a, s) {
      var what = has(a, 'history') ? 'imaging to keep watch after a past breast cancer' : 'imaging ordered because of a symptom';
      return 'Whether the ' + s.st.name + ' law reaches this imaging. It is written for testing a provider finds necessary after a mammogram, and we cannot tell if it reaches ' + what + '. The plan or the state insurance department can tell you.';
    },
    planYear: function (a, s) { return 'Whether your plan’s year began on or after ' + pretty(s.law.effective) + '. The ' + s.st.name + ' law reaches plans issued or renewed on or after that date. The plan booklet or HR can tell you when your plan year starts.'; }
  };
  var IF_CLAUSE = {
    grandfathered: 'your plan is not grandfathered',
    reg: 'an insurance company pays the claims',
    hsa: 'your plan is not an HSA-type high-deductible plan',
    hsaMaybe: 'your plan does not charge the deductible under the law’s exception for HSA-type high-deductible plans',
    hsaUses: 'your plan does not use the law’s exception for HSA-type high-deductible plans',
    hsaUnknown: 'the law does not let an HSA-type high-deductible plan charge the deductible for this imaging',
    hsaMaybeUnknown: 'the law does not let your plan charge the deductible for this imaging as an HSA-type high-deductible plan',
    followup: 'the law reaches this imaging',
    planYear: function (s) { return 'your plan’s year began on or after ' + pretty(s.law.effective); },
    men: 'the law’s wording reaches men'
  };
  function ifClauses(sb) {
    var c = sb.unsure.map(function (k) { var x = IF_CLAUSE[k]; return typeof x === 'function' ? x(sb.s) : x; });
    if (c.length < 3) return c.join(' and ');
    return 'all of these are true: ' + c.slice(0, -1).join('; ') + '; and ' + c[c.length - 1];
  }
  function onlyIf(sb) {
    return sb.s.st.name + ' law (' + sb.s.law.cite + ') stops that charge only if ' + ifClauses(sb) + '.';
  }

  /* The two things that can still cost money when a callback is protected. */
  function bookLines(b) {
    return ['symptom', 'supplemental'].map(function (svc) {
      var a = bookAnswers(b, svc), f = federal(a, svc), sb = stateBars(b, a, svc);
      var head = svc === 'symptom' ? SYMPTOM_LATER : SUPPLEMENTAL_LINE, t;
      if (sb.v === 'yes') {
        t = head + sb.s.st.name + ' law covers this too (' + sb.s.law.cite + '), so it should cost you nothing at any in-network place' + (svc === 'supplemental' ? ', as long as it meets the law’s conditions.' : '.');
        if (irsApplies(sb.s.law, a, svc)) t += ' ' + IRS_SENTENCE;
      } else {
        t = head + (f.v === 'unsettled'
          ? 'whether federal law makes this free is not settled. The rule covers imaging needed “to complete the screening process,” and an extra ultrasound or MRI with no finding on the mammogram may not count. The place can change what you pay.'
          : 'federal law lets the plan charge its deductible, copay or coinsurance, so the place can change what you pay.');
        if (sb.v === 'unsure') t += ' ' + onlyIf(sb);
        else if (sb.no === 'hsa') t += ' The ' + sb.s.st.name + ' law on this has an exception for HSA-type high-deductible plans.';
      }
      var lc = f.cites.concat(sb.s ? [{ t: sb.s.law.cite, u: sb.s.law.url }] : []);
      if (sb.s && irsApplies(sb.s.law, a, svc)) lc.push(SRC.irs);
      return { svc: svc, text: t, cites: dedupe(lc) };
    });
  }

  function bookMedicare(b, a, r) {
    var cb = r.visit === 'callback';
    var p = [];
    if (r.screeningFree) p.push('Under Original Medicare, your screening mammogram costs you nothing if the place accepts assignment, which means it agrees to accept the payment amount Medicare approves and not to bill you for more than the Medicare deductible and coinsurance.');
    if (a.medicareKind === 'advantage') {
      p = [(cb ? 'Extra pictures after a callback are billed as a diagnostic mammogram. ' : 'This mammogram is billed as a diagnostic mammogram. ') +
        'Medicare Advantage plans set their own amounts for a diagnostic mammogram, so what you pay depends on your plan and on the place. Your plan may offer a cost estimator on its website. If not, its member services can tell you what you would pay at each place in its network. The plan’s Evidence of Coverage lists what it charges.'];
      r.answer = 'matters'; r.compare = 'dollars';
    } else {
      p.push((cb ? 'Extra pictures after a callback are billed as a diagnostic mammogram. For those, you' : 'Under Original Medicare, this is a diagnostic mammogram. You') +
        ' pay 20% of the Medicare-approved amount after you meet the Part B deductible. Medicare says what you could owe depends on “the type of facility” and where you get the test.');
      r.compare = 'hospital-only';
      if (a.medigap === 'yes') {
        r.answer = 'probably-same';
        p.push('You told us you have a Medigap policy or other coverage that pays that 20%. So the place probably does not change what you pay. If you are not sure what that coverage pays, its member services can tell you.');
      } else {
        r.answer = 'matters';
        p.push('So the place can change what you pay.');
        if (a.medigap === 'unsure') p.push('Check whether you have a Medigap policy or other coverage, such as a retiree plan or Medicaid, that pays the 20%. If you do, the place probably does not change what you pay.');
      }
    }
    r.why = p.join('\n\n'); r.cites = [SRC.medicare];
  }

  function bookPrivate(b, a, r) {
    var visit = r.visit, fehb = b.planType === 'fehb';
    var f = federal(a, visit), sb = stateBars(b, a, visit);
    var unsureInputs = a.grandfathered === 'unsure';
    var cites = f.cites.slice(), find = [], p = [], last = null;
    if (fehb) cites.push(SRC.opm);
    if (sb.s) cites.push({ t: sb.s.law.cite, u: sb.s.law.url });
    if (sb.s && irsApplies(sb.s.law, a, visit)) cites.push(SRC.irs);
    var tg = f.why.split('\n\n').filter(function (x) { return x.indexOf('The task-force recommendation') === 0; });
    var fs = federal(bookAnswers(b, 'screening'), 'screening').v;
    r.screeningFree = a.reason === 'routine' && (fs === 'not-allowed' || fs === 'likely');

    if (f.v === 'not-allowed' || (f.v === 'likely' && !unsureInputs)) {
      r.answer = f.v === 'not-allowed' ? 'free' : 'probably-free'; r.basis = 'federal';
      p.push('Since plan years that began in 2026, federal law treats extra pictures after a callback as part of the free screening. Your plan must pay for them in full at an in-network place: no deductible, no copay, no coinsurance, even though they are billed as “diagnostic.”');
      if (fehb) p.push('Federal employee plans follow this rule too. The Office of Personnel Management requires them to cover the HRSA women’s preventive services “without cost-sharing,” and since 2026 those include the extra pictures needed to finish a screening mammogram.');
      p.push('So the place you choose ' + (f.v === 'likely' ? 'should not' : 'does not') + ' change what a callback costs you, as long as the place is in your plan’s network.');
      if (f.v === 'likely') p.push('We say “should probably” because the guideline covers screening “through at least age 74” and says “age alone should not be the basis for discontinuing screening.” That leaves a plan some room to argue after 75.');
    } else if (sb.v === 'yes') {
      r.answer = 'free'; r.basis = 'state';
      p.push(fedShort(a, visit, f));
      p.push((f.v === 'likely' ? 'Either way, ' : 'But ') + lawText(sb.s, a, visit) + ' Your plan is one it reaches, so ' + (visit === 'callback' ? 'a callback' : 'this mammogram') + ' should cost you nothing at any in-network place.');
    } else if ((f.v === 'likely' && unsureInputs) || sb.v === 'unsure') {
      r.answer = 'cant-tell';
      p.push(fedShort(a, visit, f));
      if (sb.v === 'unsure') p.push(lawText(sb.s, a, visit) + ' But that law helps you only if ' + ifClauses(sb) + '.');
      else { var c = stateShort(b, a, visit, sb); if (c) p.push(c); }
      if (f.v === 'likely' && unsureInputs) find.push(FIND.grandfathered(a));
      (sb.unsure || []).forEach(function (k) { var x = FIND[k](a, sb.s); if (find.indexOf(x) < 0) find.push(x); });
      last = 'The things to find out are listed below. Until you know, treat the place as something that can change what you pay.';
    } else {
      r.answer = 'matters';
      p.push(fedShort(a, visit, f));
      var sc = stateShort(b, a, visit, sb); if (sc) p.push(sc);
      p.push('So what you pay can differ from place to place. A place billed as part of a hospital may add a separate hospital fee.');
    }
    /* The answers above are about follow-up imaging. Where the routine mammogram itself is not free, say so. */
    if (a.reason === 'routine' && !r.screeningFree && !b.calledBack) p.push('The routine mammogram you are booking is a separate question. Federal law does not make it free ' + (a.age === 'u40' && a.grandfathered !== 'yes' ? 'for you' : 'for your plan') + ', so it may cost you something, and its price can differ from place to place.');
    if (tg.length) { p.push(tg[0]); cites.push(SRC.uspstf); }
    if (a.grandfathered === 'yes') { p.push('A grandfathered plan does not have to offer an online cost estimator (45 CFR § 147.211), so you may need to phone the plan to get prices.'); cites.push(SRC.estimator); }
    if (last) p.push(last);

    r.why = p.join('\n\n'); r.cites = dedupe(cites); r.find = find; r.compare = 'dollars';
    if (visit === 'callback' && (r.answer === 'free' || r.answer === 'probably-free')) r.lines = bookLines(b);
  }

  /* The facts of outside(), told before the visit rather than about a bill. */
  var BOOK_OUTSIDE = {
    medicaid: 'Medicaid rules are set state by state, and this tool does not cover them. Most Medicaid programs charge little or nothing for breast imaging. Tell each place you have Medicaid when you book; a provider that accepts Medicaid generally cannot charge you for a covered service.',
    military: 'TRICARE and VA care follow their own rules, which this tool does not cover. TRICARE or the VA can tell you what you would pay.',
    other: 'Short-term plans, health care sharing ministries and fixed-payment plans are not required to follow the federal free-screening rule, so they can usually charge for a mammogram or decline to pay. With no insurance, the imaging center sets the price. Free or low-cost mammograms are available in every state through the CDC’s National Breast and Cervical Cancer Early Detection Program. Call 1-800-232-4636.'
  };

  var BOOK_HEADLINES = {
    'probably-free': 'For your plan, a callback should probably cost you nothing at any in-network place.',
    matters: 'The place matters for you.',
    'cant-tell': 'We can’t tell yet.',
    'probably-same': 'The place probably does not change what you pay.'
  };

  function bookStatus(b) {
    var a = bookAnswers(b, 'callback');
    var visit = a.sex === 'man' ? 'symptom' : a.reason === 'routine' ? 'callback' : a.reason === 'history' ? 'history' : 'symptom';
    var r = { answer: null, headline: '', why: '', cites: [], basis: null, visit: visit, screeningFree: false,
      lines: [], find: [], compare: 'none', askBooked: false, optional: false };
    if (['medicaid', 'military', 'other'].indexOf(b.planType) >= 0) {
      var o = outside(a);
      r.answer = 'outside'; r.headline = o.headline;
      r.why = BOOK_OUTSIDE[b.planType] + '\n\nIf cost is a worry, ask each place what you would owe (its self-pay price, if you would be paying yourself) and whether a separate hospital fee is added on top.';
      r.cites = o.notes.length ? o.notes[0].cites : [];
      return r;
    }
    if (b.planType === 'medicare') {
      /* Medicare.gov says the screening costs nothing where the provider accepts assignment, which is
         an Original Medicare idea. We found no Medicare.gov statement for Advantage plans, so none is made. */
      r.screeningFree = a.reason === 'routine' && a.age !== 'u40' && a.medicareKind === 'original';
      bookMedicare(b, a, r);
    } else {
      bookPrivate(b, bookAnswers(b, visit), r);
    }
    r.headline = r.answer === 'free'
      ? (visit === 'callback' ? 'For your plan, a callback should cost you nothing at any in-network place.' : 'For your plan, this mammogram should cost you nothing at any in-network place.')
      : BOOK_HEADLINES[r.answer];
    /* Someone already called back has no mammogram left to book. */
    r.askBooked = !b.calledBack && a.reason === 'routine' && !r.screeningFree && a.medicareKind !== 'advantage';
    r.optional = !r.askBooked && (r.answer === 'free' || r.answer === 'probably-free' || r.answer === 'probably-same');
    return r;
  }

  /* ---------------- The comparison ---------------- */
  /* One plain number, or null. Never guesses at ranges, words or other formats. */
  function parseDollars(text) {
    var t = String(text === undefined || text === null ? '' : text).trim();
    if (t.charAt(0) === '$') t = t.slice(1);
    t = t.replace(/[,\s]/g, '');
    return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : null;
  }
  function money(n) {
    var s = (Math.round(n * 100) / 100).toFixed(n % 1 === 0 ? 0 : 2).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return '$' + s.join('.');
  }

  var BOOK_ALWAYS = [
    'These are your plan’s estimates, not promises. The bill can still differ.',
    'Do not delay your mammogram over this.',
    'If you change places, ask the old one to send your earlier pictures to the new one, so the new place can compare them.'
  ];

  function compareBooking(b, places) {
    var st = bookStatus(b);
    var names = [];
    places.forEach(function (p, i) {
      var n = String(p.name || '').trim() || 'Place ' + (i + 1), k = n, c = 2;
      while (names.indexOf(k) >= 0) k = n + ' (' + (c++) + ')';
      names.push(k);
    });
    var hospOnly = st.compare === 'hospital-only';
    var res = { names: names, rows: [], lead: [], reading: [], always: BOOK_ALWAYS.slice(), weaker: false, billLink: false };
    if (hospOnly) res.always[0] = 'What a place tells you about its billing is not a promise of what you will pay. The bill can still differ.';
    var cell = function (v) { return v === null || v === undefined ? 'No estimate' : money(v); };
    var yesNoUnsure = function (v, y, n) { return v === 'yes' ? y : v === 'no' ? n : 'Not sure'; };

    /* rows */
    if (hospOnly) {
      res.rows.push({ label: 'Billed as part of a hospital', cells: places.map(function (p) { return yesNoUnsure(p.hospital, 'Yes', 'No'); }) });
    } else {
      res.rows.push({ label: 'In your network', cells: places.map(function (p) { return p.network === 'in' ? 'Yes' : p.network === 'out' ? 'No' : 'Not sure'; }) });
      res.rows.push({ label: 'Diagnostic mammogram', cells: places.map(function (p) { return cell(p.dx); }) });
      if (places.some(function (p) { return p.us !== null && p.us !== undefined; }))
        res.rows.push({ label: 'Breast ultrasound', cells: places.map(function (p) { return cell(p.us); }) });
      if (st.askBooked) res.rows.push({ label: 'The mammogram you are booking', cells: places.map(function (p) { return cell(p.booked); }) });
      res.rows.push({ label: 'Separate hospital fee', cells: places.map(function (p) { return yesNoUnsure(p.hospital, 'Can be added', 'Not expected'); }) });
    }

    /* lead */
    if (!hospOnly) places.forEach(function (p, i) {
      if (p.network === 'out') res.lead.push(names[i] + ' is not in your network (out of network). That outweighs everything else on this page: out of network, you can pay much more. Ask your plan what you would owe there before you book.');
      else if (p.network === 'unsure') res.lead.push('Check with your plan whether ' + names[i] + ' is in your network before you book. That changes what you pay more than anything else on this page.');
    });
    if (st.screeningFree) res.lead.push(b.planType === 'medicare'
      ? 'Your screening mammogram is free at any place that accepts Medicare’s approved amount (accepts assignment).'
      : 'Your screening mammogram is free at any in-network place' + (b.sex === 'tgnb' ? (me(b) ? ' if you were assigned female at birth.' : ' if the person having it was assigned female at birth.') : '.'));
    res.lead.push(st.headline);
    res.billLink = st.visit === 'callback' && (st.answer === 'free' || st.answer === 'probably-free');
    if (res.billLink) res.lead.push('If a cost estimator shows a diagnostic price for a callback, that should not be what you pay for a callback after a screening mammogram.');

    /* reading */
    var hospNames = names.filter(function (n, i) { return places[i].hospital === 'yes'; });
    var covered = st.answer === 'free' || st.answer === 'probably-free';
    if (hospOnly) {
      res.reading.push('Medicare says what you could owe depends on “the type of facility” and where you get the test. A place billed as part of a hospital can add a separate hospital fee.' +
        (hospNames.length ? ' You told us ' + joinNames(hospNames) + (hospNames.length > 1 ? ' bill' : ' bills') + ' as part of a hospital.' : '') +
        ' Ask each place how it bills a diagnostic mammogram, and what you would owe.');
      if (places.length < 2) res.reading.push('Add a second place to compare.');
    } else if (places.length < 2) {
      res.reading.push('Add a second place to compare.');
    } else {
      /* The mammogram being booked, where it is not free: its own estimates come first. */
      if (st.askBooked) res.reading.push(difference(places, names, 'booked', 'For the mammogram you are booking') ||
        'The mammogram you are booking may cost you something, and its price can differ from place to place. Get your plan’s estimate for it at each place to compare.');
      /* Is imaging for a symptom, later, also covered by state law? Only asked after a protected callback. */
      var symptomSb = res.billLink ? stateBars(b, bookAnswers(b, 'symptom'), 'symptom') : null;
      var symptomProtected = !!symptomSb && symptomSb.v === 'yes';
      var frame = res.billLink ? 'For imaging for a symptom later' : st.visit === 'callback' ? 'If you are called back for more pictures' : 'For this visit';
      var cand = candidates(places, names, 'dx');
      if (covered && st.visit === 'callback' && symptomProtected) {
        var cbBy = st.basis === 'state' ? null : 'federal law ' + (st.answer === 'probably-free' ? 'should cover' : 'covers') + ' a callback';
        var symName = symptomSb.s.st.name;
        res.reading.push('For a callback or imaging for a symptom, the place should ' + (st.answer === 'probably-free' ? 'probably ' : '') + 'not change what you pay: ' +
          (cbBy ? cbBy + ', and ' + symName + ' law covers imaging for a symptom.' : symName + ' law covers both.') + ' We show no price difference for those.');
        var supSb = stateBars(b, bookAnswers(b, 'supplemental'), 'supplemental');
        if (supSb.v !== 'yes') res.reading.push('For extra screening for dense breasts or higher risk, the place can still change what you pay.');
      } else if (covered && st.visit !== 'callback') {
        res.reading.push(st.basis === 'state'
          ? STATES[b.state].name + ' law covers this mammogram at any in-network place, so the place should not change what you pay for it. We show no price difference.'
          : 'This mammogram should cost you nothing at any in-network place, so the place should not change what you pay for it. We show no price difference.');
      } else if (cand.length < 2) {
        res.weaker = true;
        res.reading.push((hospNames.length ? joinNames(hospNames) + (hospNames.length > 1 ? ' are' : ' is') + ' billed as part of a hospital, which makes a higher price for diagnostic imaging more likely there. That is a pattern, not a price. ' : st.askBooked ? 'We cannot show a difference in diagnostic prices between these places. ' : 'We cannot show a difference between these places. ') +
          'Without two estimates this comparison is weaker. Ask each place and your plan what you would owe.');
      } else {
        res.reading.push(difference(places, names, 'dx', frame));
      }
    }
    return res;
  }
  /* Places not out of network that have an estimate for this field. */
  function candidates(places, names, key) {
    var out = [];
    places.forEach(function (p, i) { if (p.network !== 'out' && p[key] !== null && p[key] !== undefined) out.push({ n: names[i], v: p[key] }); });
    return out;
  }
  /* The one computed figure: cheapest place against each other place. null with fewer than two estimates. */
  function difference(places, names, key, frame) {
    var cand = candidates(places, names, key);
    if (cand.length < 2) return null;
    var min = Math.min.apply(null, cand.map(function (c) { return c.v; }));
    var cheapest = cand.filter(function (c) { return c.v === min; }).map(function (c) { return c.n; });
    var dearer = cand.filter(function (c) { return c.v > min; });
    if (!dearer.length) return frame + ', the estimates you entered are the same at ' + joinNames(cand.map(function (c) { return c.n; })) + '.';
    return frame + ', the estimates you entered work out to ' + dearer.map(function (c) {
      return 'about ' + money(c.v - min) + ' less at ' + joinNames(cheapest) + ' than at ' + c.n;
    }).join('; ') + '.';
  }
  function joinNames(list) {
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  /* ---------------- Published prices ---------------- */
  /* The price file is passed in. A figure that is missing or in doubt reads "Price not published". */
  var PRICE_PLANS = ['job', 'govjob', 'individual', 'fehb'];
  var PRICE_SCANS = ['screening', 'diagnostic', 'ultrasound'];
  var PRICE_COLS = ['Screening mammogram', 'Diagnostic mammogram', 'Breast ultrasound'];
  var PRICE_KINDS = { centre: 'Imaging center, one bill', hospital: 'Hospital: facility fee. A reading fee is billed on top.' };
  var UNPUBLISHED = 'Price not published', BILLED_APART = 'Billed separately';

  /* The same day of the month, six months on. Compared as text, so a day the month lacks still works. */
  function sixMonthsAfter(iso) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) + 6;
    if (m > 12) { m -= 12; y += 1; }
    return y + '-' + ('0' + m).slice(-2) + iso.slice(7);
  }
  function pricesOffered(b, prices, today) {
    if (!prices || !Array.isArray(prices.insurers) || !prices.insurers.length) return false;
    if (!Array.isArray(prices.places) || !prices.places.length) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prices.built)) return false;
    return PRICE_PLANS.indexOf(b.planType) >= 0 && today <= sixMonthsAfter(prices.built);
  }
  function priceInsurers(prices) {
    return prices.insurers.map(function (i) { return { v: i.id, t: i.name }; }).concat([{ v: 'other', t: 'Another company' }]);
  }
  function published(c) { return !!c && !c.none && Number.isFinite(c.lo) && Number.isFinite(c.hi); }
  function priceRange(lo, hi) { return lo === hi ? money(lo) : money(lo) + '–' + money(hi); }
  function priceCell(c) {
    if (!published(c)) return UNPUBLISHED;
    return priceRange(c.lo, c.hi) + (c.no3d ? ' (without 3D)' : '') + (c.own ? '*' : '');
  }
  /* Priced first, cheapest first; then figures without 3D; then unpublished. */
  function priceOrder(c) { return !published(c) ? [2, 0] : [c.no3d ? 1 : 0, c.lo]; }

  /* A source's url is the price file, often gigabytes; only page, the publisher's web page, is for a visitor to open. */
  function priceTable(b, prices, insurerId) {
    var ins = prices.insurers.filter(function (i) { return i.id === insurerId; })[0];
    if (!ins) return null;
    var st = bookStatus(b);
    var sortedBy = st.askBooked ? 'screening' : 'diagnostic';
    var own = false, no3d = false;
    var rows = prices.places.map(function (place) {
      var cells = (ins.prices || {})[place.id] || {};
      PRICE_SCANS.forEach(function (scan) { if (!published(cells[scan])) return; if (cells[scan].own) own = true; if (cells[scan].no3d) no3d = true; });
      return { order: priceOrder(cells[sortedBy]), row: { name: place.name, address: place.address, kind: PRICE_KINDS[place.kind],
        cells: PRICE_SCANS.map(function (scan) { return priceCell(cells[scan]); }) } };
    }).sort(function (x, y) {
      return x.order[0] - y.order[0] || x.order[1] - y.order[1] || x.row.name.localeCompare(y.row.name);
    }).map(function (x) { return x.row; });

    var sub = [ins.name + ', “' + ins.network + '” network.', 'Check that your card names this network. Other networks can differ.'];
    /* A note about "these prices" would be untrue over a table that has none. */
    var any = rows.some(function (r) { return r.cells.some(function (c) { return c !== UNPUBLISHED; }); });
    if (!any) sub.push('We could not publish any ' + ins.name + ' prices yet. Ask ' + ins.name + ' what you would pay.');
    else if (ins.note) sub.push(ins.note);
    if (rows.length && rows[0].cells[PRICE_SCANS.indexOf(sortedBy)] !== UNPUBLISHED)
      sub.push('The places are sorted by the “' + PRICE_COLS[PRICE_SCANS.indexOf(sortedBy)] + '” column, lowest price first. Prices without 3D come after the others, and places with no published price come last.');
    var readingCells = PRICE_SCANS.map(function (scan) {
      var fee = (ins.reading || {})[scan];
      var pair = Array.isArray(fee) && fee.length === 2 && fee.every(Number.isFinite);
      return pair ? priceRange(fee[0], fee[1]) : BILLED_APART;
    });

    var notes = [st.headline];
    if (st.screeningFree || st.answer === 'free' || st.answer === 'probably-free')
      notes.push('Where the law makes a scan free for you, you should pay $0 and the figure is what your plan pays.');
    notes.push('For any scan your plan does not pay in full, what you pay depends on your plan. If you have not met your deductible, it can be the whole figure.',
      'A hospital’s figure is its facility fee. The doctor who reads the pictures bills separately' + (readingCells.some(function (c) { return c !== BILLED_APART; }) ? '; the last row shows what this company pays Denver-area radiologists for that.' : '.'),
      '“Price not published” means the contract pays a percentage of the hospital’s charges, the file does not list this place, the figure failed a check, or we could not be sure what the figure covers.');
    if (no3d) notes.push('A mammogram figure includes 3D pictures unless it says “without 3D.” There the file gives no price for the 3D part, so the total may be higher.');
    if (own) notes.push('* This figure is from the hospital’s own price file, because the company’s file gives no dollar price for it.');
    notes.push('If a figure looks wrong, please open an issue on the project page.');

    var always = BOOK_ALWAYS.slice();
    always[0] = 'These are published prices, not promises. The bill can still differ.';

    return { heading: 'Published prices, ' + prices.area, sub: sub, cols: PRICE_COLS.slice(), sortedBy: sortedBy, rows: rows,
      reading: { label: 'Reading fee, billed on top at hospitals', cells: readingCells },
      notes: notes,
      sources: ins.sources.map(function (s) { return { text: s.title + ', dated ' + pretty(s.date), page: s.page || null }; }),
      always: always };
  }

  /* ---------------- Letters ---------------- */
  function pretty(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function detailFields(a) {
    var f = [
      { id: 'yourName', label: 'Your name (the policyholder)' },
      { id: 'address', label: 'Your street address' },
      { id: 'city', label: 'City, state, ZIP' },
      { id: 'phone', label: 'Phone or email' }];
    if (!me(a)) f.push({ id: 'patientName', label: 'Patient’s name' }, { id: 'relationship', label: 'Patient’s relationship to you', hint: 'wife, daughter, partner…' });
    f.push(
      { id: 'planName', label: 'Insurance company or plan name' },
      { id: 'memberId', label: 'Member ID (on the insurance card)' },
      { id: 'claimNumber', label: 'Claim number(s) on the EOB', hint: 'a callback often has two: the imaging center’s and the radiologist’s' },
      { id: 'provider', label: 'Imaging center or hospital', hint: 'if the radiologist bills separately, print the hold note once for each office' },
      { id: 'amount', label: 'Amount you were charged', hint: '$' });
    if (has(a, 'callback') || has(a, 'biopsy')) f.push({ id: 'screenDate', label: 'Date of the routine mammogram that led to the callback', hint: 'for example, March 3, 2026' });
    f.push({ id: 'planPage', long: true, label: 'What the plan booklet says about preventive care, and the page', hint: 'copy the sentence that says preventive care is covered in full, and give its page number — leave blank if you don’t have it' });
    return f;
  }

  function buildLetters(a, r, d) {
    d = d || {};
    var g = function (k, ph) { var v = (d[k] || '').trim(); return v || '[' + ph + ']'; };
    var self = me(a);
    var patient = self ? g('yourName', 'your name') : g('patientName', 'patient’s name');
    var today = pretty(todayISO());
    var dos = a.date ? pretty(a.date) : '[date of service]';
    var from = g('yourName', 'your name') + '\n' + g('address', 'street address') + '\n' + g('city', 'city, state, ZIP') + '\n' + g('phone', 'phone or email');
    var ref = 'Member ID: ' + g('memberId', 'member ID') + '\nClaim number: ' + g('claimNumber', 'claim number') + '\nPatient: ' + patient + '\nDate of service: ' + dos + '\nProvider: ' + g('provider', 'imaging center') + '\nAmount charged to me: ' + g('amount', 'amount');
    var iam = self ? 'I am the policyholder and the patient.' : 'I am the policyholder. The patient, ' + patient + ', is covered under my plan as my ' + g('relationship', 'relationship') + '.';
    var sign = '\n\nSincerely,\n\n\n' + g('yourName', 'your name') + (self ? '' : '\n\n\nPatient’s authorization (needed if the patient is 18 or older):\nI authorize ' + g('yourName', 'policyholder’s name') + ' to act for me in this matter and to receive information about this claim.\n\nSigned: ______________________________  Date: ____________\n' + patient);

    var win = r.items.filter(function (i) { return i.verdict !== 'allowed'; });
    var fed = win.filter(function (i) { return i.basis === 'federal' || i.basis === 'both'; });
    var st = r.items.some(function (i) { return i.basis === 'state' || i.basis === 'both'; }) ? STATES[a.state] : null;
    var list = win.map(function (i) { return SERVICES[i.service].short; });
    var what = list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
    var out = [];

    if (r.letters.indexOf('appeal') >= 0) {
      var p = [];
      p.push(iam + ' I am appealing the plan’s decision to apply cost sharing (deductible, copayment or coinsurance) to the claim above, which was for ' + what + '. I ask that the claim be reprocessed and paid in full.');
      var followup = fed.some(function (i) { return i.service === 'callback' || i.service === 'biopsy'; });
      var suppl = fed.some(function (i) { return i.service === 'supplemental'; });
      if (fed.length) {
        p.push('Federal law requires a non-grandfathered health plan to cover, with no cost sharing, the preventive care and screenings for women in the guidelines supported by the Health Resources and Services Administration (HRSA). 42 U.S.C. § 300gg-13(a)(4); 45 CFR § 147.130(a)(1)(iv); 29 CFR § 2590.715-2713(a)(1)(iv). This applies to insured and self-funded plans alike.');
        if (fed.some(function (i) { return i.service === 'screening'; })) p.push('The HRSA guideline on Breast Cancer Screening for Women at Average Risk recommends screening mammography beginning no later than age 50 and no earlier than age 40, “at least biennially and as frequently as annually.” The mammogram on this claim was a routine screening within that guideline and must be paid in full.');
        if (followup || suppl) p.push('For plan years beginning in 2026, the same HRSA guideline, as updated in December 2024 (89 Fed. Reg. 106522, Dec. 30, 2024), provides: “' + HRSA_QUOTE + '”');
        if (followup) p.push('That is what happened here. The services on this claim were ordered because of the screening mammogram on ' + g('screenDate', 'date of the screening mammogram') + ', in order to complete that screening. They were not ordered because of any symptom. They are therefore part of the screening and must be covered without cost sharing, whatever procedure or diagnosis codes appear on the claim.');
        if (suppl) p.push('The supplemental imaging on this claim was additional imaging needed to complete the screening process for this patient, as the ordering clinician determined. In adopting the update, HRSA stated that it “supports additional testing to complete initial screening, if needed, which may be more common for women with dense breasts.” The imaging falls within the guideline’s words and should be covered without cost sharing.');
        if (followup || suppl) p.push('If the charge resulted from how the claim was coded, please correct it. The Departments of Labor, Health and Human Services and the Treasury have told plans to “review their coding guidelines, claims processing systems, and other relevant internal protocols and make any necessary modifications to ensure that claims for recommended preventive items or services (including items and services that are integral to the furnishing of a recommended preventive item or service) are covered without cost sharing” (ACA FAQs Part 68, October 21, 2024). A code labeled “diagnostic” describes the type of image, not the reason it was taken.');
        if (a.hdhp === 'yes') p.push('This is a high-deductible health plan. That does not change the result. Preventive care is not subject to the deductible in an HSA-qualified plan, and IRS Notice 2024-75 confirms that breast cancer screening for individuals who have not been diagnosed with breast cancer, including MRI and ultrasound, is preventive care for that purpose.');
        if (a.grandfathered === 'unsure') p.push('If the plan contends that it is a grandfathered plan, please send me the plan document page that discloses that status.');
        if (a.age === '75plus') p.push('The guideline states that screening should continue “through at least age 74 years, and age alone should not be the basis for discontinuing screening.”');
      }
      if (st) {
        p.push((fed.length ? 'In addition, ' : '') + st.name + ' law limits the cost sharing a health plan may apply to ' + (st.law.covers === 'both' ? 'diagnostic and supplemental' : st.law.covers) + ' breast imaging. ' + st.law.cite + '. The services on this claim fall within that law' + (fed.length ? '' : ', and I ask that the claim be reprocessed in accordance with it') + '.' + (a.hdhp === 'yes' && st.law.hsaCarveOut && !fed.length ? ' To the extent that law defers to federal HSA rules for screening services, IRS Notice 2024-75 treats breast cancer screening for individuals not diagnosed with breast cancer, including MRI and ultrasound, as preventive care that may be paid before the deductible.' : ''));
      }
      var odd = oddCodes(a);
      if (odd.length) {
        var exact = odd.filter(function (c) { return !/^A code/.test(c.t); }).map(function (c) { return c.t; });
        var open = odd.filter(function (c) { return /^A code/.test(c.t); }).map(function (c) { return c.t.replace(/^A code/, exact.length ? 'a code' : 'a diagnosis code'); });
        var named = (exact.length ? ['the diagnosis code' + (exact.length > 1 ? 's ' : ' ') + joinNames(exact)] : []).concat(open).join(' and ');
        p.push('The claim carries ' + named + '. ' + (self ? 'I' : 'The patient') + ' had no symptom; the imaging was not ordered because of one. ' +
          (fed.length ? 'Coverage of a preventive service does not depend on which diagnosis code the provider’s records system attached to the claim. ' : '') + 'If ' +
          (odd.length > 1 ? 'those codes are' : 'that code is') + ' the reason cost sharing was applied, please say so in your decision and send me the coding policy that says so.');
      }
      var planPage = (d.planPage || '').replace(/\s+/g, ' ').trim();
      if (planPage) p.push('The plan’s own document covers this service. It says: “' + planPage + '” This appeal is a claim for a benefit the plan itself promises, and the plan’s terms govern over any coding table or claims-processing rule used to administer them.');
      var exhaust = a.planType === 'job' ? '29 CFR § 2560.503-1(l)' : '45 CFR § 147.136(b)';
      p.push('Please (1) reprocess this claim with no cost sharing, (2) send a corrected Explanation of Benefits to me and to the provider, (3) refund anything I have already paid, and (4) confirm in writing within ten business days that you have received this appeal, with the appeal reference number and the date by which a decision is due. If you deny this appeal, please state in writing the specific plan provision and the specific legal basis you rely on, and send me, free of charge, copies of all documents, records and coding or payment policies relevant to this claim — including the preventive-care coding policy and code list applied to this claim, and any later version of it — as the claims rules require (29 CFR § 2560.503-1; 45 CFR § 147.136). If no decision is issued within the time those rules allow, I will treat this appeal as exhausted (' + exhaust + ') and pursue the remedies available to me.');
      p.push('I have asked the provider to hold this account while the appeal is pending. A copy of the Explanation of Benefits is enclosed.');
      out.push({ id: 'appeal', title: '1. Appeal letter to the insurance plan',
        intro: 'Send this to the appeals address on the Explanation of Benefits, with a copy of the EOB. Send it a way that gives you a receipt (certified mail, a fax with its confirmation page, or the plan’s website with a screenshot of the upload and its date) and keep a copy. If the plan has not confirmed in writing within two weeks that it received the appeal, call and get a reference number. If the imaging center can give you a note saying the extra pictures were ordered to finish the screening, include it.',
        body: from + '\n\n' + today + '\n\n' + g('planName', 'insurance plan name') + '\nAppeals Department\n[appeals address from the Explanation of Benefits]\n\nRe: Appeal of cost sharing applied to ' + (fed.length ? 'a preventive service' : 'breast imaging') + '\n' + ref + '\n\nTo the Appeals Department:\n\n' + p.join('\n\n') + sign + '\n\nEnclosure: Explanation of Benefits' });
    }
    if (r.letters.indexOf('hold') >= 0) {
      out.push({ id: 'hold', title: '2. Note to the imaging center’s billing office',
        intro: 'Send or hand this to the billing office named on the bill, so the account waits while the plan decides. If you have more than one bill for this visit — the imaging center and the radiologist usually bill separately, and a lab may too — send a copy to each billing office, and ask each to confirm the hold in writing.',
        body: from + '\n\n' + today + '\n\n' + g('provider', 'imaging center') + '\nBilling Office\n[billing address from the bill]\n\nRe: Account on hold pending insurance appeal\nPatient: ' + patient + '\nDate of service: ' + dos + '\nAmount billed to me: ' + g('amount', 'amount') + '\n\nTo the Billing Office:\n\n' + iam + ' I have appealed my health plan’s handling of this claim. The services were ' + (fed.length ? 'preventive care that federal law requires the plan to pay in full' : 'services that the law requires the plan to cover with limited or no cost sharing') + ', and I expect the plan to reprocess the claim.\n\nPlease place this account on hold, and do not send it to collections or report it, while the appeal is pending. I will tell you the outcome.\n\nPlease also send me an itemized bill showing the procedure (CPT/HCPCS) codes and diagnosis codes submitted to the plan.' + (fed.some(function (i) { return i.service === 'callback' || i.service === 'biopsy'; }) ? ' If your records show these services were ordered to follow up a screening mammogram and not because of a symptom, please confirm that the claim says so, and send the plan a corrected claim if it does not.' : '') + sign });
    }
    if (r.letters.indexOf('complaint') >= 0) {
      var rg = r.regulator || {};
      var to = rg.id === 'ebsa' ? 'U.S. Department of Labor\nEmployee Benefits Security Administration' : rg.id === 'unsure' ? '[State insurance department, or U.S. Department of Labor, Employee Benefits Security Administration]' : (STATES[a.state] ? STATES[a.state].name : '[State]') + ' insurance department\nConsumer Complaints';
      var exhaustC = a.planType === 'job' ? '29 CFR § 2560.503-1(l)' : '45 CFR § 147.136(b)';
      out.push({ id: 'complaint', title: '3. Complaint, if the plan says no or does not answer',
        intro: 'Keep this one in reserve. Use it if the plan denies the appeal or 60 days pass with no answer. Most agencies take complaints through an online form; you can paste this text into it. Send it to ' + (rg.name || 'the regulator') + '. Expect an informal inquiry: the person assigned can question the plan but cannot order it to pay. Ask for copies of everything the plan sends them, and if they propose closing the file without a decision, ask in writing for a supervisor’s review.',
        body: from + '\n\n[date]\n\n' + to + '\n\nRe: Complaint about cost sharing applied to breast imaging\nPlan: ' + g('planName', 'insurance plan name') + '\n' + ref + '\n\nTo whom it may concern:\n\n' + iam + ' My health plan applied cost sharing to ' + what + '. I appealed on [date of appeal], sent by [how it was sent]; my receipt is enclosed. The plan [confirmed receipt on (date), reference (number) / has not confirmed receipt]. The plan [denied the appeal on (date) / has not answered].\n\n' +
          (fed.length ? 'Federal law requires non-grandfathered plans to cover the HRSA-supported women’s preventive services without cost sharing (42 U.S.C. § 300gg-13(a)(4); 45 CFR § 147.130). ' + (fed.some(function (i) { return i.service !== 'screening'; }) ? 'For plan years beginning in 2026, the HRSA breast cancer screening guideline includes the additional imaging and pathology needed to complete the screening (89 Fed. Reg. 106522). ' : '') : '') +
          (st ? st.name + ' law also limits cost sharing for these services (' + st.law.cite + '). ' : '') +
          'The plan charged me anyway.\n\nA plan that does not decide an appeal within the time the claims rules allow is treated as having denied it, and the claimant may pursue other remedies (' + exhaustC + '). I ask that you review this claim, obtain the plan’s written decision and the coding policy it applied, and require the plan to reprocess the claim without cost sharing. I am also concerned that the plan’s claims system is applying cost sharing to these services for other members.\n\nCopies of the Explanation of Benefits, my appeal, my proof of sending it and the plan’s response are enclosed.' + sign });
    }
    if (r.letters.indexOf('billing') >= 0) {
      out.push({ id: 'billing', title: 'Letter to the imaging center’s billing office',
        intro: 'This asks for the itemized bill and a check of the coding, and asks about financial help. Send it to the billing address on the bill.',
        body: from + '\n\n' + today + '\n\n' + g('provider', 'imaging center') + '\nBilling Office\n[billing address from the bill]\n\nRe: Request for itemized bill, coding review and financial assistance\nPatient: ' + patient + '\nDate of service: ' + dos + '\nAmount billed to me: ' + g('amount', 'amount') + '\n\nTo the Billing Office:\n\n' + iam + ' Please send me:\n\n1. An itemized bill showing each procedure (CPT/HCPCS) code and each diagnosis code submitted to my health plan for this visit.\n\n2. Confirmation that those codes match the medical record. If the visit was a routine screening with no symptoms, or was ordered to follow up a screening mammogram, please make sure the claim says so, and send my plan a corrected claim if it does not.\n\n3. A copy of your financial assistance policy and application, and information on interest-free payment plans.\n\nPlease hold this account, and do not send it to collections, while you review this request.' + sign });
    }
    return out;
  }

  /* The companies asked about on the callback slip. Only some have a code list in policies.js. */
  var CALLBACK_INSURERS = [
    { v: 'uhc', t: 'UnitedHealthcare' }, { v: 'cigna', t: 'Cigna' }, { v: 'aetna', t: 'Aetna' },
    { v: 'anthem', t: 'Anthem' }, { v: 'kaiser', t: 'Kaiser Permanente' }, { v: 'other', t: 'Another company' }
  ];
  /* A company’s code list, or null when there is none or it was read more than six months ago. */
  function policyFor(insurerId, policies, todayISO) {
    var found = ((policies && policies.insurers) || []).filter(function (p) { return p.id === insurerId; })[0];
    return found && todayISO <= sixMonthsAfter(found.read) ? found : null;
  }

  /* ---------------- Called back: questions and the slip ---------------- */
  var bookQuestion = function (id) { return BOOK_QUESTIONS.filter(function (q) { return q.id === id; })[0]; };
  /* The booking age question, asked about a mammogram that has already happened. */
  function callbackAge() {
    var out = {}, q = bookQuestion('age');
    Object.keys(q).forEach(function (k) { out[k] = q[k]; });
    out.title = function (c) { return 'How old ' + (me(c) ? 'were you' : 'was the person') + ' on the day of the screening mammogram?'; };
    return out;
  }
  var CALLBACK_QUESTIONS = ['who', 'sex'].map(bookQuestion).concat([
    callbackAge(),
    { id: 'symptom', type: 'single',
      title: function (c) { return (me(c) ? 'Do you' : 'Does the person') + ' have any breast symptom, such as a lump, pain or nipple discharge?'; },
      options: [{ v: 'yes', t: 'Yes' }, { v: 'no', t: 'No' }, { v: 'unsure', t: 'Not sure' }] },
    { id: 'told', type: 'single', title: 'What were you told?',
      options: function (c) { return [
        { v: 'finding', t: 'They saw something on the mammogram and want more pictures' },
        { v: 'dense', t: 'The mammogram was normal, but ' + (me(c) ? 'I have' : 'the person has') + ' dense breasts and more screening was suggested' },
        { v: 'unsure', t: 'Not sure' }]; } },
    { id: 'screenDate', type: 'date', optional: true, title: 'When was the screening mammogram?', help: 'Leave blank if you don’t remember.' }
  ], ['planType', 'medicareKind', 'medigap', 'funding', 'grandfathered', 'hdhp', 'state'].map(bookQuestion), [
    { id: 'insurer', type: 'single',
      title: function (c) { return 'Which company’s name is on ' + (me(c) ? 'your' : 'the') + ' insurance card?'; },
      show: function (c) { return privatePlan(c) || c.planType === 'fehb'; },
      options: CALLBACK_INSURERS }
  ]);
  function callbackVisible(c) { return CALLBACK_QUESTIONS.filter(function (q) { return !q.show || q.show(c); }); }

  /* The booking answers for this person, with the visit taken to be this month. */
  function callbackBooking(c, reason, todayISO) {
    var b = {};
    Object.keys(c).forEach(function (k) { b[k] = c[k]; });
    b.reason = reason;
    b.appt = todayISO.slice(0, 7);
    b.calledBack = true;
    return b;
  }

  /* The supplemental line of the booking path, in the shape bookStatus() gives. A state law that
     may not cover dense tissue alone is no ground for saying the exam costs nothing. */
  function denseStatus(b) {
    var line = bookLines(b).filter(function (l) { return l.svc === 'supplemental'; })[0];
    var a = bookAnswers(b, 'supplemental'), sb = stateBars(b, a, 'supplemental');
    var covered = sb.v === 'yes' && sb.s.law.dense === 'yes';
    var answer = covered ? 'free' : sb.v === 'no' ? 'matters' : 'cant-tell', why = line.text;
    /* The line follows a symptom line on the booking path. Alone, it needs no opening and no "too". */
    if (covered) why = why.replace(SUPPLEMENTAL_LINE, '').replace(' law covers this too (', ' law covers this (');
    else if (sb.v === 'yes') why = sb.s.st.name + ' has a law that limits what a plan may charge for extra breast screening (' + sb.s.law.cite + '), and it reaches your plan. ' +
      (sb.s.law.dense === 'unclear' ? 'We have not confirmed whether it covers' : 'But it may not cover') + ' screening done only because of dense breast tissue. ' +
      'Ask the plan before the visit whether it will apply this law to the exam, and what you would owe if it does not.';
    return { answer: answer,
      headline: answer === 'free' ? 'For your plan, this extra screening should cost you nothing at any in-network place, if it meets your state law’s conditions.' : BOOK_HEADLINES[answer],
      /* The rewritten text has no sentence about HSA plans, so it carries no source for one. */
      why: why, cites: sb.v === 'yes' && !covered ? line.cites.filter(function (x) { return x !== SRC.irs; }) : line.cites, basis: answer === 'free' ? 'state' : null, visit: 'supplemental', screeningFree: false,
      lines: [], find: (sb.unsure || []).map(function (k) { return FIND[k](a, sb.s); }), compare: 'none', askBooked: false, optional: false };
  }

  var NO_SYMPTOM_UNSURE = 'The answer above assumes you have no breast symptom. If you have one, the visit is diagnostic care, your plan may charge for it, and the slip does not apply. If you have none, press Back until you reach that question and answer No to get the slip.';

  var UNSURE_TOLD = 'This assumes they saw something on the mammogram. If the mammogram was normal and only dense breasts were mentioned, press Back until you reach that question and change your answer.';

  var SYMPTOM_NO_SLIP = 'With a symptom, the visit is usually billed as diagnostic care rather than as part of the screening, so there is no slip to print. What your plan may charge is above.';

  var MAN_NO_SLIP = 'There is no slip for this case. The federal rule the slip relies on is written for women.';
  var PLAN_NO_SLIP = 'There is no slip for this kind of coverage. The slip is written for job plans, plans you buy yourself and federal-employee plans that follow the federal screening rule.';

  /* The dense slip's state line: what the law says about dense tissue alone. */
  function denseLine(st) {
    var law = st.law, cite = ' (' + law.cite + ')';
    /* The quote's own final stop goes: the sentence ends after the citation. */
    var quoted = law.denseQuote && '“' + law.denseQuote.replace(/\.$/, '') + '”' + cite + '.';
    if (law.dense === 'yes') return st.name + ' law limits what a plan may charge for extra screening for dense breast tissue: ' + quoted + (law.denseNecessary ? ' The exam must be medically necessary.' : '');
    if (law.dense === 'risk') return st.name + ' law limits what a plan may charge for extra screening when its conditions are met: ' + quoted + ' Dense tissue alone may not be enough.';
    if (law.dense === 'partly') return law.denseNote + ' See ' + law.cite + '.';
    return st.name + ' has a law on extra breast screening' + cite + '. We have not confirmed whether dense tissue alone qualifies.';
  }

  /* A real calendar date that is not after today, or a line to fill in. */
  function screenDay(c, todayISO) {
    var d = String(c.screenDate || ''), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    var real = m && new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toISOString().slice(0, 10) === d;
    return real && d <= todayISO ? pretty(d) : '____________';
  }

  /* paid: the status says free, the federal rule reaches the patient and there is a current code list
     to back the sentence about codes. */
  function callbackSay(c, dense, paid, todayISO) {
    var mine = me(c), day = screenDay(c, todayISO);
    var check = 'Which diagnosis code will be on the claim? Please check it before the claim goes out.';
    var none = mine ? 'I have no symptoms.' : 'The patient has no symptoms.';
    if (dense) return [
      'This is extra screening for dense breast tissue. ' + (mine ? 'My' : 'The patient’s') + ' screening mammogram on ' + day + ' was normal. ' + none,
      check];
    return [
      'This is a callback from ' + (mine ? 'my' : 'a') + ' screening mammogram on ' + day + '. ' + none,
      paid ? 'Which diagnosis code will be on the claim? ' + (mine ? 'My' : 'The') + ' plan pays this in full only with certain codes.' : check];
  }

  /* Does the federal follow-up rule reach this patient? */
  function federalReaches(b) {
    var v = federal(bookAnswers(b, 'callback'), 'callback').v;
    return v === 'not-allowed' || v === 'likely';
  }

  function callbackSlip(c, dense, b, policies, todayISO) {
    var mine = me(c), day = screenDay(c, todayISO);
    var svc = dense ? 'supplemental' : 'callback';
    var a = bookAnswers(b, svc), sb = stateBars(b, a, svc);
    var insurer = CALLBACK_INSURERS.filter(function (i) { return i.v === c.insurer && i.v !== 'other'; })[0];
    var policy = insurer ? policyFor(insurer.v, policies, todayISO) : null;
    /* A list we did read, but too long ago to show. */
    var expired = insurer && !policy ? ((policies && policies.insurers) || []).filter(function (p) { return p.id === insurer.v; })[0] : null;

    /* Federal lines only where the federal follow-up rule reaches this patient. */
    var reaches = federalReaches(b), law = [];
    if (reaches) law = dense ? ['Federal law is not settled on extra screening done only because of dense breast tissue.'] : [
      'Since plan years that began in 2026, federal law requires most health plans to pay in full for the imaging and pathology needed to complete a screening mammogram, with no deductible, copay or coinsurance (HRSA Women’s Preventive Services Guidelines, updated December 2024; 45 CFR § 147.130(a)(1)(iv)).',
      'The guideline says: “' + HRSA_QUOTE + '”'];
    /* One short line, not lawText(): the slip has no link for its "read the law" advice. */
    if (sb.v === 'yes') law.push(dense ? denseLine(sb.s.st) : sb.s.st.name + ' law ' + (law.length ? 'also ' : '') + 'limits what a plan may charge for this imaging (' + sb.s.law.cite + ').');
    var applies = 'Please check whether that policy applies to ' + (mine ? 'my' : 'the patient’s') + ' plan.';
    if (dense && policy && policy.groups.some(function (g) { return g.label === 'Dense breasts'; }))
      law.push(policy.name + '’s own policy lists breast-density codes among those it pays as part of a screening.' + (reaches ? '' : ' ' + applies));

    var list = null, noList = null;
    if (policy) {
      var cited = policy.policy + ', ' + policy.number + ', effective ' + pretty(policy.effective) + '; read ' + pretty(policy.read);
      list = {
        /* Dense: the rule is not settled, so the list is never put as a promise to pay. */
        intro: (reaches && !dense
          ? policy.name + ' pays these services as part of a screening when the claim carries one of these diagnosis codes (' + cited + ').'
          : policy.name + '’s preventive care policy lists these diagnosis codes for services it pays as part of a screening (' + cited + ').' + (reaches ? '' : ' ' + applies)) +
          (policy.firstPosition ? ' This policy asks for the listed code to be first on the claim.' : ''),
        groups: policy.groups,
        source: { t: policy.name + ', ' + policy.policy + ' (' + policy.number + ')', u: policy.url },
        read: pretty(policy.read) };
    } else if (expired) noList = 'We read ' + expired.name + '’s code list on ' + pretty(expired.read) + ', and it may have changed since. Please check with the plan which diagnosis codes it pays as part of a screening.';
    else if (!insurer) noList = 'Please check with the plan which diagnosis codes it pays as part of a screening.';
    else if (insurer.v === 'aetna') noList = 'Mammogram Bill Check did not find a published Aetna code list. Aetna tells providers these claims “should be submitted with a preventive diagnosis code” (OfficeLink Updates, December 2025). Please check with the plan which diagnosis codes it pays as part of a screening.';
    else noList = 'Mammogram Bill Check did not find a published code list for ' + insurer.t + '. Please check with the plan which diagnosis codes it pays as part of a screening.';

    return {
      heading: 'For scheduling and billing staff',
      /* Filled in by hand on paper. The site never asks for a name. */
      who: 'Name ____________________   Date of birth ____________',
      statement: dense
        ? (mine ? 'My' : 'The patient’s') + ' screening mammogram on ' + day + ' was normal. ' + (mine ? 'I have' : 'The patient has') + ' dense breast tissue and more screening was recommended. ' + (mine ? 'I have' : 'The patient has') + ' no breast symptoms.'
        : (mine ? 'I was' : 'The patient was') + ' called back after a screening mammogram on ' + day + '. ' + (mine ? 'I have' : 'The patient has') + ' no breast symptoms.',
      law: law,
      requests: [
        'Please ask the ordering provider to note on the order that this imaging is ' + (dense ? 'supplemental screening for dense breast tissue.' : 'to complete the screening mammogram.'),
        'Please check that the diagnosis code on the claim describes ' + (dense ? 'why this imaging was ordered' : 'what the imaging found') + '. ' + (mine ? 'I have' : 'The patient has') + ' no symptom, so no symptom code should be needed.',
        'Please tell ' + (mine ? 'me' : 'the patient') + ' which diagnosis code will be on the claim.'],
      list: list,
      noList: noList,
      closing: 'You choose the code that fits the record. ' + (mine ? 'I am' : 'The patient is') + ' asking only that you check it before the claim goes out.',
      footer: 'From Mammogram Bill Check (mammogram-bill-check.github.io). This is general information, not legal or coding advice.' };
  }

  var CALLBACK_AFTER = [
    'Check the Explanation of Benefits, the statement the insurer sends, for the diagnosis code on the claim.',
    'If there is a charge, ask the imaging center’s billing office to check the code against the record and send the plan a corrected claim.',
    'If that does not fix it, use “I got a bill” on this site.'
  ];

  /* The on-screen caution for a dense slip whose state line is not a plain yes. */
  function denseCaution(st, unsureReach) {
    if (unsureReach && st.law.dense !== 'unclear') return st.name + ' law may not cover extra screening for dense tissue alone, even where it reaches your plan.';
    if (st.law.dense === 'unclear') return 'We have not confirmed whether ' + st.name + ' law covers extra screening for dense tissue alone.';
    return st.name + ' law may not cover extra screening for dense tissue alone. The slip ' + (st.law.dense === 'partly' ? 'says what the law covers.' : 'gives the law’s own terms.');
  }

  /* What a called-back patient is told. The slip is written only for someone who answered
     that there is no symptom. notes: what the patient should know about this answer, including
     why the slip is missing. */
  function callbackResult(c, policies, todayISO) {
    var none = c.sex === 'man' || ['medicare', 'medicaid', 'military', 'other'].indexOf(c.planType) >= 0;
    var kind = c.symptom === 'yes' ? 'symptom' : none ? 'none' : c.told === 'dense' ? 'dense' : 'finding';
    var dense = kind === 'dense';
    var b = callbackBooking(c, kind === 'symptom' ? 'symptom' : 'routine', todayISO);
    var offered = c.symptom === 'no' && (kind === 'finding' || dense);
    var status = dense ? denseStatus(b) : bookStatus(b);
    var say = [], slip = null, notes = [];
    if (c.symptom === 'unsure' && (kind === 'finding' || dense)) notes.push(NO_SYMPTOM_UNSURE);
    if (c.symptom === 'yes' && !none) notes.push(SYMPTOM_NO_SLIP);
    if (none) notes.push(c.sex === 'man' ? MAN_NO_SLIP : PLAN_NO_SLIP);
    if (offered) {
      slip = callbackSlip(c, dense, b, policies, todayISO);
      var paid = (status.answer === 'free' || status.answer === 'probably-free') && federalReaches(b) && !!slip.list;
      say = callbackSay(c, dense, paid, todayISO);
      if (c.told === 'unsure') notes.push(UNSURE_TOLD);
      /* The slip cites a state law exactly when that law stops the charge. */
      var svc = dense ? 'supplemental' : 'callback', sb = stateBars(b, bookAnswers(b, svc), svc);
      if (dense && sb.s && sb.v !== 'no' && sb.s.law.dense && sb.s.law.dense !== 'yes') notes.push(denseCaution(sb.s.st, sb.v !== 'yes'));
      if (sb.v === 'yes' && sb.s.law.confidence !== 'read') notes.push('We have not read ' + sb.s.st.name + '’s law in full. Read it before you rely on it.');
    }
    return { status: status, kind: kind, say: say, slip: slip, after: offered ? CALLBACK_AFTER.slice() : [], notes: notes };
  }

  var api = { LAST_CHECKED: LAST_CHECKED, QUESTIONS: QUESTIONS, SERVICES: SERVICES, CODES: CODES, STATES: STATES, SRC: SRC,
    evaluate: evaluate, buildLetters: buildLetters, detailFields: detailFields, followupInForce: followupInForce,
    planYearStart: planYearStart, stateRegulated: stateRegulated, todayISO: todayISO, pretty: pretty,
    BOOK_QUESTIONS: BOOK_QUESTIONS, bookVisible: bookVisible, bookAnswers: bookAnswers, bookStatus: bookStatus,
    parseDollars: parseDollars, money: money, compareBooking: compareBooking,
    pricesOffered: pricesOffered, priceInsurers: priceInsurers, priceTable: priceTable,
    CALLBACK_INSURERS: CALLBACK_INSURERS, policyFor: policyFor,
    CALLBACK_QUESTIONS: CALLBACK_QUESTIONS, callbackVisible: callbackVisible, callbackResult: callbackResult };
  global.MBC = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
