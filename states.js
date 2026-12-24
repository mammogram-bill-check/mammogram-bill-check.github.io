/* State laws on cost sharing for diagnostic and supplemental breast imaging.
   Checked December 19, 2026. See README, "How this was checked".
     covers:      'diagnostic' | 'supplemental' | 'both'
     effective:   first date the law applies (where sources disagree, the later date)
     hsaCarveOut: true = the law has an exception for HSA-type high-deductible plans;
                  false = the text was read and has none; null = not known
     sexNeutral:  true = the wording is not limited to women; false = limited to
                  women; null = not checked
     confidence:  'read' = the statute was read in full on the state's own site;
                  'high' = operative wording seen on an official source;
                  'medium' = reliable secondary source
     note:        shown to the user as written
     dense:       on laws that cover supplemental imaging: does dense tissue alone
                  qualify? 'yes' | 'partly' | 'risk' (needs more than density) |
                  'unclear' (not confirmed)
     denseQuote:  the statute's words, when dense is 'yes' or 'risk'
     denseNote:   the sentence shown instead, when dense is 'partly'
     denseNecessary: true = a 'yes' law that also requires medical necessity
     scope:       optional. 'followup' = the law is written for testing after a mammogram,
                  so the booking path cannot tell whether it reaches imaging for a symptom
                  or after a past cancer. The bill path does not read it.
   law: null means no such law was found for state-regulated commercial plans.
     info / infoUrl: for those states, what we found instead and where. */
(function (global) {
  var STATES = {
 "AL": {
  "name": "Alabama",
  "law": {
   "cite": "Ala. Act 2026-190 (HB 300)",
   "covers": "both",
   "effective": "2027-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://arc-sos.state.al.us/cgi/actdetail.mbr/detail?year=2026&act=190&page=bill",
   "dense": "yes",
   "denseQuote": "based on personal or family medical history or additional factors that increase the risk of breast cancer, including dense tissue, on the recommendation of a physician",
   "denseNecessary": true,
   "confidence": "read",
   "note": "It does not take effect until January 1, 2027."
  }
 },
 "AK": {
  "name": "Alaska",
  "law": {
   "cite": "Alaska Stat. § 21.42.375(e)",
   "covers": "both",
   "effective": "2025-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.akleg.gov/basis/statutes.asp?media=print&secStart=21.42.375&secEnd=21.42.376",
   "dense": "risk",
   "denseQuote": "based on (A) the insured's personal or family medical history of breast cancer; or (B) other factors that may increase the insured's risk of breast cancer",
   "confidence": "read",
   "note": "It applies to plans that cover mastectomies and reconstructive surgery, which nearly all do."
  }
 },
 "AZ": {
  "name": "Arizona",
  "law": {
   "cite": "Ariz. Laws 2026, ch. 151 (SB 1165)",
   "covers": "both",
   "effective": "2027-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.azleg.gov/legtext/57leg/2R/laws/0151.pdf",
   "dense": "yes",
   "denseQuote": "Based on a personal or family medical history or additional factors that increase an individual's risk of breast cancer, including heterogenous or extremely dense breasts.",
   "denseNecessary": true,
   "confidence": "read",
   "note": "It does not take effect until policies issued or renewed on or after January 1, 2027. The exam must be medically necessary under national cancer-network guidelines."
  }
 },
 "AR": {
  "name": "Arkansas",
  "law": {
   "cite": "Ark. Code § 23-79-140(e) (2025 Acts 268 and 553)",
   "covers": "both",
   "effective": "2025-09-01",
   "hsaCarveOut": null,
   "sexNeutral": true,
   "url": "https://www.arkleg.state.ar.us/Home/FTPDocument?path=%2FACTS%2F2025R%2FPublic%2FACT553.pdf",
   "dense": "yes",
   "denseQuote": "Based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts.",
   "denseNecessary": true,
   "confidence": "high",
   "note": "The 2025 acts give no start date of their own, so they took effect in summer 2025 under the state’s default rule; we use September 1, 2025 to be safe. Supplemental exams must follow national cancer-network guidelines."
  }
 },
 "CA": {
  "name": "California",
  "law": null
 },
 "CO": {
  "name": "Colorado",
  "law": {
   "cite": "Colo. Rev. Stat. § 10-16-104(18)(b.5)",
   "covers": "both",
   "effective": "2021-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://leg.colorado.gov/bills/sb25-296",
   "dense": "yes",
   "denseQuote": "Based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts.",
   "denseNecessary": true,
   "confidence": "read",
   "note": "The law was strengthened in August 2025 (SB25-296). The exam must be medically necessary under national cancer-network guidelines."
  }
 },
 "CT": {
  "name": "Connecticut",
  "law": {
   "cite": "Conn. Gen. Stat. §§ 38a-503, 38a-530",
   "covers": "both",
   "effective": "2023-01-01",
   "hsaCarveOut": true,
   "sexNeutral": null,
   "url": "https://www.cga.ct.gov/2022/ACT/PA/PDF/2022PA-00090-R00SB-00358-PA.PDF",
   "dense": "partly",
   "denseNote": "Connecticut law covers an ultrasound when a mammogram shows dense breast tissue. An MRI is covered on other terms.",
   "confidence": "medium",
   "note": "It also covers biopsies."
  }
 },
 "DE": {
  "name": "Delaware",
  "law": {
   "cite": "18 Del. Code §§ 3370F, 3552A",
   "covers": "both",
   "effective": "2025-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://legis.delaware.gov/SessionLaws/Chapter?id=41731",
   "parity": true,
   "noteCallbackOnly": true,
   "dense": "partly",
   "denseNote": "Delaware law covers an extra breast exam that is medically necessary, either to screen when nothing abnormal is seen or because of higher risk, on terms no less favorable than a screening mammogram. It does not name dense breast tissue.",
   "confidence": "read",
   "note": "This is a “parity” law: it does not say “no cost sharing.” It says this imaging must be covered no less favorably than a screening mammogram, which on most plans means paid in full. Its HSA exception is broad: a high-deductible plan is exempt if giving this coverage would cost it its HSA status."
  }
 },
 "DC": {
  "name": "District of Columbia",
  "law": null,
  "info": "DC law covers supplemental imaging for dense breasts or higher risk; we could not confirm what it says about cost, so ask the DC Department of Insurance, Securities and Banking."
 },
 "FL": {
  "name": "Florida",
  "law": null,
  "info": "Florida’s 2025 law (chapter 2025-44) bars these charges only in the state employees’ health plan, from January 1, 2026. A broader 2026 bill (SB 1494) died in committee in March 2026.",
  "infoUrl": "https://www.flsenate.gov/Session/Bill/2025/158"
 },
 "GA": {
  "name": "Georgia",
  "law": {
   "cite": "Ga. Code § 33-24-59.32",
   "covers": "both",
   "effective": "2023-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.legis.ga.gov/api/document/docs/default-source/joint-features-document-library/t33-ch23-66-(v25)-pdf.pdf",
   "parity": true,
   "noteCallbackOnly": true,
   "dense": "partly",
   "denseNote": "Georgia law covers an extra breast exam that is medically necessary, either to screen when nothing abnormal is seen or because of higher risk, on terms no less favorable than a screening mammogram. It does not name dense breast tissue.",
   "confidence": "read",
   "note": "This is a “parity” law: it does not say “no cost sharing.” It says this imaging must be covered no less favorably than a screening mammogram, which on most plans means paid in full."
  }
 },
 "HI": {
  "name": "Hawaii",
  "law": null,
  "info": "A Hawaii bill to bar these charges (HB 2366) was sent to committee in February 2026. We could not confirm what became of it.",
  "infoUrl": "https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=HB&billnumber=2366&year=2026"
 },
 "ID": {
  "name": "Idaho",
  "law": {
   "cite": "Idaho Code § 39-2301 (2025 HB 134)",
   "covers": "supplemental",
   "effective": "2026-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://legislature.idaho.gov/wp-content/uploads/sessioninfo/2025/legislation/H0134.pdf",
   "noteCallbackOnly": true,
   "dense": "partly",
   "denseNote": "Idaho law covers extra screening when breast tissue is extremely dense. Heterogeneously dense tissue qualifies only with another listed risk factor.",
   "confidence": "read",
   "note": "It requires the plan to pay “all costs associated with one (1) supplemental breast screening every year” for a person at increased risk: a personal or family history, a genetic risk, past chest radiation, a lifetime risk above 20 percent, or extremely dense breast tissue (heterogeneously dense tissue only with another listed risk factor). The exam is an MRI or contrast mammogram, or an ultrasound if those are not possible. It does not cover follow-up imaging after a callback."
  }
 },
 "IL": {
  "name": "Illinois",
  "law": {
   "cite": "215 ILCS 5/356g",
   "covers": "both",
   "effective": "2020-01-01",
   "hsaCarveOut": true,
   "sexNeutral": null,
   "url": "https://www.ilga.gov/documents/legislation/ilcs/documents/021500050K356g.htm",
   "dense": "unclear",
   "confidence": "high",
   "note": ""
  }
 },
 "IN": {
  "name": "Indiana",
  "law": null,
  "info": "Indiana requires coverage of supplemental screening for dense breasts; we found no ban on cost sharing."
 },
 "IA": {
  "name": "Iowa",
  "law": {
   "cite": "Iowa Code § 514C.4A",
   "covers": "both",
   "effective": "2025-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://www.legis.iowa.gov/docs/code/514C.4A.pdf",
   "parity": true,
   "noteCallbackOnly": true,
   "dense": "unclear",
   "confidence": "read",
   "note": "This is a “parity” law: it does not say “no cost sharing.” It says this imaging must be covered no less favorably than a screening mammogram, which on most plans means paid in full."
  }
 },
 "KS": {
  "name": "Kansas",
  "law": null
 },
 "KY": {
  "name": "Kentucky",
  "law": {
   "cite": "Ky. Rev. Stat. § 304.17-316",
   "covers": "both",
   "effective": "2025-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://apps.legislature.ky.gov/law/acts/24RS/documents/0097.pdf",
   "dense": "risk",
   "denseQuote": "Based on personal or family medical history, or additional factors, that may increase the individual's risk of breast cancer.",
   "confidence": "read",
   "note": ""
  }
 },
 "LA": {
  "name": "Louisiana",
  "law": {
   "cite": "La. Rev. Stat. § 22:1028.2",
   "covers": "diagnostic",
   "effective": "2021-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://legis.la.gov/Legis/Law.aspx?d=1148104",
   "parity": true,
   "noteCallbackOnly": true,
   "confidence": "read",
   "note": "Diagnostic imaging must be covered at the same level as a screening mammogram, and may not be subject to any deductible. The plan may require a doctor’s referral."
  }
 },
 "ME": {
  "name": "Maine",
  "law": {
   "cite": "Me. Rev. Stat. tit. 24-A, §§ 2745-A, 2837-A, 4237-A",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://legislature.maine.gov/statutes/24-A/title24-Asec2837-A.html",
   "dense": "risk",
   "denseQuote": "to screen for breast cancer when there is no abnormality seen or suspected, but, based on personal or family medical history or other additional factors, the individual has an increased risk of breast cancer.",
   "confidence": "read",
   "note": ""
  }
 },
 "MD": {
  "name": "Maryland",
  "law": {
   "cite": "Md. Code, Insurance § 15-814.1",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gin&section=15-814.1&enactments=false",
   "hsaAlways": true,
   "dense": "risk",
   "denseQuote": "there is a personal or family medical history or additional factors that may increase an individual’s risk of breast cancer.",
   "confidence": "read",
   "note": "Maryland’s exception for HSA plans is broad: a high-deductible plan “may subject diagnostic breast examinations or supplemental breast examinations to the deductible requirement of the high-deductible health plan.” On an HSA plan, this state law will not remove a deductible charge."
  }
 },
 "MA": {
  "name": "Massachusetts",
  "law": {
   "cite": "Mass. Acts 2024, ch. 231",
   "covers": "both",
   "effective": "2026-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://malegislature.gov/Laws/SessionLaws/Acts/2024/Chapter231",
   "parity": true,
   "noteCallbackOnly": true,
   "dense": "partly",
   "denseNote": "Massachusetts law covers a screening MRI or ultrasound that is medically necessary, on terms no less favorable than a screening mammogram. It does not name dense breast tissue.",
   "confidence": "read",
   "note": "It does not say “no cost sharing.” It requires this imaging to be covered “on a basis not less favorable than screening mammograms” and bars any “increase in patient cost sharing” for it. On most plans that means paid in full."
  }
 },
 "MI": {
  "name": "Michigan",
  "law": null,
  "info": "Michigan law requires plans to cover breast cancer diagnostic services but lets them apply deductibles and coinsurance. Bills to end that (HB 5205 and SB 1159) were still in committee on December 19, 2026.",
  "infoUrl": "https://www.legislature.mi.gov/Bills/Bill?ObjectName=2025-HB-5205"
 },
 "MN": {
  "name": "Minnesota",
  "law": {
   "cite": "Minn. Stat. § 62A.30, subd. 5",
   "covers": "diagnostic",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.revisor.mn.gov/statutes/cite/62A.30",
   "confidence": "read",
   "note": "It covers additional diagnostic services or testing a provider finds necessary after a mammogram.",
   "scope": "followup"
  }
 },
 "MS": {
  "name": "Mississippi",
  "law": {
   "cite": "Miss. Laws 2024, ch. 432 (SB 2858), § 10",
   "covers": "both",
   "effective": "2024-07-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://billstatus.ls.state.ms.us/documents/2024/html/SB/2800-2899/SB2858SG.htm",
   "dense": "risk",
   "denseQuote": "Based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer.",
   "confidence": "read",
   "note": "The exam must be in accordance with national cancer-network guidelines."
  }
 },
 "MO": {
  "name": "Missouri",
  "law": {
   "cite": "Mo. Rev. Stat. § 376.1183",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://revisor.mo.gov/main/OneSection.aspx?section=376.1183",
   "dense": "unclear",
   "confidence": "read",
   "note": ""
  }
 },
 "MT": {
  "name": "Montana",
  "law": {
   "cite": "Mont. Code § 33-22-132(4)",
   "covers": "both",
   "effective": "2023-10-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://archive.legmt.gov/content/Publications/sales/2023SessionLaws_VOL1.pdf",
   "dense": "risk",
   "denseQuote": "is based on personal or family medical history or other factors that may increase a person's risk of breast cancer.",
   "confidence": "read",
   "note": "Since October 1, 2025 it applies to care from providers in the plan’s network."
  }
 },
 "NE": {
  "name": "Nebraska",
  "law": null,
  "info": "Nebraska’s law (Neb. Rev. Stat. § 44-785, as changed by LB 92 in 2023) requires plans to cover a yearly screening mammogram from age 40 at no cost. For women at higher risk it also covers, at no cost, one 3D mammogram and one whole-breast ultrasound a year, and one MRI a year when the higher risk comes from family or personal history, genetic testing or past chest radiation. If the MRI is because of dense breast tissue, the plan may still apply a deductible or copay. The law says a screening mammogram does not include a diagnostic mammogram or extra pictures, so it is not a general rule for follow-up imaging after a callback.",
  "infoUrl": "https://nebraskalegislature.gov/laws/statutes.php?statute=44-785"
 },
 "NV": {
  "name": "Nevada",
  "law": {
   "cite": "Nev. Rev. Stat. § 689A.0405",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.leg.state.nv.us/NRS/NRS-689A.html",
   "dense": "risk",
   "denseQuote": "as recommended by the insured’s provider of health care based on personal or family medical history or additional factors that may increase the risk of breast cancer for the insured.",
   "confidence": "read",
   "note": "It applies to care from a provider in the plan’s network."
  }
 },
 "NH": {
  "name": "New Hampshire",
  "law": {
   "cite": "N.H. Laws 2024 (HB 1296)",
   "covers": "both",
   "effective": "2025-01-01",
   "hsaCarveOut": null,
   "sexNeutral": null,
   "url": "https://legiscan.com/NH/text/HB1296/id/2985069",
   "dense": "unclear",
   "confidence": "medium",
   "note": ""
  }
 },
 "NJ": {
  "name": "New Jersey",
  "law": null,
  "info": "New Jersey requires coverage of extra testing for extremely dense breasts, but generally lets plans apply cost sharing. Bills to bar it (A3128 and S1275) were introduced in January 2026 and were still in committee on December 19, 2026.",
  "infoUrl": "https://www.njleg.gov/bill-search/2026/A3128"
 },
 "NM": {
  "name": "New Mexico",
  "law": {
   "cite": "N.M. Laws 2023, HB 27 (N.M. Stat. ch. 59A, art. 22)",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.nmlegis.gov/Sessions/23%20Regular/final/HB0027.pdf",
   "dense": "risk",
   "denseQuote": "based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer",
   "confidence": "read",
   "note": ""
  }
 },
 "NY": {
  "name": "New York",
  "law": {
   "cite": "N.Y. Ins. Law §§ 3216(i)(11)(F), 3221(l)(11)(F), 4303(p)(5)",
   "covers": "both",
   "effective": "2017-01-01",
   "hsaCarveOut": null,
   "sexNeutral": true,
   "url": "https://www.dfs.ny.gov/industry_guidance/circular_letters/cl2017_cl2016_02_s01",
   "noteCallbackOnly": true,
   "dense": "unclear",
   "confidence": "high",
   "note": "The state’s insurance regulator reads the law to cover “screening and diagnostic imaging for the detection of breast cancer, including diagnostic mammograms, breast ultrasounds, or magnetic resonance imaging,” and says the ban on deductibles and coinsurance “includes all cost sharing, including copayments.”"
  }
 },
 "NC": {
  "name": "North Carolina",
  "law": null,
  "info": "A bill to treat this imaging like a screening mammogram (House Bill 297) passed the North Carolina House in May 2025 but had not passed the Senate by December 19, 2026.",
  "infoUrl": "https://www.ncleg.gov/BillLookUp/2025/H297"
 },
 "ND": {
  "name": "North Dakota",
  "law": null
 },
 "OH": {
  "name": "Ohio",
  "law": null,
  "info": "Ohio requires plans to cover supplemental screening, but it lets them apply cost sharing. A bill to limit that (HB 271) was still in a House committee on December 19, 2026.",
  "infoUrl": "https://www.legislature.ohio.gov/legislation/136/hb271"
 },
 "OK": {
  "name": "Oklahoma",
  "law": {
   "cite": "Okla. Stat. tit. 36, § 6060",
   "covers": "both",
   "effective": "2025-11-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.oklegislature.gov/cf_pdf/2025-26%20ENR/hB/HB1389%20ENR.PDF",
   "dense": "yes",
   "denseQuote": "based on personal or family medical history or additional factors that increase the individual's risk of breast cancer, including heterogeneously or extremely dense breasts",
   "denseNecessary": true,
   "confidence": "read",
   "note": "Diagnostic imaging has been covered since November 1, 2022; supplemental imaging was added November 1, 2025."
  }
 },
 "OR": {
  "name": "Oregon",
  "law": {
   "cite": "Or. Rev. Stat. § 743A.101",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://www.oregonlegislature.gov/bills_laws/ors/ors743A.html",
   "dense": "risk",
   "denseQuote": "Based on personal or family medical history or other factors that increase an individual’s risk of breast cancer.",
   "confidence": "read",
   "note": ""
  }
 },
 "PA": {
  "name": "Pennsylvania",
  "law": {
   "cite": "Pa. Insurance Company Law § 632 (Act 1 of 2023); § 632.1 (Act 52 of 2025)",
   "covers": "supplemental",
   "effective": "2024-01-01",
   "hsaCarveOut": false,
   "sexNeutral": false,
   "url": "https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=HTM&SessYr=2025&ActNum=0052.&SessInd=0",
   "noteCallbackOnly": true,
   "dense": "partly",
   "denseNote": "Pennsylvania’s 2025 law covers extra screening for a person at average risk or higher, and it treats dense breast tissue as above average risk. A plan the 2025 law has not reached yet follows the 2023 law, where only extremely dense tissue qualifies by itself.",
   "confidence": "read",
   "note": "The 2023 law covers “all costs associated with one supplemental breast screening every year” for a woman at increased risk. A second law, Act 52 of 2025, requires coverage “without cost sharing” for supplemental screenings and diagnostic breast examinations for any “covered person,” but it reaches a policy only when its form or rates are first filed, or it is issued or renewed, about 180 days after January 23, 2026. For most plans that means the 2027 plan year; ask the Pennsylvania Insurance Department whether it has reached yours."
  }
 },
 "RI": {
  "name": "Rhode Island",
  "law": null,
  "info": "A bill to bar these charges (S 2032) passed the Rhode Island Senate in June 2026, but the House had not acted on it by December 19, 2026.",
  "infoUrl": "https://status.rilegislature.gov/"
 },
 "SC": {
  "name": "South Carolina",
  "law": null
 },
 "SD": {
  "name": "South Dakota",
  "law": null,
  "info": "A South Dakota bill to bar these charges (HB 1070) was defeated in committee in February 2025, and no new one was filed in 2026.",
  "infoUrl": "https://sdlegislature.gov/Session/Bill/25489"
 },
 "TN": {
  "name": "Tennessee",
  "law": {
   "cite": "Tenn. Code § 56-7-2502(c)",
   "covers": "both",
   "effective": "2023-08-09",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://publications.tnsosfiles.com/acts/113/pub/pc0379.pdf",
   "dense": "unclear",
   "confidence": "read",
   "note": ""
  }
 },
 "TX": {
  "name": "Texas",
  "law": {
   "cite": "Tex. Ins. Code § 1356.005(a-1)",
   "covers": "diagnostic",
   "effective": "2022-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://tcss.legis.texas.gov/resources/IN/htm/IN.1356.htm",
   "parity": true,
   "noteCallbackOnly": true,
   "confidence": "read",
   "note": "This is a “parity” law: it does not say “no cost sharing.” It says this imaging must be covered no less favorably than a screening mammogram, which on most plans means paid in full. Its definition of diagnostic imaging includes imaging for a person with dense breast tissue or a personal history of breast cancer."
  }
 },
 "UT": {
  "name": "Utah",
  "law": null,
  "info": "Utah’s 2026 bill lost its cost-sharing ban before it passed."
 },
 "VT": {
  "name": "Vermont",
  "law": {
   "cite": "8 Vt. Stat. § 4095b",
   "covers": "both",
   "effective": "2026-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://legislature.vermont.gov/statutes/fullchapter/08/107",
   "dense": "yes",
   "denseQuote": "screening by ultrasound or another appropriate imaging service for a covered individual for whom the results of a screening mammogram were inconclusive or who has dense breast tissue, or both",
   "confidence": "read",
   "note": "It reaches each plan when that plan is issued or renewed in 2026, and every plan by January 1, 2027. The imaging must be done at a facility accredited by the American College of Radiology."
  }
 },
 "VA": {
  "name": "Virginia",
  "law": {
   "cite": "Va. Code § 38.2-3418.1:3",
   "covers": "both",
   "effective": "2026-01-01",
   "hsaCarveOut": false,
   "sexNeutral": true,
   "url": "https://law.lis.virginia.gov/vacode/title38.2/chapter34/section38.2-3418.1:3/",
   "dense": "risk",
   "denseQuote": "based on personal or family medical history or additional factors that may increase the individual's risk of breast cancer",
   "confidence": "read",
   "note": ""
  }
 },
 "WA": {
  "name": "Washington",
  "law": {
   "cite": "Wash. Rev. Code § 48.43.076",
   "covers": "both",
   "effective": "2024-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://app.leg.wa.gov/rcw/default.aspx?cite=48.43.076",
   "dense": "risk",
   "denseQuote": "Based on personal or family medical history, or additional factors that may increase the individual's risk of breast cancer.",
   "confidence": "read",
   "note": ""
  }
 },
 "WV": {
  "name": "West Virginia",
  "law": null,
  "info": "A West Virginia bill to bar these charges (SB 518) cleared one Senate committee in January 2026 and went no further.",
  "infoUrl": "https://www.wvlegislature.gov/Bill_Status/Bills_history.cfm?input=518&year=2026&sessiontype=RS"
 },
 "WI": {
  "name": "Wisconsin",
  "law": {
   "cite": "Wis. Stat. § 632.895(8) (2025 Wis. Act 103)",
   "covers": "both",
   "effective": "2027-01-01",
   "hsaCarveOut": true,
   "sexNeutral": true,
   "url": "https://oci.wi.gov/Documents/Regulation/Bulletin20260420NewHealthInsuranceLaws.pdf",
   "dense": "unclear",
   "confidence": "high",
   "note": "It bars cost sharing for any diagnostic breast exam, and for the first supplemental exam each policy year for people at increased risk or with dense breasts. The state insurance commissioner says it applies “to policy or plan years beginning on January 1, 2027.”"
  }
 },
 "WY": {
  "name": "Wyoming",
  "law": null,
  "info": "No bill on these charges was introduced in the Wyoming Legislature in 2025 or 2026.",
  "infoUrl": "https://www.wyoleg.gov/"
 }
};
  global.MBC_STATES = STATES;
  if (typeof module !== 'undefined' && module.exports) module.exports = STATES;
})(typeof window !== 'undefined' ? window : globalThis);
