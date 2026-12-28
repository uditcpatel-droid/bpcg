'use client'

import { useState } from 'react'

export function Panel({ title, hint, children, actions, className = '' }) {
  return (
    <section className={`card p-4 sm:p-5 md:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0">
          <h2 className="text-[15.5px] font-bold tracking-[-0.01em] text-slate-950">{title}</h2>
          {hint ? <p className="mt-0.5 text-[12.5px] text-slate-500">{hint}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{actions}</div> : null}
      </div>
      {children}
    </section>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={className}>
      <label className="mb-1.5 block">{label}</label>
      {children}
      {hint ? <p className="mt-1 text-[11.5px] text-slate-500">{hint}</p> : null}
    </div>
  )
}

export function TextInput({ label, hint, value, onChange, type = 'text', ...rest }) {
  const [local, setLocal] = useState(value ?? '')
  const current = value === undefined ? local : value
  const update = (next) => {
    if (value === undefined) setLocal(next)
    onChange?.(next)
  }
  return (
    <Field label={label} hint={hint}>
      <input type={type} value={current} onChange={(e) => update(e.target.value)} {...rest} />
    </Field>
  )
}

export function NumberInput({ label, hint, value, onChange, ...rest }) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="number"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        {...rest}
      />
    </Field>
  )
}

export function Toggle({ label, checked, onChange, hint }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-3 transition hover:border-line-strong">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4.5 w-4.5 shrink-0 accent-brand-800"
      />
      <span className="text-[13.5px] font-semibold text-slate-800">
        {label}
        {hint ? <span className="mt-0.5 block text-[11.5px] font-normal text-slate-500">{hint}</span> : null}
      </span>
    </label>
  )
}

export function SaveState({ state, error }) {
  if (state === 'saving') return <span className="text-[12.5px] font-semibold text-slate-500">Saving…</span>
  if (state === 'saved') return <span className="text-[12.5px] font-semibold text-brand-700">Saved</span>
  if (state === 'error') return <span className="field-error">{error}</span>
  return null
}

export function EmptyState({ children }) {
  return (
    <p className="rounded-xl border border-dashed border-line-strong bg-paper px-4 py-8 text-center text-[13.5px] text-slate-500">
      {children}
    </p>
  )
}
