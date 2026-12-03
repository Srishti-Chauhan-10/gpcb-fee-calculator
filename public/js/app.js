import { triggerSummaryDownload } from './summaryPdf.js';

const elements = {
  form: document.getElementById('fee-calculator-form'),
  activityType: document.getElementById('activityType'),
  consentType: document.getElementById('consentType'),
  dgRatingKva: document.getElementById('dgRatingKva'),
  years: document.getElementById('years'),
  waterAct: document.getElementById('act-water'),
  airAct: document.getElementById('act-air'),
  calculateBtn: document.getElementById('calculate-btn'),
  formResetBtn: document.getElementById('form-reset-btn'),
  downloadSummaryBtn: document.getElementById('download-summary-btn'),
  recalculateBtn: document.getElementById('recalculate-btn'),
  summaryResetBtn: document.getElementById('summary-reset-btn'),
  dirtyNotice: document.getElementById('dirty-notice'),
  slabReferenceBody: document.getElementById('slab-reference-body'),
  breakupStatusPill: document.getElementById('breakup-status-pill'),
  breakupEmptyState: document.getElementById('breakup-empty-state'),
  breakupTableContainer: document.getElementById('breakup-table-container'),
  breakupTbody: document.getElementById('breakup-tbody'),
  summarySection: document.getElementById('fee-summary-section'),
  visualizationSection: document.getElementById('fee-visualization-section'),
  vizBadge: document.getElementById('viz-badge'),
  vizCompSubtitle: document.getElementById('viz-comp-subtitle'),
  vizCompositionChart: document.getElementById('viz-composition-chart'),
  vizSlabChart: document.getElementById('viz-slab-chart'),
  sumActivity: document.getElementById('sum-activity'),
  sumConsentType: document.getElementById('sum-consent-type'),
  sumDgRating: document.getElementById('sum-dg-rating'),
  sumAnnualCf: document.getElementById('sum-annual-cf'),
  sumYears: document.getElementById('sum-years'),
  sumActs: document.getElementById('sum-acts'),
  sumCalculation: document.getElementById('sum-calculation'),
  sumSubtotal: document.getElementById('sum-subtotal'),
  sumExplanation: document.getElementById('sum-explanation'),
  sumFinalAmount: document.getElementById('sum-final-amount'),
};

const state = {
  hasCalculated: false,
  isDirtyAfterCalc: false,
  slabs: [],
  lastResult: null,
};

function formatCurrency(amount) {
  const rounded = Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
  const hasDecimals = Math.abs(rounded % 1) > 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

function populateSelect(selectEl, items, getOption) {
  items.forEach((item) => {
    const { value, label } = getOption(item);
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = label;
    selectEl.appendChild(option);
  });
}

function renderSlabReference(slabs) {
  elements.slabReferenceBody.innerHTML = '';
  slabs.forEach((slab) => {
    const tr = document.createElement('tr');
    const tdLabel = document.createElement('td');
    tdLabel.textContent = slab.label;

    const tdFee = document.createElement('td');
    tdFee.textContent =
      slab.annualFee === 0 ? '₹0 / No fee' : formatCurrency(slab.annualFee);

    tr.append(tdLabel, tdFee);
    elements.slabReferenceBody.appendChild(tr);
  });
}

async function loadCalculatorConfig() {
  const response = await fetch('/api/config');
  if (!response.ok) {
    throw new Error('Failed to load calculator configuration.');
  }
  const config = await response.json();
  state.slabs = config.dgSetSlabs || [];

  populateSelect(elements.activityType, config.activityTypes, (item) => ({
    value: item,
    label: item,
  }));

  populateSelect(elements.consentType, config.consentTypes, (item) => ({
    value: item.value,
    label: item.label,
  }));

  populateSelect(elements.years, config.yearOptions, (item) => ({
    value: item.value,
    label: item.label,
  }));

  renderSlabReference(state.slabs);
}

function clearFieldError(fieldKey) {
  const container = document.querySelector(`[data-field="${fieldKey}"]`);
  const errorEl = document.getElementById(`error-${fieldKey}`);
  if (container) container.classList.remove('has-error');
  if (errorEl) errorEl.textContent = '';
}

function clearAllErrors() {
  ['activityType', 'consentType', 'dgRatingKva', 'years', 'acts'].forEach(
    clearFieldError
  );
}

function showErrors(errors) {
  clearAllErrors();
  let firstInvalidField = null;

  Object.entries(errors).forEach(([fieldKey, message]) => {
    const container = document.querySelector(`[data-field="${fieldKey}"]`);
    const errorEl = document.getElementById(`error-${fieldKey}`);
    if (container) {
      container.classList.add('has-error');
      if (!firstInvalidField) firstInvalidField = container;
    }
    if (errorEl) {
      errorEl.textContent = message;
    }
  });

  if (firstInvalidField) {
    firstInvalidField.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function collectPayload() {
  return {
    activityType: elements.activityType.value,
    consentType: elements.consentType.value,
    dgRatingKva: elements.dgRatingKva.value,
    years: elements.years.value,
    acts: {
      water: elements.waterAct.checked,
      air: elements.airAct.checked,
    },
  };
}

function validateClientInputs(payload) {
  const errors = {};

  if (!payload.activityType) {
    errors.activityType = 'Please select a Type of Activity.';
  }
  if (!payload.consentType) {
    errors.consentType =
      'Please select Consent Type (Consent to Establish or Consent to Operate).';
  }

  const rawRating = String(payload.dgRatingKva ?? '').trim();
  const parsedRating = Number(rawRating);
  if (
    !rawRating ||
    !/^(\d+\.?\d*|\.\d+)$/.test(rawRating) ||
    !Number.isFinite(parsedRating) ||
    parsedRating <= 0
  ) {
    errors.dgRatingKva =
      'Please enter a valid positive numeric DG Set rating in KVA (greater than 0).';
  }

  if (!payload.years) {
    errors.years = 'Please select the Number of Years Applied For.';
  }

  if (!payload.acts.water && !payload.acts.air) {
    errors.acts =
      'Please select at least one Act (Water Act, Air Act, or both).';
  }

  return errors;
}

function createBreakupRow(componentName, formattedAmount, isSubtotal = false) {
  const tr = document.createElement('tr');
  if (isSubtotal) {
    tr.className = 'subtotal-row';
  }

  const tdName = document.createElement('td');
  tdName.textContent = componentName;

  const tdAmount = document.createElement('td');
  tdAmount.className = 'amount-cell';
  tdAmount.textContent = formattedAmount;

  tr.append(tdName, tdAmount);
  return tr;
}

function renderFeeBreakup(result) {
  const { breakup, summary } = result;
  elements.breakupTbody.innerHTML = '';

  const rows = [
    createBreakupRow('Annual Consent Fee (CF)', summary.formatted.annualConsentFee),
    createBreakupRow('Consent Type', breakup.consentTypeLabel),
    createBreakupRow('Calculated Consent Fee', summary.formatted.calculatedConsentFee),
  ];

  if (breakup.waterActSelected) {
    rows.push(createBreakupRow('Water Act Fee', summary.formatted.waterActFee));
  }

  if (breakup.airActSelected) {
    rows.push(createBreakupRow('Air Act Fee', summary.formatted.airActFee));
  }

  rows.push(createBreakupRow('Subtotal', summary.formatted.subtotal, true));

  rows.forEach((row) => elements.breakupTbody.appendChild(row));

  elements.breakupEmptyState.classList.add('hidden');
  elements.breakupTableContainer.classList.remove('hidden');
  elements.breakupStatusPill.textContent = 'Calculated';
  elements.breakupStatusPill.className = 'status-pill calculated';
}

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([key, value]) => {
    el.setAttribute(key, String(value));
  });
  return el;
}

function renderCompositionChart(result) {
  const { inputs, breakup } = result;
  const container = elements.vizCompositionChart;
  container.innerHTML = '';

  const series = [
    { label: 'Annual CF', value: breakup.annualConsentFee, color: '#6b9080' },
    {
      label: `${inputs.consentTypeCode} Fee`,
      value: breakup.calculatedConsentFee,
      color: '#2d9d78',
    },
  ];
  if (breakup.waterActSelected) {
    series.push({
      label: 'Water Act',
      value: breakup.waterActFee,
      color: '#198754',
    });
  }
  if (breakup.airActSelected) {
    series.push({
      label: 'Air Act',
      value: breakup.airActFee,
      color: '#1b573c',
    });
  }
  series.push({
    label: 'Subtotal',
    value: breakup.subtotal,
    color: '#103524',
    bold: true,
  });

  const maxVal = Math.max(...series.map((s) => s.value), 1);
  const svgWidth = 420;
  const rowHeight = 36;
  const topPad = 14;
  const labelWidth = 108;
  const rightPad = 78;
  const maxBarWidth = svgWidth - labelWidth - rightPad;
  const svgHeight = topPad + series.length * rowHeight + 10;

  const svg = createSvgElement('svg', {
    viewBox: `0 0 ${svgWidth} ${svgHeight}`,
    class: 'viz-svg',
    role: 'img',
    'aria-label': 'Horizontal bar chart showing fee component amounts in Indian Rupees',
  });

  series.forEach((item, idx) => {
    const y = topPad + idx * rowHeight;
    const barWidth = item.value > 0 ? Math.max((item.value / maxVal) * maxBarWidth, 6) : 4;

    const label = createSvgElement('text', {
      x: labelWidth - 10,
      y: y + 17,
      'text-anchor': 'end',
      fill: item.bold ? '#103524' : '#4a5c53',
      'font-size': '11.5',
      'font-weight': item.bold ? '700' : '600',
      'font-family': 'Inter, sans-serif',
    });
    label.textContent = item.label;

    const track = createSvgElement('rect', {
      x: labelWidth,
      y: y + 4,
      width: maxBarWidth,
      height: 18,
      rx: 5,
      fill: '#e6efe9',
    });

    const bar = createSvgElement('rect', {
      x: labelWidth,
      y: y + 4,
      width: barWidth,
      height: 18,
      rx: 5,
      fill: item.color,
    });

    const valueText = createSvgElement('text', {
      x: labelWidth + barWidth + 8,
      y: y + 17,
      fill: item.bold ? '#103524' : '#18221d',
      'font-size': '11.5',
      'font-weight': item.bold ? '800' : '600',
      'font-family': 'Inter, sans-serif',
    });
    valueText.textContent = formatCurrency(item.value);

    svg.append(label, track, bar, valueText);
  });

  elements.vizCompSubtitle.textContent = `${inputs.consentTypeCode} • ${inputs.selectedActsLabel}`;
  container.appendChild(svg);
}

function renderSlabChart(result) {
  const { inputs, slab } = result;
  const container = elements.vizSlabChart;
  container.innerHTML = '';

  const shortLabels = {
    upto_250: '≤ 250',
    above_250_below_500: '250–500',
    '500_to_1_mva': '500–1K',
    above_1_mva: '> 1K KVA',
  };

  const slabs = state.slabs.length
    ? state.slabs
    : [
        { id: 'upto_250', label: 'Up to 250 KVA', annualFee: 0 },
        { id: 'above_250_below_500', label: 'Above 250 and below 500 KVA', annualFee: 1000 },
        { id: '500_to_1_mva', label: '500 KVA to 1 MVA (inclusive)', annualFee: 2000 },
        { id: 'above_1_mva', label: 'Above 1 MVA', annualFee: 5000 },
      ];

  const maxFee = Math.max(...slabs.map((s) => s.annualFee), 5000);
  const svgWidth = 420;
  const svgHeight = 210;
  const chartTop = 34;
  const chartBottom = 172;
  const chartHeight = chartBottom - chartTop;
  const colWidth = 60;
  const gap = 32;
  const startX = 42;

  const svg = createSvgElement('svg', {
    viewBox: `0 0 ${svgWidth} ${svgHeight}`,
    class: 'viz-svg',
    role: 'img',
    'aria-label': 'Column chart comparing Annual Consent Fee across DG Set KVA tiers',
  });

  // Baseline axis
  svg.appendChild(
    createSvgElement('line', {
      x1: 24,
      y1: chartBottom,
      x2: svgWidth - 20,
      y2: chartBottom,
      stroke: '#c5d8cc',
      'stroke-width': '1.5',
    })
  );

  slabs.forEach((entry, idx) => {
    const isActive = entry.id === slab.id;
    const x = startX + idx * (colWidth + gap);
    const barH = entry.annualFee > 0 ? Math.max((entry.annualFee / maxFee) * chartHeight, 12) : 6;
    const y = chartBottom - barH;

    const bar = createSvgElement('rect', {
      x,
      y,
      width: colWidth,
      height: barH,
      rx: 6,
      fill: isActive ? '#14452f' : '#c5d8cc',
    });

    const feeLabel = createSvgElement('text', {
      x: x + colWidth / 2,
      y: y - 8,
      'text-anchor': 'middle',
      fill: isActive ? '#103524' : '#4a5c53',
      'font-size': '11.5',
      'font-weight': isActive ? '800' : '600',
      'font-family': 'Inter, sans-serif',
    });
    feeLabel.textContent = formatCurrency(entry.annualFee);

    const tierLabel = createSvgElement('text', {
      x: x + colWidth / 2,
      y: chartBottom + 18,
      'text-anchor': 'middle',
      fill: isActive ? '#103524' : '#6c7e74',
      'font-size': '11',
      'font-weight': isActive ? '700' : '600',
      'font-family': 'Inter, sans-serif',
    });
    tierLabel.textContent = shortLabels[entry.id] || entry.label;

    svg.append(bar, feeLabel, tierLabel);

    if (isActive) {
      const badge = createSvgElement('text', {
        x: x + colWidth / 2,
        y: Math.max(y - 22, 13),
        'text-anchor': 'middle',
        fill: '#198754',
        'font-size': '10',
        'font-weight': '800',
        'font-family': 'Inter, sans-serif',
      });
      badge.textContent = `▲ ${inputs.dgRatingKva} KVA`;
      svg.appendChild(badge);
    }
  });

  container.appendChild(svg);
}

function renderFeeVisualization(result) {
  renderCompositionChart(result);
  renderSlabChart(result);
  elements.vizBadge.textContent = 'Live Chart';
  elements.vizBadge.className = 'status-pill calculated';
  elements.visualizationSection.classList.remove('hidden');
}

function renderSummary(result) {
  const { inputs, summary } = result;

  elements.sumActivity.textContent = inputs.activityType;
  elements.sumConsentType.textContent = `${inputs.consentTypeLabel} (${inputs.consentTypeCode})`;
  elements.sumDgRating.textContent = `${inputs.dgRatingKva} KVA`;
  elements.sumAnnualCf.textContent = summary.formatted.annualConsentFee;
  elements.sumYears.textContent = inputs.yearsLabel;
  elements.sumActs.textContent = inputs.selectedActsLabel;
  elements.sumCalculation.textContent = summary.consentCalculationText;
  elements.sumSubtotal.textContent = summary.formatted.subtotal;
  elements.sumExplanation.textContent = summary.fullFormulaExplanation;
  elements.sumFinalAmount.textContent = summary.formatted.finalPayableFee;

  elements.summarySection.classList.remove('hidden');
}

async function runFeeCalculation({ scrollToResult = true } = {}) {
  const payload = collectPayload();
  const clientErrors = validateClientInputs(payload);

  if (Object.keys(clientErrors).length > 0) {
    showErrors(clientErrors);
    return;
  }

  clearAllErrors();
  elements.calculateBtn.disabled = true;

  try {
    const response = await fetch('/api/calculate-fee', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok || !data.valid) {
      showErrors(data.errors || { activityType: 'Unable to calculate fee.' });
      return;
    }

    state.hasCalculated = true;
    state.isDirtyAfterCalc = false;
    state.lastResult = data.result;
    elements.dirtyNotice.classList.add('hidden');

    renderFeeBreakup(data.result);
    renderFeeVisualization(data.result);
    renderSummary(data.result);

    if (scrollToResult) {
      elements.breakupTableContainer.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  } catch (err) {
    showErrors({
      activityType: 'Network error while calculating fee. Please try again.',
    });
  } finally {
    elements.calculateBtn.disabled = false;
  }
}

function resetCalculator() {
  elements.form.reset();
  clearAllErrors();
  state.hasCalculated = false;
  state.isDirtyAfterCalc = false;
  state.lastResult = null;
  elements.dirtyNotice.classList.add('hidden');

  elements.breakupTbody.innerHTML = '';
  elements.breakupTableContainer.classList.add('hidden');
  elements.breakupEmptyState.classList.remove('hidden');
  elements.breakupStatusPill.textContent = 'Awaiting Calculation';
  elements.breakupStatusPill.className = 'status-pill pending';

  elements.vizCompositionChart.innerHTML = '';
  elements.vizSlabChart.innerHTML = '';
  elements.visualizationSection.classList.add('hidden');

  elements.summarySection.classList.add('hidden');
  elements.activityType.focus();
}

function markInputsModified(fieldKey) {
  clearFieldError(fieldKey);
  if (state.hasCalculated) {
    state.isDirtyAfterCalc = true;
    elements.dirtyNotice.classList.remove('hidden');
    elements.breakupStatusPill.textContent = 'Inputs Modified';
    elements.breakupStatusPill.className = 'status-pill stale';
    elements.vizBadge.textContent = 'Inputs Modified';
    elements.vizBadge.className = 'status-pill stale';
  }
}

function bindEvents() {
  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    runFeeCalculation({ scrollToResult: true });
  });

  // Prevent invalid characters (-, +, e, E) in numeric DG rating field
  elements.dgRatingKva.addEventListener('keydown', (event) => {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  });

  elements.activityType.addEventListener('change', () =>
    markInputsModified('activityType')
  );
  elements.consentType.addEventListener('change', () =>
    markInputsModified('consentType')
  );
  elements.dgRatingKva.addEventListener('input', () =>
    markInputsModified('dgRatingKva')
  );
  elements.years.addEventListener('change', () => markInputsModified('years'));
  elements.waterAct.addEventListener('change', () => markInputsModified('acts'));
  elements.airAct.addEventListener('change', () => markInputsModified('acts'));

  elements.formResetBtn.addEventListener('click', resetCalculator);
  elements.summaryResetBtn.addEventListener('click', resetCalculator);

  elements.downloadSummaryBtn.addEventListener('click', () => {
    if (state.lastResult) {
      triggerSummaryDownload(state.lastResult);
    }
  });

  elements.recalculateBtn.addEventListener('click', () => {
    if (state.isDirtyAfterCalc) {
      runFeeCalculation({ scrollToResult: true });
    } else {
      document
        .getElementById('calculator-section')
        .scrollIntoView({ behavior: 'smooth', block: 'start' });
      elements.activityType.focus({ preventScroll: true });
    }
  });
}

async function init() {
  bindEvents();
  try {
    await loadCalculatorConfig();
  } catch {
    showErrors({
      activityType:
        'Could not load calculator configuration from server. Please refresh.',
    });
  }
}

init();
