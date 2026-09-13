import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { constructWebhookEvent, verifyWebhookSignature } from '../src/index.js';

const secret = 'whsec_test';
const body = JSON.stringify({
  event: 'esim.usage.threshold',
  timestamp: '2026-09-13T15:05:20.391Z',
  data: { iccid: '8948', esim_id: 1, package_code: 'P', source: 'usage_threshold', threshold_remaining_mb: 100 },
});
const sig = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

describe('webhooks', () => {
  it('verifies a correct signature (string and Buffer bodies)', () => {
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(Buffer.from(body), sig, secret)).toBe(true);
  });

  it('rejects tampered bodies, wrong secrets and missing headers', () => {
    expect(verifyWebhookSignature(body + ' ', sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, 'other')).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyWebhookSignature(body, 'sha256=00', secret)).toBe(false);
  });

  it('constructWebhookEvent returns the typed event or throws', () => {
    const evt = constructWebhookEvent(body, sig, secret);
    expect(evt.event).toBe('esim.usage.threshold');
    if (evt.event === 'esim.usage.threshold') expect(evt.data.threshold_remaining_mb).toBe(100);
    expect(() => constructWebhookEvent(body, 'sha256=bad', secret)).toThrow(/signature/);
    const notJson = 'nope';
    const sig2 = 'sha256=' + createHmac('sha256', secret).update(notJson).digest('hex');
    expect(() => constructWebhookEvent(notJson, sig2, secret)).toThrow(/JSON/);
  });
});
