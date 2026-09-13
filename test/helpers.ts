import { createHmac } from 'node:crypto';
import type { FetchLike } from '../src/http.js';

export interface Captured {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

/** A fetch stub that records requests and replies from a queue of responses (or a function). */
export function mockFetch(
  responder: Response | Response[] | ((call: Captured, index: number) => Response | Promise<Response>),
): { fetch: FetchLike; calls: Captured[] } {
  const calls: Captured[] = [];
  const queue = Array.isArray(responder) ? [...responder] : null;
  const fetch: FetchLike = async (url, init) => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
    const call: Captured = { url, method: init.method ?? 'GET', headers, body: init.body as string | undefined };
    calls.push(call);
    if (typeof responder === 'function') return responder(call, calls.length - 1);
    if (queue) {
      const next = queue.shift();
      if (!next) throw new Error('mockFetch: no more responses queued');
      return next;
    }
    return (responder as Response).clone();
  };
  return { fetch, calls };
}

/** Recompute the server-side signature exactly as the API does (uppercase hex). */
export function expectedSignature(call: Captured, secret: string): string {
  const data = (call.headers['rt-timestamp'] ?? '') + (call.headers['rt-requestid'] ?? '') + (call.headers['rt-accesscode'] ?? '') + (call.body ?? '');
  return createHmac('sha256', secret).update(data).digest('hex').toUpperCase();
}

export const CREDS = { accessCode: 'esf_test_access', secretKey: 'sk_test_secret' };
