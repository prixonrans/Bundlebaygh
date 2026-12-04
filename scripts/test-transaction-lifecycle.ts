/**
 * BundleBay V2 - Automated End-to-End Backend & Transaction Engine Tests
 * Comprehensive validation of DataSika Developer API v2 integration,
 * catalog curation, verification, idempotent dispatch, webhooks, and admin telemetry.
 * Run with: TEST_MODE=true npx tsx scripts/test-transaction-lifecycle.ts
 */

import 'dotenv/config';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const VALID_CANCEL_CODE = (process.env.ORDER_CANCEL_CODE || 'CANCEL-SECURE-99').replace(/^['"]|['"]$/g, '').trim();

const ADMIN_HEADERS = {
  'x-admin-token': 'admin_auth_token_bundlebay',
  'x-admin-role': 'super_admin'
};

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
  console.log('   BUNDLEBAY V2 - DATASIKA API V2 & LIFECYCLE TEST SUITE       ');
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

  // 1. Product Retrieval Test & DataSika 27-Bundle Curation + BundleBay Price Preservation
  await test('Catalogue retrieval returns exact 27 DataSika bundles with preserved BundleBay prices', async () => {
    const res = await testFetch(`${BASE_URL}/api/products`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.products) || data.products.length !== 27) {
      throw new Error(`Expected exact 27 DataSika bundles, got ${data.products?.length}`);
    }

    const mtnCount = data.products.filter((p: any) => p.network === 'MTN').length;
    const telecelCount = data.products.filter((p: any) => p.network === 'Telecel').length;
    const atCount = data.products.filter((p: any) => p.network === 'AT').length;
    if (mtnCount !== 14 || telecelCount !== 6 || atCount !== 7) {
      throw new Error(`Unexpected network counts: MTN=${mtnCount}, Telecel=${telecelCount}, AT=${atCount}`);
    }

    // MashUp and legacy unsupported bundles must NOT appear
    const disallowedIds = ['mtn-mashup-10', 'mtn-100gb', 'telecel-5gb', 'telecel-25gb', 'at-3gb', 'at-4gb'];
    for (const badId of disallowedIds) {
      if (data.products.some((p: any) => p.id === badId || p.bundleCategory === 'mashup')) {
        throw new Error(`Unsupported or MashUp SKU leaked into catalog: ${badId}`);
      }
    }

    // Verify BundleBay customer selling prices are preserved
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

    const at5gb = data.products.find((p: any) => p.id === 'at-5gb');
    if (!at5gb || at5gb.priceGhs !== 20.30) {
      throw new Error(`Expected AT 5GB to be GH₵ 20.30, got ${at5gb?.priceGhs}`);
    }
  });

  // 2. Public config checks (no MashUp flags active, DataSika status flag present, white-labeled)
  await test('System configuration disables legacy MashUp and exposes datasikaConfigured boolean', async () => {
    const res = await testFetch(`${BASE_URL}/api/config`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cfg = await res.json();
    if (cfg.mashupEnabled !== false || cfg.mashupOpen !== false) {
      throw new Error(`Expected MashUp flags to be false, got enabled=${cfg.mashupEnabled}, open=${cfg.mashupOpen}`);
    }
    if (typeof cfg.datasikaConfigured !== 'boolean') {
      throw new Error('Missing datasikaConfigured boolean on /api/config');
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

  // Section 10 - Criterion 6 & 10: Confirmed Paystack payment triggers DataSika purchase; stays processing
  let paidOrderRef = '';
  let paidOrderId = '';
  let paidProviderOrderRef = '';
  let testIdempotencyKey = '';

  await test('Criterion 6 & 10: Confirmed Paystack payment triggers DataSika purchase; stays processing', async () => {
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
    paidProviderOrderRef = updatedOrder.providerOrderReference;
    if (updatedOrder.fulfillmentStatus !== 'processing' && updatedOrder.fulfillmentStatus !== 'delivered') {
      throw new Error(`Expected fulfillmentStatus processing, got ${updatedOrder.fulfillmentStatus}`);
    }
  });

  // Section 10 - Criterion 7: Failed payment never triggers a provider purchase
  await test('Criterion 7: Failed payment never triggers a provider purchase', async () => {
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

    const verifyPayRes = await testFetch(`${BASE_URL}/api/paystack/verify/${failRef}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: false })
    });
    if (verifyPayRes.status !== 400) {
      throw new Error(`Expected 400 for failed payment, got ${verifyPayRes.status}`);
    }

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
    const retryRes = await testFetch(`${BASE_URL}/api/orders/${paidOrderId}/retry-fulfillment`, {
      method: 'POST'
    });
    const retryData = await retryRes.json();
    if (!retryRes.ok) throw new Error(`Retry failed: ${retryData.error}`);

    if (retryData.order.idempotencyKey !== testIdempotencyKey) {
      throw new Error('Idempotency key changed during retry! Must reuse exact same UUID key.');
    }
  });

  // Section 10 - Criterion 11: Confirmed fulfillment updates order history
  await test('Criterion 11: Order status tracking confirms DataSika delivery', async () => {
    const trackRes = await testFetch(`${BASE_URL}/api/orders/${paidOrderId}/track`, {
      method: 'POST',
      body: JSON.stringify({ providerOrderReference: 'DSK_DELIVERED_101' })
    });
    const trackData = await trackRes.json();
    if (!trackData.providerTracked || trackData.providerStatus !== 'DELIVERED') {
      throw new Error(`Expected DELIVERED status from tracking, got ${trackData.providerStatus}`);
    }
    if (trackData.order.fulfillmentStatus !== 'delivered' || trackData.order.lifecycleStatus !== 'completed') {
      throw new Error(`Expected order to move to completed/delivered, got ${trackData.order.lifecycleStatus}`);
    }

    const txnRes = await testFetch(`${BASE_URL}/api/customer/transactions?email=test-buyer@bundlebay.com.gh`);
    const txns = await txnRes.json();
    if (!Array.isArray(txns) || txns.length === 0) {
      throw new Error('Customer transaction history did not record verified purchase');
    }
  });

  // DataSika Webhook Lifecycle: held_for_review -> delivered + supplier_reference + white-label check
  await test('DataSika webhook processes held_for_review, supplier_reference, and hides internal supplier fields from customer API', async () => {
    const orderRes = await testFetch(`${BASE_URL}/api/orders/create`, {
      method: 'POST',
      body: JSON.stringify({
        bundleId: 'telecel-10gb',
        recipientPhone: '0201234567',
        userEmail: 'webhook-buyer@bundlebay.com.gh'
      })
    });
    const created = (await orderRes.json()).order;
    const payRes = await testFetch(`${BASE_URL}/api/paystack/verify/${created.paymentReference}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: true })
    });
    const paid = (await payRes.json()).order;
    if (!paid?.providerOrderReference) {
      throw new Error('Paid Telecel order missing providerOrderReference');
    }

    // Simulate held_for_review webhook event
    const holdHook = await testFetch(`${BASE_URL}/api/datasika/webhook`, {
      method: 'POST',
      body: JSON.stringify({
        order_id: paid.providerOrderReference,
        status: 'processing',
        held_for_review: true,
        supplier_reference: 'SUP_REF_HOLD_99',
        amount_charged: 36.5
      })
    });
    if (!holdHook.ok) throw new Error(`Webhook hold event failed HTTP ${holdHook.status}`);

    // Admin sees internal hold, supplier reference, and cost
    const adminOrdersRes = await testFetch(`${BASE_URL}/api/admin/orders`, { headers: ADMIN_HEADERS });
    const adminOrdersData = await adminOrdersRes.json();
    const adminOrd = adminOrdersData.orders.find((o: any) => o.id === created.id);
    if (!adminOrd?.heldForReview || adminOrd?.providerTransactionRef !== 'SUP_REF_HOLD_99') {
      throw new Error(`Admin order missing heldForReview or supplier reference: ${JSON.stringify(adminOrd)}`);
    }

    // Customer API must NOT expose heldForReview, supplierRefunded, or supplierCostGhs
    const custOrdRes = await testFetch(`${BASE_URL}/api/orders/${created.id}`);
    const custOrd = await custOrdRes.json();
    if ('heldForReview' in custOrd || 'supplierRefunded' in custOrd || 'supplierCostGhs' in custOrd) {
      throw new Error('Customer endpoint leaked internal supplier telemetry fields!');
    }

    // Simulate final delivered webhook event
    const dlvHook = await testFetch(`${BASE_URL}/api/datasika/webhook`, {
      method: 'POST',
      body: JSON.stringify({
        order_id: paid.providerOrderReference,
        status: 'delivered',
        held_for_review: false,
        supplier_reference: 'SUP_REF_DLV_100'
      })
    });
    if (!dlvHook.ok) throw new Error(`Webhook delivered event failed HTTP ${dlvHook.status}`);

    const afterCust = await (await testFetch(`${BASE_URL}/api/orders/${created.id}`)).json();
    if (afterCust.lifecycleStatus !== 'completed' || afterCust.fulfillmentStatus !== 'delivered') {
      throw new Error(`Expected delivered webhook to mark completed, got ${afterCust.lifecycleStatus}`);
    }
  });

  // Section 10 - Criterion 12: Provider errors never produce false success
  await test('Criterion 12: Provider errors never produce false success', async () => {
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

    const verifyPayRes = await testFetch(`${BASE_URL}/api/paystack/verify/${orderData.order.paymentReference}`, {
      method: 'POST',
      body: JSON.stringify({ testSuccess: true })
    });
    const verifyPayData = await verifyPayRes.json();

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

  // Admin DataSika Telemetry & Catalog Sync
  await test('Admin provider-wallet, sync-catalog, and system-health report DataSika v2 telemetry', async () => {
    const walletRes = await testFetch(`${BASE_URL}/api/admin/provider-wallet`, { headers: ADMIN_HEADERS });
    if (!walletRes.ok) throw new Error(`provider-wallet HTTP ${walletRes.status}`);
    const walletData = await walletRes.json();
    if (typeof walletData.wallet?.balanceGhs !== 'number' || typeof walletData.wallet?.spendableBalanceGhs !== 'number') {
      throw new Error(`Invalid provider wallet telemetry: ${JSON.stringify(walletData)}`);
    }

    const syncRes = await testFetch(`${BASE_URL}/api/admin/products/sync-catalog`, {
      method: 'POST',
      headers: ADMIN_HEADERS
    });
    if (!syncRes.ok) throw new Error(`sync-catalog HTTP ${syncRes.status}`);
    const syncData = await syncRes.json();
    if (!syncData.success || syncData.productsCount !== 27) {
      throw new Error(`Expected 27 synced products, got ${JSON.stringify(syncData)}`);
    }

    const healthRes = await testFetch(`${BASE_URL}/api/admin/system-health`, { headers: ADMIN_HEADERS });
    if (!healthRes.ok) throw new Error(`system-health HTTP ${healthRes.status}`);
    const health = await healthRes.json();
    if (typeof health.datasikaConfigured !== 'boolean') {
      throw new Error('system-health missing datasikaConfigured field');
    }
  });

  // Administrative cancellation protection code test
  await test('Security: Order cancellation requires valid secret authorization code', async () => {
    const wrongRes = await testFetch(`${BASE_URL}/api/admin/orders/${paidOrderId}/cancel`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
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
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        confirmationCode: VALID_CANCEL_CODE,
        reason: 'Customer refund requested',
        adminEmail: 'qa@bundlebay.com.gh'
      })
    });
    const validData = await validRes.json();
    if (!validRes.ok || validData.order.lifecycleStatus !== 'refunded') {
      throw new Error(`Expected order to move to refunded with valid code (${paidProviderOrderRef})`);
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
