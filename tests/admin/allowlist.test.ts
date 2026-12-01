import { describe, expect, it } from 'vitest';
import { isAdmin, parseAdminEmails } from '@/lib/admin/allowlist';

const confirmed = '2026-01-01T00:00:00Z';
const user = (email: string | null, email_confirmed_at: string | null = confirmed) => ({ email, email_confirmed_at });

describe('ADMIN_EMAILS allow-list', () => {
  it('denies everyone when the variable is unset', () => {
    expect(isAdmin(user('owner@example.com'), undefined)).toBe(false);
    expect(isAdmin(user('owner@example.com'), null)).toBe(false);
  });
  it('denies everyone when the variable is empty or only separators/whitespace', () => {
    for (const raw of ['', '   ', ',', ' , ,, ']) expect(isAdmin(user('owner@example.com'), raw)).toBe(false);
    expect(parseAdminEmails(' , ').size).toBe(0);
  });
  it('ignores case differences on both sides', () => {
    expect(isAdmin(user('Owner@Example.COM'), 'owner@example.com')).toBe(true);
    expect(isAdmin(user('owner@example.com'), 'OWNER@EXAMPLE.COM')).toBe(true);
  });
  it('trims whitespace around list entries', () => {
    expect(isAdmin(user('b@example.com'), ' a@example.com ,  b@example.com  ')).toBe(true);
    expect(isAdmin(user('a@example.com'), '\ta@example.com\n')).toBe(true);
  });
  it('requires a confirmed email', () => {
    expect(isAdmin(user('owner@example.com', null), 'owner@example.com')).toBe(false);
    expect(isAdmin({ email: 'owner@example.com' }, 'owner@example.com')).toBe(false);
  });
  it('denies non-admins, missing users and missing emails', () => {
    expect(isAdmin(user('student@example.com'), 'owner@example.com')).toBe(false);
    expect(isAdmin(user('owner@example.com.evil'), 'owner@example.com')).toBe(false);
    expect(isAdmin(user(null), 'owner@example.com')).toBe(false);
    expect(isAdmin(null, 'owner@example.com')).toBe(false);
    expect(isAdmin(undefined, 'owner@example.com')).toBe(false);
  });
  it('reads process.env.ADMIN_EMAILS by default', () => {
    const prev = process.env.ADMIN_EMAILS;
    try {
      process.env.ADMIN_EMAILS = 'owner@example.com';
      expect(isAdmin(user('owner@example.com'))).toBe(true);
      delete process.env.ADMIN_EMAILS;
      expect(isAdmin(user('owner@example.com'))).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = prev;
    }
  });
});
