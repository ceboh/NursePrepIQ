import IntakeForm from '@/components/forms/IntakeForm';

export const metadata = {
  title: 'For Nursing Educators | NursePrepIQ',
  description: 'Free NursePrepIQ access for nursing classes and NCLEX prep programs. Original RN and PN practice questions with rationales and a practice exam simulator.',
};

const fields = [
  { name: 'name', label: 'Your name', required: true, maxLength: 200, autoComplete: 'name' },
  { name: 'title', label: 'Title or role', maxLength: 200, placeholder: 'e.g. Nursing instructor, Program director', autoComplete: 'organization-title' },
  { name: 'institution', label: 'School or institution', required: true, maxLength: 200, autoComplete: 'organization' },
  { name: 'email', label: 'Work email', type: 'email' as const, required: true, maxLength: 320, autoComplete: 'email' },
  { name: 'student_count', label: 'Approximate number of students', type: 'number' as const },
  { name: 'message', label: 'Anything we should know?', type: 'textarea' as const, maxLength: 5000, placeholder: 'Program type (RN or PN), timeline, what your students need help with…' },
];

const offers: [string, string][] = [
  ['RN and PN tracks', 'Separate NCLEX-RN® and NCLEX-PN® pathways, so practice matches the role your students are preparing for.'],
  ['Original exam-style questions', 'Original practice questions, including NGN-style item types and case studies, each with a rationale for the correct answer and the distractors.'],
  ['Practice exam simulator', 'Timed practice exams assembled to the public NCLEX test-plan categories, with a score breakdown after submission.'],
  ['Clinical judgment focus', 'Lessons and rationales built around recognizing cues, prioritizing, and choosing the safest action.'],
];

export default function Educators() {
  return (
    <main className="min-h-screen bg-[#EFFCFC] px-6 py-14 text-slate-700">
      <section className="mx-auto max-w-3xl rounded-[2rem] bg-white p-8 shadow-sm ring-1 ring-cyan-100 md:p-12">
        <a href="/" className="font-black text-[#071E3D]">NursePrep<span className="text-[#00A6A6]">IQ</span></a>
        <p className="mt-8 text-sm font-black tracking-wider text-[#00A6A6]">FOR NURSING EDUCATORS &amp; NCLEX PREP SCHOOLS</p>
        <h1 className="mt-2 text-4xl font-black text-[#071E3D]">Free NursePrepIQ access for your class</h1>
        <p className="mt-4 text-lg leading-8">If you teach nursing students or run an NCLEX prep program, we would like to offer your class free access to NursePrepIQ. Tell us about your program below and we will follow up by email.</p>

        <h2 className="mt-10 text-2xl font-black text-[#071E3D]">What NursePrepIQ offers</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {offers.map(([title, body]) => (
            <div key={title} className="rounded-2xl bg-slate-50 p-5">
              <h3 className="font-black text-[#071E3D]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-sm leading-6 text-slate-500">All content is original educational material aligned to public NCLEX test-plan concepts. It contains no recalled or confidential exam items.</p>

        <div className="mt-10 rounded-2xl border border-cyan-100 p-6">
          <p className="text-sm font-black tracking-wider text-[#00A6A6]">TELL US ABOUT YOUR PROGRAM</p>
          <p className="mt-2 mb-5 text-sm leading-6 text-slate-500">Please do not include student records or any protected health information.</p>
          <IntakeForm endpoint="/api/educators" fields={fields} submitLabel="Send inquiry" />
        </div>

        <p className="mt-8 leading-7">Prefer email? Write to <a className="font-bold text-[#2563EB]" href="mailto:support@nurseprepiq.com">support@nurseprepiq.com</a>.</p>
        <a href="/" className="mt-8 inline-block rounded-xl bg-[#071E3D] px-5 py-3 font-bold text-white">Return home</a>
      </section>
    </main>
  );
}
