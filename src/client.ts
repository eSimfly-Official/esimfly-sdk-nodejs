import { HttpClient, type ESIMflyConfig, type RateLimitInfo } from './http.js';
import { BalanceResource } from './resources/balance.js';
import { EsimsResource } from './resources/esims.js';
import { OrdersResource } from './resources/orders.js';
import { PackagesResource } from './resources/packages.js';
import { TopupsResource } from './resources/topups.js';
import { WebhooksResource } from './resources/webhooks.js';

/**
 * eSIMfly Business API client.
 *
 *   const esimfly = new ESIMfly({ accessCode: process.env.ESIMFLY_ACCESS_CODE!, secretKey: process.env.ESIMFLY_SECRET_KEY! });
 *   const { balance, currency } = await esimfly.balance.get();
 *
 * Keep it server-side: the secret key must never reach a browser or mobile app.
 */
export class ESIMfly {
  readonly balance: BalanceResource;
  readonly packages: PackagesResource;
  readonly orders: OrdersResource;
  readonly esims: EsimsResource;
  readonly topups: TopupsResource;
  readonly webhooks: WebhooksResource;
  private readonly http: HttpClient;

  constructor(config: ESIMflyConfig) {
    this.http = new HttpClient(config);
    this.balance = new BalanceResource(this.http);
    this.packages = new PackagesResource(this.http);
    this.orders = new OrdersResource(this.http);
    this.esims = new EsimsResource(this.http);
    this.topups = new TopupsResource(this.http);
    this.webhooks = new WebhooksResource(this.http);
  }

  /** Rate-limit headers from the most recent response (`limit`, `remaining`, `reset`). */
  get rateLimit(): RateLimitInfo {
    return this.http.rateLimit;
  }
}
