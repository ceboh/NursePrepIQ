-- Educator inquiries, contact messages, and read-only admin reporting functions.
--
-- The two intake tables are written only by the server (POST /api/contact and
-- POST /api/educators) with the service-role key. RLS is enabled with no policies, so the
-- browser (anon or authenticated) can neither insert nor read them.
--
-- The admin_* functions read auth.users for the admin overview. They are SECURITY DEFINER,
-- callable only by service_role, and return only id, email, created_at, last_sign_in_at and
-- email_confirmed_at from auth.users (never hashes, tokens or phone numbers).

-- 1. Educator inquiries --------------------------------------------------------------
create table if not exists public.educator_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  title text check (title is null or char_length(title) <= 200),
  institution text not null check (char_length(institution) between 1 and 200),
  email text not null check (char_length(email) between 3 and 320),
  student_count integer check (student_count is null or student_count between 0 and 100000),
  message text check (message is null or char_length(message) <= 5000),
  created_at timestamptz not null default now()
);
create index if not exists educator_inquiries_created_idx on public.educator_inquiries (created_at desc);
alter table public.educator_inquiries enable row level security;
revoke all on public.educator_inquiries from anon, authenticated;

-- 2. Contact messages ----------------------------------------------------------------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 320),
  subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(message) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;

-- 3. Admin reporting functions (service_role only) -----------------------------------

-- Signup counts straight from auth.users, so people without a profiles row are included.
create or replace function public.admin_signup_counts()
returns table (total bigint, confirmed bigint, new_7d bigint, new_30d bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*),
    count(*) filter (where u.email_confirmed_at is not null),
    count(*) filter (where u.created_at >= now() - interval '7 days'),
    count(*) filter (where u.created_at >= now() - interval '30 days')
  from auth.users u;
$$;

-- One page of signups, newest first, with practice stats for just those users in one query.
create or replace function public.admin_recent_signups(p_limit integer default 25, p_offset integer default 0)
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed_at timestamptz,
  exam_track text,
  questions_answered bigint,
  correct_count bigint,
  last_attempt_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with page as (
    select u.id, u.email::text as email, u.created_at, u.last_sign_in_at, u.email_confirmed_at
    from auth.users u
    order by u.created_at desc, u.id
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select p.id, p.email, p.created_at, p.last_sign_in_at, p.email_confirmed_at,
         pr.exam_track,
         coalesce(a.answered, 0), coalesce(a.correct, 0), a.last_at
  from page p
  left join public.profiles pr on pr.id = p.id
  left join (
    select qa.user_id,
           count(*) as answered,
           count(*) filter (where qa.is_correct) as correct,
           max(qa.created_at) as last_at
    from public.question_attempts qa
    where qa.user_id in (select id from page)
    group by qa.user_id
  ) a on a.user_id = p.id
  order by p.created_at desc, p.id;
$$;

-- Exam activity totals. Average score = mean of score_summary.overall.percent over submitted exams
-- (see ScoreSummary in lib/exam/score.ts).
create or replace function public.admin_exam_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'started', (select count(*) from public.exam_sessions),
    'submitted', (select count(*) from public.exam_sessions where status = 'submitted'),
    'expired', (select count(*) from public.exam_sessions where status = 'expired'),
    'in_progress', (select count(*) from public.exam_sessions where status in ('in_progress', 'paused')),
    'average_score', (
      select round(avg((score_summary->'overall'->>'percent')::numeric), 1)
      from public.exam_sessions
      where status = 'submitted' and jsonb_typeof(score_summary->'overall'->'percent') = 'number'
    ),
    'by_track', coalesce((select jsonb_object_agg(track, n) from (select track, count(*) as n from public.exam_sessions group by track) t), '{}'::jsonb),
    'by_form', coalesce((select jsonb_object_agg(form, n) from (select form, count(*) as n from public.exam_sessions group by form) f), '{}'::jsonb)
  );
$$;

-- Most recent exam sessions with the student's email.
create or replace function public.admin_recent_exam_sessions(p_limit integer default 20)
returns table (
  id uuid,
  email text,
  track text,
  form text,
  status text,
  started_at timestamptz,
  submitted_at timestamptz,
  score_percent numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, u.email::text, s.track, s.form, s.status, s.started_at, s.submitted_at,
         case when s.status = 'submitted' and jsonb_typeof(s.score_summary->'overall'->'percent') = 'number'
              then (s.score_summary->'overall'->>'percent')::numeric end
  from public.exam_sessions s
  left join auth.users u on u.id = s.user_id
  order by s.started_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;

revoke all on function public.admin_signup_counts() from public, anon, authenticated;
revoke all on function public.admin_recent_signups(integer, integer) from public, anon, authenticated;
revoke all on function public.admin_exam_stats() from public, anon, authenticated;
revoke all on function public.admin_recent_exam_sessions(integer) from public, anon, authenticated;
grant execute on function public.admin_signup_counts() to service_role;
grant execute on function public.admin_recent_signups(integer, integer) to service_role;
grant execute on function public.admin_exam_stats() to service_role;
grant execute on function public.admin_recent_exam_sessions(integer) to service_role;
