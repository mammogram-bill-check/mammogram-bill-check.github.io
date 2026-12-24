/* Published prices for Denver-area places, shown inside "Before you book".
   This file is written by tools/prices/build.js. Do not edit it by hand.
     built:    the date the file was made, YYYY-MM-DD; blank means nothing is offered
     places:   the named places, one per building
     insurers: one entry per company, with its network, sources and figures */
(function (global) {
  var PRICES = {
    "built": "2026-12-23",
    "area": "Denver area",
    "places": [
      { "id": "health-images-diamond-hill", "name": "Health Images at Diamond Hill", "address": "2490 W 26th Ave, Suites 50A and 55A, Denver, CO 80211", "kind": "centre" },
      { "id": "health-images-south-potomac", "name": "Health Images at South Potomac", "address": "1300 S Potomac St, Suite 104, Aurora, CO 80012", "kind": "centre" },
      { "id": "health-images-denver-tech-center", "name": "Health Images Denver Tech Center", "address": "8755 E Orchard Rd, Suite 604, Greenwood Village, CO 80111", "kind": "centre" },
      { "id": "health-images-northfield", "name": "Health Images at Northfield", "address": "8560 Northfield Blvd, Suite 1925, Denver, CO 80238", "kind": "centre" },
      { "id": "womens-imaging-lakewood", "name": "Women’s Imaging Lakewood", "address": "11700 W 2nd Pl, Suite 100, Lakewood, CO 80228", "kind": "centre" },
      { "id": "invision-sally-jobe-dtc", "name": "Invision Sally Jobe DTC – Breast Services", "address": "8200 E Belleview Ave, Suite 200E, Greenwood Village, CO 80111", "kind": "centre" },
      { "id": "touchstone-wheat-ridge", "name": "Touchstone Imaging Mammography and Bone Density", "address": "7615 W 38th Ave, Suite B107, Wheat Ridge, CO 80033", "kind": "centre" },
      { "id": "adventhealth-porter", "name": "AdventHealth Breast Care Center Porter", "address": "2555 S Downing St, Suite 160, Denver, CO 80210", "kind": "hospital" },
      { "id": "uchealth-anschutz", "name": "UCHealth Diane O’Connor Thompson Breast Center", "address": "1635 Aurora Ct, 3rd floor, Aurora, CO 80045", "kind": "hospital" },
      { "id": "denver-health", "name": "Denver Health", "address": "660 N Bannock St, Denver, CO 80204", "kind": "hospital" },
      { "id": "good-samaritan", "name": "Good Samaritan Hospital Breast Care Center", "address": "200 Exempla Cir, Lafayette, CO 80026", "kind": "hospital" },
      { "id": "st-anthony-north", "name": "St. Anthony North Hospital Breast Care Center", "address": "14300 Orchard Pkwy, Westminster, CO 80023", "kind": "hospital" },
      { "id": "boulder-community-foothills", "name": "Boulder Community Health Foothills Hospital", "address": "4747 Arapahoe Ave, Boulder, CO 80303", "kind": "hospital" }
    ],
    "insurers": [
      {
        "id": "anthem",
        "name": "Anthem",
        "network": "PPO",
        "sources": [
          { "id": "anthem-co-ppo", "title": "Anthem Colorado in-network rates, CO_COPPMED0000", "date": "2026-12-01", "url": "https://antm-pt-prod-dataz-nogbd-nophi-us-east1.s3.amazonaws.com/anthem/CO_COPPMED0000.json.gz" }
        ],
        "reading": {
          "screening": [66,240],
          "diagnostic": [77,279],
          "ultrasound": [33,120]
        },
        "prices": {
          "health-images-diamond-hill": {
            "screening": { "lo": 250, "hi": 250, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 281, "hi": 281, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 225, "hi": 225, "src": "anthem-co-ppo" }
          },
          "health-images-south-potomac": {
            "screening": { "lo": 250, "hi": 250, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 281, "hi": 281, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 225, "hi": 225, "src": "anthem-co-ppo" }
          },
          "health-images-denver-tech-center": {
            "screening": { "lo": 250, "hi": 250, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 281, "hi": 281, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 225, "hi": 225, "src": "anthem-co-ppo" }
          },
          "health-images-northfield": {
            "screening": { "lo": 250, "hi": 250, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 281, "hi": 281, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 225, "hi": 225, "src": "anthem-co-ppo" }
          },
          "womens-imaging-lakewood": {
            "screening": { "lo": 250, "hi": 250, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 281, "hi": 281, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 225, "hi": 225, "src": "anthem-co-ppo" }
          },
          "invision-sally-jobe-dtc": {
            "screening": { "lo": 381, "hi": 411, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 406, "hi": 454, "src": "anthem-co-ppo" },
            "ultrasound": { "lo": 179, "hi": 290, "src": "anthem-co-ppo" }
          },
          "touchstone-wheat-ridge": {
            "screening": { "lo": 274, "hi": 274, "src": "anthem-co-ppo" },
            "diagnostic": { "lo": 319, "hi": 319, "src": "anthem-co-ppo" },
            "ultrasound": { "none": "absent" }
          },
          "adventhealth-porter": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "uchealth-anschutz": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "denver-health": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "good-samaritan": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "st-anthony-north": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "boulder-community-foothills": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          }
        }
      },
      {
        "id": "cigna",
        "name": "Cigna",
        "network": "Open Access Plus",
        "note": "As of December 24, 2026, Cigna and HCA HealthONE had not agreed on a new contract. Cigna has told members that eight HCA HealthONE hospitals, and the providers tied to them, could leave its network on January 1, 2027. None of those hospitals is in this table. Before you book a visit for 2027, ask Cigna whether the place will still be in your network.",
        "sources": [
          { "id": "cigna-co-oap", "title": "Cigna Colorado in-network rates, National OAP", "date": "2026-07-01", "url": "https://www.cigna.com/legal/compliance/machine-readable-files", "page": "https://www.cigna.com/legal/compliance/machine-readable-files" }
        ],
        "reading": {
          "screening": [106,129],
          "diagnostic": [77,94],
          "ultrasound": [54,65]
        },
        "prices": {
          "health-images-diamond-hill": {
            "screening": { "lo": 373, "hi": 373, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 329, "hi": 329, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 170, "hi": 170, "src": "cigna-co-oap" }
          },
          "health-images-south-potomac": {
            "screening": { "lo": 373, "hi": 373, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 329, "hi": 329, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 170, "hi": 170, "src": "cigna-co-oap" }
          },
          "health-images-denver-tech-center": {
            "screening": { "lo": 373, "hi": 373, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 329, "hi": 329, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 170, "hi": 170, "src": "cigna-co-oap" }
          },
          "health-images-northfield": {
            "screening": { "lo": 373, "hi": 373, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 329, "hi": 329, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 170, "hi": 170, "src": "cigna-co-oap" }
          },
          "womens-imaging-lakewood": {
            "screening": { "lo": 373, "hi": 373, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 329, "hi": 329, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 170, "hi": 170, "src": "cigna-co-oap" }
          },
          "invision-sally-jobe-dtc": {
            "screening": { "lo": 372, "hi": 372, "src": "cigna-co-oap" },
            "diagnostic": { "lo": 326, "hi": 326, "src": "cigna-co-oap", "no3d": true },
            "ultrasound": { "lo": 174, "hi": 174, "src": "cigna-co-oap" }
          },
          "touchstone-wheat-ridge": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "adventhealth-porter": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "uchealth-anschutz": {
            "screening": { "none": "percent" },
            "diagnostic": { "none": "percent" },
            "ultrasound": { "none": "percent" }
          },
          "denver-health": {
            "screening": { "lo": 113, "hi": 113, "src": "cigna-co-oap" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "lo": 51, "hi": 51, "src": "cigna-co-oap" }
          },
          "good-samaritan": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "st-anthony-north": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "boulder-community-foothills": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          }
        }
      },
      {
        "id": "aetna",
        "name": "Aetna",
        "network": "Choice POS II",
        "sources": [
          { "id": "aetna-cpii-h0", "title": "Aetna Choice POS II in-network rates, pl-h0", "date": "2026-12-05", "url": "https://mrf.healthsparq.com/aetnacvs-egress.nophi.kyruushsq.com/prd/mrf/AETNACVS_I/ALICSI/2026-12-05/inNetworkRates/2026-12-05_pl-h0-tr25_Aetna-Life-Insurance-Company.json.gz" },
          { "id": "aetna-cpii-3f8", "title": "Aetna Choice POS II in-network rates, pl-3f8", "date": "2026-12-05", "url": "https://mrf.healthsparq.com/aetnacvs-egress.nophi.kyruushsq.com/prd/mrf/AETNACVS_I/ALICSI/2026-12-05/inNetworkRates/2026-12-05_pl-3f8-tr25_Aetna-Life-Insurance-Company.json.gz" }
        ],
        "reading": {
          "screening": [59,149],
          "diagnostic": [69,180],
          "ultrasound": [30,75]
        },
        "prices": {
          "health-images-diamond-hill": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "lo": 340, "hi": 340, "src": "aetna-cpii-3f8" }
          },
          "health-images-south-potomac": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "lo": 340, "hi": 340, "src": "aetna-cpii-3f8" }
          },
          "health-images-denver-tech-center": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "lo": 340, "hi": 340, "src": "aetna-cpii-3f8" }
          },
          "health-images-northfield": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "lo": 340, "hi": 340, "src": "aetna-cpii-3f8" }
          },
          "womens-imaging-lakewood": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "lo": 340, "hi": 340, "src": "aetna-cpii-3f8" }
          },
          "invision-sally-jobe-dtc": {
            "screening": { "lo": 430, "hi": 430, "src": "aetna-cpii-3f8" },
            "diagnostic": { "lo": 490, "hi": 490, "src": "aetna-cpii-3f8" },
            "ultrasound": { "lo": 201, "hi": 201, "src": "aetna-cpii-3f8" }
          },
          "touchstone-wheat-ridge": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "adventhealth-porter": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "percent" }
          },
          "uchealth-anschutz": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "denver-health": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "good-samaritan": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "percent" }
          },
          "st-anthony-north": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "percent" }
          },
          "boulder-community-foothills": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          }
        }
      },
      {
        "id": "uhc",
        "name": "UnitedHealthcare",
        "network": "Choice Plus",
        "sources": [
          { "id": "uhc-choice-plus", "title": "UnitedHealthcare Choice Plus in-network rates", "date": "2026-12-01", "url": "https://transparency-in-coverage.uhc.com/api/v1/uhc/blobs/download/2026-12-01/2026-12-01_United-HealthCare-Services--Inc-_Third-Party-Administrator_Choice-Plus_8_in-network-rates.json.gz", "page": "https://transparency-in-coverage.uhc.com/" }
        ],
        "reading": {
          "screening": [71,226],
          "diagnostic": [84,265],
          "ultrasound": [33,121]
        },
        "prices": {
          "health-images-diamond-hill": {
            "screening": { "lo": 401, "hi": 401, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 469, "hi": 469, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 194, "hi": 194, "src": "uhc-choice-plus" }
          },
          "health-images-south-potomac": {
            "screening": { "lo": 401, "hi": 401, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 469, "hi": 469, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 194, "hi": 194, "src": "uhc-choice-plus" }
          },
          "health-images-denver-tech-center": {
            "screening": { "lo": 401, "hi": 401, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 469, "hi": 469, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 194, "hi": 194, "src": "uhc-choice-plus" }
          },
          "health-images-northfield": {
            "screening": { "lo": 401, "hi": 401, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 469, "hi": 469, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 194, "hi": 194, "src": "uhc-choice-plus" }
          },
          "womens-imaging-lakewood": {
            "screening": { "lo": 401, "hi": 401, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 469, "hi": 469, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 194, "hi": 194, "src": "uhc-choice-plus" }
          },
          "invision-sally-jobe-dtc": {
            "screening": { "lo": 579, "hi": 579, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 683, "hi": 683, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 178, "hi": 178, "src": "uhc-choice-plus" }
          },
          "touchstone-wheat-ridge": {
            "screening": { "lo": 393, "hi": 393, "src": "uhc-choice-plus" },
            "diagnostic": { "lo": 458, "hi": 458, "src": "uhc-choice-plus" },
            "ultrasound": { "lo": 179, "hi": 179, "src": "uhc-choice-plus" }
          },
          "adventhealth-porter": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "uchealth-anschutz": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "denver-health": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "good-samaritan": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "st-anthony-north": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          },
          "boulder-community-foothills": {
            "screening": { "none": "absent" },
            "diagnostic": { "none": "absent" },
            "ultrasound": { "none": "absent" }
          }
        }
      },
      {
        "id": "kaiser",
        "name": "Kaiser Permanente",
        "network": "HMO",
        "note": "Kaiser usually sends its members to its own clinics. These are the prices Kaiser has agreed with other places, which apply when Kaiser sends you to one of them. Ask Kaiser where you can be seen before you choose.",
        "sources": [],
        "reading": {
          "screening": null,
          "diagnostic": null,
          "ultrasound": null
        },
        "prices": {
          "health-images-diamond-hill": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "health-images-south-potomac": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "health-images-denver-tech-center": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "health-images-northfield": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "womens-imaging-lakewood": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "invision-sally-jobe-dtc": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "touchstone-wheat-ridge": {
            "screening": { "none": "percent" },
            "diagnostic": { "none": "percent" },
            "ultrasound": { "none": "percent" }
          },
          "adventhealth-porter": {
            "screening": { "none": "percent" },
            "diagnostic": { "none": "percent" },
            "ultrasound": { "none": "percent" }
          },
          "uchealth-anschutz": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "denver-health": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "good-samaritan": {
            "screening": { "none": "percent" },
            "diagnostic": { "none": "percent" },
            "ultrasound": { "none": "percent" }
          },
          "st-anthony-north": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          },
          "boulder-community-foothills": {
            "screening": { "none": "check" },
            "diagnostic": { "none": "check" },
            "ultrasound": { "none": "check" }
          }
        }
      }
    ]
  };
  global.MBC_PRICES = PRICES;
  if (typeof module !== 'undefined' && module.exports) module.exports = PRICES;
})(typeof window !== 'undefined' ? window : globalThis);
