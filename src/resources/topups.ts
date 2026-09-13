import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type { CreateTopupParams, TopupPackagesPage, TopupResponse } from '../types.js';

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
   * Add a package to an existing eSIM. Not idempotent — the SDK never retries this. On a
   * timeout, check `esims.usage({ iccid })` before trying again.
   */
  async create(params: CreateTopupParams): Promise<TopupResponse> {
    if (!params.iccid || !params.packageCode) {
      throw new ESIMflyError('iccid and packageCode are required', { code: 'MISSING_FIELDS' });
    }
    const body: Record<string, unknown> = { iccid: params.iccid, packageCode: params.packageCode };
    if (params.quantity !== undefined) body.quantity = params.quantity;
    return this.http.request<TopupResponse>({ method: 'POST', path: '/topup/order', body, idempotent: false });
  }
}
