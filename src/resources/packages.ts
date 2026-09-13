import type { HttpClient } from '../http.js';
import type { ListPackagesParams, Package, PackagesPage } from '../types.js';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface ListAllPackagesOptions extends Omit<ListPackagesParams, 'page'> {
  /** Pause between pages so a full sync stays under the per-minute limit. Default 1000 ms. */
  delayMs?: number;
}

export class PackagesResource {
  constructor(private readonly http: HttpClient) {}

  /** One page of the catalogue. `limit` max 100. */
  async list(params: ListPackagesParams = {}): Promise<PackagesPage> {
    const res = await this.http.request<{ success: true; data: PackagesPage }>({
      method: 'GET',
      path: '/esims/packages',
      query: { ...params },
    });
    return res.data;
  }

  /**
   * Iterate every page of the catalogue, paced for the rate limit. Use it in a scheduled
   * sync (every 6–12 h) that upserts into your own database — never per customer request:
   *
   *   for await (const page of esimfly.packages.listAll()) {
   *     await upsertPackages(page.packages);
   *   }
   */
  async *listAll(options: ListAllPackagesOptions = {}): AsyncGenerator<PackagesPage, void, undefined> {
    const { delayMs = 1000, limit = 100, ...rest } = options;
    let page = 1;
    for (;;) {
      const result = await this.list({ ...rest, limit, page });
      yield result;
      if (page >= result.pagination.total_pages || result.packages.length === 0) return;
      page += 1;
      if (delayMs > 0) await sleep(delayMs);
    }
  }

  /**
   * Convenience wrapper around `listAll` that calls `handler` for every page and returns
   * the total number of packages seen. Throws on the first failed page so callers can
   * abort a partial sync (keep the previous catalogue live, do not deactivate rows).
   */
  async sync(
    handler: (packages: Package[], page: PackagesPage['pagination']) => Promise<void> | void,
    options: ListAllPackagesOptions = {},
  ): Promise<number> {
    let count = 0;
    for await (const page of this.listAll(options)) {
      await handler(page.packages, page.pagination);
      count += page.packages.length;
    }
    return count;
  }
}
