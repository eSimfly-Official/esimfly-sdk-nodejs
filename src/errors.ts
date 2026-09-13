/** Error codes the API returns in the `code` field (plus a few the SDK derives). */
export type ESIMflyErrorCode =
  | 'INVALID_API_KEY'
  | 'INVALID_SIGNATURE'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_REQUEST_ID'
  | 'DUPLICATE_REQUEST'
  | 'HMAC_REQUIRED'
  | 'INVALID_USER'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_PACKAGE'
  | 'PACKAGE_NOT_FOUND'
  | 'MISSING_PACKAGE_CODE'
  | 'PRICE_MISMATCH'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_PROCESSING_ERROR'
  | 'MISSING_FIELDS'
  | 'MISSING_ICCID'
  | 'MISSING_IDENTIFIER'
  | 'MISSING_MESSAGE'
  | 'MESSAGE_TOO_LONG'
  | 'ESIM_NOT_FOUND'
  | 'NOT_FOUND'
  | 'ESIM_ACCESS_DENIED'
  | 'ESIM_NOT_TOPPABLE'
  | 'INVALID_TOPUP_PACKAGE'
  | 'TOPUP_NOT_SUPPORTED'
  | 'NOT_ELIGIBLE'
  | 'ALREADY_CANCELLED'
  | 'INVALID_ACTION'
  | 'UNSUPPORTED_PROVIDER'
  | 'NOT_SUPPORTED'
  | 'SMS_NOT_SUPPORTED'
  | 'SMS_FAILED'
  | 'FORBIDDEN'
  | 'PROVIDER_ERROR'
  | 'INVALID_EVENTS'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN_ERROR'
  | (string & {});

export interface ESIMflyErrorOptions {
  code: ESIMflyErrorCode;
  status?: number;
  requestId?: string;
  /** Parsed response body when the API returned one. */
  response?: unknown;
  cause?: unknown;
}

/**
 * Every failure surfaces as an ESIMflyError. Branch on `code`, never on `message`.
 *
 * Extra API fields (e.g. `currentBalance`, `requiredBalance`, `needToLoad` on
 * INSUFFICIENT_BALANCE, or `details.ineligibleEsims` on NOT_ELIGIBLE) are on `response`.
 */
export class ESIMflyError extends Error {
  readonly code: ESIMflyErrorCode;
  readonly status: number | undefined;
  readonly requestId: string | undefined;
  readonly response: unknown;

  constructor(message: string, options: ESIMflyErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'ESIMflyError';
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.response = options.response;
  }

  /** True for errors that are safe to retry with the same idempotency key / a new request id. */
  get isRetryable(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT' || this.code === 'PROVIDER_ERROR'
      || (this.status !== undefined && this.status >= 500);
  }
}

export function isESIMflyError(err: unknown): err is ESIMflyError {
  return err instanceof ESIMflyError || (typeof err === 'object' && err !== null && (err as Error).name === 'ESIMflyError');
}
