// Server-side validation for the public contact and educator forms.
// Limits match the CHECK constraints in supabase/migrations/0099_inquiries_and_contact.sql.

export const LIMITS = { name: 200, title: 200, institution: 200, subject: 200, email: 320, message: 5000 } as const;
export const HONEYPOT_FIELD = 'website';

export type ContactInput = { name: string; email: string; subject: string | null; message: string };
export type EducatorInput = { name: string; title: string | null; institution: string; email: string; student_count: number | null; message: string | null };

export type Validation<T> =
  | { ok: true; value: T }
  | { ok: false; spam: true }
  | { ok: false; spam: false; errors: Record<string, string> };

// Practical email check: one @, no spaces, a dot in the domain, no leading/trailing dots.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
export const isEmail = (s: string) => s.length <= LIMITS.email && EMAIL_RE.test(s);

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const obj = (body: unknown): Record<string, unknown> => (body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {});

// A filled honeypot means a bot: the caller rejects silently (pretends success).
export const isSpam = (body: unknown) => str(obj(body)[HONEYPOT_FIELD]).length > 0;

function text(b: Record<string, unknown>, key: string, max: number, required: boolean, errors: Record<string, string>, label: string): string | null {
  const v = str(b[key]);
  if (!v) {
    if (required) errors[key] = `${label} is required.`;
    return null;
  }
  if (v.length > max) errors[key] = `${label} must be ${max} characters or fewer.`;
  return v;
}

function email(b: Record<string, unknown>, errors: Record<string, string>): string {
  const v = str(b.email).toLowerCase();
  if (!v) errors.email = 'Email is required.';
  else if (v.length > LIMITS.email) errors.email = `Email must be ${LIMITS.email} characters or fewer.`;
  else if (!isEmail(v)) errors.email = 'Enter a valid email address.';
  return v;
}

export function validateContact(body: unknown): Validation<ContactInput> {
  if (isSpam(body)) return { ok: false, spam: true };
  const b = obj(body), errors: Record<string, string> = {};
  const value = {
    name: text(b, 'name', LIMITS.name, true, errors, 'Name') ?? '',
    email: email(b, errors),
    subject: text(b, 'subject', LIMITS.subject, false, errors, 'Subject'),
    message: text(b, 'message', LIMITS.message, true, errors, 'Message') ?? '',
  };
  return Object.keys(errors).length ? { ok: false, spam: false, errors } : { ok: true, value };
}

export function validateEducator(body: unknown): Validation<EducatorInput> {
  if (isSpam(body)) return { ok: false, spam: true };
  const b = obj(body), errors: Record<string, string> = {};
  let student_count: number | null = null;
  const rawCount = b.student_count;
  if (rawCount !== undefined && rawCount !== null && str(String(rawCount)) !== '') {
    const n = Number(rawCount);
    if (!Number.isInteger(n) || n < 0 || n > 100000) errors.student_count = 'Student count must be a whole number between 0 and 100,000.';
    else student_count = n;
  }
  const value = {
    name: text(b, 'name', LIMITS.name, true, errors, 'Name') ?? '',
    title: text(b, 'title', LIMITS.title, false, errors, 'Title'),
    institution: text(b, 'institution', LIMITS.institution, true, errors, 'Institution') ?? '',
    email: email(b, errors),
    student_count,
    message: text(b, 'message', LIMITS.message, false, errors, 'Message'),
  };
  return Object.keys(errors).length ? { ok: false, spam: false, errors } : { ok: true, value };
}
