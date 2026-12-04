import {
  ACTIVITY_TYPES,
  CONSENT_TYPES,
  DG_SET_FEE_SLABS,
} from '../config/calculatorConfig.js';

/**
 * Rounds a number to at most two decimal places using half-away-from-zero precision.
 * @param {number} value
 * @returns {number}
 */
export function roundToTwoDecimals(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats a numeric amount in Indian Rupees (INR) with proper Indian digit grouping.
 * Displays decimals only when non-zero, rounded to two decimal places.
 * @param {number} amount
 * @returns {string}
 */
export function formatINR(amount) {
  const rounded = roundToTwoDecimals(Number(amount) || 0);
  const hasDecimals = Math.abs(rounded % 1) > 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

/**
 * Resolves a consent type input (short code or exact label) to its canonical config entry.
 * @param {string} rawConsentType
 * @returns {{ value: string, label: string, shortCode: string } | null}
 */
export function resolveConsentType(rawConsentType) {
  if (typeof rawConsentType !== 'string') return null;
  const trimmed = rawConsentType.trim();
  return (
    CONSENT_TYPES.find(
      (ct) => ct.value === trimmed || ct.label === trimmed
    ) ?? null
  );
}

/**
 * Determines the Annual Consent Fee (CF) slab for a given DG set rating in KVA.
 * @param {number} ratingKva
 * @returns {{ id: string, label: string, annualFee: number }}
 */
export function getDgSetAnnualFeeSlab(ratingKva) {
  const slab = DG_SET_FEE_SLABS.find((entry) => entry.matches(ratingKva));
  if (!slab) {
    throw new Error(`Invalid DG set rating: ${ratingKva}`);
  }
  return {
    id: slab.id,
    label: slab.label,
    annualFee: slab.annualFee,
  };
}

/**
 * Validates raw calculator inputs and returns normalized values or field-specific errors.
 * @param {object} input
 * @returns {{ valid: boolean, errors: Record<string, string>, normalized?: object }}
 */

export function validateCalculatorInput(input = {}) {
  const errors = {};

  // 1. Type of Activity
  const activityType =
    typeof input.activityType === 'string'
      ? input.activityType.trim()
      : '';

  if (!activityType || !ACTIVITY_TYPES.includes(activityType)) {
    errors.activityType = 'Please select a valid Type of Activity.';
  }

  // 2. Consent Type
  const consentTypeObj = resolveConsentType(input.consentType);

  if (!consentTypeObj) {
    errors.consentType =
      'Please select Consent Type (Consent to Establish or Consent to Operate).';
  }

  // 3. DG Set Rating
  const rawRating = input.dgRatingKva;
  let parsedRating = NaN;

  if (typeof rawRating === 'number') {
    parsedRating = rawRating;
  } else if (
    typeof rawRating === 'string' &&
    rawRating.trim() !== ''
  ) {
    const cleaned = rawRating.trim();

    if (/^[+]?\d+(\.\d+)?$/.test(cleaned)) {
      parsedRating = Number(cleaned);
    }
  }

  if (!Number.isFinite(parsedRating) || parsedRating <= 0) {
    errors.dgRatingKva =
      'Please enter a valid positive DG Set rating in KVA.';
  }

  // 4. Number of Years
  // Required only for CTO
  let parsedYears = null;

  if (consentTypeObj?.value === 'CTO') {
    parsedYears = Number(input.years);

    if (
      input.years === '' ||
      input.years === null ||
      input.years === undefined ||
      !Number.isInteger(parsedYears) ||
      parsedYears < 1
    ) {
      errors.years =
        'Please enter a valid number of years (minimum 1).';
    }
  }

  // 5. Acts
  const waterAct = Boolean(input.acts?.water);
  const airAct = Boolean(input.acts?.air);

  if (!waterAct && !airAct) {
    errors.acts =
      'Please select at least one Act (Water Act, Air Act, or both).';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      activityType,
      consentType: consentTypeObj,
      dgRatingKva: roundToTwoDecimals(parsedRating),
      years: parsedYears,
      acts: {
        water: waterAct,
        air: airAct,
      },
    },
  };
}




/**
 * Calculates the GPCB DG-Set Consent Fee and produces a complete Fee Breakup & Summary.
 * @param {object} input
 * @returns {{
 *   valid: boolean,
 *   errors?: Record<string, string>,
 *   result?: object
 * }}
 */
export function calculateConsentFee(input) {
  const validation = validateCalculatorInput(input);
  if (!validation.valid) {
    return {
      valid: false,
      errors: validation.errors,
    };
  }

  const { activityType, consentType, dgRatingKva, years, acts } =
    validation.normalized;

  const slab = getDgSetAnnualFeeSlab(dgRatingKva);
  const annualConsentFee = roundToTwoDecimals(slab.annualFee);

  // CTE: 2 × CF (not multiplied by years); CTO: CF × Number of Years Applied For
  const isCte = consentType.value === 'CTE';
  const calculatedConsentFee = roundToTwoDecimals(
    isCte ? 2 * annualConsentFee : annualConsentFee * years
  );

  // Act multiplier: 1 for single act, 2 for both Water & Air Acts
  const actCount = (acts.water ? 1 : 0) + (acts.air ? 1 : 0);
  const actMultiplier = actCount === 2 ? 2 : 1;

  const waterActFee = acts.water ? calculatedConsentFee : 0;
  const airActFee = acts.air ? calculatedConsentFee : 0;
  const subtotal = roundToTwoDecimals(calculatedConsentFee * actMultiplier);
  const finalPayableFee = subtotal;

  const selectedActsList = [];
  if (acts.water) selectedActsList.push('Water Act');
  if (acts.air) selectedActsList.push('Air Act');
  const selectedActsLabel = selectedActsList.join(' & ');

  const consentFormulaText = isCte
    ? `2 × ${formatINR(annualConsentFee)} (Annual CF) = ${formatINR(calculatedConsentFee)}`
    : `${formatINR(annualConsentFee)} (Annual CF) × ${years} ${years === 1 ? 'Year' : 'Years'} = ${formatINR(calculatedConsentFee)}`;

  const fullFormulaExplanation =
    actMultiplier === 2
      ? `${consentType.shortCode} Fee (${consentFormulaText}) × 2 (Both Water & Air Acts) = ${formatINR(finalPayableFee)}`
      : `${consentType.shortCode} Fee (${consentFormulaText}) × 1 (${selectedActsLabel}) = ${formatINR(finalPayableFee)}`;

  return {
    valid: true,
    result: {
      inputs: {
        activityType,
        consentTypeCode: consentType.shortCode,
        consentTypeLabel: consentType.label,
        dgRatingKva,
        years,
        yearsLabel: isCte
  ? 'Not Applicable'
  : `${years} ${years === 1 ? 'Year' : 'Years'}`,
        acts: {
          water: acts.water,
          air: acts.air,
        },
        selectedActsLabel,
      },
      slab: {
        id: slab.id,
        label: slab.label,
        annualConsentFee,
      },
      breakup: {
        annualConsentFee,
        consentTypeLabel: `${consentType.label} (${consentType.shortCode})`,
        calculatedConsentFee,
        waterActSelected: acts.water,
        waterActFee: acts.water ? waterActFee : null,
        airActSelected: acts.air,
        airActFee: acts.air ? airActFee : null,
        actMultiplier,
        subtotal,
      },
      summary: {
        consentCalculationText: consentFormulaText,
        fullFormulaExplanation,
        subtotal,
        finalPayableFee,
        formatted: {
          annualConsentFee: formatINR(annualConsentFee),
          calculatedConsentFee: formatINR(calculatedConsentFee),
          waterActFee: acts.water ? formatINR(waterActFee) : null,
          airActFee: acts.air ? formatINR(airActFee) : null,
          subtotal: formatINR(subtotal),
          finalPayableFee: formatINR(finalPayableFee),
        },
      },
    },
  };
}
