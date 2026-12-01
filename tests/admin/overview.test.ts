import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { accuracy, buildOverview, latest, parsePage } from '@/lib/admin/overview';

// Rows as a careless query might return them: auth.users secrets and extra columns included.
const leaky = {
  encrypted_password: '$2a$10$hash', password_hash: 'x', phone: '+15555550123', confirmation_token: 'tok',
  recovery_token: 'tok', email_change_token_new: 'tok', raw_user_meta_data: { a: 1 }, raw_app_meta_data: { provider: 'email' },
  access_token: 'jwt', refresh_token: 'r', aud: 'authenticated', role: 'authenticated',
};
const DISALLOWED = Object.keys(leaky);

const signup = { id: 'u1', email: 'student@example.com', created_at: '2026-11-01T00:00:00Z', last_sign_in_at: '2026-11-02T00:00:00Z', email_confirmed_at: '2026-11-01T00:05:00Z', exam_track: null, questions_answered: '4', correct_count: '3', last_attempt_at: '2026-11-03T00:00:00Z', ...leaky };
const rpcData: Record<string, unknown> = {
  admin_signup_counts: [{ total: '51', confirmed: '40', new_7d: '5', new_30d: '20', ...leaky }],
  admin_recent_signups: [signup],
  admin_exam_stats: { started: 10, submitted: 6, expired: 2, in_progress: 2, average_score: '71.5', by_track: { rn: 8, pn: 2 }, by_form: { full: 3, short: 7 }, ...leaky },
  admin_recent_exam_sessions: [{ id: 's1', email: 'student@example.com', track: 'rn', form: 'short', status: 'submitted', started_at: '2026-11-03T00:00:00Z', submitted_at: '2026-11-03T01:00:00Z', score_percent: '68.2', ...leaky }],
};
const tableData: Record<string, unknown[]> = {
  educator_inquiries: [{ id: 'e1', name: 'Pat', title: null, institution: 'State College', email: 'pat@example.edu', student_count: 30, message: '<script>alert(1)</script>', created_at: '2026-11-04T00:00:00Z', ...leaky }],
  contact_messages: [{ id: 'c1', name: 'Sam', email: 'sam@example.com', subject: null, message: 'Hello', created_at: '2026-11-05T00:00:00Z', ...leaky }],
};

const mocks = vi.hoisted(() => ({ user: null as unknown, rpc: vi.fn(), from: vi.fn() }));
vi.mock('@/lib/exam/server', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/exam/server')>();
  return {
    ...actual,
    requireUser: vi.fn(async () => {
      if (!mocks.user) throw new actual.HttpError(401, 'Please sign in again.');
      return mocks.user;
    }),
    adminClient: vi.fn(() => ({ rpc: mocks.rpc, from: mocks.from })),
  };
});

function chain(rows: unknown[]) {
  const q: any = { select: () => q, order: () => q, limit: async () => ({ data: rows, error: null, count: rows.length }) };
  return q;
}

const req = (page = '1') => new NextRequest(`http://localhost/api/admin/overview?students_page=${page}`, { headers: { authorization: 'Bearer t' } });

function keysDeep(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach(x => keysDeep(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); }
  return out;
}

describe('admin overview helpers', () => {
  it('parses the students page defensively', () => {
    expect(parsePage(null)).toBe(1);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('-3')).toBe(1);
    expect(parsePage('abc')).toBe(1);
    expect(parsePage('4')).toBe(4);
  });
  it('formats accuracy and last active', () => {
    expect(accuracy(0, 0)).toBe('—');
    expect(accuracy(4, 3)).toBe('75%');
    expect(latest(null, '2026-01-02T00:00:00Z', '2026-01-01T00:00:00Z')).toBe('2026-01-02T00:00:00Z');
    expect(latest(null, undefined)).toBeNull();
  });
  it('shows "not set" for a missing track and computes stats', () => {
    const o = buildOverview({ page: 1, signupCounts: rpcData.admin_signup_counts && (rpcData.admin_signup_counts as any)[0], signups: [signup as any], inquiries: [], messages: [], examStats: rpcData.admin_exam_stats as any, recentExams: [] });
    expect(o.students.recent[0]).toMatchObject({ track: 'not set', questions_answered: 4, accuracy: '75%', last_active: '2026-11-03T00:00:00Z' });
    expect(o.students).toMatchObject({ total: 51, total_pages: 3 });
    expect(o.exams.average_score).toBe(71.5);
  });
});

describe('GET /api/admin/overview', () => {
  const prev = process.env.ADMIN_EMAILS;
  beforeEach(() => {
    process.env.ADMIN_EMAILS = 'owner@example.com';
    mocks.rpc.mockImplementation(async (name: string) => ({ data: rpcData[name], error: null }));
    mocks.from.mockImplementation((t: string) => chain(tableData[t]));
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = prev;
    vi.clearAllMocks();
  });

  it('returns 401 when signed out, without touching the database', async () => {
    mocks.user = null;
    const { GET } = await import('@/app/api/admin/overview/route');
    const res = await GET(req());
    expect(res.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('returns 403 with no data for a non-admin and for an unconfirmed admin email', async () => {
    const { GET } = await import('@/app/api/admin/overview/route');
    for (const u of [{ email: 'student@example.com', email_confirmed_at: '2026-01-01' }, { email: 'owner@example.com', email_confirmed_at: null }]) {
      mocks.user = u;
      const res = await GET(req());
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Not authorized.' });
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('returns 403 when ADMIN_EMAILS is unset', async () => {
    delete process.env.ADMIN_EMAILS;
    mocks.user = { email: 'owner@example.com', email_confirmed_at: '2026-01-01' };
    const { GET } = await import('@/app/api/admin/overview/route');
    expect((await GET(req())).status).toBe(403);
  });

  it('never includes disallowed fields, and is not cacheable', async () => {
    mocks.user = { email: 'Owner@Example.com', email_confirmed_at: '2026-01-01' };
    const { GET } = await import('@/app/api/admin/overview/route');
    const res = await GET(req('2'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    const keys = keysDeep(body);
    for (const k of DISALLOWED) expect(keys.has(k), k).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/\$2a\$|\+15555550123|tok"|jwt/);
    expect(body.students.page).toBe(2);
    expect(mocks.rpc).toHaveBeenCalledWith('admin_recent_signups', { p_limit: 25, p_offset: 25 });
    // User text is passed through as data; rendering as plain text is the page's job.
    expect(body.educator_inquiries[0].message).toBe('<script>alert(1)</script>');
  });

  it('hides database errors from the client', async () => {
    mocks.user = { email: 'owner@example.com', email_confirmed_at: '2026-01-01' };
    mocks.rpc.mockImplementation(async () => ({ data: null, error: { message: 'relation "secret_table" does not exist' } }));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { GET } = await import('@/app/api/admin/overview/route');
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret_table');
    spy.mockRestore();
  });
});
