import { describe, expect, it } from 'vitest';
import { ESIMfly } from '../src/index.js';
import { CREDS, jsonResponse, mockFetch } from './helpers.js';

const page = (n: number, total_pages: number) =>
  jsonResponse({
    success: true,
    data: { packages: [{ package_code: `P${n}`, name: `Pkg ${n}` }], pagination: { page: n, limit: 100, total: total_pages, total_pages } },
  });

describe('packages.listAll / sync', () => {
  it('walks every page with limit=100 and stops at total_pages', async () => {
    const { fetch, calls } = mockFetch([page(1, 3), page(2, 3), page(3, 3)]);
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    const seen: string[] = [];
    const count = await esimfly.packages.sync((pkgs) => { seen.push(...pkgs.map((p) => p.package_code)); }, { delayMs: 0 });
    expect(count).toBe(3);
    expect(seen).toEqual(['P1', 'P2', 'P3']);
    expect(calls.map((c) => new URL(c.url).searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(new URL(calls[0]!.url).searchParams.get('limit')).toBe('100');
  });

  it('passes plan facts through as typed fields (hotspot, APN, breakout, fair usage)', async () => {
    const fair_usage = { applies: true, full_speed_gb: 3, period: 'day', speed_after: '1 Mbps' };
    const { fetch } = mockFetch(
      jsonResponse({
        success: true,
        data: {
          packages: [{
            package_code: 'P1', name: 'Azores Unlimited 7 Days', is_unlimited: true, activation_policy: 'on_first_connection',
            has_hotspot: true, apn: 'plus', breakout_country: 'United Kingdom', breakout_country_code: 'GB', fair_usage,
          }],
          pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
        },
      }),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    const [p] = (await esimfly.packages.list()).packages;
    // Typed access — this would not compile if the fields were `unknown`.
    const fullSpeed: number | null | undefined = p!.fair_usage?.full_speed_gb;
    const apn: string | null | undefined = p!.apn;
    const hotspot: boolean | undefined = p!.has_hotspot;
    expect({ fullSpeed, apn, hotspot, breakout: p!.breakout_country_code }).toEqual({ fullSpeed: 3, apn: 'plus', hotspot: true, breakout: 'GB' });
    expect(p!.fair_usage).toEqual(fair_usage);
  });

  it('stops immediately on an empty catalogue', async () => {
    const { fetch, calls } = mockFetch(
      jsonResponse({ success: true, data: { packages: [], pagination: { page: 1, limit: 100, total: 0, total_pages: 0 } } }),
    );
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    expect(await esimfly.packages.sync(() => {}, { delayMs: 0 })).toBe(0);
    expect(calls).toHaveLength(1);
  });
});

describe('orders.waitForEsim', () => {
  it('polls until the eSIM is no longer pending', async () => {
    let n = 0;
    const { fetch, calls } = mockFetch(() => {
      n += 1;
      return jsonResponse({
        success: true,
        order: { orderReference: 'o1', status: n < 3 ? 'pending_details' : 'completed', esim: n < 3 ? { iccid: null, isPending: true } : { iccid: '8981', isPending: false } },
      });
    });
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    const order = await esimfly.orders.waitForEsim('o1', { intervalMs: 1, timeoutMs: 1000 });
    expect(order.esim.iccid).toBe('8981');
    expect(calls).toHaveLength(3);
    expect(calls[0]!.url).toBe('https://esimfly.net/api/v1/business/esims/order?orderReference=o1');
  });

  it('times out with a TIMEOUT error instead of re-ordering', async () => {
    const { fetch } = mockFetch(jsonResponse({ success: true, order: { orderReference: 'o1', status: 'pending_details', esim: { iccid: null, isPending: true } } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await expect(esimfly.orders.waitForEsim('o1', { intervalMs: 5, timeoutMs: 12 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});

describe('esims / topups / webhooks resources', () => {
  it('sends the right paths, bodies and identifiers', async () => {
    const { fetch, calls } = mockFetch(() => jsonResponse({ success: true, data: { ok: true }, webhook: { url: 'u', events: [] } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await esimfly.esims.usage({ iccid: '89' });
    await esimfly.esims.usage({ orderId: 'ESF_1' });
    await esimfly.esims.status({ esimId: 7 });
    await esimfly.esims.networkEvents({ iccid: '89' });
    await esimfly.esims.usageReport({ iccid: '89' }, 30);
    await esimfly.esims.simCodes({ iccid: '89' });
    await esimfly.esims.simCodes({ esimId: 7 });
    await esimfly.esims.suspend({ iccid: '89' });
    await esimfly.esims.activate({ iccid: '89' });
    await esimfly.esims.cancel({ iccid: '89' });
    await esimfly.esims.sendSms({ iccid: '89' }, 'hi');
    await esimfly.topups.packages({ iccid: '89', limit: 100 });
    await esimfly.topups.create({ iccid: '89', packageCode: 'T1' });
    await esimfly.webhooks.set({ webhookUrl: 'https://x/y', events: ['esim.installed'] });
    await esimfly.webhooks.get();
    const summary = calls.map((c) => `${c.method} ${c.url.replace('https://esimfly.net/api/v1/business', '')} ${c.body ?? ''}`.trim());
    expect(summary).toEqual([
      'GET /esims/usage/query?iccid=89',
      'GET /esims/usage/query?order_id=ESF_1',
      'POST /esims/status {"esimId":7}',
      'POST /esims/network-events {"iccid":"89"}',
      'POST /esims/usage-report {"iccid":"89","days":30}',
      'POST /esims/sim-codes {"iccid":"89"}',
      'POST /esims/sim-codes {"esimId":7}',
      'POST /esims/suspend {"iccid":"89","action":"suspend"}',
      'POST /esims/suspend {"iccid":"89","action":"activate"}',
      'POST /esims/cancel {"iccid":"89"}',
      'POST /esims/send-sms {"iccid":"89","message":"hi"}',
      'GET /topup/packages?iccid=89&limit=100',
      'POST /topup/order {"iccid":"89","packageCode":"T1"}',
      'PUT /webhooks {"webhook_url":"https://x/y","events":["esim.installed"]}',
      'GET /webhooks',
    ]);
  });

  it('phone-number lines: renew / replace / auto-renew paths and bodies', async () => {
    const { fetch, calls } = mockFetch(() => jsonResponse({ success: true, data: { ok: true } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    await esimfly.esims.renewQuote({ iccid: '89' });
    await esimfly.esims.renew({ esimId: 7 }, { idempotencyKey: 'r-1' });
    await esimfly.esims.renew({ iccid: '89' }, { months: 3, idempotencyKey: 'r-2' });
    await expect(esimfly.esims.renew({ iccid: '89' }, { months: 0 })).rejects.toMatchObject({ code: 'INVALID_MONTHS' });
    await esimfly.esims.replaceEligibility({ iccid: '89' });
    await esimfly.esims.replace({ iccid: '89' }, { reason: 'WhatsApp taken' });
    await esimfly.esims.autoRenew({ iccid: '89' });
    await esimfly.esims.setAutoRenew({ iccid: '89' }, null);
    await esimfly.esims.accountAutoRenew();
    await esimfly.esims.setAccountAutoRenew(true);
    const summary = calls.map((c) => `${c.method} ${c.url.replace('https://esimfly.net/api/v1/business', '')} ${c.body ?? ''}`.trim());
    expect(summary).toEqual([
      'GET /esims/renew?iccid=89',
      'POST /esims/renew {"esimId":7,"idempotencyKey":"r-1"}',
      'POST /esims/renew {"iccid":"89","months":3,"idempotencyKey":"r-2"}',
      'GET /esims/replace?iccid=89',
      'POST /esims/replace {"iccid":"89","reason":"WhatsApp taken"}',
      'GET /esims/auto-renew?iccid=89',
      'POST /esims/auto-renew {"iccid":"89","enabled":null}',
      'GET /esims/auto-renew',
      'POST /esims/auto-renew {"accountDefault":true}',
    ]);
  });

  it('renew: a 202 "processing" is a success; retried only with an idempotency key', async () => {
    const processing = { success: true, data: { status: 'processing', iccid: '89', esimId: 7, renewalReference: 'r', orderId: 1, newExpiryDate: null, amount: 5, currency: 'USD', duplicate: false } };
    const ok = mockFetch(jsonResponse(processing, 202));
    const res = await new ESIMfly({ ...CREDS, fetch: ok.fetch }).esims.renew({ iccid: '89' });
    expect(res.status).toBe('processing');

    const unkeyed = mockFetch(jsonResponse({ success: false, message: 'boom' }, 502));
    await expect(new ESIMfly({ ...CREDS, fetch: unkeyed.fetch, maxRetries: 2 }).esims.renew({ iccid: '89' })).rejects.toBeInstanceOf(Error);
    expect(unkeyed.calls).toHaveLength(1);

    const keyed = mockFetch([jsonResponse({ success: false, message: 'boom' }, 502), jsonResponse(processing, 202)]);
    await new ESIMfly({ ...CREDS, fetch: keyed.fetch, maxRetries: 1 }).esims.renew({ iccid: '89' }, { idempotencyKey: 'k' });
    expect(keyed.calls).toHaveLength(2);
  });

  it('topups: idempotency key in the body, retried only when present, status by reference', async () => {
    // Keyed top-up: sent as idempotency_key and retried after a 5xx
    const keyed = mockFetch([
      jsonResponse({ success: false, message: 'boom' }, 502),
      jsonResponse({ success: true, orderReference: 't1', iccid: '89', duplicate: true, status: 'completed', amount: 1.5, currency: 'USD', packageName: 'Top-up' }),
    ]);
    const client = new ESIMfly({ ...CREDS, fetch: keyed.fetch, maxRetries: 1 });
    const replay = await client.topups.create({ iccid: '89', packageCode: 'T1', idempotencyKey: 'my-topup-1' });
    expect(replay.duplicate).toBe(true);
    expect(keyed.calls).toHaveLength(2);
    expect(JSON.parse(keyed.calls[0]!.body!)).toEqual({ iccid: '89', packageCode: 'T1', idempotency_key: 'my-topup-1' });
    // a retry is a new signed request, never a replay of the same request id
    expect(keyed.calls[0]!.headers['rt-requestid']).not.toBe(keyed.calls[1]!.headers['rt-requestid']);

    // Unkeyed top-up: never retried
    const unkeyed = mockFetch(jsonResponse({ success: false, message: 'boom' }, 502));
    const client2 = new ESIMfly({ ...CREDS, fetch: unkeyed.fetch, maxRetries: 2 });
    await expect(client2.topups.create({ iccid: '89', packageCode: 'T1' })).rejects.toBeInstanceOf(Error);
    expect(unkeyed.calls).toHaveLength(1);

    // Concurrent duplicate surfaces with the API code
    const busy = mockFetch(jsonResponse({ success: false, code: 'DUPLICATE_REQUEST', message: 'already being processed' }, 409));
    const client3 = new ESIMfly({ ...CREDS, fetch: busy.fetch });
    await expect(client3.topups.create({ iccid: '89', packageCode: 'T1' })).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST', status: 409 });

    // Status lookup
    const status = mockFetch(jsonResponse({ success: true, order: { orderReference: 't1', status: 'completed', packageCode: 'T1' } }));
    const client4 = new ESIMfly({ ...CREDS, fetch: status.fetch });
    const order = await client4.topups.get('t1');
    expect(order.status).toBe('completed');
    expect(status.calls[0]!.url).toBe('https://esimfly.net/api/v1/business/topup/order?orderReference=t1');
  });

  it('esims.find returns the exact ICCID match or null', async () => {
    const { fetch } = mockFetch(jsonResponse({ success: true, data: { esims: [{ iccid: '111' }, { iccid: '222' }], pagination: { page: 1, limit: 5, total: 2, total_pages: 1 } } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    expect((await esimfly.esims.find('222'))?.iccid).toBe('222');
    expect(await esimfly.esims.find('333')).toBeNull();
  });
});
