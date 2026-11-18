import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  CreateOrderParams,
  CreateOrderResponse,
  ListOrdersParams,
  OrderStatusResponse,
  OrdersPage,
} from '../types.js';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface WaitForEsimOptions {
  /** Poll interval. Default 20 000 ms (the API asks for 15–30 s). */
  intervalMs?: number;
  /** Give up after this long. Default 10 minutes. */
  timeoutMs?: number;
  /** Called after each poll — handy for progress logs. */
  onPoll?: (status: OrderStatusResponse['order']) => void;
}

export class OrdersResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Buy one or more eSIMs of a package. Only `packageCode` is required — the API looks
   * up the name and charges the current price.
   *
   * Always pass `idempotencyKey` (your own order id): a retry with the same key returns the
   * original order (`duplicate: true`) instead of charging twice. When a key is present the
   * SDK retries once on network errors / 5xx; without one it never retries.
   *
   * Some packages provision one eSIM at a time; if only part of a multi-eSIM order could be
   * provisioned, the response has `quantity < requestedQuantity`, you are charged for
   * `quantity` only, and `note` explains — order the remainder separately.
   */
  async create(params: CreateOrderParams): Promise<CreateOrderResponse> {
    if (!params.packageCode) {
      throw new ESIMflyError('packageCode is required', { code: 'MISSING_PACKAGE_CODE' });
    }
    if (params.quantity !== undefined && (!Number.isInteger(params.quantity) || params.quantity < 1 || params.quantity > 10)) {
      // Same rule and code as the API: a whole number from 1 to 10
      throw new ESIMflyError('quantity must be a whole number between 1 and 10 — create several orders for more', {
        code: 'INVALID_QUANTITY',
      });
    }
    const body: Record<string, unknown> = { packageCode: params.packageCode };
    if (params.quantity !== undefined) body.quantity = params.quantity;
    if (params.idempotencyKey) body.idempotency_key = params.idempotencyKey;
    if (params.recurring !== undefined) body.recurring = params.recurring;
    if (params.callbackUrl) body.callbackUrl = params.callbackUrl;

    return this.http.request<CreateOrderResponse>({
      method: 'POST',
      path: '/esims/order',
      body,
      idempotent: Boolean(params.idempotencyKey),
    });
  }

  /** Status of an order, including the eSIM once provisioned. */
  async get(orderReference: string): Promise<OrderStatusResponse['order']> {
    const res = await this.http.request<OrderStatusResponse>({
      method: 'GET',
      path: '/esims/order',
      query: { orderReference },
    });
    return res.order;
  }

  /**
   * For orders that came back `status: "pending_details"` (asynchronously provisioned
   * packages): poll until the eSIM is ready. Resolves with the order once
   * `esim.isPending` is false and `esim.iccid` is set; rejects with TIMEOUT otherwise —
   * hand the order to support at that point, do not re-order.
   */
  async waitForEsim(orderReference: string, options: WaitForEsimOptions = {}): Promise<OrderStatusResponse['order']> {
    const intervalMs = options.intervalMs ?? 20_000;
    const timeoutMs = options.timeoutMs ?? 10 * 60_000;
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const order = await this.get(orderReference);
      options.onPoll?.(order);
      if (order.esim && !order.esim.isPending && order.esim.iccid) return order;
      if (Date.now() + intervalMs > deadline) {
        throw new ESIMflyError(`Order ${orderReference} still pending after ${timeoutMs} ms`, {
          code: 'TIMEOUT',
          response: order,
        });
      }
      await sleep(intervalMs);
    }
  }

  /**
   * Order history. For reconciliation use `from_date` = your last run, `limit: 100`,
   * `sort_by: 'created_at', sort_order: 'asc'` and page through.
   */
  async list(params: ListOrdersParams = {}): Promise<OrdersPage> {
    const res = await this.http.request<{ success: true; data: OrdersPage }>({
      method: 'GET',
      path: '/orders',
      query: { ...params },
    });
    return res.data;
  }
}
