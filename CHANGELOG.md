# Changelog

## 0.6.0 — 2026-12-07

SIM PIN / PUK codes of phone-number lines, and multi-month renewals. No breaking changes.

### Added

- `esims.renew(id, { months })`: renew several periods in one call where the line allows it,
  charged as one period's `price` x months. `RenewQuote.minMonths` / `maxMonths` say how many
  (12 on lines that renew by the month, such as the Spanish number lines; 1 on the others,
  which reject any other value with `INVALID_MONTHS`). `RenewResult.months`.
  The SDK rejects `months` below 1 before sending.
- `esims.simCodes(id)` → `POST /esims/sim-codes`: the line's `pin`, `puk`, `pin2`, `puk2` and
  `install_pin`, read live from the provider (eSIMfly never stores them). Identify the eSIM by
  `{ iccid }` or `{ esimId }`. Safe to retry.
- `SimCodes` type.
- Error codes `ESIM_PENDING` (the line is not delivered yet), `SIM_CODES_NOT_AVAILABLE` (the
  provider returned no codes) and `SIM_CODES_ERROR`. An eSIM without SIM codes answers
  `NOT_SUPPORTED`.

### Changed

- `Esim.sim_pin` documents that phone-number lines carry their codes in `esims.simCodes()`.

## 0.5.0 — 2026-12-06

Types for the plan facts the Business API now returns: hotspot, APN, IP breakout, fair usage
and when validity starts. No breaking changes — the API already sent these fields, the SDK
passed them through untyped.

### Added

- `FairUsagePolicy` type: `{ applies, full_speed_gb, period: 'day' | 'plan', speed_after }`.
- `Package.fair_usage` (unlimited packages), `Package.apn` (the APN to enter if data does not
  connect by itself; missing = automatic).
- `Esim.has_hotspot` and `Esim.fair_usage` — the same values as the eSIM's package.

### Changed

- `Package.has_hotspot` and `Package.activation_policy` are documented as plan details for every
  provider, no longer as phone-number line extras. `activation_policy` says when validity starts
  (`on_first_connection` / `first_use` = first network connection, `immediate` = at purchase).
- `Package.validity_days`: `100000` means the plan does not expire.
- `Esim.apn`: eSIMfly eSIMs now always carry their APN (`plus` or `internet`, depending on the
  package); other eSIMs only when the provider says data may need a manual APN.
- README: the catalogue sync example stores the plan facts to show before purchase.

## 0.4.0 — 2026-11-26

Phone-number lines: renew, replace the number, monthly auto-renew. Plus response clean-ups.

### Added

- `esims.renewQuote(id)` / `esims.renew(id, { idempotencyKey })` — renew a phone-number line
  (`can_extend: true`) by one period from your balance, up to 7 days after it expired.
  `status: 'processing'` means you were charged and eSIMfly completes the extension.
- `esims.replaceEligibility(id)` / `esims.replace(id, { reason })` — a free new number when the
  line's number is still registered to someone else's WhatsApp / Telegram / Apple ID (within 3
  days of purchase, once per order). Returns the new eSIM to install; repeats are safe.
- Monthly auto-renew from your balance, off by default: `esims.autoRenew(id)`,
  `esims.setAutoRenew(id, true | false | null)`, `esims.accountAutoRenew()`,
  `esims.setAccountAutoRenew(enabled)`, and `orders.create({ ..., autoRenew: true })`.

### Changed

- `CreateOrderParams.recurring` is deprecated and ignored by the API: phone-number lines are
  always sold for one period — renew them or switch on auto-renew.
- Phone-number lines can be cancelled with `esims.cancel()` within 3 days of purchase (full
  refund to your balance).

### Removed

- `Package.provider` and `CreateOrderResult.provider` — the API no longer returns them.
- Order lookups return `iccid: null` (with `isPending: true`) while an eSIM is still being
  provisioned, instead of a placeholder value; `TopupStatus.details` is reduced to `status`,
  `message`, `esim_id`, `topup_order_id`.

## 0.3.0 — 2026-11-26

Types for the plan and eSIM detail the Business API now returns. No breaking changes.

### Added

- Package fields (some providers): `speed` (e.g. `"4G/5G"`), `breakout_country` /
  `breakout_country_code` (the country the eSIM's IP appears to be in), `daily_data_gb`
  (day-based plans) and `notes` — provider-stated restrictions and setup steps in English
  (no hotspot, throttling, APN, installation ePIN …) to show customers before purchase.
- eSIM fields: `install_pin` (6-digit ePIN some eSIMs ask for while installing — show it with
  the QR code), `sim_pin`, `apn` (set only when a manual APN may be needed) and
  `breakout_country` / `breakout_country_code`.

### Changed

- `packages.list({ type: 'local' })` now also returns `localesim` packages (Local eSIMs) — a
  server-side fix; `type: 'localesim'` returns only those.
- Package `countries` lists the home country and every roaming country for local plans that
  include roaming (server-side).

## 0.2.0 — 2026-11-19

Catches the SDK up with the Business API changes since 0.1.0.

### Added

- **Idempotent top-ups.** `topups.create({ iccid, packageCode, idempotencyKey })` — a retry with the
  same key returns the original top-up (`duplicate: true`) instead of applying and charging it
  again. Keyed top-ups are now retried on network errors / 5xx like keyed orders; unkeyed ones
  are still never retried.
- **`topups.get(orderReference)`** — status of a top-up (`GET /topup/order`).
- Order responses: `quantity` / `requestedQuantity` / `note` (partial fills — you are charged for
  `quantity` only), `directAndroidInstallUrl`, `provider`, `callbackUrl`; `phoneNumber` on
  ordered eSIMs of phone-number packages.
- Package fields for phone-number lines: `roaming` (`data_gb`, `zone`), `voice_description`,
  `flag_url`, `cost_usd`; typed `voice_details`; `activation_policy: 'on_first_connection'`;
  package type `localesim`.
- `Currency` includes `CHF` and `NOK` (EUR / CHF / NOK wallets are quoted and charged in their
  own currency).
- Every error `code` the API returns, including `INVALID_QUANTITY`, `PACKAGE_NOT_AVAILABLE`,
  `MISSING_ORDER_REFERENCE`, `TOPUP_FAILED`, `CANCEL_FAILED`, `INVALID_URL` and the
  per-endpoint `*_ERROR` codes.

### Changed

- `features.voice_minutes` / `features.sms_count` (and `voice_details` counts) are typed
  `number | 'unlimited'` — the API already returned `'unlimited'` for unlimited plans.
- `orders.create` rejects a non-whole `quantity` and reports out-of-range quantities as
  `INVALID_QUANTITY` (previously `MISSING_FIELDS`), matching the API.
- `TopupResponse`: `newBalance` is optional and `packageName` / `amount` may be `null` — a
  `duplicate` replay does not carry them.

## 0.1.0 — 2026-09-13

Initial release.

- HMAC-SHA256 request signing handled automatically (fresh `RT-RequestID` per request)
- Resources: `balance`, `packages` (incl. paced `listAll` / `sync`), `orders` (idempotency keys,
  `waitForEsim`), `esims` (list, usage, live status, network events, usage report, suspend /
  activate, cancel, send SMS), `topups`, `webhooks`
- `verifyWebhookSignature` / `constructWebhookEvent` for signed webhook deliveries
- Typed `ESIMflyError` with the API `code`, HTTP status and response body
- Safe retries for GETs and idempotent orders; rate-limit headers exposed on the client
- Zero runtime dependencies; Node.js 18+; ESM and CommonJS builds
