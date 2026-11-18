import { describe, expect, it } from 'vitest';
import { ESIMfly, ESIMflyError, isESIMflyError } from '../src/index.js';
import { CREDS, expectedSignature, jsonResponse, mockFetch } from './helpers.js';

describe('ESIMfly client', () => {
  it('signs GET requests with an empty body and sends the auth headers', async () => {
    const { fetch, calls } = mockFetch(jsonResponse({ success: true, data: { balance: 12.5, currency: 'USD' } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    const balance = await esimfly.balance.get();
    expect(balance).toEqual({ balance: 12.5, currency: 'USD' });
    const call = calls[0]!;
    expect(call.url).toBe('https://esimfly.net/api/v1/business/balance');
    expect(call.method).toBe('GET');
    expect(call.body).toBeUndefined();
    expect(call.headers['rt-accesscode']).toBe(CREDS.accessCode);
    expect(call.headers['rt-signature']).toBe(expectedSignature(call, CREDS.secretKey));
    expect(call.headers['content-type']).toBeUndefined();
    expect(call.headers['user-agent']).toMatch(/^esimfly-sdk-nodejs\//);
  });

  it('signs POST requests over the exact body string it sends', async () => {
    const { fetch, calls } = mockFetch(
      jsonResponse({ success: true, orderReference: 'order_1', packageName: 'X', status: 'completed', amount: 1, esims: [] }),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await esimfly.orders.create({ packageCode: 'PKG', quantity: 2, idempotencyKey: 'my-order-9' });
    const call = calls[0]!;
    expect(call.method).toBe('POST');
    expect(call.body).toBe('{"packageCode":"PKG","quantity":2,"idempotency_key":"my-order-9"}');
    expect(call.headers['content-type']).toBe('application/json');
    expect(call.headers['rt-signature']).toBe(expectedSignature(call, CREDS.secretKey));
  });

  it('builds query strings and drops empty params', async () => {
    const { fetch, calls } = mockFetch(jsonResponse({ success: true, data: { packages: [], pagination: { page: 2, limit: 100, total: 0, total_pages: 0 } } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await esimfly.packages.list({ page: 2, limit: 100, type: 'local', search: undefined });
    expect(calls[0]!.url).toBe('https://esimfly.net/api/v1/business/esims/packages?page=2&limit=100&type=local');
  });

  it('exposes rate-limit headers from the last response', async () => {
    const { fetch } = mockFetch(
      jsonResponse({ success: true, data: { balance: 1, currency: 'USD' } }, 200, {
        'x-ratelimit-limit': '1000',
        'x-ratelimit-remaining': '998',
        'x-ratelimit-reset': '2026-09-13T17:00:00.000Z',
      }),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await esimfly.balance.get();
    expect(esimfly.rateLimit).toEqual({ limit: 1000, remaining: 998, reset: '2026-09-13T17:00:00.000Z' });
  });

  it('throws a typed ESIMflyError with the API code and body', async () => {
    const { fetch } = mockFetch(
      jsonResponse(
        { success: false, message: 'Insufficient balance', code: 'INSUFFICIENT_BALANCE', currentBalance: 1, requiredBalance: 3, needToLoad: 2 },
        400,
      ),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch, maxRetries: 0 });
    const err = await esimfly.orders.create({ packageCode: 'PKG' }).catch((e) => e);
    expect(isESIMflyError(err)).toBe(true);
    expect(err).toBeInstanceOf(ESIMflyError);
    expect(err.code).toBe('INSUFFICIENT_BALANCE');
    expect(err.status).toBe(400);
    expect((err.response as { needToLoad: number }).needToLoad).toBe(2);
    expect(err.requestId).toMatch(/-/);
  });

  it('maps the rate-limit rejection (401 INVALID_API_KEY + message) to RATE_LIMIT_EXCEEDED', async () => {
    const { fetch } = mockFetch(
      jsonResponse({ success: false, error: 'Rate limit exceeded: Minute limit exceeded (100/min)', code: 'INVALID_API_KEY' }, 401),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch, maxRetries: 0 });
    const err = await esimfly.balance.get().catch((e) => e);
    expect(err.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(err.status).toBe(401);
  });

  it('retries idempotent requests on 5xx with a new request id, and never retries plain orders', async () => {
    let n = 0;
    const { fetch, calls } = mockFetch(() => {
      n += 1;
      return n === 1
        ? jsonResponse({ success: false, error: 'Failed to fetch balance' }, 500)
        : jsonResponse({ success: true, data: { balance: 5, currency: 'USD' } });
    });
    const esimfly = new ESIMfly({ ...CREDS, fetch, maxRetries: 2 });
    const balance = await esimfly.balance.get();
    expect(balance.balance).toBe(5);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.headers['rt-requestid']).not.toBe(calls[1]!.headers['rt-requestid']);

    const failing = mockFetch(jsonResponse({ success: false, message: 'Failed to process order', code: 'ORDER_PROCESSING_ERROR' }, 500));
    const client2 = new ESIMfly({ ...CREDS, fetch: failing.fetch, maxRetries: 2 });
    await expect(client2.orders.create({ packageCode: 'PKG' })).rejects.toMatchObject({ code: 'ORDER_PROCESSING_ERROR' });
    expect(failing.calls).toHaveLength(1);

    const failingIdem = mockFetch(jsonResponse({ success: false, message: 'boom' }, 502));
    const client3 = new ESIMfly({ ...CREDS, fetch: failingIdem.fetch, maxRetries: 1 });
    await expect(client3.orders.create({ packageCode: 'PKG', idempotencyKey: 'k1' })).rejects.toBeInstanceOf(ESIMflyError);
    expect(failingIdem.calls).toHaveLength(2);
  });

  it('wraps network failures and timeouts', async () => {
    const esimfly = new ESIMfly({ ...CREDS, maxRetries: 0, fetch: async () => { throw new Error('ECONNRESET'); } });
    await expect(esimfly.balance.get()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const slow = new ESIMfly({
      ...CREDS,
      maxRetries: 0,
      timeoutMs: 20,
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }),
    });
    await expect(slow.balance.get()).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('rejects invalid JSON bodies', async () => {
    const esimfly = new ESIMfly({ ...CREDS, maxRetries: 0, fetch: async () => new Response('<html>', { status: 200 }) });
    await expect(esimfly.balance.get()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('validates arguments before hitting the network', async () => {
    const { fetch, calls } = mockFetch(jsonResponse({ success: true }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await expect(esimfly.orders.create({ packageCode: 'PKG', quantity: 11 })).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
    await expect(esimfly.orders.create({ packageCode: 'PKG', quantity: 0 })).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
    await expect(esimfly.orders.create({ packageCode: 'PKG', quantity: 1.5 })).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
    await expect(esimfly.topups.get('')).rejects.toMatchObject({ code: 'MISSING_ORDER_REFERENCE' });
    await expect(esimfly.esims.sendSms({ iccid: '1' }, 'x'.repeat(501))).rejects.toMatchObject({ code: 'MESSAGE_TOO_LONG' });
    await expect(esimfly.esims.status({} as never)).rejects.toMatchObject({ code: 'MISSING_IDENTIFIER' });
    expect(calls).toHaveLength(0);
    expect(() => new ESIMfly({ accessCode: '', secretKey: '' })).toThrow(ESIMflyError);
  });
});
