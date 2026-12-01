import IntakeForm from '@/components/forms/IntakeForm';

export const metadata={title:"Contact | NursePrepIQ"};

const fields=[
  {name:'name',label:'Your name',required:true,maxLength:200,autoComplete:'name'},
  {name:'email',label:'Email',type:'email' as const,required:true,maxLength:320,autoComplete:'email'},
  {name:'subject',label:'Subject',maxLength:200},
  {name:'message',label:'Message',type:'textarea' as const,required:true,maxLength:5000},
];

export default function Contact(){return <main className="min-h-screen bg-[#EFFCFC] px-6 py-14 text-slate-700"><section className="mx-auto max-w-3xl rounded-[2rem] bg-white p-8 shadow-sm ring-1 ring-cyan-100 md:p-12"><a href="/" className="font-black text-[#071E3D]">NursePrep<span className="text-[#00A6A6]">IQ</span></a><h1 className="mt-8 text-4xl font-black text-[#071E3D]">Contact NursePrepIQ</h1><p className="mt-4 text-lg leading-8">Questions, content feedback, account concerns, or a problem with a practice question? We want to hear about it.</p><div className="mt-8 rounded-2xl border border-cyan-100 p-6"><p className="text-sm font-black tracking-wider text-[#00A6A6]">SEND A MESSAGE</p><p className="mt-2 mb-5 text-sm leading-6 text-slate-500">Please do not include patient-identifiable information or protected health information.</p><IntakeForm endpoint="/api/contact" fields={fields} submitLabel="Send message"/></div><div className="mt-8 rounded-2xl bg-slate-50 p-6"><p className="text-sm font-black tracking-wider text-[#00A6A6]">EMAIL SUPPORT</p><a className="mt-2 block text-xl font-black text-[#2563EB]" href="mailto:support@nurseprepiq.com">support@nurseprepiq.com</a><p className="mt-3 text-sm leading-6 text-slate-500">Please do not send patient-identifiable information or protected health information.</p></div><p className="mt-8 leading-7">For question-quality concerns, include the topic and a brief description of the issue. Educational feedback helps us improve the question bank and rationales.</p><p className="mt-4 leading-7">Nursing educator or NCLEX prep school? See <a href="/educators" className="font-bold text-[#2563EB]">NursePrepIQ for educators</a>.</p><a href="/" className="mt-8 inline-block rounded-xl bg-[#071E3D] px-5 py-3 font-bold text-white">Return home</a></section></main>}
