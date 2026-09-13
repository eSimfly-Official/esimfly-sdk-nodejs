import { createHmac, randomUUID } from 'node:crypto';

export interface SignedHeaders {
  'RT-AccessCode': string;
  'RT-RequestID': string;
  'RT-Timestamp': string;
  'RT-Signature': string;
}

export interface SignRequestOptions {
  accessCode: string;
  secretKey: string;
  /** The exact body string that will be sent. Use '' for GET / no body. */
  body?: string;
  /** Override for tests. Defaults to Date.now(). */
  timestamp?: string;
  /** Override for tests. Defaults to a fresh UUID v4 — never reuse one. */
  requestId?: string;
}

/**
 * Build the four authentication headers the eSIMfly Business API requires.
 *
 *   signature = UPPERCASE hex HMAC-SHA256(secretKey, timestamp + requestId + accessCode + body)
 *
 * The body must be the byte-for-byte string sent on the wire; the server signs
 * what it receives, so serialise once and pass that same string here.
 */
export function signRequest(options: SignRequestOptions): SignedHeaders {
  const timestamp = options.timestamp ?? Date.now().toString();
  const requestId = options.requestId ?? randomUUID();
  const body = options.body ?? '';
  const signature = createHmac('sha256', options.secretKey)
    .update(timestamp + requestId + options.accessCode + body)
    .digest('hex')
    .toUpperCase();
  return {
    'RT-AccessCode': options.accessCode,
    'RT-RequestID': requestId,
    'RT-Timestamp': timestamp,
    'RT-Signature': signature,
  };
}
