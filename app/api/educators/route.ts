// POST /api/educators — educator / prep-school inquiry form. See lib/intake/handler.ts.
import { intakeHandler } from '@/lib/intake/handler';
import { validateEducator } from '@/lib/intake/validate';

export const dynamic = 'force-dynamic';
export const POST = intakeHandler('educator_inquiries', validateEducator);
