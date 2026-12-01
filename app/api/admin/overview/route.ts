// GET /api/admin/overview?students_page=1
// Read-only admin overview: signups, educator inquiries, contact messages and exam activity.
// Access: signed-in user whose confirmed email is in ADMIN_EMAILS. Everyone else gets 403 with
// no data. All reads use the service-role client; responses are never cached (json() sets no-store).
import type { NextRequest } from 'next/server';
import { isAdmin } from '@/lib/admin/allowlist';
import {
  buildOverview, INBOX_LIMIT, parsePage, RECENT_EXAMS_LIMIT, STUDENTS_PAGE_SIZE,
  type ContactRow, type ExamStatsRow, type InquiryRow, type RecentExamRow, type SignupCountsRow, type SignupRow,
} from '@/lib/admin/overview';
import { adminClient, HttpError, json, requireUser } from '@/lib/exam/server';

export const dynamic = 'force-dynamic';

function check<T>(label: string, r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(`${label}: ${r.error.message}`);
  return r.data as T;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    if (!isAdmin(user)) throw new HttpError(403, 'Not authorized.');

    const page = parsePage(req.nextUrl.searchParams.get('students_page'));
    const db = adminClient();

    const [counts, signups, inquiries, messages, examStats, recentExams] = await Promise.all([
      db.rpc('admin_signup_counts'),
      db.rpc('admin_recent_signups', { p_limit: STUDENTS_PAGE_SIZE, p_offset: (page - 1) * STUDENTS_PAGE_SIZE }),
      db.from('educator_inquiries').select('id,name,title,institution,email,student_count,message,created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(INBOX_LIMIT),
      db.from('contact_messages').select('id,name,email,subject,message,created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(INBOX_LIMIT),
      db.rpc('admin_exam_stats'),
      db.rpc('admin_recent_exam_sessions', { p_limit: RECENT_EXAMS_LIMIT }),
    ]);

    const countRows = check<SignupCountsRow[]>('admin_signup_counts', counts) ?? [];
    return json(buildOverview({
      page,
      signupCounts: countRows[0],
      signups: check<SignupRow[]>('admin_recent_signups', signups) ?? [],
      inquiries: check<InquiryRow[]>('educator_inquiries', inquiries) ?? [],
      inquiriesTotal: inquiries.count,
      messages: check<ContactRow[]>('contact_messages', messages) ?? [],
      messagesTotal: messages.count,
      examStats: check<ExamStatsRow>('admin_exam_stats', examStats),
      recentExams: check<RecentExamRow[]>('admin_recent_exam_sessions', recentExams) ?? [],
    }));
  } catch (e) {
    // 401/403/503 carry fixed messages; anything else is logged server-side and returned generically.
    if (e instanceof HttpError && e.status === 403) return json({ error: 'Not authorized.' }, 403);
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('admin overview error', e);
    return json({ error: 'Could not load the admin overview.' }, 500);
  }
}
