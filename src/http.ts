import { ESIMflyError } from './errors.js';
import { signRequest } from './signing.js';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface ESIMflyConfig {
  /** Access code from Business Dashboard → Settings → API Keys (starts with `esf_`). */
  accessCode: string;
  /** Secret key shown once when the key was created (starts with `sk_`). Server-side only. */
  secretKey: string;
  /** Defaults to https://esimfly.net/api/v1/business */
  baseUrl?: string;
  /** Per-request timeout in milliseconds. Default 30 000. */
  timeoutMs?: number;
  /**
   * Retries for safe requests only (GETs, and orders that carry an idempotency key)
   * on network errors, timeouts and 5xx. Default 2. Set 0 to disable.
   */
  maxRetries?: number;
  /** Custom fetch (tests, proxies). Defaults to the global fetch (Node 18+). */
  fetch?: FetchLike;
  /** Appended to the User-Agent header, e.g. "my-shop/2.1". */
  userAgent?: string;
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  /** ISO 8601 time the current window resets, when the API reported it. */
  reset: string | null;
}

export interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** Allow automatic retries. GETs are idempotent by default. */
  idempotent?: boolean;
}

export const DEFAULT_BASE_URL = 'https://esimfly.net/api/v1/business';
export const SDK_VERSION = '0.1.0';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class HttpClient {
  private readonly accessCode: string;
  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: FetchLike;
  private readonly userAgent: string;

  /** Rate-limit headers from the most recent response. */
  rateLimit: RateLimitInfo = { limit: null, remaining: null, reset: null };

  constructor(config: ESIMflyConfig) {
    if (!config.accessCode || !config.secretKey) {
      throw new ESIMflyError('accessCode and secretKey are required', { code: 'INVALID_API_KEY' });
    }
    this.accessCode = config.accessCode;
    this.secretKey = config.secretKey;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 30_000;
    this.maxRetries = config.maxRetries ?? 2;
    const f = config.fetch ?? (globalThis.fetch as FetchLike | undefined);
    if (!f) {
      throw new ESIMflyError('No fetch implementation available — use Node.js 18+ or pass `fetch` in the config', {
        code: 'NETWORK_ERROR',
      });
    }
    this.fetchImpl = f;
    this.userAgent = `esimfly-sdk-nodejs/${SDK_VERSION}${config.userAgent ? ` ${config.userAgent}` : ''}`;
  }

  async request<T>(options: RequestOptions): Promise<T> {
    const url = this.buildUrl(options.path, options.query);
    // Serialise exactly once: the signature covers this string and this string is what we send.
    const body = options.body === undefined ? '' : JSON.stringify(options.body);
    const idempotent = options.idempotent ?? options.method === 'GET';
    const attempts = idempotent ? this.maxRetries + 1 : 1;

    let lastError: ESIMflyError | undefined;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await sleep(500 * 2 ** (attempt - 1));
      try {
        return await this.send<T>(options.method, url, body);
      } catch (err) {
        if (!(err instanceof ESIMflyError) || !err.isRetryable) throw err;
        lastError = err;
      }
    }
    throw lastError as ESIMflyError;
  }

  private buildUrl(path: string, query?: RequestOptions['query']): string {
    const url = new URL(this.baseUrl + (path.startsWith('/') ? path : `/${path}`));
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  private async send<T>(method: RequestOptions['method'], url: string, body: string): Promise<T> {
    // A fresh request id + timestamp on every attempt: the API rejects reused ids.
    const signed = signRequest({ accessCode: this.accessCode, secretKey: this.secretKey, body });
    const headers: Record<string, string> = {
      ...signed,
      Accept: 'application/json',
      'User-Agent': this.userAgent,
    };
    if (body) headers['Content-Type'] = 'application/json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers,
        body: body || undefined,
        signal: controller.signal,
      });
    } catch (cause) {
      const aborted = (cause as Error)?.name === 'AbortError';
      throw new ESIMflyError(
        aborted ? `Request timed out after ${this.timeoutMs} ms` : `Network error: ${(cause as Error)?.message ?? cause}`,
        { code: aborted ? 'TIMEOUT' : 'NETWORK_ERROR', requestId: signed['RT-RequestID'], cause },
      );
    } finally {
      clearTimeout(timer);
    }

    this.rateLimit = {
      limit: toNumber(response.headers.get('x-ratelimit-limit')),
      remaining: toNumber(response.headers.get('x-ratelimit-remaining')),
      reset: response.headers.get('x-ratelimit-reset'),
    };

    const text = await response.text();
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        throw new ESIMflyError(`Invalid JSON response (HTTP ${response.status})`, {
          code: 'INVALID_RESPONSE',
          status: response.status,
          requestId: signed['RT-RequestID'],
          response: text,
        });
      }
    }

    const payload = (json ?? {}) as Record<string, unknown>;
    if (!response.ok || payload.success === false) {
      throw toApiError(payload, response.status, signed['RT-RequestID']);
    }
    return payload as T;
  }
}

function toNumber(value: string | null): number | null {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toApiError(payload: Record<string, unknown>, status: number, requestId: string): ESIMflyError {
  const message = String(payload.message ?? payload.error ?? `HTTP ${status}`);
  let code = String(payload.code ?? '') || undefined;
  // The API reports a rate-limit rejection as 401 INVALID_API_KEY with an explanatory message;
  // give callers a code they can act on instead.
  if (/rate limit exceeded/i.test(message)) code = 'RATE_LIMIT_EXCEEDED';
  if (!code) {
    if (status === 401) code = 'INVALID_API_KEY';
    else if (status === 403) code = 'FORBIDDEN';
    else if (status === 404) code = 'NOT_FOUND';
    else if (status === 429) code = 'RATE_LIMIT_EXCEEDED';
    else code = 'UNKNOWN_ERROR';
  }
  return new ESIMflyError(message, { code, status, requestId, response: payload });
}
