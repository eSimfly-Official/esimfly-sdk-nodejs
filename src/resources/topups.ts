import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  CreateTopupParams,
  TopupPackagesPage,
  TopupResponse,
  TopupStatus,
  TopupStatusResponse,
} from '../types.js';

export class TopupsResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Top-up options for ONE eSIM (they depend on its provider and location). Call when the
   * customer opens the top-up screen and cache per ICCID for ~10 minutes.
   */
  async packages(params: { iccid: string; page?: number; limit?: number }): Promise<TopupPackagesPage> {
    if (!params.iccid) throw new ESIMflyError('iccid is required', { code: 'MISSING_ICCID' });
    const res = await this.http.request<{ success: true; data: TopupPackagesPage }>({
      method: 'GET',
      path: '/topup/packages',
      query: { ...params },
    });
    return res.data;
  }

  /**
   * Add a package to an existing eSIM. A top-up always applies (and charges for) exactly
   * one package.
   *
   * Always pass `idempotencyKey` (your own top-up id): a retry with the same key returns
   * the original top-up (`duplicate: true`) instead of applying and charging it again, and
   * the SDK then retries once on network errors / 5xx. Without a key the SDK never retries,
   * and a concurrent identical top-up (same eSIM + package) is rejected with 409
   * `DUPLICATE_REQUEST` — check `esims.usage({ iccid })` before trying again.
   */
  async create(params: CreateTopupParams): Promise<TopupResponse> {
    if (!params.iccid || !params.packageCode) {
      throw new ESIMflyError('iccid and packageCode are required', { code: 'MISSING_FIELDS' });
    }
    const body: Record<string, unknown> = { iccid: params.iccid, packageCode: params.packageCode };
    if (params.quantity !== undefined) body.quantity = params.quantity;
    if (params.idempotencyKey) body.idempotency_key = params.idempotencyKey;
    return this.http.request<TopupResponse>({
      method: 'POST',
      path: '/topup/order',
      body,
      idempotent: Boolean(params.idempotencyKey),
    });
  }

  /** Status of a top-up by the `orderReference` its `create` call returned. */
  async get(orderReference: string): Promise<TopupStatus> {
    if (!orderReference) {
      throw new ESIMflyError('orderReference is required', { code: 'MISSING_ORDER_REFERENCE' });
    }
    const res = await this.http.request<TopupStatusResponse>({
      method: 'GET',
      path: '/topup/order',
      query: { orderReference },
    });
    return res.order;
  }
}
