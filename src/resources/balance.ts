import type { HttpClient } from '../http.js';
import type { Balance } from '../types.js';

export class BalanceResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Current account balance. Cache the result (60 s is plenty) and keep a local mirror
   * from `newBalance` in order / top-up responses rather than polling this.
   */
  async get(): Promise<Balance> {
    const res = await this.http.request<{ success: true; data: Balance }>({ method: 'GET', path: '/balance' });
    return res.data;
  }
}
