import { createHmac, timingSafeEqual } from 'node:crypto';
import { ESIMflyError } from './errors.js';
import type { WebhookEvent } from './types.js';

/**
 * Verify the `X-Webhook-Signature` header of a delivery.
 *
 * Pass the RAW request body (string or Buffer) exactly as received — never a
 * re-serialised object. The header value looks like `sha256=<hex>`.
 */
export function verifyWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  webhookSecret: string,
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = 'sha256=' + createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verify and parse a delivery in one step. Throws ESIMflyError(INVALID_SIGNATURE)
 * when the signature does not match, INVALID_RESPONSE when the body is not JSON.
 */
export function constructWebhookEvent(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  webhookSecret: string,
): WebhookEvent {
  if (!verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    throw new ESIMflyError('Webhook signature verification failed', { code: 'INVALID_SIGNATURE' });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8'));
  } catch (cause) {
    throw new ESIMflyError('Webhook body is not valid JSON', { code: 'INVALID_RESPONSE', cause });
  }
  const evt = parsed as Record<string, unknown>;
  if (typeof evt?.event !== 'string' || typeof evt?.data !== 'object' || evt.data === null) {
    throw new ESIMflyError('Webhook body is missing `event` or `data`', { code: 'INVALID_RESPONSE', response: parsed });
  }
  return evt as unknown as WebhookEvent;
}
