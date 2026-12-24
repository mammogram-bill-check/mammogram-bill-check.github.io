/* Diagnosis codes that insurers list in their own preventive care policies.
     insurers:      one entry per company
     id:            the short name the rules look the company up by
     name:          the company
     policy:        the title of its policy
     number:        the policy's number
     effective:     the date that version of the policy took effect, YYYY-MM-DD
     url:           the policy on the insurer's own site
     read:          the date the list was copied from the policy, YYYY-MM-DD
     firstPosition: true when the policy asks for the listed code to be first on the claim
     groups:        the codes, under a plain heading for each group
   Each list is copied from the insurer's policy as it stood on the read date.
   A list is shown for six months after that date, then not at all. */
(function (global) {
  var POLICIES = {
    insurers: [
      {
        id: 'uhc',
        name: 'UnitedHealthcare',
        policy: 'Preventive Care Services',
        number: 'MP.016.60',
        effective: '2026-10-01',
        url: 'https://www.uhcprovider.com/content/dam/provider/docs/public/policies/comm-medical-drug/preventive-care-services.pdf',
        read: '2026-12-24',
        firstPosition: false,
        groups: [
          { label: 'Cysts', codes: ['N60.01', 'N60.02', 'N60.09', 'N60.11', 'N60.12', 'N60.19', 'N60.41', 'N60.42', 'N60.49'] },
          { label: 'Hypertrophy', codes: ['N62'] },
          { label: 'Calcification or inconclusive findings on a mammogram', codes: ['R92.0', 'R92.1', 'R92.2', 'R92.8'] },
          { label: 'Dense breasts', codes: ['R92.30', 'R92.311', 'R92.312', 'R92.313', 'R92.321', 'R92.322', 'R92.323', 'R92.331', 'R92.332', 'R92.333', 'R92.341', 'R92.342', 'R92.343'] },
          { label: 'Screening', codes: ['Z12.31', 'Z12.39', 'Z13.71', 'Z13.79'] },
          { label: 'Personal history, genetic susceptibility or family history', codes: ['QA1.790', 'QA1.791', 'QA1.792', 'QA1.798', 'Z14.8', 'Z15.01', 'Z15.02', 'Z15.09', 'Z15.89', 'Z71.83', 'Z80.3', 'Z85.3', 'Z86.000'] }
        ]
      },
      {
        id: 'cigna',
        name: 'Cigna',
        policy: 'Preventive Care Services',
        number: 'A004',
        effective: '2026-10-01',
        url: 'https://static.cigna.com/assets/chcp/pdf/coveragePolicies/medical/ad_a004_administrativepolicy_preventive_care_services.pdf',
        read: '2026-12-24',
        firstPosition: true,
        groups: [
          { label: 'Cysts and other benign changes', codes: ['N60.01', 'N60.02', 'N60.09', 'N60.11', 'N60.12', 'N60.19', 'N60.21', 'N60.22', 'N60.29', 'N60.31', 'N60.32', 'N60.39', 'N60.41', 'N60.42', 'N60.49', 'N60.81', 'N60.82', 'N60.89', 'N60.91', 'N60.92', 'N60.99'] },
          { label: 'Lump', codes: ['N63.0', 'N63.10', 'N63.11', 'N63.12', 'N63.13', 'N63.14', 'N63.15', 'N63.20', 'N63.21', 'N63.22', 'N63.23', 'N63.24', 'N63.25', 'N63.31', 'N63.32', 'N63.41', 'N63.42'] },
          { label: 'Other breast conditions', codes: ['N64.1', 'N64.89'] },
          { label: 'Calcification or inconclusive findings on a mammogram', codes: ['R92.0', 'R92.1', 'R92.2', 'R92.8'] },
          { label: 'Dense breasts', codes: ['R92.30', 'R92.311', 'R92.312', 'R92.313', 'R92.321', 'R92.322', 'R92.323', 'R92.331', 'R92.332', 'R92.333', 'R92.341', 'R92.342', 'R92.343'] },
          { label: 'Screening', codes: ['Z12.31', 'Z12.39'] },
          { label: 'Genetic susceptibility, family history and other', codes: ['Z15.01', 'Z80.3', 'Z80.41', 'Z98.82'] }
        ]
      }
    ]
  };
  global.MBC_POLICIES = POLICIES;
  if (typeof module !== 'undefined' && module.exports) module.exports = POLICIES;
})(typeof window !== 'undefined' ? window : globalThis);
