# Changelog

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
