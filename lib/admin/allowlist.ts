// Admin allow-list. ADMIN_EMAILS is a comma-separated list of sign-in emails. An admin must be
// signed in with one of those emails and that email must be confirmed. Unset or empty means
// nobody is an admin. Never trust anything the client sends for this decision.

export type AdminCandidate = { email?: string | null; email_confirmed_at?: string | null };

export function parseAdminEmails(raw: string | undefined | null): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map(e => e.trim().toLowerCase())
      .filter(e => e.length > 0),
  );
}

export function isAdmin(user: AdminCandidate | null | undefined, raw: string | undefined | null = process.env.ADMIN_EMAILS): boolean {
  if (!user?.email || !user.email_confirmed_at) return false;
  const allowed = parseAdminEmails(raw);
  if (allowed.size === 0) return false;
  return allowed.has(user.email.trim().toLowerCase());
}
