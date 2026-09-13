import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  CancelResult,
  Esim,
  EsimIdentifier,
  EsimLiveStatus,
  EsimUsage,
  EsimsPage,
  ListEsimsParams,
  NetworkEvents,
  SuspendResult,
  UsageReport,
} from '../types.js';

function identifierBody(id: EsimIdentifier): Record<string, unknown> {
  if ('iccid' in id && id.iccid) return { iccid: id.iccid };
  if ('esimId' in id && id.esimId !== undefined) return { esimId: id.esimId };
  throw new ESIMflyError('Provide either { iccid } or { esimId }', { code: 'MISSING_IDENTIFIER' });
}

export class EsimsResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * eSIMs on your account. Your own database (filled from order responses) should be the
   * source of truth; use this for support search (`search: iccid`) and reconciliation.
   */
  async list(params: ListEsimsParams = {}): Promise<EsimsPage> {
    const res = await this.http.request<{ success: true; data: EsimsPage }>({
      method: 'GET',
      path: '/esims',
      query: { ...params },
    });
    return res.data;
  }

  /** Find one eSIM by ICCID, or null. */
  async find(iccid: string): Promise<Esim | null> {
    const page = await this.list({ search: iccid, limit: 5 });
    return page.esims.find((e) => e.iccid === iccid) ?? null;
  }

  /**
   * Stored usage and validity for one eSIM (fresh as of the last sync — cheap, cacheable).
   * Identify by ICCID or by order reference.
   */
  async usage(id: { iccid: string } | { orderId: string }): Promise<EsimUsage> {
    const query = 'iccid' in id ? { iccid: id.iccid } : { order_id: id.orderId };
    const res = await this.http.request<{ success: true; data: EsimUsage }>({
      method: 'GET',
      path: '/esims/usage/query',
      query,
    });
    return res.data;
  }

  /**
   * LIVE status straight from the network (last network, device, activation, usage).
   * Support / diagnostics only — never on page load or in a loop.
   */
  async status(id: EsimIdentifier): Promise<EsimLiveStatus> {
    const res = await this.http.request<{ success: true; data: EsimLiveStatus }>({
      method: 'POST',
      path: '/esims/status',
      body: identifierBody(id),
      idempotent: true,
    });
    return res.data;
  }

  /** Last 7 days of attach / data-session events; `wrong_network_count` explains "no data" tickets. */
  async networkEvents(id: EsimIdentifier): Promise<NetworkEvents> {
    const res = await this.http.request<{ success: true; data: NetworkEvents }>({
      method: 'POST',
      path: '/esims/network-events',
      body: identifierBody(id),
      idempotent: true,
    });
    return res.data;
  }

  /** Daily usage report (default 7 days, max 90) with per-country / per-operator breakdown. */
  async usageReport(id: EsimIdentifier, days?: number): Promise<UsageReport> {
    const res = await this.http.request<{ success: true; data: UsageReport }>({
      method: 'POST',
      path: '/esims/usage-report',
      body: { ...identifierBody(id), ...(days !== undefined ? { days } : {}) },
      idempotent: true,
    });
    return res.data;
  }

  /** Block network access (eSIMfly-network eSIMs only). */
  async suspend(id: EsimIdentifier): Promise<SuspendResult> {
    return this.setNetworkAccess(id, 'suspend');
  }

  /** Restore network access after a suspend (eSIMfly-network eSIMs only). */
  async activate(id: EsimIdentifier): Promise<SuspendResult> {
    return this.setNetworkAccess(id, 'activate');
  }

  private async setNetworkAccess(id: EsimIdentifier, action: 'suspend' | 'activate'): Promise<SuspendResult> {
    const res = await this.http.request<{ success: true; data: SuspendResult }>({
      method: 'POST',
      path: '/esims/suspend',
      body: { ...identifierBody(id), action },
    });
    return res.data;
  }

  /**
   * Cancel an eSIM that has never been installed / activated and refund it to your balance.
   * Every eligible eSIM in the same order is cancelled together. Safe to repeat
   * (ALREADY_CANCELLED, no double refund).
   */
  async cancel(id: EsimIdentifier): Promise<CancelResult> {
    const res = await this.http.request<{ success: true; data: CancelResult }>({
      method: 'POST',
      path: '/esims/cancel',
      body: identifierBody(id),
    });
    return res.data;
  }

  /** Send a text message (max 500 characters) to the device holding the eSIM. */
  async sendSms(id: EsimIdentifier, message: string): Promise<void> {
    if (!message) throw new ESIMflyError('message is required', { code: 'MISSING_MESSAGE' });
    if (message.length > 500) throw new ESIMflyError('message cannot exceed 500 characters', { code: 'MESSAGE_TOO_LONG' });
    await this.http.request<{ success: true }>({
      method: 'POST',
      path: '/esims/send-sms',
      body: { ...identifierBody(id), message },
    });
  }
}
