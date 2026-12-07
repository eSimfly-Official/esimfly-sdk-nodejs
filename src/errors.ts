/** Error codes the API returns in the `code` field (plus a few the SDK derives). */
export type ESIMflyErrorCode =
  // Authentication
  | 'INVALID_API_KEY'
  | 'INVALID_SIGNATURE'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_REQUEST_ID'
  | 'DUPLICATE_REQUEST'
  | 'HMAC_REQUIRED'
  | 'INVALID_USER'
  | 'AUTH_ERROR'
  | 'RATE_LIMIT_EXCEEDED'
  // Orders
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_PACKAGE'
  | 'PACKAGE_NOT_FOUND'
  /** The package exists but is not for sale on this account. */
  | 'PACKAGE_NOT_AVAILABLE'
  | 'MISSING_PACKAGE_CODE'
  /** `quantity` must be a whole number from 1 to 10. */
  | 'INVALID_QUANTITY'
  | 'PRICE_MISMATCH'
  | 'ORDER_NOT_FOUND'
  | 'MISSING_ORDER_REFERENCE'
  | 'ORDER_PROCESSING_ERROR'
  | 'PROCESSING_ERROR'
  | 'STATUS_CHECK_ERROR'
  | 'MISSING_FIELDS'
  // eSIMs
  | 'MISSING_ICCID'
  | 'MISSING_IDENTIFIER'
  | 'MISSING_MESSAGE'
  | 'MESSAGE_TOO_LONG'
  | 'ESIM_NOT_FOUND'
  | 'NOT_FOUND'
  | 'ESIM_ACCESS_DENIED'
  | 'NO_ESIMS'
  | 'NOT_ELIGIBLE'
  | 'ALREADY_CANCELLED'
  | 'CANCEL_FAILED'
  | 'CANCEL_ERROR'
  | 'INVALID_ACTION'
  | 'STATUS_CHANGE_FAILED'
  | 'SUSPEND_ERROR'
  | 'STATUS_ERROR'
  | 'MISSING_PROVIDER_REF'
  | 'NETWORK_EVENTS_ERROR'
  | 'USAGE_REPORT_ERROR'
  | 'SUBSCRIBER_NOT_FOUND'
  | 'UNSUPPORTED_PROVIDER'
  | 'NOT_SUPPORTED'
  | 'ESIM_PENDING'
  | 'INVALID_MONTHS'
  | 'SIM_CODES_NOT_AVAILABLE'
  | 'SIM_CODES_ERROR'
  | 'SMS_NOT_SUPPORTED'
  | 'SMS_FAILED'
  | 'SMS_ERROR'
  // Top-ups
  | 'ESIM_NOT_TOPPABLE'
  | 'INVALID_TOPUP_PACKAGE'
  | 'INVALID_PACKAGE_ID'
  | 'PACKAGE_VALIDATION_ERROR'
  | 'TOPUP_NOT_SUPPORTED'
  | 'TOPUP_FAILED'
  | 'TOPUP_PROCESSING_ERROR'
  | 'TOPUP_ERROR'
  // Webhooks
  | 'INVALID_EVENTS'
  | 'INVALID_URL'
  | 'NO_API_KEY'
  // General / SDK-derived
  | 'FORBIDDEN'
  | 'PROVIDER_ERROR'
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
