# Mammogram Bill Check

If you pay for health insurance, the screening mammogram is already covered. This site helps you use it: before you book, it shows whether the place you choose changes what you pay; after a bill, it tells you in five minutes whether the charge was allowed and gives you the letter to fix it.

**Use it here:** https://mammogram-bill-check.github.io/. No account, no download, nothing to install.

## Why this exists

The point is prevention. Breast cancer found at a screening is far more survivable than breast cancer found as a lump, and the single most predictable reason people put off a screening or skip the callback is the fear of a bill. Federal law already says the screening is free, and since 2026 so is the imaging to finish it. When a carrier's code table charges the deductible anyway, the next screening gets postponed — and the one after that. This tool exists so that nobody in a household decides against a mammogram because of last year's bill.

The research says the fear is real, and that it changes what women do:

- **Even small charges lower mammogram rates.** A study of 366,475 women in 174 Medicare managed-care plans found: "Biennial screening rates were 8.3 percentage points lower in cost-sharing plans than in plans with full coverage," and concluded that "relatively small copayments were associated with significantly lower mammography rates among women who should undergo screening mammography according to accepted clinical guidelines." Trivedi AN, Rakowski W, Ayanian JZ. *Effect of cost sharing on screening mammography in Medicare health plans.* New England Journal of Medicine. 2008;358(4):375-383. [doi:10.1056/NEJMsa070929](https://doi.org/10.1056/NEJMsa070929)

- **Women say they would skip the follow-up if it cost money, and some would skip the screening itself.** Researchers surveyed 932 patients arriving for breast imaging at Boston Medical Center. As the Radiological Society of North America reported: "When asked whether they would skip indicated imaging if they knew they had to pay a deductible, of 714 respondents, 151 (21.2%) said they would skip imaging, 424 (59.4%) said they would not skip imaging, and 139 (19.5%) were undecided." Asked whether they would forgo the screening mammogram if they knew they would have to pay a deductible for follow-up tests, "of 707 respondents, 129 (18.3%) said they would skip the screening mammography exam." Ngo M, Qureshi M, Kim G, Fishman MDC, Slanetz PJ. *Effect of a High-Deductible Health Plan on Patients' Willingness to Undergo Indicated Breast Imaging.* Radiology. 2023;307(4):e222952. [doi:10.1148/radiol.222952](https://doi.org/10.1148/radiol.222952); quotations from the [RSNA summary of the paper](https://www.rsna.org/news/2023/april/deductible-leads-to-skipped-breast-follow-up).

- **And the claims data show they do.** Among 230,845 commercially insured women who had a screening mammogram, "women underwent significantly fewer subsequent breast imaging procedures in dominantly copay (24 [95% CI, 11-37] procedures per 1000 women) and dominantly deductible (16 [95% CI, 5-28] procedures per 1000 women) plans compared with coinsurance plans," the plan type with the lowest out-of-pocket costs. The authors conclude: "Despite policies designed to remove financial barriers to access for breast cancer screening, significant financial barriers remain for women at risk of breast cancer." Hughes DR, Espinoza W, Fein S, Rula EY, McGinty G. *Patient Cost-Sharing and Utilization of Breast Cancer Diagnostic Imaging by Patients Undergoing Subsequent Testing After a Screening Mammogram.* JAMA Network Open. 2023;6(3):e234893. [doi:10.1001/jamanetworkopen.2023.4893](https://doi.org/10.1001/jamanetworkopen.2023.4893)

## Questions

Nobody here can see your information; the site stores nothing and sends nothing. If it helps you, tell someone who carries the insurance for their family.

If you have a question or spot something wrong, open an issue on this repository. Issues are public, so please don't include your name, your plan details, or anything from your bill.

## What the site does

It asks up to thirteen plain questions, one per screen:

1. **Who had the imaging?** Me, or someone on my plan. Everything after is the same either way; the letters are written from the policyholder and name the patient.
2. Whether the patient is a woman or a man, and the patient's age.
3. What the bill is for: the routine mammogram, extra pictures after a callback, a biopsy, extra screening for dense breasts, imaging for a symptom, or follow-up after a past cancer.
4. The date, the kind of plan, who pays the claims, when the plan year starts, whether the plan is "grandfathered," whether it is a high-deductible (HSA) plan, whether the imaging center was in-network, and the state.
5. Which billing codes appear on the Explanation of Benefits.

Then it gives a plain answer for each part of the bill, with the law it rests on and a link to that law:

- **Not allowed** or **probably not allowed**: federal law required the plan to pay in full.
- **State law may cover**: federal law does not reach the bill, but the state has its own law.
- **Unsettled**: the rule is new and this use of it has not been tested.
- **Probably allowed**: said plainly, with what is still worth doing.

It also reads the codes on the Explanation of Benefits and says what they show, such as a routine screening billed under a diagnostic code, or a "lump" diagnosis on a visit where there was no lump.

Last, it writes up to three letters, ready to print: an appeal to the plan, a note asking the imaging center to hold the bill, and a complaint to the right regulator if the plan says no.

## Before you book

The site has a second path for people who have not had the mammogram yet: **I’m about to book a mammogram**. It tells you whether the place you choose can change what you pay, and if it can, it lays the prices you collect from your plan side by side. The point is the same as the rest of the site: nobody should put off a screening because they are afraid of a bill. It never suggests waiting, and it never says hospital care is worse.

How it works: a few plain questions about who the mammogram is for, why, and what kind of plan you have. It applies the same federal and state rules as the bill path and says whether your screening should be free, whether a callback should be free, or whether the place can matter. If the place can matter, you ask your plan’s own cost estimator for a price at each place (most plans must offer one under 45 CFR § 147.211, [eCFR](https://www.ecfr.gov/current/title-45/section-147.211); it covers group and individual market plans, but not grandfathered plans, Medicare Advantage, Original Medicare or Medicaid), type in what it shows, and the site puts the places side by side. For Medicare it asks whether a place bills as part of a hospital, since that can change what you pay. Nothing you type, including place names and amounts, is stored or sent anywhere; it disappears when you close the tab.

Limits, stated on the site too:

- **Estimates can be wrong or out of date.** They come from your plan. They are not promises, and the bill can still differ.
- **Not every plan has an estimator.** Grandfathered plans and Medicare Advantage plans are not required to offer one, and Original Medicare and Medicaid do not. The site says so and tells you what to do instead.
- **A plan’s tool can show a price where the law says there should be none.** An estimator may show a price for a diagnostic mammogram even where the law makes a callback free. The site tells you which applies to you.
- **The site cannot see how a place bills.** It cannot tell whether a place bills as a hospital. It relies on what your plan’s tool shows or what the place tells you.

### Published prices in the Denver area

If you have a private plan and are booking in the Denver area, you can also see published prices. You pick the company on your insurance card, and the site lists named imaging centers and hospitals with the price that company has agreed to pay each one for a screening mammogram, a diagnostic mammogram and a breast ultrasound. There are five companies, with one network each: Anthem, Cigna, Aetna, UnitedHealthcare and Kaiser Permanente. The figures come from the files insurers and hospitals are required to publish, and a table with prices names the files they came from, with their dates. They are kept in [`prices.js`](prices.js), which loads with the page, so looking at them sends nothing anywhere.

Limits of the published prices:

- **They are not your bill.** A published price is what the insurer agreed to pay the place. What you pay depends on your plan. Where the scan should be free, the figure is what your plan pays.
- **They are for one network per company.** Check that your card names the network on the table. Other networks can differ.
- **They cover one area and a short list of places.** A place that is not listed is not better or worse; it is only not listed.
- **Some prices are missing.** Some contracts pay a percentage of a hospital’s charges, some files leave a place out, and some figures failed a check or looked wrong to the person reviewing them. The table then says “Price not published.” In the current file 69 of the 195 possible figures are published, none of them for Kaiser. The reason for each one is in [`left-out.json`](tools/prices/left-out.json).
- **A hospital’s figure leaves out the reading fee.** The doctor who reads the pictures bills separately. Where the insurer’s file gives those fees, the table’s last row shows the range paid to Denver-area radiologists. It does not come from the hospital.
- **They are as old as the date shown.** When the price file is more than six months old, the site stops offering it.

## Called back for more pictures

The third path is **I’ve been called back for more pictures**. It is for someone whose routine screening mammogram led to a request for more pictures, or to a suggestion of more screening for dense breasts, and who has no breast symptom. It says what the visit should cost, what to say when you schedule, and gives a one-page slip to print and hand to the imaging center’s scheduling and billing staff.

The slip has:

- **A name and date-of-birth line**, left blank to fill in by hand so staff can match the slip to a chart. The site never asks for a name.
- **The patient’s statement**: the screening mammogram, what came after it, and that there are no breast symptoms.
- **The federal rule**, only where it reaches the patient. For extra screening done only because of dense breasts, it says the federal rule is not settled.
- **A state-law line**, where a state law applies to the visit.
- **Three requests**: note on the order why the imaging is being done, check the diagnosis code on the claim, and tell the patient which code it will be.
- **The insurer’s own list of diagnosis codes** (ICD-10 codes, such as Z12.31), where we have read one. Today that is UnitedHealthcare and Cigna. For Aetna, Anthem and Kaiser Permanente the slip says we did not find a published code list. Every slip without a list asks the staff to check with the plan which diagnosis codes it pays as part of a screening.

It never tells a provider which code to use. The provider chooses the code that fits the record.

With a symptom, the visit is diagnostic care and there is no slip. “Not sure” gets no slip either. Nor do men, or people on Medicare, Medicaid, military coverage or another kind of plan outside this tool. They still see the answer about cost.

Each code list is copied from the insurer’s published policy into [`policies.js`](policies.js). The slip names the policy and gives the date we read it. Six months after that date the list is no longer shown, and the slip says to check with the plan.

## The rules it checks

- **The screening mammogram is free.** A non-grandfathered plan, whether insured or self-funded, must cover the women's preventive services in the HRSA-supported guidelines with no deductible, copay or coinsurance when the provider is in-network. [42 U.S.C. § 300gg-13(a)(4)](https://www.law.cornell.edu/uscode/text/42/300gg-13); [45 CFR § 147.130](https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-147/section-147.130). The guideline covers women at average risk from age 40, "at least biennially and as frequently as annually," "through at least age 74 years." [HRSA Women's Preventive Services Guidelines](https://www.hrsa.gov/womens-guidelines).
- **Since plan years starting in 2026, so is the imaging to finish it.** The guideline as updated in December 2024 says: "Women may require additional imaging to complete the screening process or to address findings on the initial screening mammography. If additional imaging (e.g., magnetic resonance imaging (MRI), ultrasound, mammography) and pathology evaluation are indicated, these services also are recommended to complete the screening process for malignancies." [89 Fed. Reg. 106522 (Dec. 30, 2024)](https://www.govinfo.gov/content/pkg/FR-2024-12-30/html/2024-31228.htm).
- **A high-deductible plan is no excuse.** The IRS treats breast cancer screening for people not diagnosed with breast cancer, including MRI and ultrasound, as preventive care that an HSA plan may pay before the deductible. [IRS Notice 2024-75](https://www.irs.gov/pub/irs-drop/n-24-75.pdf).
- **Coding is the plan's job to get right.** The federal agencies told plans to review their coding and claims systems so preventive services are paid without cost sharing. [ACA FAQs Part 68 (Oct. 21, 2024)](https://www.cms.gov/files/document/faqs-implementation-part-68.pdf).
- **State laws.** Thirty-three states have a law limiting cost sharing for diagnostic or supplemental breast imaging on state-regulated plans (two of them, Alabama and Arizona, start in 2027). The table, with a citation and link for each, is in [`states.js`](states.js). State laws do not reach self-funded employer plans.
- **Appeals.** At least 180 days to appeal; 60 days for the plan to answer; four months to ask for external review. [29 CFR § 2560.503-1](https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XXV/subchapter-G/part-2560/section-2560.503-1); [45 CFR § 147.136](https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-147/section-147.136). A plan that does not decide in time, or does not follow its own procedure, is treated as having denied the appeal, and the member may go on to the regulator, external review or court: [29 CFR § 2560.503-1(l)](https://www.ecfr.gov/current/title-29/section-2560.503-1#p-2560.503-1(l)) for job plans, 45 CFR § 147.136(b) for plans bought directly. The site tells people to send the appeal in a way that produces a receipt and to get written confirmation that it arrived, because plans lose appeals.
- **The plan's own words.** A job plan's administrator must give a member the Summary Plan Description within 30 days of a written request: [29 U.S.C. § 1024(b)(4)](https://www.law.cornell.edu/uscode/text/29/1024); the 30 days, and the penalty for missing them, are in [29 U.S.C. § 1132(c)(1)](https://www.law.cornell.edu/uscode/text/29/1132). The appeal letter has a place to quote the booklet's preventive-care page, because the appeal is a claim for a benefit the plan itself promised.
- **Collections.** A bill sent to a collector can be disputed in writing within 30 days of the first notice, and the collector must verify it: [15 U.S.C. § 1692g](https://www.law.cornell.edu/uscode/text/15/1692g).

## Honest limits

- **It is not legal advice.** It is general information about insurance rules. It cannot see your plan document, and plans differ.
- **Men.** Most men using this site are checking a bill for someone else on their plan — a wife, a partner, a daughter — and for them nothing changes: the first question asks who had the imaging, and the letters are written from the policyholder, naming the patient. For the smaller number of men who had breast imaging themselves: the federal screening rule is written for women, so a man's breast imaging is diagnostic under federal law, and the plan's ordinary deductible and coinsurance apply. A state law may or may not reach it; some are written for any "insured" or "enrollee," and for most we have not confirmed the wording. The site says so, then runs the state-law check and the Explanation of Benefits check, which are the two things that can still change the bill.
- **The follow-up rule is new.** It took effect for plan years starting in 2026. Whether it reaches extra screening done only because of dense breasts, with no finding on the mammogram, is unsettled, and the site says "unsettled" instead of guessing.
- **A lawsuit is still open.** The Supreme Court upheld the preventive-services rule for task-force recommendations in *Kennedy v. Braidwood Management* (June 2025), but a challenge to how the HRSA guidelines were approved went back to the lower court. We found no order suspending the guidelines; they remain in effect as far as we could tell on the date below.
- **Other coverage.** Medicare, Medicaid, federal employee plans, TRICARE, the VA, short-term plans and sharing ministries follow other rules. The site explains the basics and points to the right place, but does not judge those bills or write letters for them. Church plans and retiree-only plans are not handled.
- **Not every state law was read in full.** Of the 33 states with a law, 27 were read in full on an official state site; the other six rest on a regulator's guidance, the bill text or a secondary source. The site says which applies to your state. Follow the link to the law before relying on it; your state insurance department will confirm it by phone.
- **It cannot make the plan pay.** It gives you the rule, the citation and the letter. The plan, and if needed the regulator, decides.

## How this was checked

Rules last checked: **December 19, 2026**.

The federal rules were read at their official sources on that date: the Federal Register notice adopting the 2026 guideline (including its exact wording and its December 20, 2024 acceptance date), the regulation at 45 CFR § 147.130, the statute, the agencies' coding guidance (ACA FAQs Part 68), IRS Notice 2024-75, the task-force recommendation and Medicare's mammogram page.

The “Before you book” path was checked separately. Its rules have their own unit tests, run with the rest. All three paths were walked through the same way, in a real browser at phone and desktop sizes, with no console errors and no blocked requests. The “called back” slip was print-checked to one page. The booking path was also run keyboard-only, through an automated accessibility check on its screens, and through a print check of the comparison.

State laws are a mixed picture. Each row of `states.js` carries a `confidence` field: `read` means the statute was read in full on the state's own site (27 of the 33); `high` means the operative wording was seen on an official source; `medium` means it came from a reliable secondary source. The other six (Arkansas, Connecticut, Illinois, New Hampshire, New York and Wisconsin) could not be read in full because their legislature sites refused or failed automated readers; for New York and Wisconsin the state insurance regulator's own guidance was read, and for Arkansas the two 2025 acts. For ten states with no such law (Michigan, North Carolina, South Dakota, West Virginia, Wyoming, Rhode Island, Hawaii, Ohio, New Jersey and Florida), recent bills were looked up on the legislature's own site on the same date and none had become law; Hawaii's site could not be read, so its bill's outcome is unconfirmed. Each row links to its source so you can read it yourself. If you find something wrong, please open an issue. Three more fields drive the rules directly, so they do not depend on how a note is worded: `parity` (the law only matches what the plan charges for its routine mammogram), `hsaAlways` (the law never removes a deductible on an HSA-type plan) and `noteCallbackOnly` (the row's note is about callbacks and is shown only for them). On laws that cover extra screening, `dense` says whether dense breast tissue alone qualifies: `yes`; `partly` (only some of the time, or the law covers extra exams without naming dense tissue); `risk` (the law asks for risk factors, and dense tissue alone may not be enough); or `unclear` (we have not confirmed it, which includes states whose statute we could not open on an official site). `denseQuote` holds the statute's words for `yes` and `risk`, `denseNote` holds the sentence shown instead for `partly`, and `denseNecessary` marks a `yes` law that also requires the exam to be medically necessary.

## Putting it online

The site is plain files: no build step, no server, no database. GitHub can host it free:

1. Merge this work into the `main` branch.
2. On GitHub, open the repository's **Settings**, then **Pages**.
3. Under "Build and deployment," choose **Deploy from a branch**, pick **main** and **/ (root)**, and save.
4. A minute later the site is live at `https://mammogram-bill-check.github.io/`.

## Privacy

Everything runs in the visitor's browser. The page loads six small files from this repository and nothing else: no fonts, no analytics, no cookies, no storage. Answers and letter details live in the page's memory and vanish when the tab closes. The page's security policy blocks it from contacting any other site.

## For people who maintain it

| File | What it is |
|---|---|
| `index.html`, `styles.css` | The page and its look |
| `app.js` | Shows the questions, the result and the letters |
| `logic.js` | Every question, rule, citation and letter. Change the law here. |
| `states.js` | The state-law table |
| `prices.js` | The published prices, written by the tool below. Do not edit it by hand. |
| `policies.js` | Diagnosis codes copied from insurers’ preventive care policies, with the date each was read |
| `tools/prices/` | Makes `prices.js` from public price files. See its [README](tools/prices/README.md). |
| `tests/` | Checks the site and the publishing rules |

To run all the checks: `node --test tests/*.test.js` and `python3 -m unittest discover -s tools/prices/tests` (the second needs `pip install ijson`). To try the site on your own computer: `python3 -m http.server` in this folder, then open `http://localhost:8000`.

When a rule changes, edit `logic.js` or `states.js`, update `LAST_CHECKED` at the top of `logic.js`, and run the checks.

## License

Free to use, copy and adapt under the [MIT License](LICENSE). It comes with no warranty.
