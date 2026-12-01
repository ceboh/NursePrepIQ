// Shared POST handler for the public intake forms: honeypot, validation, per-IP rate limit,
// service-role insert, generic responses. Database errors are logged, never returned.
import type { NextRequest } from 'next/server';
import { adminClient, json } from '@/lib/exam/server';
import { createRateLimiter, clientIp } from './rateLimit';
import type { Validation } from './validate';

export const SUCCESS_MESSAGE = 'Thanks — your message has been received. We will reply by email.';

export function intakeHandler<T extends object>(table: 'contact_messages' | 'educator_inquiries', validate: (body: unknown) => Validation<T>) {
  const allow = createRateLimiter(5, 60 * 60 * 1000);
  return async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const result = validate(body);
    if (!result.ok && result.spam) return json({ ok: true, message: SUCCESS_MESSAGE });
    if (!result.ok) return json({ error: 'Please check the highlighted fields.', fields: result.errors }, 400);
    if (!allow(`${table}:${clientIp(req)}`)) return json({ error: 'Too many messages from this connection. Please try again later or email support@nurseprepiq.com.' }, 429);
    try {
      const { error } = await adminClient().from(table).insert(result.value);
      if (error) throw new Error(error.message);
    } catch (e) {
      console.error(`${table} insert failed`, e);
      return json({ error: 'Your message could not be sent right now. Please try again later or email support@nurseprepiq.com.' }, 500);
    }
    return json({ ok: true, message: SUCCESS_MESSAGE });
  };
}
