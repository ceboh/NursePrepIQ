'use client';
// Public intake form used by /contact and /educators. Posts JSON to the given endpoint.
// Includes a visually hidden honeypot field ("website") that people never fill in.
import { useState, type FormEvent } from 'react';

export type IntakeField = {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'number' | 'textarea';
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  autoComplete?: string;
};

export default function IntakeForm({ endpoint, fields, submitLabel }: { endpoint: string; fields: IntakeField[]; submitLabel: string }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus('sending');
    setMessage('');
    setFieldErrors({});
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), cache: 'no-store' });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus('error');
        setMessage(typeof j.error === 'string' ? j.error : 'Something went wrong. Please try again.');
        if (j.fields && typeof j.fields === 'object') setFieldErrors(j.fields);
        return;
      }
      form.reset();
      setStatus('sent');
      setMessage(typeof j.message === 'string' ? j.message : 'Thanks — your message has been received.');
    } catch {
      setStatus('error');
      setMessage('Could not reach the server. Please check your connection and try again.');
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none focus:border-[#00A6A6] focus:ring-2 focus:ring-cyan-100';

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {fields.map(f => (
        <label key={f.name} className="block">
          <span className="text-sm font-bold text-[#071E3D]">{f.label}{f.required ? <span className="text-[#00A6A6]"> *</span> : <span className="font-normal text-slate-400"> (optional)</span>}</span>
          {f.type === 'textarea'
            ? <textarea name={f.name} required={f.required} maxLength={f.maxLength} placeholder={f.placeholder} rows={6} className={input} aria-invalid={!!fieldErrors[f.name]} />
            : <input name={f.name} type={f.type ?? 'text'} required={f.required} maxLength={f.maxLength} placeholder={f.placeholder} autoComplete={f.autoComplete} min={f.type === 'number' ? 0 : undefined} className={input} aria-invalid={!!fieldErrors[f.name]} />}
          {fieldErrors[f.name] && <span className="mt-1 block text-sm font-semibold text-red-600">{fieldErrors[f.name]}</span>}
        </label>
      ))}
      {/* Honeypot: hidden from people and screen readers; bots tend to fill it. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label>Website<input name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <button type="submit" disabled={status === 'sending'} className="rounded-xl bg-[#071E3D] px-5 py-3 font-bold text-white disabled:opacity-60">
        {status === 'sending' ? 'Sending…' : submitLabel}
      </button>
      {message && <p role="status" className={`text-sm font-semibold ${status === 'sent' ? 'text-[#00A6A6]' : 'text-red-600'}`}>{message}</p>}
    </form>
  );
}
