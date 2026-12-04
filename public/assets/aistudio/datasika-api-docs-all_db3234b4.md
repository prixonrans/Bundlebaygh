# DataSika Developer API v2 — Documentation

Base URL: `https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1`

## Authentication

Send your API key on every request, either header works:

```
Authorization: Bearer dsk_live_your_key_here
```
```
x-api-key: dsk_live_your_key_here
```

Keys are issued only after an approved access request. Anyone holding a key can spend your wallet — keep it server-side and never ship it in a browser or app.

## Base URL

```
https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1
```

## Required headers on purchases

Every buy request MUST include a unique `Idempotency-Key` header. If you retry with the same key we return the original order instead of charging again — this is how you make retries safe.

```
Idempotency-Key: order-2026-07-22-0001
Content-Type: application/json
```

**Use a NEW key for every NEW order.** Reusing a key you have already spent does not place a second order: you get `200` with the ORIGINAL order and `idempotent_replay: true`, `new_order_created: false`. If you are wondering why an order "did not appear", this is the first thing to check.

## Tracing a request

Send `X-Correlation-Id` with any value you like and we echo it back on the response — success or failure — and store it against the request in our logs. Quote it in a support message and we can find your exact request instantly.

```
X-Correlation-Id: my-app-7f3a91
```

## Money model

Every purchase is charged to your DataSika wallet (top up on the portal Wallet page; read it with `GET /api-wallet`). Data Bundles and MTN AFA deliver asynchronously — poll the status endpoint. Result Checkers deliver instantly (serial + PIN in the response); airtime, ECG, Ghana Water, TV and SMS settle inside the call, falling back to `202` + poll when a supplier is slow. Failed dispatches are refunded to your wallet automatically, and an MTN Flexa order the supplier cannot serve is refunded to your wallet automatically too (status "refunded").

Airtime, bills and TV are charged at face value — add your own processing fee in your app if you want margin. MTN AFA is one fixed price per registration; SMS is priced per segment (at most 3).

## Knowing when to stop polling

Every status response carries a `terminal` boolean. Poll until `terminal` is `true`; do not hard-code a list of status strings, because a status we add later would leave your integration polling forever.

## Orders held for review

A Data Bundle order for an MTN number we have never served before is held briefly while our team checks which supplier can serve it, instead of being sent somewhere that would fail. When that happens you get a normal `200` with `held_for_review: true`, and the status endpoint reports the same until it clears. The order is paid and real — it is waiting on us, not on you, and it moves on by itself.

## Numbers checked before payment (MTN)

When the admin has the MTN pre-order check switched on, a Data Bundle order for an MTN number is checked with the suppliers BEFORE your wallet is charged. A number no configured supplier can verify yet is refused with `403 number_not_verified` (`captured` says whether it was captured for verification; your customer is not texted by DataSika unless the platform has switched that on for API orders) and a number that could not be checked right now with `403 number_check_unavailable` (retry after `retry_after_sec`). If the message says the bundle isn't available, retrying won't help; choose another bundle. Neither charges your wallet, and neither creates an order, so such a number never reaches "Orders held for review" above. While the check is switched off, orders behave exactly as described in the rest of this page.

## Rate limits

Default per key: 60/min on buy, send and catalog; 120/min on status, wallet and the verify / lookup calls (an admin can raise these per key). Over the limit returns `429 rate_limited` with a `retry_after` (seconds).

---

# Wallet API (Read-only)

Every purchase on every service is paid from your DataSika wallet. Read the balance and this key's spend cap before you sell, so your app can refuse an order it cannot pay for instead of learning that from a 402. Nothing here moves money — top-ups happen on the portal Wallet page.

### Read your wallet balance

`GET /api-wallet`

Returns the wallet balance that funds this key, together with the key's spend cap and how much of it is used.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-wallet" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "balance": 1842.50,
  "currency": "GHS",
  "spend_cap": 5000.00,
  "spent": 3157.50,
  "cap_remaining": 1842.50,
  "as_of": "2026-09-06T09:12:44.000Z"
}
```

**Notes**

- balance is the wallet shared by all your keys; spend_cap and spent belong to THIS key. cap_remaining is null when the key has no cap.
- The amount you can actually spend on this key is the smaller of balance and cap_remaining.
- HEAD works too, as a cheap liveness probe. Rate limited on the polling allowance (120/min), not the purchase allowance.
- Available to every active key — no service approval needed.


## Error codes — Wallet

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `wallet_read_failed` | 502 | The wallet balance could not be read just now. Retry shortly. |

---

# Data Bundles API (Asynchronous)

Buy standard data bundles for MTN, Telecel and AirtelTigo. Delivery is asynchronous: the buy call returns immediately with a Pending order, then you poll the status endpoint until it is delivered (or refunded on failure).

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "data_bundles": {
      "available": true,
      "items": [
        {
          "product_id": "c6625d9d-722b-4f33-bf20-9a7eba9a3d6a",
          "network": "MTN",
          "bundle_gb": 5,
          "price": 21.00,
          "currency": "GHS",
          "validity": "non-expiry"
        }
      ]
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.data_bundles.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Buy a data bundle

`POST /api-buy-data`

Charge your wallet and dispatch a bundle to the recipient. Returns a Pending order immediately — poll status for the outcome.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `product_id` | string | yes | A product_id from the catalog. |
| `recipient` | string | yes | Recipient phone number — 10 digits starting with 0. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-buy-data" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: order-2026-07-22-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "product_id": "c6625d9d-722b-4f33-bf20-9a7eba9a3d6a",
    "recipient": "0241234567"
  }'
```

**Response**

```json
{
  "order_id": "API-3F9A2B7C1D",
  "status": "Pending",
  "network": "MTN",
  "bundle_gb": 5,
  "recipient": "0241234567",
  "amount_charged": 21.00,
  "new_balance": 179.00
}
```

**Notes**

- Delivery is asynchronous — status is Pending on return; poll /api-order-status until delivered.
- The Idempotency-Key header is mandatory. Reusing the same key returns the original order instead of charging again.
- If dispatch fails the order settles as refunded and your wallet is credited back automatically.

---

### Check order status

`GET /api-order-status?order_id=API-3F9A2B7C1D`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=API-3F9A2B7C1D" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "API-3F9A2B7C1D",
  "status": "delivered",
  "network": "MTN",
  "bundle_gb": 5,
  "recipient": "0241234567",
  "amount_charged": 21.00
}
```

**Notes**

- status is one of: pending, processing, delivered, failed, refunded, refund_processing.
- Always confirm delivered here before you mark the order complete for your own customer.


## Error codes — Data Bundles

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `product_id_required` | 400 | The product_id field is missing. |
| `invalid_recipient` | 400 | Recipient must be a valid 10-digit Ghana number starting with 0. |
| `product_unavailable` | 400 | That product_id is not currently active. |
| `dispatch_failed` | 502 | Could not dispatch the order. Your wallet was refunded (refunded: true; if refunded is false the refund completes on its own — poll status until it reads refunded). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `duplicate_in_flight` | 409 | An identical order for this recipient is already being processed. You were not charged. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `network_not_allowed_for_key` | 403 | This key is restricted to certain networks and this product is not one of them. |
| `number_not_eligible` | 403 | Neither supplier can serve this MTN number right now — typically a new or recently re-registered SIM. Nothing was charged. |
| `number_not_verified` | 403 | MTN pre-order check (when the admin has it switched on): no configured supplier can verify this MTN number yet. Nothing was charged. captured, heading, phone, and an optional cta {url,label} come with the response. captured: true means the number has been captured for verification, so retry later: verification runs in batches and is not instant. captured: false means the platform is not capturing numbers right now, so ask your customer for another MTN number. detail is written for your customer. It mentions a text only when one will be sent. DataSika does not text your customer about it unless the platform has switched that on for API orders, so tell them yourself. |
| `number_check_unavailable` | 403 | MTN pre-order check: the suppliers could not be reached to verify this number right now. Nothing was charged. retry_after_sec says when to try again (30 s). This is not a verdict on the number. If the message says the bundle isn't available, retrying won't help; choose another bundle. |
| `invalid_amount` | 400 | This product has no usable price configured. Contact support — this is our side. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `eligibility_check_failed` | 502 | The eligibility registry could not be read. This is our side — retry shortly. |
| `recipient_required` | 400 | /api-eligibility needs recipient (or phone), e.g. ?recipient=0241234567. |
| `number_checked_too_often` | 429 | This recipient has already had two LIVE checks in the last hour on this key. A live check costs a supplier call and each number only has a few per hour, so spending them on checking would make the real order be refused. Use the answer you already have, or just place the order: it runs the same check itself. retry_after says when. This is a limit on checking, never a verdict on the number. |
| `service_required` | 400 | /api-eligibility needs service, e.g. data_bundles. |
| `unsupported_service` | 400 | /api-eligibility was asked about a service that has no per-recipient eligibility. Only MTN services can be checked. (As a status inside a 200 answer it means something different: the service is switched off, or the number is not MTN.) |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |

---

# Result Checkers API (Synchronous)

Buy exam result-checker PINs (e.g. BECE, WASSCE). This service is SYNCHRONOUS: the buy call returns the serial(s) and PIN(s) directly in the response — no polling needed. Sold from a live inventory pool, so an order can fail out_of_stock.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "result_checkers": {
      "available": true,
      "items": [
        {
          "checker_id": "b7e2f0a1-9c3d-4e5f-8a1b-2c3d4e5f6a7b",
          "key": "bece",
          "name": "BECE Results Checker",
          "price": 17.50,
          "currency": "GHS",
          "in_stock": true,
          "stock": 240
        }
      ]
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.result_checkers.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Buy result-checker PINs

`POST /api-buy-checker`

Charge your wallet and instantly receive the serial + PIN for each checker. Returns completed synchronously.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `checker_id` | string | yes | A checker_id from the catalog. |
| `quantity` | integer | yes | How many PINs to buy — between 1 and 25. |
| `phone` | string | no | Optional. If set, the serial + PIN are also texted to this number. |
| `email` | string | no | Optional. If set, a copy is emailed here. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-buy-checker" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: checker-2026-07-22-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "checker_id": "b7e2f0a1-9c3d-4e5f-8a1b-2c3d4e5f6a7b",
    "quantity": 2,
    "phone": "0241234567",
    "email": "buyer@example.com"
  }'
```

**Response**

```json
{
  "order_id": "SLC-6D3B90F1A2",
  "status": "completed",
  "checker": "BECE Results Checker",
  "quantity": 2,
  "amount_charged": 35.00,
  "new_balance": 165.00,
  "items": [
    { "serial": "0123456789", "pin": "112233445566" },
    { "serial": "0123456790", "pin": "223344556677" }
  ],
  "serial": "0123456789",
  "pin": "112233445566"
}
```

**Notes**

- SYNCHRONOUS — the serial(s) and PIN(s) are in this response; there is nothing to poll.
- items holds every serial/PIN pair. serial and pin at the top level are the first pair, for single-quantity convenience.
- The Idempotency-Key header is mandatory. Retrying the same key returns the same PINs — you are never double-charged.
- Store the PINs securely and treat them as delivered value; refunds only apply if the whole order fails.

---

### Check order status

`GET /api-order-status?order_id=SLC-6D3B90F1A2`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SLC-6D3B90F1A2" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SLC-6D3B90F1A2",
  "status": "completed",
  "checker": "BECE Results Checker",
  "quantity": 2,
  "amount_charged": 35.00,
  "items": [
    { "serial": "0123456789", "pin": "112233445566" },
    { "serial": "0123456790", "pin": "223344556677" }
  ]
}
```

**Notes**

- For SLC- checker orders, status is completed or refunded, and the response re-includes items (serial + PIN).
- Useful to re-fetch PINs if you lost the original synchronous response.


## Error codes — Result Checkers

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `invalid_quantity` | 400 | quantity must be an integer between 1 and 25. |
| `checker_unavailable` | 400 | That checker_id is not currently active. |
| `out_of_stock` | 409 | Not enough checkers in stock for the requested quantity. |
| `checkers_unavailable` | 503 | Result checkers are temporarily switched off. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `invalid_amount` | 400 | This product has no usable price configured. Contact support — this is our side. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `checker_id_required` | 400 | The checker_id field is missing. |
| `invalid_phone` | 400 | The optional delivery phone is not a valid Ghana mobile number. |
| `invalid_email` | 400 | The optional delivery email is not a valid address. |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |

---

# Airtime API (Synchronous)

Top up MTN, Telecel and AirtelTigo airtime for any Ghana number. Charged at FACE VALUE: GHS 20 of airtime costs your wallet exactly GHS 20 — add your own processing fee in your app if you want margin. Most top-ups settle inside the call (status "delivered"); when the supplier does not answer cleanly you get 202 with "processing" and poll status.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "airtime": {
      "available": true,
      "pricing": "face_value",
      "networks": [
        { "network": "MTN", "min_amount": 1, "max_amount": 1000, "denomination_type": "RANGE", "fixed_amounts": null, "currency": "GHS" },
        { "network": "Telecel", "min_amount": 1, "max_amount": 500, "denomination_type": "RANGE", "fixed_amounts": null, "currency": "GHS" },
        { "network": "AirtelTigo", "min_amount": 1, "max_amount": 500, "denomination_type": "RANGE", "fixed_amounts": null, "currency": "GHS" }
      ]
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.airtime.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Buy airtime

`POST /api-buy-airtime`

Charge your wallet the face value and top up the number. Settles in the call for most top-ups; otherwise returns 202 and you poll status.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `network` | string | yes | MTN, Telecel or AirtelTigo. Must match the number's prefix. |
| `phone` | string | yes | Recipient number — 10 digits starting with 0, or the 233… form. |
| `amount` | number | yes | GHS, up to 2 decimals. Within the network's min/max from the catalog (or one of its fixed_amounts). |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-buy-airtime" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: airtime-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "network": "MTN",
    "phone": "0241234567",
    "amount": 20
  }'
```

**Response**

```json
{
  "order_id": "SLA-7K2X4N",
  "status": "delivered",
  "network": "MTN",
  "recipient": "+233241234567",
  "amount_charged": 20.00,
  "new_balance": 1822.50
}
```

**Notes**

- Face value — amount_charged always equals amount. There is no product_id: you choose the network and the amount.
- recipient is echoed in E.164 form (+233…) whatever format you sent — match on the last 9 digits if you reconcile against your own records.
- A number whose prefix does not belong to the network you sent returns 400 network_mismatch; an amount outside the catalog rules returns 400 invalid_amount with the allowed range in detail. Nothing is charged for either.
- The Idempotency-Key header is mandatory. Reusing the key returns the original order instead of charging again.
- 202 Accepted with status "processing" means the supplier did not answer cleanly — the order is paid and real; poll /api-order-status until terminal. Do not resend.
- A clear supplier rejection returns 502 airtime_failed with refunded: true — your wallet is credited back in the same call.

---

### Check order status

`GET /api-order-status?order_id=SLA-7K2X4N`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SLA-7K2X4N" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SLA-7K2X4N",
  "service": "airtime",
  "status": "delivered",
  "terminal": true,
  "network": "MTN",
  "recipient": "+233241234567",
  "amount_charged": 20.00,
  "supplier_reference": "RL-8841923"
}
```

**Notes**

- status is one of: pending, processing, delivered, failed, refunded. Stop polling when terminal is true.
- "refunded" is final: the supplier could not top up the number and the wallet was credited back automatically.


## Error codes — Airtime

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `network_not_allowed_for_key` | 403 | This key is restricted to certain networks and this product is not one of them. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `network_mismatch` | 400 | The phone number's prefix does not belong to the network you sent. Nothing was charged. |
| `invalid_amount` | 400 | The amount is missing, not a positive number, or outside the allowed range for this network (detail carries the min/max or the fixed amounts). Nothing was charged. |
| `airtime_failed` | 502 | The supplier rejected the top-up. Your wallet was refunded (refunded: true). |
| `invalid_network` | 400 | network must be MTN, Telecel or AirtelTigo. |
| `invalid_phone` | 400 | phone is not a valid Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). Nothing was charged. |

---

# ECG Electricity API (Synchronous)

Buy ECG prepaid credit for any meter linked to a Ghana phone number. Charged at FACE VALUE (add your own fee in your app if you want margin). List the meters on a number first, then pay; the vend token comes back in the response and is also texted to the phone.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "electricity": {
      "available": true,
      "pricing": "face_value"
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.electricity.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### List the meters on a number

`GET /api-pay-electricity?phone=0241234567`

Returns every ECG prepaid meter registered to the phone number, so your customer can pick the right one before paying.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `phone` (query) | string | yes | The phone number the meter is registered to — 10 digits starting 0, or 233…. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-electricity?phone=0241234567" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "meters": [
    { "meter": "P191234567", "label": "P191234567 · Kwame Mensah", "balance": 4.20 }
  ]
}
```

**Notes**

- Nothing is charged. A number with no ECG prepaid meter returns 404 account_not_found — ask the customer for the number the meter was registered with.
- Rate limited at a fixed 30/min per key (lookups answer about third-party accounts, so this allowance is not raised with your order limit).

---

### Buy ECG prepaid credit

`POST /api-pay-electricity`

Charge your wallet the face value and vend credit to the meter. Returns the token when ECG issues it inside the call.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `phone` | string | yes | The phone the meter is registered to (from the meters lookup). The token is also texted here. |
| `meter` | string | yes | A meter number returned by the meters lookup. |
| `amount` | number | yes | GHS, up to 2 decimals. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-electricity" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: ecg-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "0241234567",
    "meter": "P191234567",
    "amount": 50
  }'
```

**Response**

```json
{
  "order_id": "SLB-499562",
  "service": "electricity",
  "account": "P191234567",
  "status": "delivered",
  "amount_charged": 50.00,
  "new_balance": 1772.50,
  "supplier_reference": "FP-20260906-7731",
  "token": "1234-5678-9012-3456-7890"
}
```

**Notes**

- Face value — amount_charged always equals amount.
- token is present when ECG returned it in the vend reply. When a 200 arrives without it, the token follows on /api-order-status (and by SMS to the phone) — poll before you tell the customer where to look.
- 202 Accepted with status "processing" means the supplier did not answer cleanly — paid and real; poll status until terminal. Do not resend.
- A clear rejection returns 502 bill_failed with refunded: true.
- The Idempotency-Key header is mandatory.

---

### Check order status

`GET /api-order-status?order_id=SLB-499562`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SLB-499562" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SLB-499562",
  "service": "electricity",
  "status": "delivered",
  "terminal": true,
  "recipient": "P191234567",
  "amount_charged": 50.00,
  "token": "1234-5678-9012-3456-7890",
  "supplier_reference": "FP-20260906-7731"
}
```

**Notes**

- recipient is the meter number for bill orders. token appears once ECG has issued it.
- status is one of: pending, processing, delivered, failed, refunded. Stop polling when terminal is true.


## Error codes — ECG Electricity

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `invalid_amount` | 400 | The amount is missing, not a positive number, or outside the allowed range for this network (detail carries the min/max or the fixed amounts). Nothing was charged. |
| `account_not_found` | 404 | The provider has no meter / account with that number. Check it with your customer. |
| `bill_failed` | 502 | The provider rejected the payment. Your wallet was refunded (refunded: true). |
| `invalid_phone` | 400 | phone is not a valid Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). Nothing was charged. |
| `meter_required` | 400 | The meter field is missing (for water: the Ghana Water meter / account number). |
| `invalid_email` | 400 | The optional receipt email is not a valid address. |
| `verification_failed` | 502 | The provider lookup could not be completed just now. Nothing was charged — retry shortly. |

---

# Ghana Water API (Synchronous)

Pay Ghana Water Company bills. Charged at FACE VALUE (add your own fee in your app if you want margin). Two steps: verify the account — which returns the account holder, the amount due and a short-lived session_id — then pay with that session.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "water": {
      "available": true,
      "pricing": "face_value"
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.water.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Verify a water account

`GET /api-pay-water?meter=0123456789&phone=0241234567`

Looks the account up with Ghana Water and returns the holder name, the amount due and the session_id the payment needs.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `meter` (query) | string | yes | The GWCL meter / account number on the bill. |
| `phone` (query) | string | yes | The payer's phone — 10 digits starting 0, or 233…. The receipt goes here. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-water?meter=0123456789&phone=0241234567" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "account_name": "AMA SERWAA",
  "amount_due": 86.40,
  "session_id": "gw-5f2c9e1a"
}
```

**Notes**

- Nothing is charged. An unknown account returns 404 account_not_found.
- session_id is short-lived — pay soon after verifying, or verify again. Paying without a valid session returns 400 verification_required.
- amount_due is what Ghana Water reports; you may pay a different amount (part-payments and top-ups are common).

---

### Pay a water bill

`POST /api-pay-water`

Charge your wallet the face value and settle the bill against the verified session.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `meter` | string | yes | The same meter / account number you verified. |
| `phone` | string | yes | The same phone you verified with. |
| `session_id` | string | yes | From the verify call. |
| `amount` | number | yes | GHS, up to 2 decimals. |
| `email` | string | no | Optional. A receipt is emailed here as well. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-water" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: water-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "meter": "0123456789",
    "phone": "0241234567",
    "session_id": "gw-5f2c9e1a",
    "amount": 86.40
  }'
```

**Response**

```json
{
  "order_id": "SLB-499563",
  "status": "delivered",
  "account": "0123456789",
  "account_name": "AMA SERWAA",
  "amount_charged": 86.40,
  "new_balance": 1686.10
}
```

**Notes**

- Face value — amount_charged always equals amount.
- 202 Accepted with status "processing" means Ghana Water did not answer cleanly — paid and real; poll status until terminal. Do not resend.
- A clear rejection returns 502 bill_failed with refunded: true.
- The Idempotency-Key header is mandatory.

---

### Check order status

`GET /api-order-status?order_id=SLB-499563`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SLB-499563" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SLB-499563",
  "service": "water",
  "status": "delivered",
  "terminal": true,
  "recipient": "0123456789",
  "amount_charged": 86.40,
  "supplier_reference": "FP-20260906-7742"
}
```

**Notes**

- recipient is the meter / account number for bill orders.
- status is one of: pending, processing, delivered, failed, refunded. Stop polling when terminal is true.


## Error codes — Ghana Water

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `invalid_amount` | 400 | The amount is missing, not a positive number, or outside the allowed range for this network (detail carries the min/max or the fixed amounts). Nothing was charged. |
| `account_not_found` | 404 | The provider has no meter / account with that number. Check it with your customer. |
| `verification_required` | 400 | Paying needs a session_id from a recent verify call — verify the account again and retry. |
| `bill_failed` | 502 | The provider rejected the payment. Your wallet was refunded (refunded: true). |
| `invalid_phone` | 400 | phone is not a valid Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). Nothing was charged. |
| `meter_required` | 400 | The meter field is missing (for water: the Ghana Water meter / account number). |
| `invalid_email` | 400 | The optional receipt email is not a valid address. |
| `verification_failed` | 502 | The provider lookup could not be completed just now. Nothing was charged — retry shortly. |

---

# TV Subscriptions API (Synchronous)

Renew DStv, GOtv and Telecel Broadband accounts. Charged at FACE VALUE (add your own fee in your app if you want margin). Verify the account first to show your customer the holder name and the amount due, then pay.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "tv": {
      "available": true,
      "pricing": "face_value",
      "providers": ["DSTV", "GOTV", "BROADBAND"]
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.tv.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Verify a TV account

`GET /api-pay-tv?provider=DSTV&account=1234567890`

Looks the account up with the provider and returns the holder name and the amount due.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `provider` (query) | string | yes | DSTV, GOTV or BROADBAND (see providers in the catalog). |
| `account` (query) | string | yes | The smartcard / IUC number (DStv, GOtv) or the broadband account number. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-tv?provider=DSTV&account=1234567890" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "account_name": "KOFI BOATENG",
  "amount_due": 120.00
}
```

**Notes**

- Nothing is charged. An unknown account returns 404 account_not_found.
- amount_due is the provider's figure for the current package; you may pay a different amount.

---

### Pay a TV subscription

`POST /api-pay-tv`

Charge your wallet the face value and renew the account.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `provider` | string | yes | DSTV, GOTV or BROADBAND. |
| `account` | string | yes | The smartcard / IUC or broadband account number. |
| `amount` | number | yes | GHS, up to 2 decimals. |
| `account_name` | string | no | Optional. The holder name from the verify call, stored on the order for your records. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-pay-tv" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: tv-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "DSTV",
    "account": "1234567890",
    "amount": 120,
    "account_name": "KOFI BOATENG"
  }'
```

**Response**

```json
{
  "order_id": "SLB-499564",
  "status": "delivered",
  "provider": "DSTV",
  "account": "1234567890",
  "amount_charged": 120.00,
  "new_balance": 1566.10
}
```

**Notes**

- Face value — amount_charged always equals amount.
- 202 Accepted with status "processing" means the provider did not answer cleanly — paid and real; poll status until terminal. Do not resend.
- A clear rejection returns 502 bill_failed with refunded: true.
- The Idempotency-Key header is mandatory.

---

### Check order status

`GET /api-order-status?order_id=SLB-499564`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SLB-499564" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SLB-499564",
  "service": "tv",
  "status": "delivered",
  "terminal": true,
  "recipient": "1234567890",
  "amount_charged": 120.00,
  "supplier_reference": "FP-20260906-7750"
}
```

**Notes**

- recipient is the smartcard / account number for TV orders.
- status is one of: pending, processing, delivered, failed, refunded. Stop polling when terminal is true.


## Error codes — TV Subscriptions

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `invalid_amount` | 400 | The amount is missing, not a positive number, or outside the allowed range for this network (detail carries the min/max or the fixed amounts). Nothing was charged. |
| `account_not_found` | 404 | The provider has no meter / account with that number. Check it with your customer. |
| `bill_failed` | 502 | The provider rejected the payment. Your wallet was refunded (refunded: true). |
| `account_required` | 400 | The account field (smartcard / account number) is missing. |
| `invalid_provider` | 400 | provider must be DSTV, GOTV or BROADBAND. |
| `invalid_email` | 400 | The optional receipt email is not a valid address. |
| `verification_failed` | 502 | The provider lookup could not be completed just now. Nothing was charged — retry shortly. |

---

# MTN AFA API (Asynchronous)

Register an MTN number on the AFA plan. One fixed price per registration (published in the catalog). Asynchronous: the call debits your wallet and submits the registration; MTN confirms it on its own schedule, so poll status until it is delivered — or refunded if MTN rejects it.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "mtn_afa": {
      "available": true,
      "price": 12.00,
      "currency": "GHS"
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.mtn_afa.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Register a number for AFA

`POST /api-afa-register`

Charge your wallet the fixed price and submit the registration to MTN. Returns a processing registration — poll status for the outcome.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-order>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `full_name` | string | yes | Name exactly as on the Ghana Card. |
| `phone` | string | yes | The MTN number to register — 10 digits starting with 0. Non-MTN numbers are rejected. |
| `id_number` | string | yes | Ghana Card number in the form GHA-000000000-0. |
| `dob` | string | yes | Date of birth, YYYY-MM-DD. The person must be 18 or older. |
| `region` | string | yes | One of Ghana's 16 regions, spelled as on the list in the notes. |
| `town` | string | yes | Town or city, 2–60 characters. |
| `occupation` | string | yes | 2–60 characters. |
| `id_type` | string | no | Defaults to "Ghana Card" — the only ID MTN accepts today. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-afa-register" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: afa-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "full_name": "Kwame Mensah",
    "phone": "0241234567",
    "id_number": "GHA-123456789-0",
    "dob": "1994-03-15",
    "region": "Greater Accra",
    "town": "Madina",
    "occupation": "Trader"
  }'
```

**Response**

```json
{
  "registration_id": "AFA-3F9A1C",
  "status": "processing",
  "amount_charged": 12.00,
  "new_balance": 1554.10
}
```

**Notes**

- The price is fixed per registration and published in the catalog (services.mtn_afa.price) — there is no amount field.
- Regions: Greater Accra, Ashanti, Western, Western North, Central, Eastern, Volta, Oti, Northern, Savannah, North East, Upper East, Upper West, Bono, Bono East, Ahafo.
- A number that is already registered returns 409 already_registered; one with a registration still in flight returns 409 already_in_progress. Nothing is charged for either.
- Use registration_id as the order_id on /api-order-status.
- If MTN rejects the registration it settles as "refunded" and your wallet is credited back automatically. A clear rejection inside the call returns 502 afa_failed with refunded: true.
- The Idempotency-Key header is mandatory.

---

### Check order status

`GET /api-order-status?order_id=AFA-3F9A1C`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=AFA-3F9A1C" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "AFA-3F9A1C",
  "service": "mtn_afa",
  "status": "processing",
  "terminal": false,
  "recipient": "0241234567",
  "amount_charged": 12.00,
  "supplier_reference": null
}
```

**Notes**

- status is one of: pending, processing, delivered, failed, refunded. "delivered" means MTN confirmed the registration. Stop polling when terminal is true.
- MTN confirms in its own time — usually minutes, occasionally longer. Poll gently; once a minute is plenty.


## Error codes — MTN AFA

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `network_not_allowed_for_key` | 403 | This key is restricted to certain networks and this product is not one of them. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `afa_failed` | 502 | MTN rejected the registration at submission. Your wallet was refunded (refunded: true). |
| `already_registered` | 409 | This number already has a completed AFA registration. Nothing was charged. |
| `already_in_progress` | 409 | A registration for this number is still being confirmed by MTN. Wait for it to settle. Nothing was charged. |
| `invalid_phone` | 400 | phone is not a valid Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). Nothing was charged. |
| `invalid_request` | 400 | The registration payload was rejected. Check every field against the parameters above. Nothing was charged. |
| `invalid_full_name` | 400 | full_name must be the full name exactly as on the Ghana Card — first and last name, letters only, 4-80 characters. |
| `not_mtn_number` | 400 | AFA registration is an MTN service — phone must be an MTN number. |
| `invalid_id_number` | 400 | id_number must be a Ghana Card number in the format GHA-000000000-0. |
| `invalid_dob` | 400 | dob must be a valid YYYY-MM-DD date and the person must be 18-100 years old. |
| `invalid_region` | 400 | region must be one of Ghana's 16 regions, spelled as listed (the response carries the list). |
| `invalid_town` | 400 | town must be the town or city (2-60 characters). |
| `invalid_occupation` | 400 | occupation is required (2-60 characters). |

---

# SMS API (Synchronous)

Send transactional SMS to any Ghana number from your own approved Sender ID. Priced per segment (see the catalog); a message is at most 3 segments. Synchronous: the call charges your wallet, hands the message to the network and answers "delivered" — or 502 with the charge refunded when the network refuses it.

## Sender IDs

A Sender ID is the name your messages arrive from (e.g. "MyShop"). Networks only pass traffic from registered names, so every Sender ID goes through approval before you can use it.

1. Request it in the portal (Developers › SMS › Request a Sender ID): 2–11 characters — letters, digits, space, dot, underscore or hyphen, starting with a letter or digit — plus what it is for and a sample message.

2. We submit it to the network (status "submitted"). 3. The network approves it (status "approved") — from then on pass it as sender_id. A declined request shows the reason in the portal; fix it and request again. An approved name can later be revoked, after which it stops working immediately.

Omit sender_id to send from DataSika's default sender (services.sms.default_sender in the catalog). Passing a name that is not approved on YOUR account returns 403 sender_id_not_approved.

List your approved names programmatically with GET /api-send-sms?senders=1. Requesting one needs a key approved for the sms service; up to 5 requests may be pending at once.

### List the catalog (your prices)

`GET /api-catalog`

Returns every service you can sell — priced products for bundles and checkers, amount rules for the face-value services, the fixed AFA price and the SMS segment price — plus enabled_services.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-catalog" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "services": {
    "sms": {
      "available": true,
      "price_per_segment": 0.10,
      "currency": "GHS",
      "max_segments": 3,
      "default_sender": "DTSIKA"
    }
  },
  "enabled_services": ["data_bundles", "result_checkers", "airtime", "electricity", "water", "tv", "mtn_afa", "sms"]
}
```

**Notes**

- One call returns every service; read the slice you need from services.sms.
- available is false when the service is switched off — surface that to your users before letting them order.
- On a sub-agent account, a service your Super Agent turned off for their team shows available: false with reason "team_service_off". For data bundles only that network is removed; it is listed in data_bundles.unavailable_networks.

---

### Send an SMS

`POST /api-send-sms`

Count the segments, charge your wallet, and hand the message to the network. Settles in the call.

**Required headers**

- `Authorization: Bearer dsk_live_...`
- `Idempotency-Key: <unique-per-message>`
- `Content-Type: application/json`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `to` | string | yes | Recipient — 10 digits starting 0, or 233…. One recipient per call. |
| `message` | string | yes | The text. Up to 3 segments (see the counting rules in the notes). |
| `sender_id` | string | no | One of YOUR approved Sender IDs. Omit for the default sender. |

**Request**

```bash
curl -X POST "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-send-sms" \
  -H "Authorization: Bearer dsk_live_..." \
  -H "Idempotency-Key: sms-2026-09-06-0001" \
  -H "Content-Type: application/json" \
  -d '{
    "to": "0241234567",
    "message": "MyShop: your order #1042 has shipped and arrives tomorrow.",
    "sender_id": "MyShop"
  }'
```

**Response**

```json
{
  "message_id": "SMS-K7M2XQ4R",
  "status": "delivered",
  "segments": 1,
  "unit_price": 0.10,
  "amount_charged": 0.10,
  "new_balance": 1554.00,
  "sender_id": "MyShop",
  "provider_message_id": "b7d1f0e2-4c1a-4f7e-9d2b-3a5c6e7f8a90"
}
```

**Notes**

- Segments: a message using only the GSM-7 alphabet is 1 segment up to 160 characters, then 153 per segment. Any character outside GSM-7 (most emoji, smart quotes, some accented letters) makes the whole message UCS-2: 70 characters, then 67 per segment. The characters ^ { } [ ] ~ \ | € count double in GSM-7.
- Longer than 3 segments returns 400 message_too_long (with the segment count and the limit) — nothing is charged.
- amount_charged = segments × unit_price. "delivered" here means the network accepted the message for delivery.
- If the network refuses the message you get 502 sms_failed with refunded: true — the charge is credited back in the same call.
- The Idempotency-Key header is mandatory: resending the same key returns the original message instead of sending twice. Rate limit 60/min by default.
- Use message_id as the order_id on /api-order-status. SMS does not fire webhooks.

---

### List your approved Sender IDs

`GET /api-send-sms?senders=1`

Returns the Sender IDs approved on your account — the values you may pass as sender_id.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `senders` (query) | string | yes | Set to 1 to list approved senders instead of sending. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-send-sms?senders=1" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "senders": [
    { "sender_id": "MyShop", "approved_at": "2026-09-01T10:15:00.000Z" }
  ],
  "count": 1,
  "default_sender": "DTSIKA",
  "note": "Only approved Sender IDs can be used in POST sender_id. Omit sender_id to send under default_sender."
}
```

**Notes**

- Requests and approvals happen in the portal (Developers › SMS); this endpoint is read-only.

---

### Check order status

`GET /api-order-status?order_id=SMS-K7M2XQ4R`

Look up the current state of any order you created with this key.

**Required headers**

- `Authorization: Bearer dsk_live_...`

**Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `order_id` (query) | string | yes | The order_id returned by the buy call. |

**Request**

```bash
curl "https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1/api-order-status?order_id=SMS-K7M2XQ4R" \
  -H "Authorization: Bearer dsk_live_..."
```

**Response**

```json
{
  "order_id": "SMS-K7M2XQ4R",
  "service": "sms",
  "status": "delivered",
  "terminal": true,
  "recipient": "233241234567",
  "amount_charged": 0.10,
  "supplier_reference": "b7d1f0e2-4c1a-4f7e-9d2b-3a5c6e7f8a90"
}
```

**Notes**

- status is one of: processing, delivered, failed, refunded — "delivered" means the network accepted the message. Stop polling when terminal is true.


## Error codes — SMS

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `sms_failed` | 502 | The network refused the message. Your wallet was refunded (refunded: true). |
| `sender_id_not_approved` | 403 | That sender_id is not approved on your account. Request it under Developers › SMS, or omit sender_id to send from the default sender. |
| `message_too_long` | 400 | The message needs more than 3 segments. The response carries segments and limit. Nothing was charged. |
| `invalid_recipient` | 400 | to must be a Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). |
| `message_required` | 400 | The message field is missing or blank. |
| `senders_query_required` | 400 | GET on this endpoint needs ?senders=1 (it lists your approved Sender IDs); use POST to send. |
| `senders_read_failed` | 502 | Your Sender IDs could not be read just now. This is our side — retry shortly. |
| `sender_lookup_failed` | 502 | The sender_id could not be checked just now. Nothing was charged — retry shortly. |
| `sms_charge_failed` | 500 | The message could not be charged and nothing was sent. Safe to retry with the SAME Idempotency-Key. |
| `sms_service_required` | 403 | Sender ID requests need an active key approved for the sms service. |

---

## HTTP status codes

| Code | Meaning |
| --- | --- |
| 200 OK | Request succeeded. |
| 202 Accepted | Dispatch is uncertain (the supplier did not answer cleanly) — treat as accepted and poll status until it settles. |
| 400 Bad Request | Missing or invalid parameters / missing Idempotency-Key. |
| 401 Unauthorized | Missing, wrong, or revoked API key. |
| 402 Payment Required | Insufficient wallet balance or the key hit its spend cap. |
| 403 Forbidden | Service not enabled for this key, key suspended, key expired, or (sub-agent accounts) your Super Agent turned the service off for their team. |
| 404 Not Found | Order or resource not found — or, on the bill endpoints, the provider has no such meter / account (account_not_found). |
| 409 Conflict | Duplicate / in-progress order, or checkers out of stock. |
| 405 Method Not Allowed | Wrong HTTP verb for this endpoint. |
| 429 Too Many Requests | Rate limit exceeded — back off. Both a Retry-After header and a retry_after field (seconds) are returned. |
| 500 Server Error | Unexpected server error. Safe to retry with the same Idempotency-Key. |
| 502 Bad Gateway | Dispatch failed — your wallet is refunded automatically (refunded: true). On the rare refunded: false the refund is applied by our team shortly and arrives as order.refunded / in your wallet history. |
| 503 Service Unavailable | This service is temporarily disabled. |

## Full error-code reference

| Error code | HTTP | Meaning |
| --- | --- | --- |
| `idempotency_key_header_required` | 400 | Every purchase must send a unique Idempotency-Key header. |
| `invalid_api_key` | 401 | The API key is missing, malformed, or has been revoked. |
| `service_not_enabled_for_key` | 403 | This key is not approved for this service. |
| `insufficient_balance` | 402 | Not enough wallet balance. Top up in the portal Wallet page (GET /api-wallet tells you before you try). |
| `spend_cap_exceeded` | 402 | This key has reached the spend cap set on it. |
| `rate_limited` | 429 | Too many requests. Response includes retry_after (seconds). |
| `product_id_required` | 400 | The product_id field is missing. |
| `invalid_recipient` | 400 | Recipient must be a valid 10-digit Ghana number starting with 0. |
| `product_unavailable` | 400 | That product_id is not currently active. |
| `dispatch_failed` | 502 | Could not dispatch the order. Your wallet was refunded (refunded: true; if refunded is false the refund completes on its own — poll status until it reads refunded). |
| `system_offline` | 503 | DataSika is temporarily offline for maintenance. Try again shortly. |
| `duplicate_in_flight` | 409 | An identical order for this recipient is already being processed. You were not charged. |
| `invalid_quantity` | 400 | quantity must be an integer between 1 and 25. |
| `checker_unavailable` | 400 | That checker_id is not currently active. |
| `out_of_stock` | 409 | Not enough checkers in stock for the requested quantity. |
| `checkers_unavailable` | 503 | Result checkers are temporarily switched off. |
| `method_not_allowed` | 405 | Wrong HTTP verb for this endpoint. |
| `invalid_idempotency_key` | 400 | Idempotency-Key must be 8-200 characters of letters, digits, dot, underscore, colon or hyphen. |
| `request_in_progress` | 409 | An identical Idempotency-Key is still being processed. Retry the SAME key shortly to collect its result. |
| `key_expired` | 403 | This key has passed its expiry date. Request a replacement in the portal. |
| `key_revoked` | 403 | This key has been revoked and will never work again. |
| `key_suspended` | 403 | This key is suspended. Contact support. |
| `key_inactive` | 403 | This key is not active. |
| `ip_not_allowed` | 403 | This key has an IP allowlist and the request did not come from one of those addresses. |
| `api_temporarily_disabled` | 503 | The whole Developer API is switched off. Nothing is wrong with your key. |
| `api_access_disabled` | 403 | API access on this account has been disabled by an admin. The key itself may still exist — contact support. |
| `network_not_allowed_for_key` | 403 | This key is restricted to certain networks and this product is not one of them. |
| `number_not_eligible` | 403 | Neither supplier can serve this MTN number right now — typically a new or recently re-registered SIM. Nothing was charged. |
| `number_not_verified` | 403 | MTN pre-order check (when the admin has it switched on): no configured supplier can verify this MTN number yet. Nothing was charged. captured, heading, phone, and an optional cta {url,label} come with the response. captured: true means the number has been captured for verification, so retry later: verification runs in batches and is not instant. captured: false means the platform is not capturing numbers right now, so ask your customer for another MTN number. detail is written for your customer. It mentions a text only when one will be sent. DataSika does not text your customer about it unless the platform has switched that on for API orders, so tell them yourself. |
| `number_check_unavailable` | 403 | MTN pre-order check: the suppliers could not be reached to verify this number right now. Nothing was charged. retry_after_sec says when to try again (30 s). This is not a verdict on the number. If the message says the bundle isn't available, retrying won't help; choose another bundle. |
| `invalid_amount` | 400 | This product has no usable price configured. Contact support — this is our side. |
| `purchase_failed` | 500 | The purchase could not be completed and nothing was charged. Safe to retry with the SAME Idempotency-Key. |
| `order_not_found` | 404 | No order with that id belongs to this account. |
| `order_id_required` | 400 | Pass ?order_id= (or POST {"order_id":"…"}). |
| `checker_id_required` | 400 | The checker_id field is missing. |
| `invalid_phone` | 400 | The optional delivery phone is not a valid Ghana mobile number. |
| `invalid_email` | 400 | The optional delivery email is not a valid address. |
| `eligibility_check_failed` | 502 | The eligibility registry could not be read. This is our side — retry shortly. |
| `recipient_required` | 400 | /api-eligibility needs recipient (or phone), e.g. ?recipient=0241234567. |
| `number_checked_too_often` | 429 | This recipient has already had two LIVE checks in the last hour on this key. A live check costs a supplier call and each number only has a few per hour, so spending them on checking would make the real order be refused. Use the answer you already have, or just place the order: it runs the same check itself. retry_after says when. This is a limit on checking, never a verdict on the number. |
| `service_required` | 400 | /api-eligibility needs service, e.g. data_bundles. |
| `unsupported_service` | 400 | /api-eligibility was asked about a service that has no per-recipient eligibility. Only MTN services can be checked. (As a status inside a 200 answer it means something different: the service is switched off, or the number is not MTN.) |
| `team_service_off` | 403 | Your account is a sub-agent and your Super Agent has turned this service off for their team. detail names the service. Nothing was charged. The catalog shows it as available: false (for data bundles, the network is listed in unavailable_networks). |
| `team_check_failed` | 503 | We could not check your team's service settings just now. Nothing was charged. Retry shortly. |
| `service_unavailable` | 503 | This service is switched off right now — either for the API specifically (the catalog shows available: false) or platform-wide (a network / bill type paused for everyone). Nothing was charged — check back shortly. |
| `network_mismatch` | 400 | The phone number's prefix does not belong to the network you sent. Nothing was charged. |
| `invalid_amount` | 400 | The amount is missing, not a positive number, or outside the allowed range for this network (detail carries the min/max or the fixed amounts). Nothing was charged. |
| `account_not_found` | 404 | The provider has no meter / account with that number. Check it with your customer. |
| `verification_required` | 400 | Paying needs a session_id from a recent verify call — verify the account again and retry. |
| `airtime_failed` | 502 | The supplier rejected the top-up. Your wallet was refunded (refunded: true). |
| `bill_failed` | 502 | The provider rejected the payment. Your wallet was refunded (refunded: true). |
| `afa_failed` | 502 | MTN rejected the registration at submission. Your wallet was refunded (refunded: true). |
| `already_registered` | 409 | This number already has a completed AFA registration. Nothing was charged. |
| `already_in_progress` | 409 | A registration for this number is still being confirmed by MTN. Wait for it to settle. Nothing was charged. |
| `sms_failed` | 502 | The network refused the message. Your wallet was refunded (refunded: true). |
| `sender_id_not_approved` | 403 | That sender_id is not approved on your account. Request it under Developers › SMS, or omit sender_id to send from the default sender. |
| `message_too_long` | 400 | The message needs more than 3 segments. The response carries segments and limit. Nothing was charged. |
| `invalid_network` | 400 | network must be MTN, Telecel or AirtelTigo. |
| `invalid_phone` | 400 | phone is not a valid Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). Nothing was charged. |
| `meter_required` | 400 | The meter field is missing (for water: the Ghana Water meter / account number). |
| `account_required` | 400 | The account field (smartcard / account number) is missing. |
| `invalid_provider` | 400 | provider must be DSTV, GOTV or BROADBAND. |
| `invalid_email` | 400 | The optional receipt email is not a valid address. |
| `verification_failed` | 502 | The provider lookup could not be completed just now. Nothing was charged — retry shortly. |
| `invalid_request` | 400 | The registration payload was rejected. Check every field against the parameters above. Nothing was charged. |
| `invalid_full_name` | 400 | full_name must be the full name exactly as on the Ghana Card — first and last name, letters only, 4-80 characters. |
| `not_mtn_number` | 400 | AFA registration is an MTN service — phone must be an MTN number. |
| `invalid_id_number` | 400 | id_number must be a Ghana Card number in the format GHA-000000000-0. |
| `invalid_dob` | 400 | dob must be a valid YYYY-MM-DD date and the person must be 18-100 years old. |
| `invalid_region` | 400 | region must be one of Ghana's 16 regions, spelled as listed (the response carries the list). |
| `invalid_town` | 400 | town must be the town or city (2-60 characters). |
| `invalid_occupation` | 400 | occupation is required (2-60 characters). |
| `invalid_recipient` | 400 | to must be a Ghana mobile number (0XXXXXXXXX, 233XXXXXXXXX or +233XXXXXXXXX). |
| `message_required` | 400 | The message field is missing or blank. |
| `senders_query_required` | 400 | GET on this endpoint needs ?senders=1 (it lists your approved Sender IDs); use POST to send. |
| `senders_read_failed` | 502 | Your Sender IDs could not be read just now. This is our side — retry shortly. |
| `sender_lookup_failed` | 502 | The sender_id could not be checked just now. Nothing was charged — retry shortly. |
| `sms_charge_failed` | 500 | The message could not be charged and nothing was sent. Safe to retry with the SAME Idempotency-Key. |
| `wallet_read_failed` | 502 | The wallet balance could not be read just now. Retry shortly. |
| `sms_service_required` | 403 | Sender ID requests need an active key approved for the sms service. |
