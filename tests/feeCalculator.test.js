import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {
  ACTIVITY_TYPES,
  CONSENT_TYPES,
} from '../src/config/calculatorConfig.js';
import { calculateConsentFee, formatINR } from '../src/services/feeCalculator.js';
import { handleRequest } from '../server.js';
import { buildSummaryPdfBytes } from '../public/js/summaryPdf.js';

const BASE_ACTIVITY = 'Genset as the only source';

test('Configuration preserves exact UCAMS Activity Types and excludes Authorization', () => {
  assert.deepEqual(ACTIVITY_TYPES, [
    'Aqua Culture Activities',
    'Coffee Pulping Activities',
    'Genset as the only source',
    'Industrial Sectors',
    'Local Bodies & Infrastructure Projects',
    'Mining Projects',
  ]);

  assert.deepEqual(
    CONSENT_TYPES.map((ct) => ct.label),
    ['Consent to Establish', 'Consent to Operate']
  );
  assert.equal(
    CONSENT_TYPES.some((ct) => /authorization/i.test(ct.label)),
    false
  );
});

test('Case 1: DG rating 200 KVA, CTE, Water only', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTE',
    dgRatingKva: 200,
    years: 5,
    acts: { water: true, air: false },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 0);
  assert.equal(res.result.breakup.calculatedConsentFee, 0);
  assert.equal(res.result.breakup.actMultiplier, 1);
  assert.equal(res.result.breakup.waterActFee, 0);
  assert.equal(res.result.breakup.airActFee, null);
  assert.equal(res.result.breakup.subtotal, 0);
  assert.equal(res.result.summary.finalPayableFee, 0);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹0');
});

test('Case 2: DG rating 400 KVA, CTE, Air only', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTE',
    dgRatingKva: 400,
    years: 3,
    acts: { water: false, air: true },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 1000);
  assert.equal(res.result.breakup.calculatedConsentFee, 2000);
  assert.equal(res.result.breakup.actMultiplier, 1);
  assert.equal(res.result.breakup.waterActFee, null);
  assert.equal(res.result.breakup.airActFee, 2000);
  assert.equal(res.result.breakup.subtotal, 2000);
  assert.equal(res.result.summary.finalPayableFee, 2000);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹2,000');
});

test('Case 3: DG rating 600 KVA, CTO, 3 years, Water only', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTO',
    dgRatingKva: 600,
    years: 3,
    acts: { water: true, air: false },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 2000);
  assert.equal(res.result.breakup.calculatedConsentFee, 6000);
  assert.equal(res.result.breakup.actMultiplier, 1);
  assert.equal(res.result.breakup.waterActFee, 6000);
  assert.equal(res.result.breakup.airActFee, null);
  assert.equal(res.result.breakup.subtotal, 6000);
  assert.equal(res.result.summary.finalPayableFee, 6000);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹6,000');
});

test('Case 4: DG rating 600 KVA, CTO, 3 years, both Acts', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTO',
    dgRatingKva: 600,
    years: 3,
    acts: { water: true, air: true },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 2000);
  assert.equal(res.result.breakup.calculatedConsentFee, 6000);
  assert.equal(res.result.breakup.actMultiplier, 2);
  assert.equal(res.result.breakup.waterActFee, 6000);
  assert.equal(res.result.breakup.airActFee, 6000);
  assert.equal(res.result.breakup.subtotal, 12000);
  assert.equal(res.result.summary.finalPayableFee, 12000);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹12,000');
});

test('Case 5: DG rating 1200 KVA, CTO, 5 years, Air only', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTO',
    dgRatingKva: 1200,
    years: 5,
    acts: { water: false, air: true },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 5000);
  assert.equal(res.result.breakup.calculatedConsentFee, 25000);
  assert.equal(res.result.breakup.actMultiplier, 1);
  assert.equal(res.result.breakup.waterActFee, null);
  assert.equal(res.result.breakup.airActFee, 25000);
  assert.equal(res.result.breakup.subtotal, 25000);
  assert.equal(res.result.summary.finalPayableFee, 25000);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹25,000');
});

test('Case 6: DG rating 1200 KVA, CTE, both Acts (does NOT multiply CTE by years)', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTE',
    dgRatingKva: 1200,
    years: 5,
    acts: { water: true, air: true },
  });

  assert.equal(res.valid, true);
  assert.equal(res.result.breakup.annualConsentFee, 5000);
  assert.equal(res.result.breakup.calculatedConsentFee, 10000);
  assert.equal(res.result.breakup.actMultiplier, 2);
  assert.equal(res.result.breakup.waterActFee, 10000);
  assert.equal(res.result.breakup.airActFee, 10000);
  assert.equal(res.result.breakup.subtotal, 20000);
  assert.equal(res.result.summary.finalPayableFee, 20000);
  assert.equal(res.result.summary.formatted.finalPayableFee, '₹20,000');
});

test('Case 7: Missing mandatory dropdown selections return field errors', () => {
  const res = calculateConsentFee({
    activityType: '',
    consentType: '',
    dgRatingKva: 500,
    years: '',
    acts: { water: true, air: false },
  });

  assert.equal(res.valid, false);
  assert.ok(res.errors.activityType);
  assert.ok(res.errors.consentType);
  assert.ok(res.errors.years);
  assert.equal(res.errors.dgRatingKva, undefined);
  assert.equal(res.errors.acts, undefined);
});

test('Case 8: No Act selected returns validation error', () => {
  const res = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTO',
    dgRatingKva: 600,
    years: 2,
    acts: { water: false, air: false },
  });

  assert.equal(res.valid, false);
  assert.ok(res.errors.acts);
});

test('Case 9: Invalid, zero, negative, or non-numeric DG rating is rejected', () => {
  for (const invalidRating of [0, -100, '-50', 'abc', '', null, '100abc']) {
    const res = calculateConsentFee({
      activityType: BASE_ACTIVITY,
      consentType: 'CTE',
      dgRatingKva: invalidRating,
      years: 1,
      acts: { water: true, air: false },
    });

    assert.equal(res.valid, false, `Expected ${String(invalidRating)} to fail`);
    assert.ok(res.errors.dgRatingKva);
  }
});

test('Slab boundary values (250, 250.5, 499.99, 500, 1000, 1000.01) and Authorization rejection', () => {
  const expectedSlabs = [
    [250, 0],
    [250.5, 1000],
    [499.99, 1000],
    [500, 2000],
    [1000, 2000],
    [1000.01, 5000],
  ];

  for (const [kva, expectedCf] of expectedSlabs) {
    const res = calculateConsentFee({
      activityType: BASE_ACTIVITY,
      consentType: 'CTO',
      dgRatingKva: kva,
      years: 1,
      acts: { water: true, air: false },
    });
    assert.equal(res.valid, true);
    assert.equal(res.result.breakup.annualConsentFee, expectedCf);
  }

  const authRejected = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'Authorization',
    dgRatingKva: 500,
    years: 1,
    acts: { water: true, air: false },
  });
  assert.equal(authRejected.valid, false);
  assert.ok(authRejected.errors.consentType);
  assert.equal(formatINR(125000), '₹1,25,000');
});

async function invokeHandler({ method, url, body }) {
  const chunks = body !== undefined ? [Buffer.from(JSON.stringify(body))] : [];
  const req = Readable.from(chunks);
  req.method = method;
  req.url = url;
  req.headers = { host: 'localhost:3000' };

  let statusCode = 200;
  let headers = {};
  const responseChunks = [];

  const res = {
    writeHead(code, hdrs = {}) {
      statusCode = code;
      headers = Object.fromEntries(
        Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v])
      );
    },
    end(chunk) {
      if (chunk !== undefined) {
        responseChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    },
  };

  await handleRequest(req, res);
  const buffer = Buffer.concat(responseChunks);
  return {
    status: statusCode,
    headers,
    text: () => buffer.toString('utf8'),
    json: () => JSON.parse(buffer.toString('utf8')),
    buffer,
  };
}

test('HTTP Server API (/api/config, /api/calculate-fee, static assets)', async () => {
  // Config endpoint
  const cfgRes = await invokeHandler({ method: 'GET', url: '/api/config' });
  assert.equal(cfgRes.status, 200);
  const cfg = cfgRes.json();
  assert.equal(cfg.activityTypes.length, 6);
  assert.equal(cfg.consentTypes.length, 2);

  // Valid calculation endpoint
  const calcRes = await invokeHandler({
    method: 'POST',
    url: '/api/calculate-fee',
    body: {
      activityType: 'Industrial Sectors',
      consentType: 'CTO',
      dgRatingKva: 600,
      years: 3,
      acts: { water: true, air: true },
    },
  });
  assert.equal(calcRes.status, 200);
  const calcBody = calcRes.json();
  assert.equal(calcBody.valid, true);
  assert.equal(calcBody.result.summary.finalPayableFee, 12000);

  // Invalid calculation endpoint
  const badRes = await invokeHandler({
    method: 'POST',
    url: '/api/calculate-fee',
    body: {
      activityType: '',
      consentType: 'CTE',
      dgRatingKva: -10,
      years: '',
      acts: { water: false, air: false },
    },
  });
  assert.equal(badRes.status, 400);
  const badBody = badRes.json();
  assert.equal(badBody.valid, false);
  assert.ok(badBody.errors.activityType);
  assert.ok(badBody.errors.dgRatingKva);
  assert.ok(badBody.errors.years);
  assert.ok(badBody.errors.acts);

  // Static page & GPCB building image
  const htmlRes = await invokeHandler({ method: 'GET', url: '/' });
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.text(), /Consent Fee Calculator/);

  const imgRes = await invokeHandler({
    method: 'GET',
    url: '/assets/gpcb-building.jpg',
  });
  assert.equal(imgRes.status, 200);
  assert.equal(imgRes.headers['content-type'], 'image/jpeg');
  assert.ok(imgRes.buffer.length > 1000);

  const pdfModRes = await invokeHandler({
    method: 'GET',
    url: '/js/summaryPdf.js',
  });
  assert.equal(pdfModRes.status, 200);
  assert.match(pdfModRes.headers['content-type'], /application\/javascript/);
});

test('PDF summary generator produces a valid PDF document with calculated fee details', () => {
  const calc = calculateConsentFee({
    activityType: BASE_ACTIVITY,
    consentType: 'CTO',
    dgRatingKva: 600,
    years: 3,
    acts: { water: true, air: true },
  });
  assert.equal(calc.valid, true);

  const pdfBytes = buildSummaryPdfBytes(calc.result);
  assert.ok(pdfBytes instanceof Uint8Array);
  const pdfText = new TextDecoder().decode(pdfBytes);

  assert.match(pdfText, /^%PDF-1\.4/);
  assert.match(pdfText, /xref/);
  assert.match(pdfText, /%%EOF\s*$/);
  assert.match(pdfText, /GPCB MINI CONSENT FEE CALCULATOR/);
  assert.match(pdfText, /Rs\. 12,000/);
  assert.match(pdfText, /600 KVA/);
});
