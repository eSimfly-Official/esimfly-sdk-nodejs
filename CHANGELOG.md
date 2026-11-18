# Changelog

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
