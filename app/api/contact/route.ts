// POST /api/contact — public contact form. See lib/intake/handler.ts.
import { intakeHandler } from '@/lib/intake/handler';
import { validateContact } from '@/lib/intake/validate';

export const dynamic = 'force-dynamic';
export const POST = intakeHandler('contact_messages', validateContact);
