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
