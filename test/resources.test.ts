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

  it('esims.find returns the exact ICCID match or null', async () => {
    const { fetch } = mockFetch(jsonResponse({ success: true, data: { esims: [{ iccid: '111' }, { iccid: '222' }], pagination: { page: 1, limit: 5, total: 2, total_pages: 1 } } }));
    const esimfly = new ESIMfly({ ...CREDS, fetch });
    expect((await esimfly.esims.find('222'))?.iccid).toBe('222');
    expect(await esimfly.esims.find('333')).toBeNull();
  });
});
