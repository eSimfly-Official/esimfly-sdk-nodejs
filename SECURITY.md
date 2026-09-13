# Security

## Reporting a vulnerability

Email **support@esimfly.net** with the subject "SDK security" and we will respond within 2 business days.
Please do not open a public issue for security reports.

## How the SDK handles secrets

- Your `secretKey` is used only to compute the HMAC-SHA256 request signature in-process; it is
  never sent on the wire, logged, or included in errors. The SDK writes nothing to stdout/stderr.
- Every request carries a fresh `RT-RequestID` (UUID v4) and a millisecond timestamp; the API rejects
  reused ids and requests older than 5 minutes.
- Webhook signatures are verified with a constant-time comparison over the raw body.
- The package has no runtime dependencies, so the supply-chain surface is the SDK itself and Node.js.

## Keep it server-side

The Business API credentials grant purchasing power against your balance. Never bundle the SDK, the
access code or the secret key into a browser, mobile app or any client you do not control. Call the
API from your backend and expose only the results your customers need.
