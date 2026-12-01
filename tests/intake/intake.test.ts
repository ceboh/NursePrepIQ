import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { LIMITS, isEmail, validateContact, validateEducator } from '@/lib/intake/validate';
import { createRateLimiter } from '@/lib/intake/rateLimit';
import { POST as contactPOST } from '@/app/api/contact/route';
import { POST as educatorsPOST } from '@/app/api/educators/route';

const mocks = vi.hoisted(() => ({ insert: vi.fn(async (_row: unknown) => ({ error: null as null | { message: string } })), from: vi.fn() }));
vi.mock('@/lib/exam/server', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/exam/server')>();
  mocks.from.mockImplementation(() => ({ insert: mocks.insert }));
  return { ...actual, adminClient: vi.fn(() => ({ from: mocks.from })) };
});

const contact = { name: 'Sam', email: 'sam@example.com', subject: 'Hi', message: 'Hello there' };
const educator = { name: 'Pat', title: 'Instructor', institution: 'State College', email: 'pat@example.edu', student_count: '30', message: 'Interested' };
let ip = 0;
const post = (url: string, body: unknown) => new NextRequest(url, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}` } });

afterEach(() => { mocks.insert.mockClear(); mocks.from.mockClear(); });

describe('validation', () => {
  it('accepts valid input and trims it', () => {
    expect(validateContact({ ...contact, name: '  Sam  ', email: ' SAM@Example.com ' })).toEqual({ ok: true, value: { ...contact, email: 'sam@example.com' } });
    const e = validateEducator(educator);
    expect(e.ok && e.value.student_count).toBe(30);
  });
  it('requires the required fields', () => {
    const c = validateContact({});
    expect(!c.ok && !c.spam && Object.keys(c.errors).sort()).toEqual(['email', 'message', 'name']);
    const e = validateEducator({});
    expect(!e.ok && !e.spam && Object.keys(e.errors).sort()).toEqual(['email', 'institution', 'name']);
    expect(validateContact(null).ok).toBe(false);
    expect(validateContact([contact]).ok).toBe(false);
  });
  it('rejects bad emails', () => {
    for (const bad of ['nope', 'a@b', 'a b@c.com', '@example.com', 'a@.com', 'a@example.', 'a@@example.com']) {
      expect(isEmail(bad), bad).toBe(false);
      expect(validateContact({ ...contact, email: bad }).ok, bad).toBe(false);
    }
    expect(isEmail('first.last+tag@sub.example.co.uk')).toBe(true);
  });
  it('rejects over-length fields', () => {
    expect(validateContact({ ...contact, name: 'x'.repeat(LIMITS.name + 1) }).ok).toBe(false);
    expect(validateContact({ ...contact, message: 'x'.repeat(LIMITS.message + 1) }).ok).toBe(false);
    expect(validateContact({ ...contact, message: 'x'.repeat(LIMITS.message) }).ok).toBe(true);
    expect(validateContact({ ...contact, email: 'a'.repeat(LIMITS.email) + '@example.com' }).ok).toBe(false);
    expect(validateEducator({ ...educator, institution: 'x'.repeat(201) }).ok).toBe(false);
    expect(validateEducator({ ...educator, message: 'x'.repeat(5001) }).ok).toBe(false);
  });
  it('rejects bad student counts', () => {
    for (const bad of ['-1', '2.5', 'lots', 100001]) expect(validateEducator({ ...educator, student_count: bad }).ok, String(bad)).toBe(false);
    const blank = validateEducator({ ...educator, student_count: '' });
    expect(blank.ok && blank.value.student_count).toBe(null);
  });
  it('flags a filled honeypot as spam', () => {
    expect(validateContact({ ...contact, website: 'http://spam' })).toEqual({ ok: false, spam: true });
    expect(validateEducator({ ...educator, website: 'x' })).toEqual({ ok: false, spam: true });
    expect(validateContact({ ...contact, website: '' }).ok).toBe(true);
  });
});

describe('rate limit', () => {
  it('allows 5 per hour per key, then blocks until the window passes', () => {
    const allow = createRateLimiter(5, 3600_000);
    for (let i = 0; i < 5; i++) expect(allow('ip', 1000 + i)).toBe(true);
    expect(allow('ip', 2000)).toBe(false);
    expect(allow('other-ip', 2000)).toBe(true);
    expect(allow('ip', 1000 + 3600_000 + 5)).toBe(true);
  });
});

for (const [route, table, valid] of [['contact', 'contact_messages', contact], ['educators', 'educator_inquiries', educator]] as const) {
  describe(`POST /api/${route}`, () => {
    const url = `http://localhost/api/${route}`;
    const load = async () => (route === 'contact' ? contactPOST : educatorsPOST);

    it('inserts valid submissions with the service-role client and returns a generic success', async () => {
      const res = await (await load())(post(url, valid));
      expect(res.status).toBe(200);
      expect((await res.json()).ok).toBe(true);
      expect(mocks.from).toHaveBeenCalledWith(table);
      expect(mocks.insert).toHaveBeenCalledTimes(1);
    });
    it('silently accepts but does not store a filled honeypot', async () => {
      const res = await (await load())(post(url, { ...valid, website: 'spam' }));
      expect(res.status).toBe(200);
      expect((await res.json()).ok).toBe(true);
      expect(mocks.insert).not.toHaveBeenCalled();
    });
    it('rejects a bad email and over-length message with 400 and no insert', async () => {
      const POST = await load();
      expect((await POST(post(url, { ...valid, email: 'not-an-email' }))).status).toBe(400);
      expect((await POST(post(url, { ...valid, message: 'x'.repeat(5001) }))).status).toBe(400);
      expect((await POST(post(url, { ...valid, name: 'x'.repeat(201) }))).status).toBe(400);
      expect(mocks.insert).not.toHaveBeenCalled();
    });
    it('never echoes database errors', async () => {
      mocks.insert.mockResolvedValueOnce({ error: { message: 'duplicate key value violates constraint "secret_idx"' } });
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const res = await (await load())(post(url, valid));
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('secret_idx');
      spy.mockRestore();
    });
    it('rate-limits a single IP after 5 submissions per hour', async () => {
      const POST = await load();
      const same = () => new NextRequest(url, { method: 'POST', body: JSON.stringify(valid), headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' } });
      for (let i = 0; i < 5; i++) expect((await POST(same())).status).toBe(200);
      expect((await POST(same())).status).toBe(429);
    });
  });
}
