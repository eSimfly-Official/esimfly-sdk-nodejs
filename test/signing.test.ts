import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { signRequest } from '../src/signing.js';

describe('signRequest', () => {
  it('matches the documented signing string and uppercase hex encoding', () => {
    const headers = signRequest({
      accessCode: 'esf_11111',
      secretKey: 'sk_1111',
      body: '{"packageCode":"PHAJHEAYP"}',
      timestamp: '1628670421000',
      requestId: '4ce9d9cd-ac9e-4e17-b3a2-c66c358c1ce2',
    });
    const expected = createHmac('sha256', 'sk_1111')
      .update('16286704210004ce9d9cd-ac9e-4e17-b3a2-c66c358c1ce2esf_11111{"packageCode":"PHAJHEAYP"}')
      .digest('hex')
      .toUpperCase();
    expect(headers['RT-Signature']).toBe(expected);
    expect(headers['RT-Signature']).toMatch(/^[0-9A-F]{64}$/);
    expect(headers['RT-AccessCode']).toBe('esf_11111');
  });

  it('generates a fresh UUID v4 request id and a millisecond timestamp by default', () => {
    const a = signRequest({ accessCode: 'a', secretKey: 'b' });
    const b = signRequest({ accessCode: 'a', secretKey: 'b' });
    expect(a['RT-RequestID']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a['RT-RequestID']).not.toBe(b['RT-RequestID']);
    expect(Math.abs(Number(a['RT-Timestamp']) - Date.now())).toBeLessThan(5_000);
  });

  it('signs an empty body for GET requests', () => {
    const h = signRequest({ accessCode: 'a', secretKey: 'b', timestamp: '1', requestId: 'r' });
    expect(h['RT-Signature']).toBe(createHmac('sha256', 'b').update('1ra').digest('hex').toUpperCase());
  });
});
