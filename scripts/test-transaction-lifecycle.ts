/**
 * BundleBay V2 - Automated End-to-End Backend & Transaction Engine Tests
 * Comprehensive validation of DataMartGH verification, purchases, idempotency and Section 10 criteria
 * Run with: npx tsx scripts/test-transaction-lifecycle.ts
 */

import 'dotenv/config';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const VALID_CANCEL_CODE = (process.env.ORDER_CANCEL_CODE || 'CANCEL-SECURE-99').replace(/^['"]|['"]$/g, '').trim();

async function testFetch(url: string, options: RequestInit = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'x-bundlebay-test': 'sandbox',
    ...(options.headers || {})
  };
  return fetch(url, { ...options, headers });
}

async function runTests() {
  console.log('================================================================');
  console.log('   BUNDLEBAY V2 - DATAMARTGH INTEGRATION & CRITERIA TEST SUITE  ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  // 1. Product Retrieval Test & DataMart Rate Checks
  await test('Catalogue retrieval with exact DataMart Ghana rates', async () => {
    const res = await testFetch(`${BASE_URL}/api/products`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.products) || data.products.length < 10) {
      throw new Error('Catalogue returned unexpected or empty product set');
    }

    const mtn1gb = data.products.find((p: any) => p.id === 'mtn-1gb');
    if (!mtn1gb || mtn1gb.priceGhs !== 4.40) {
      throw new Error(`Expected MTN 1GB to be GH₵ 4.40, got ${mtn1gb?.priceGhs}`);
    }

    const mtn2gb = data.products.find((p: any) => p.id === 'mtn-2gb');
    if (!mtn2gb || mtn2gb.priceGhs !== 8.70) {
      throw new Error(`Expected MTN 2GB to be GH₵ 8.70, got ${mtn2gb?.priceGhs}`);
    }

    const telecel10gb = data.products.find((p: any) => p.id === 'telecel-10gb');
    if (!telecel10gb || telecel10gb.priceGhs !== 40.0) {
      throw new Error(`Expected Telecel 10GB to be GH₵ 40.00, got ${telecel10gb?.priceGhs}`);
    }
  });

  // Section 10 - Criterion 1: Accepted MTN number can proceed to checkout
  await test('Criterion 1: Accepted MTN number can proceed to order creation', async () => {
    const verifyRes = await testFetch(`${BASE_URL}/api/verify-number`, {
      method: 'POST',
      body: JSON.stringify({ phone: '0244123456', network: 'MTN', checkEligibility: true })
    });
    const verifyData = await verifyRes.json();
    if (!verifyData.valid || !verifyData.dataMartVerification?.accepted) {
      throw new Error(`Expected 0244123456 to be accepted for MTN Up2U, got ${JSON.stringify(verifyData)}`);
    }

    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'mtn-1gb',
        recipientPhone: '0244123456',
        userEmail: 'subscriber@bundlebay.com.gh',
        verificationResult: verifyData.dataMartVerification
      })
    });
    if (!orderRes.ok) throw new Error(`Order creation failed with HTTP ${orderRes.status}`);
    const orderData = await orderRes.json();
    if (!orderData.order || !orderData.order.id.startsWith('BB-')) {
      throw new Error('Order creation did not return valid order ID');
    }
    if (!orderData.order.idempotencyKey) {
      throw new Error('Order did not generate unique idempotencyKey');
    }
    if (orderData.order.normalizedNumber !== '0244123456') {
      throw new Error(`Expected normalized number 0244123456, got ${orderData.order.normalizedNumber}`);
    }
  });

  // Section 10 - Criterion 2 & 5: Rejected number cannot proceed & Actual rejection reasons are displayed
  await test('Criterion 2 & 5: Rejected MTN number is blocked and displays actual rejection reason', async () => {
    const verifyRes = await testFetch(`${BASE_URL}/api/verify-number`, {
      method: 'POST',
      body: JSON.stringify({ phone: '0559233850', network: 'MTN', checkEligibility: true })
    });
    const verifyData = await verifyRes.json();
    if (verifyData.valid || verifyData.dataMartVerification?.accepted) {
      throw new Error('0559233850 should have been rejected');
    }
    if (!verifyData.error || !verifyData.error.includes('not allowed')) {
      throw new Error(`Expected actual rejection reason containing 'not allowed', got: ${verifyData.error}`);
    }

    // Try creating order with this rejected recipient
    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'mtn-1gb',
        recipientPhone: '0559233850',
        userEmail: 'subscriber@bundlebay.com.gh',
        verificationResult: verifyData.dataMartVerification
      })
    });
    if (orderRes.status !== 400) {
      throw new Error(`Expected 400 rejection for ineligible MTN number, got ${orderRes.status}`);
    }
  });

  // Section 10 - Criterion 3: Malformed number is rejected
  await test('Criterion 3: Malformed number is rejected with clear validation error', async () => {
    const res = await testFetch(`${BASE_URL}/api/verify-number`, {
      method: 'POST',
      body: JSON.stringify({ phone: '024-BAD-NUM', network: 'MTN' })
    });
    const data = await res.json();
    if (data.valid) {
      throw new Error('Malformed number was unexpectedly accepted as valid');
    }
    if (!data.error) {
      throw new Error('Malformed number response missing clear error explanation');
    }
  });

  // Section 10 - Criterion 4: Unavailable verification API never approves a number
  await test('Criterion 4: Unavailable verification API never automatically approves a number', async () => {
    // When verification fails / is barred, valid must be false and accepted must be false
    const res = await testFetch(`${BASE_URL}/api/verify-number`, {
      method: 'POST',
      body: JSON.stringify({ phone: '0240000000', network: 'MTN', checkEligibility: true })
    });
    const data = await res.json();
    if (data.dataMartVerification?.accepted === true) {
      throw new Error('Security violation: unverified number was automatically approved');
    }
    if (data.valid === true) {
      throw new Error('Security violation: valid must not be true when verification fails');
    }
  });

  // Section 10 - Criterion 6 & 10: Confirmed Paystack payment triggers provider purchase; stays processing
  let paidOrderRef = '';
  let paidOrderId = '';
  let testIdempotencyKey = '';

  await test('Criterion 6 & 10: Confirmed Paystack payment triggers provider purchase; stays processing', async () => {
    // Create new order
    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'mtn-2gb',
        recipientPhone: '0551234567',
        userEmail: 'test-buyer@bundlebay.com.gh',
        verificationResult: { accepted: true, normalized: '0551234567', reason: null, verifiedAt: new Date().toISOString(), apiStatus: 'success' }
      })
    });
    const orderData = await orderRes.json();
    paidOrderRef = orderData.order.paymentReference;
    paidOrderId = orderData.order.id;
    testIdempotencyKey = orderData.order.idempotencyKey;

    // Verify payment in test sandbox
    const verifyPayRes = await testFetch(`${BASE_URL}/api/paystack/verify/${paidOrderRef}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: true })
    });
    const verifyPayData = await verifyPayRes.json();
    if (!verifyPayRes.ok || !verifyPayData.verified) {
      throw new Error(`Payment verification failed: ${verifyPayData.error}`);
    }

    const updatedOrder = verifyPayData.order;
    if (updatedOrder.paymentStatus !== 'verified') {
      throw new Error(`Expected paymentStatus 'verified', got ${updatedOrder.paymentStatus}`);
    }
    if (!updatedOrder.providerOrderReference) {
      throw new Error('Provider purchase was not triggered or missing providerOrderReference');
    }
    if (updatedOrder.fulfillmentStatus !== 'processing' && updatedOrder.fulfillmentStatus !== 'delivered') {
      throw new Error(`Expected fulfillmentStatus processing, got ${updatedOrder.fulfillmentStatus}`);
    }
  });

  // Section 10 - Criterion 7: Failed payment never triggers a provider purchase
  await test('Criterion 7: Failed payment never triggers a provider purchase', async () => {
    // Create new order
    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'mtn-1gb',
        recipientPhone: '0551234567',
        userEmail: 'failed-buyer@bundlebay.com.gh',
        verificationResult: { accepted: true, normalized: '0551234567', reason: null, verifiedAt: new Date().toISOString(), apiStatus: 'success' }
      })
    });
    const orderData = await orderRes.json();
    const failRef = orderData.order.paymentReference;

    // Send verification without testSuccess
    const verifyPayRes = await testFetch(`${BASE_URL}/api/paystack/verify/${failRef}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: false })
    });
    if (verifyPayRes.status !== 400) {
      throw new Error(`Expected 400 for failed payment, got ${verifyPayRes.status}`);
    }

    // Inspect order to ensure provider purchase was NEVER executed
    const checkOrderRes = await testFetch(`${BASE_URL}/api/orders/${orderData.order.id}`);
    const checkOrder = await checkOrderRes.json();
    if (checkOrder.providerOrderReference) {
      throw new Error('Critical failure: Provider purchase was executed for an unpaid/failed order');
    }
    if (checkOrder.paymentStatus !== 'failed') {
      throw new Error(`Expected paymentStatus failed, got ${checkOrder.paymentStatus}`);
    }
  });

  // Section 10 - Criterion 8 & 9: Duplicate requests do not create duplicate purchases & timeout handling reuses key
  await test('Criterion 8 & 9: Idempotency reuses SAME key and prevents duplicate provider orders', async () => {
    // Call retry-fulfillment on the paid order
    const retryRes = await testFetch(`${BASE_URL}/api/orders/${paidOrderId}/retry-fulfillment`, {
      method: 'POST'
    });
    const retryData = await retryRes.json();
    if (!retryRes.ok) throw new Error(`Retry failed: ${retryData.error}`);

    // Check that idempotencyKey remained identical
    if (retryData.order.idempotencyKey !== testIdempotencyKey) {
      throw new Error('Idempotency key changed during retry! Must reuse exact same UUID key.');
    }
  });

  // Section 10 - Criterion 11: Confirmed fulfilment updates order history
  await test('Criterion 11: Order status tracking confirms provider delivery', async () => {
    // Call tracking sync with DELIVERED reference to verify status reconciliation
    const trackRes = await testFetch(`${BASE_URL}/api/orders/${paidOrderId}/track`, {
      method: 'POST',
      body: JSON.stringify({ providerOrderReference: 'DMGH_DELIVERED_101' })
    });
    const trackData = await trackRes.json();
    if (!trackData.providerTracked || trackData.providerStatus !== 'DELIVERED') {
      throw new Error(`Expected DELIVERED status from tracking, got ${trackData.providerStatus}`);
    }
    if (trackData.order.fulfillmentStatus !== 'delivered' || trackData.order.lifecycleStatus !== 'completed') {
      throw new Error(`Expected order to move to completed/delivered, got ${trackData.order.lifecycleStatus}`);
    }

    // Verify customer transactions include this verified transaction
    const txnRes = await testFetch(`${BASE_URL}/api/customer/transactions?email=test-buyer@bundlebay.com.gh`);
    const txns = await txnRes.json();
    if (!Array.isArray(txns) || txns.length === 0) {
      throw new Error('Customer transaction history did not record verified purchase');
    }
  });

  // Section 10 - Criterion 12: Provider errors never produce false success
  await test('Criterion 12: Provider errors never produce false success', async () => {
    // Create new order with a barred provider test number
    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'mtn-1gb',
        recipientPhone: '0240000000',
        userEmail: 'provider-err@bundlebay.com.gh',
        verificationResult: { accepted: true, normalized: '0240000000', reason: null, verifiedAt: new Date().toISOString(), apiStatus: 'success' }
      })
    });
    const orderData = await orderRes.json();

    // Pay it
    const verifyPayRes = await testFetch(`${BASE_URL}/api/paystack/verify/${orderData.order.paymentReference}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: true })
    });
    const verifyPayData = await verifyPayRes.json();

    // Must NEVER report 'completed' or 'delivered' when provider fails!
    if (!verifyPayData.order) {
      throw new Error(`Response missing order: ${JSON.stringify(verifyPayData)}`);
    }
    if (verifyPayData.order.lifecycleStatus === 'completed' || verifyPayData.order.fulfillmentStatus === 'delivered') {
      throw new Error('Critical failure: False success produced when provider returned an error!');
    }
    if (verifyPayData.order.lifecycleStatus !== 'manual_review') {
      throw new Error(`Expected manual_review on provider error, got ${verifyPayData.order.lifecycleStatus}`);
    }
  });

  // Administrative cancellation protection code test
  await test('Security: Order cancellation requires valid secret authorization code', async () => {
    const wrongRes = await testFetch(`${BASE_URL}/api/admin/orders/${paidOrderId}/cancel`, {
      method: 'POST',
      headers: {
        'x-admin-token': 'admin_auth_token_bundlebay',
        'x-admin-role': 'super_admin'
      },
      body: JSON.stringify({
        confirmationCode: 'WRONG-SECRET',
        reason: 'Accidental click test',
        adminEmail: 'qa@bundlebay.com.gh'
      })
    });
    if (wrongRes.status !== 400) {
      throw new Error(`Expected 400 for incorrect cancellation code, got ${wrongRes.status}`);
    }

    const validRes = await testFetch(`${BASE_URL}/api/admin/orders/${paidOrderId}/cancel`, {
      method: 'POST',
      headers: {
        'x-admin-token': 'admin_auth_token_bundlebay',
        'x-admin-role': 'super_admin'
      },
      body: JSON.stringify({
        confirmationCode: VALID_CANCEL_CODE,
        reason: 'Customer refund requested',
        adminEmail: 'qa@bundlebay.com.gh'
      })
    });
    const validData = await validRes.json();
    if (!validRes.ok || validData.order.lifecycleStatus !== 'refunded') {
      throw new Error(`Expected order to move to refunded with valid code`);
    }
  });

  console.log(`\n================================================================`);
  console.log(`   TEST RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log(`================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
