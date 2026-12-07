import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  AutoRenewState,
  CancelResult,
  Esim,
  EsimIdentifier,
  EsimLiveStatus,
  EsimUsage,
  EsimsPage,
  ListEsimsParams,
  NetworkEvents,
  RenewParams,
  RenewQuote,
  RenewResult,
  ReplaceEligibility,
  ReplaceParams,
  ReplaceResult,
  SimCodes,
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

  /**
   * PIN / PUK / PIN2 / PUK2 of a phone-number line (and the install ePIN some eSIMs ask for),
   * read live from the provider — eSIMfly never stores them. Fetch on demand when your customer
   * asks. Errors: `NOT_SUPPORTED` (the eSIM has no SIM codes), `ESIM_PENDING` (the line is not
   * delivered yet), `SIM_CODES_NOT_AVAILABLE` (the provider returned none).
   */
  async simCodes(id: EsimIdentifier): Promise<SimCodes> {
    const res = await this.http.request<{ success: true; data: SimCodes }>({
      method: 'POST',
      path: '/esims/sim-codes',
      body: identifierBody(id),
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

  // ---- Phone-number lines (packages with `can_extend: true`) ---------------------------------

  /**
   * Price of ONE period and eligibility of renewing a phone-number line. Nothing is charged.
   * `minMonths` / `maxMonths` say how many periods one `renew()` call may buy.
   */
  async renewQuote(id: EsimIdentifier): Promise<RenewQuote> {
    const res = await this.http.request<{ success: true; data: RenewQuote }>({
      method: 'GET',
      path: '/esims/renew',
      query: identifierBody(id) as Record<string, string | number>,
    });
    return res.data;
  }

  /**
   * Renew a phone-number line, paid from your balance: one period (usually 30 days) by default,
   * or `months` periods where the quote's `maxMonths` allows it (price = one period's price x
   * months). Possible until 7 days after it expired. Pass an `idempotencyKey` so a retry never
   * charges twice — the call is only retried automatically when you do. `status: 'processing'`
   * means you were charged and eSIMfly is completing the extension; the new expiry appears on
   * the eSIM once done.
   */
  async renew(id: EsimIdentifier, params: RenewParams = {}): Promise<RenewResult> {
    if (params.months !== undefined && (!Number.isInteger(params.months) || params.months < 1)) {
      throw new ESIMflyError('months must be a whole number of at least 1', { code: 'INVALID_MONTHS' });
    }
    const res = await this.http.request<{ success: true; data: RenewResult }>({
      method: 'POST',
      path: '/esims/renew',
      body: {
        ...identifierBody(id),
        ...(params.months !== undefined ? { months: params.months } : {}),
        ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      },
      idempotent: !!params.idempotencyKey,
    });
    return res.data;
  }

  /** Whether the line's number can be replaced right now (within 3 days of purchase, once per order). */
  async replaceEligibility(id: EsimIdentifier): Promise<ReplaceEligibility> {
    const res = await this.http.request<{ success: true; data: ReplaceEligibility }>({
      method: 'GET',
      path: '/esims/replace',
      query: identifierBody(id) as Record<string, string | number>,
    });
    return res.data;
  }

  /**
   * Swap a phone-number line for a new number, free — for a number still registered to someone
   * else's WhatsApp / Telegram / Apple ID. The old eSIM stops working; install the returned one.
   * Safe to repeat: a replacement that already happened returns the same new line (`duplicate`).
   */
  async replace(id: EsimIdentifier, params: ReplaceParams = {}): Promise<ReplaceResult> {
    const res = await this.http.request<{ success: true; data: ReplaceResult }>({
      method: 'POST',
      path: '/esims/replace',
      body: { ...identifierBody(id), ...(params.reason ? { reason: params.reason } : {}) },
      idempotent: true,
    });
    return res.data;
  }

  /** The line's monthly auto-renew setting (renewed from your balance shortly before it runs out). */
  async autoRenew(id: EsimIdentifier): Promise<AutoRenewState> {
    const res = await this.http.request<{ success: true; data: AutoRenewState }>({
      method: 'GET',
      path: '/esims/auto-renew',
      query: identifierBody(id) as Record<string, string | number>,
    });
    return res.data;
  }

  /** Turn monthly auto-renew on/off for one line; `null` makes it follow your account default. */
  async setAutoRenew(id: EsimIdentifier, enabled: boolean | null): Promise<AutoRenewState> {
    const res = await this.http.request<{ success: true; data: AutoRenewState }>({
      method: 'POST',
      path: '/esims/auto-renew',
      body: { ...identifierBody(id), enabled },
      idempotent: true,
    });
    return res.data;
  }

  /** Your account default for phone lines without their own auto-renew setting. */
  async accountAutoRenew(): Promise<{ accountDefault: boolean }> {
    const res = await this.http.request<{ success: true; data: { accountDefault: boolean } }>({
      method: 'GET',
      path: '/esims/auto-renew',
    });
    return res.data;
  }

  /** Auto-renew every phone line that has no setting of its own (off by default). */
  async setAccountAutoRenew(enabled: boolean): Promise<{ accountDefault: boolean }> {
    const res = await this.http.request<{ success: true; data: { accountDefault: boolean } }>({
      method: 'POST',
      path: '/esims/auto-renew',
      body: { accountDefault: enabled },
      idempotent: true,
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
