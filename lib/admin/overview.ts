// Shapes the admin overview response. Every field is copied explicitly from the database rows,
// so nothing unexpected (password hashes, tokens, phone numbers, raw metadata) can leak through
// even if a query starts returning extra columns.

export const STUDENTS_PAGE_SIZE = 25;
export const INBOX_LIMIT = 50;
export const RECENT_EXAMS_LIMIT = 20;

export type SignupCountsRow = { total: number | string; confirmed: number | string; new_7d: number | string; new_30d: number | string };
export type SignupRow = {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  exam_track: string | null;
  questions_answered: number | string | null;
  correct_count: number | string | null;
  last_attempt_at: string | null;
};
export type InquiryRow = { id: string; name: string; title: string | null; institution: string; email: string; student_count: number | null; message: string | null; created_at: string };
export type ContactRow = { id: string; name: string; email: string; subject: string | null; message: string; created_at: string };
export type ExamStatsRow = {
  started?: number | string | null;
  submitted?: number | string | null;
  expired?: number | string | null;
  in_progress?: number | string | null;
  average_score?: number | string | null;
  by_track?: Record<string, number | string> | null;
  by_form?: Record<string, number | string> | null;
};
export type RecentExamRow = { id: string; email: string | null; track: string; form: string; status: string; started_at: string; submitted_at: string | null; score_percent: number | string | null };

export type AdminStudent = {
  id: string;
  email: string | null;
  track: string;
  questions_answered: number;
  accuracy: string;
  joined: string;
  last_active: string | null;
  email_confirmed: boolean;
};

export type AdminOverview = {
  generated_at: string;
  students: {
    total: number;
    confirmed: number;
    new_7d: number;
    new_30d: number;
    page: number;
    page_size: number;
    total_pages: number;
    recent: AdminStudent[];
  };
  educator_inquiries: InquiryRow[];
  educator_inquiries_total: number;
  contact_messages: ContactRow[];
  contact_messages_total: number;
  exams: {
    started: number;
    submitted: number;
    expired: number;
    in_progress: number;
    average_score: number | null;
    by_track: Record<string, number>;
    by_form: Record<string, number>;
    recent: { id: string; email: string | null; track: string; form: string; status: string; started_at: string; submitted_at: string | null; score: number | null }[];
  };
};

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const counts = (o: Record<string, unknown> | null | undefined) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [String(k), num(v)]));

export function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100000) : 1;
}

export function latest(...dates: (string | null | undefined)[]): string | null {
  let best: string | null = null;
  for (const d of dates) if (d && !Number.isNaN(Date.parse(d)) && (!best || Date.parse(d) > Date.parse(best))) best = d;
  return best;
}

export function accuracy(answered: number, correct: number): string {
  return answered > 0 ? `${Math.round((correct / answered) * 100)}%` : '—';
}

export function toStudent(r: SignupRow): AdminStudent {
  const answered = num(r.questions_answered), correct = num(r.correct_count);
  return {
    id: r.id,
    email: r.email ?? null,
    track: r.exam_track === 'rn' || r.exam_track === 'pn' ? r.exam_track.toUpperCase() : 'not set',
    questions_answered: answered,
    accuracy: accuracy(answered, correct),
    joined: r.created_at,
    last_active: latest(r.last_sign_in_at, r.last_attempt_at),
    email_confirmed: !!r.email_confirmed_at,
  };
}

export function buildOverview(input: {
  page: number;
  signupCounts: SignupCountsRow | null | undefined;
  signups: SignupRow[];
  inquiries: InquiryRow[];
  inquiriesTotal?: number | null;
  messages: ContactRow[];
  messagesTotal?: number | null;
  examStats: ExamStatsRow | null | undefined;
  recentExams: RecentExamRow[];
  now?: Date;
}): AdminOverview {
  const c = input.signupCounts;
  const total = num(c?.total);
  const s = input.examStats ?? {};
  return {
    generated_at: (input.now ?? new Date()).toISOString(),
    students: {
      total,
      confirmed: num(c?.confirmed),
      new_7d: num(c?.new_7d),
      new_30d: num(c?.new_30d),
      page: input.page,
      page_size: STUDENTS_PAGE_SIZE,
      total_pages: Math.max(1, Math.ceil(total / STUDENTS_PAGE_SIZE)),
      recent: input.signups.map(toStudent),
    },
    educator_inquiries: input.inquiries.map(r => ({
      id: r.id, name: r.name, title: r.title ?? null, institution: r.institution, email: r.email,
      student_count: r.student_count ?? null, message: r.message ?? null, created_at: r.created_at,
    })),
    educator_inquiries_total: input.inquiriesTotal ?? input.inquiries.length,
    contact_messages: input.messages.map(r => ({
      id: r.id, name: r.name, email: r.email, subject: r.subject ?? null, message: r.message, created_at: r.created_at,
    })),
    contact_messages_total: input.messagesTotal ?? input.messages.length,
    exams: {
      started: num(s.started),
      submitted: num(s.submitted),
      expired: num(s.expired),
      in_progress: num(s.in_progress),
      average_score: numOrNull(s.average_score),
      by_track: counts(s.by_track),
      by_form: counts(s.by_form),
      recent: input.recentExams.map(r => ({
        id: r.id, email: r.email ?? null, track: r.track, form: r.form, status: r.status,
        started_at: r.started_at, submitted_at: r.submitted_at ?? null, score: numOrNull(r.score_percent),
      })),
    },
  };
}
