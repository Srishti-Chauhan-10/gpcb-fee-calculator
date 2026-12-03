/**
 * Centralized configuration for the GPCB Mini Consent Fee Calculator.
 * Dropdown options preserve the exact UCAMS portal wording and order.
 */

export const ACTIVITY_TYPES = [
  'Aqua Culture Activities',
  'Coffee Pulping Activities',
  'Genset as the only source',
  'Industrial Sectors',
  'Local Bodies & Infrastructure Projects',
  'Mining Projects',
];

/**
 * Consent Type options from UCAMS (Authorization intentionally excluded per requirements).
 */
export const CONSENT_TYPES = [
  {
    value: 'CTE',
    label: 'Consent to Establish',
    shortCode: 'CTE',
  },
  {
    value: 'CTO',
    label: 'Consent to Operate',
    shortCode: 'CTO',
  },
];

/**
 * Configurable list of available validity years for "Number of Years Applied For".
 * Update this array if portal year ranges change.
 */
export const YEAR_OPTIONS = Array.from({ length: 10 }, (_, index) => {
  const years = index + 1;
  return {
    value: years,
    label: years === 1 ? '1 Year' : `${years} Years`,
  };
});

export const CONSENT_ACTS = [
  {
    id: 'water',
    label: 'Water Act',
    description: 'Water (Prevention and Control of Pollution) Act, 1974',
  },
  {
    id: 'air',
    label: 'Air Act',
    description: 'Air (Prevention and Control of Pollution) Act, 1981',
  },
];

/**
 * Annual Consent Fee (CF) schedule for DG sets as the only source of air pollution.
 * Note: 1 MVA = 1,000 KVA.
 */
export const DG_SET_FEE_SLABS = [
  {
    id: 'upto_250',
    label: 'Up to 250 KVA',
    annualFee: 0,
    matches: (kva) => kva > 0 && kva <= 250,
  },
  {
    id: 'above_250_below_500',
    label: 'Above 250 and below 500 KVA',
    annualFee: 1000,
    matches: (kva) => kva > 250 && kva < 500,
  },
  {
    id: '500_to_1_mva',
    label: '500 KVA to 1 MVA (inclusive)',
    annualFee: 2000,
    matches: (kva) => kva >= 500 && kva <= 1000,
  },
  {
    id: 'above_1_mva',
    label: 'Above 1 MVA',
    annualFee: 5000,
    matches: (kva) => kva > 1000,
  },
];

export function getPublicCalculatorConfig() {
  return {
    activityTypes: ACTIVITY_TYPES,
    consentTypes: CONSENT_TYPES,
    yearOptions: YEAR_OPTIONS,
    consentActs: CONSENT_ACTS,
    dgSetSlabs: DG_SET_FEE_SLABS.map(({ id, label, annualFee }) => ({
      id,
      label,
      annualFee,
    })),
  };
}
