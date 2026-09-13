import { ESIMflyError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type { GetWebhookResponse, SetWebhookParams, SetWebhookResponse } from '../types.js';

export class WebhooksResource {
  constructor(private readonly http: HttpClient) {}

  /** Current settings, the events you can subscribe to, and the last deliveries. */
  async get(): Promise<GetWebhookResponse> {
    return this.http.request<GetWebhookResponse>({ method: 'GET', path: '/webhooks' });
  }

  /**
   * Set (or rotate) the webhook URL and the events to receive. The response contains the
   * signing `secret` — it is shown once, store it securely.
   */
  async set(params: SetWebhookParams): Promise<SetWebhookResponse> {
    if (!params.webhookUrl) throw new ESIMflyError('webhookUrl is required', { code: 'MISSING_FIELDS' });
    const body: Record<string, unknown> = { webhook_url: params.webhookUrl };
    if (params.events) body.events = params.events;
    return this.http.request<SetWebhookResponse>({ method: 'PUT', path: '/webhooks', body, idempotent: true });
  }
}
