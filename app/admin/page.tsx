'use client';
// Read-only admin overview. Data comes only from GET /api/admin/overview, which checks the
// ADMIN_EMAILS allow-list on the server. Signed out → /auth. 403 → a plain "Not authorized"
// screen with no admin structure. All user-supplied text is rendered as plain React text.
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { AdminOverview } from '@/lib/admin/overview';

type State =
  | { kind: 'loading' }
  | { kind: 'forbidden' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: AdminOverview; loadedAt: Date };

const fmt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : '—');
const n = (v: number) => v.toLocaleString();

export default function AdminPage() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (p: number) => {
    setRefreshing(true);
    try {
      const { data: { session } } = await createClient().auth.getSession();
      if (!session) { router.replace('/auth'); return; }
      const res = await fetch(`/api/admin/overview?students_page=${p}`, { headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store' });
      if (res.status === 401) { router.replace('/auth'); return; }
      if (res.status === 403) { setState({ kind: 'forbidden' }); return; }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setState({ kind: 'error', message: typeof j.error === 'string' ? j.error : 'Could not load the admin overview.' }); return; }
      setState({ kind: 'ready', data: j as AdminOverview, loadedAt: new Date() });
    } catch {
      setState({ kind: 'error', message: 'Could not reach the server.' });
    } finally {
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { load(page); }, [load, page]);

  if (state.kind === 'loading') return <main className="min-h-screen bg-white p-8 text-slate-500">Loading…</main>;
  if (state.kind === 'forbidden') return <main className="min-h-screen bg-white p-8"><p className="text-lg font-bold text-slate-800">Not authorized</p></main>;
  if (state.kind === 'error') return (
    <main className="min-h-screen bg-white p-8">
      <p className="font-bold text-red-600">{state.message}</p>
      <button onClick={() => load(page)} className="mt-4 rounded-xl bg-[#071E3D] px-4 py-2 font-bold text-white">Try again</button>
    </main>
  );

  const { data, loadedAt } = state;
  const s = data.students, ex = data.exams;

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-8 text-slate-700 md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-black text-[#071E3D]">NursePrep<span className="text-[#00A6A6]">IQ</span> <span className="text-slate-400">admin</span></p>
            <p className="text-sm text-slate-500">Last updated {loadedAt.toLocaleString()}</p>
          </div>
          <button onClick={() => load(page)} disabled={refreshing} className="rounded-xl bg-[#071E3D] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </header>

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="Students" value={n(s.total)} sub={`${n(s.new_7d)} new this week`} href="#students" />
          <Tile label="Educator inquiries" value={n(data.educator_inquiries_total)} sub={data.educator_inquiries_total > data.educator_inquiries.length ? `showing newest ${data.educator_inquiries.length}` : 'total'} href="#educators" />
          <Tile label="Contact messages" value={n(data.contact_messages_total)} sub={data.contact_messages_total > data.contact_messages.length ? `showing newest ${data.contact_messages.length}` : 'total'} href="#contact" />
          <Tile label="Exams started" value={n(ex.started)} sub={`${n(ex.submitted)} submitted`} href="#exams" />
        </div>

        <Section id="students" title="Students" count={s.total}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Total signups" value={n(s.total)} />
            <Tile label="Email confirmed" value={n(s.confirmed)} />
            <Tile label="New, last 7 days" value={n(s.new_7d)} />
            <Tile label="New, last 30 days" value={n(s.new_30d)} />
          </div>
          <h3 className="mt-6 font-black text-[#071E3D]">Recent signups</h3>
          <Table head={['Email', 'Track', 'Questions answered', 'Accuracy', 'Joined', 'Last active']}>
            {s.recent.map(u => (
              <tr key={u.id} className="border-t border-slate-100">
                <Td>{u.email ?? '—'}{!u.email_confirmed && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs font-bold text-amber-700">unconfirmed</span>}</Td>
                <Td>{u.track}</Td>
                <Td>{n(u.questions_answered)}</Td>
                <Td>{u.accuracy}</Td>
                <Td>{fmt(u.joined)}</Td>
                <Td>{fmt(u.last_active)}</Td>
              </tr>
            ))}
            {s.recent.length === 0 && <Empty cols={6} />}
          </Table>
          <div className="mt-3 flex items-center gap-3 text-sm">
            <button disabled={s.page <= 1 || refreshing} onClick={() => setPage(p => Math.max(1, p - 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold disabled:opacity-40">← Newer</button>
            <span>Page {s.page} of {s.total_pages}</span>
            <button disabled={s.page >= s.total_pages || refreshing} onClick={() => setPage(p => p + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold disabled:opacity-40">Older →</button>
          </div>
        </Section>

        <Section id="educators" title="Educator inquiries" count={data.educator_inquiries_total}>
          <Table head={['Received', 'Name', 'Title', 'Institution', 'Email', 'Students', 'Message']}>
            {data.educator_inquiries.map(r => (
              <ExpandableRow key={r.id} cols={7} cells={[fmt(r.created_at), r.name, r.title ?? '—', r.institution, r.email, r.student_count === null ? '—' : n(r.student_count)]} message={r.message} />
            ))}
            {data.educator_inquiries.length === 0 && <Empty cols={7} />}
          </Table>
        </Section>

        <Section id="contact" title="Contact messages" count={data.contact_messages_total}>
          <Table head={['Received', 'Name', 'Email', 'Subject', 'Message']}>
            {data.contact_messages.map(r => (
              <ExpandableRow key={r.id} cols={5} cells={[fmt(r.created_at), r.name, r.email, r.subject ?? '—']} message={r.message} />
            ))}
            {data.contact_messages.length === 0 && <Empty cols={5} />}
          </Table>
        </Section>

        <Section id="exams" title="Exam activity" count={ex.started}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Started" value={n(ex.started)} sub={`${n(ex.in_progress)} open now`} />
            <Tile label="Submitted" value={n(ex.submitted)} />
            <Tile label="Expired" value={n(ex.expired)} />
            <Tile label="Average score" value={ex.average_score === null ? '—' : `${ex.average_score}%`} sub="submitted exams" />
          </div>
          <div className="mt-4 flex flex-wrap gap-6 text-sm">
            <Counts label="By track" counts={ex.by_track} />
            <Counts label="By form" counts={ex.by_form} />
          </div>
          <h3 className="mt-6 font-black text-[#071E3D]">20 most recent sessions</h3>
          <Table head={['Student', 'Track', 'Form', 'Status', 'Started', 'Score']}>
            {ex.recent.map(r => (
              <tr key={r.id} className="border-t border-slate-100">
                <Td>{r.email ?? '—'}</Td>
                <Td>{r.track.toUpperCase()}</Td>
                <Td>{r.form}</Td>
                <Td>{r.status.replace('_', ' ')}</Td>
                <Td>{fmt(r.started_at)}</Td>
                <Td>{r.score === null ? '—' : `${r.score}%`}</Td>
              </tr>
            ))}
            {ex.recent.length === 0 && <Empty cols={6} />}
          </Table>
        </Section>
      </div>
    </main>
  );
}

function Tile({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const body = <><p className="text-xs font-black uppercase tracking-wider text-[#00A6A6]">{label}</p><p className="mt-1 text-2xl font-black text-[#071E3D]">{value}</p>{sub && <p className="text-xs text-slate-500">{sub}</p>}</>;
  const cls = 'block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100';
  return href ? <a href={href} className={cls}>{body}</a> : <div className={cls}>{body}</div>;
}

function Section({ id, title, count, children }: { id: string; title: string; count: number; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-10 rounded-[1.5rem] bg-white p-5 shadow-sm ring-1 ring-slate-100 md:p-6">
      <h2 className="text-xl font-black text-[#071E3D]">{title} <span className="ml-1 rounded-full bg-cyan-50 px-2.5 py-0.5 text-sm text-[#00A6A6]">{count.toLocaleString()}</span></h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-xl ring-1 ring-slate-100">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr>{head.map(h => <th key={h} className="whitespace-nowrap px-3 py-2 font-black">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const Td = ({ children }: { children: React.ReactNode }) => <td className="whitespace-nowrap px-3 py-2 align-top">{children}</td>;
const Empty = ({ cols }: { cols: number }) => <tr><td colSpan={cols} className="px-3 py-4 text-slate-400">Nothing yet.</td></tr>;

function ExpandableRow({ cells, message, cols }: { cells: string[]; message: string | null; cols: number }) {
  const [open, setOpen] = useState(false);
  const preview = message ? (message.length > 60 ? message.slice(0, 60) + '…' : message) : '—';
  return (
    <Fragment>
      <tr className="border-t border-slate-100">
        {cells.map((c, i) => <Td key={i}>{c}</Td>)}
        <td className="px-3 py-2 align-top">
          {message
            ? <button onClick={() => setOpen(o => !o)} className="text-left text-[#2563EB]" aria-expanded={open}>{open ? 'Hide' : preview}</button>
            : '—'}
        </td>
      </tr>
      {open && message && (
        <tr className="bg-slate-50"><td colSpan={cols} className="whitespace-pre-wrap break-words px-3 py-3 text-slate-700">{message}</td></tr>
      )}
    </Fragment>
  );
}

function Counts({ label, counts }: { label: string; counts: Record<string, number> }) {
  const entries = Object.entries(counts);
  return (
    <div>
      <p className="text-xs font-black uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1">{entries.length ? entries.map(([k, v]) => `${k.toUpperCase()}: ${v.toLocaleString()}`).join(' · ') : '—'}</p>
    </div>
  );
}
